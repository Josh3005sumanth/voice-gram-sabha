'use strict';
/* Trust boundaries: roles, status skips, hidden spam, votes, and a villager session. */
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL', 'SMS_WEBHOOK_URL']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');

function boot() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-sec-')));
  seed(store);
  return { store, svc: createService(store) };
}

function verified(svc, phone, ward) {
  svc.addResident({ name: 'Neighbour', phone, ward, houseNo: `${ward}-1` });
  const opened = svc.ensureVillager({ phone, lang: 'te', ward });
  const v = svc.villagerByToken(opened.token);
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  return v;
}

test('a hidden request drops out of the rank and a skipped status is refused', async () => {
  const { store, svc } = boot();
  const pump = svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump' && g.ward === 3);
  assert.equal(pump.why.score, 68.4);
  const raiser = store.data.requests.find((r) => r.groupId === pump.id && r.status === 'confirmed');
  raiser.spam = true;
  const after = svc.ranked({ status: 'open' }).find((g) => g.id === pump.id);
  assert.equal(after.why.D, pump.why.D - 1);
  assert.ok(after.why.score < 68.4);
  raiser.spam = false;
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === pump.id).why.score, 68.4);
  const open = svc.ranked({ status: 'open' }).find((g) => g.status === 'open' && !g.onAgenda);
  assert.throws(() => svc.publishUpdate(open.id, { template: 'ST-06', note: 'done already' }, 'secretary:Anil'), (e) => e.code === 'BAD_STAGE');
  assert.equal(store.get('groups', open.id).status, 'open');
});

test('merging two needs keeps a neighbour vote and drops only the duplicate', async () => {
  const { svc } = boot();
  const owner = verified(svc, '9876500770', 2);
  const filed = async (picture, words) => svc.createDraft(owner, { transcript: words, lang: 'en', topicPicture: picture, autoConfirm: true });
  const farm = await filed('irrigation', 'no water for the crops, the canal is dry');
  const road = await filed('road', 'the road needs repair and guardrails');
  const onlyFarm = verified(svc, '9876500771', 2);
  const both = verified(svc, '9876500772', 2);
  svc.vote(onlyFarm, { groupId: farm.groupId, value: 'yes' });
  svc.vote(both, { groupId: farm.groupId, value: 'yes' });
  svc.vote(both, { groupId: road.groupId, value: 'no' });
  svc.mergeGroups(road.groupId, farm.groupId, 'secretary:Anil');
  const merged = svc.ranked({ status: 'all' }).find((g) => g.id === farm.groupId);
  assert.equal(merged.why.Y, 2);
  assert.equal(merged.why.N, 0);
});

test('the secretary cannot mint a sarpanch, and a formula in a transcript is quoted', () => {
  const { svc } = boot();
  assert.throws(() => svc.addStaffAccount({ username: 'fake', name: 'Fake', role: 'sarpanch', password: 'long-enough' }, 'secretary:Anil', 'secretary'), (e) => e.code === 'FORBIDDEN');
  const added = svc.addStaffAccount({ username: 'meena', name: 'Meena', role: 'secretary', password: 'long-enough' }, 'sarpanch:Padma', 'sarpanch');
  assert.equal(added.role, 'secretary');
  const v = verified(svc, '9876500881', 1);
  return svc.createDraft(v, { transcript: '=cmd|"/c calc"!A0', lang: 'en', autoConfirm: true }).then(() => {
    const csv = svc.exportCsv();
    assert.match(csv, /"'=cmd/);
    assert.doesNotMatch(csv.split('\n').pop(), /^"=cmd/);
  });
});

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-sec-http-'));
  const port = 23000 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '', SMS_WEBHOOK_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server timeout')), 20000);
    child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); resolve({ child, port }); } });
  });
}
function call(port, method, pathname, { body, headers } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({
      hostname: '127.0.0.1', port, method, path: pathname,
      headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(headers || {}) },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(raw); } catch { /* text */ }
        resolve({ status: res.statusCode, headers: res.headers, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const cookie = (res) => (Array.isArray(res.headers['set-cookie']) ? res.headers['set-cookie'] : [res.headers['set-cookie']]).filter(Boolean).map((c) => c.split(';')[0]).join('; ');

test('a villager session cannot act as staff, and a secretary cannot decide or reject', async () => {
  const srv = await start();
  try {
    const otp = await call(srv.port, 'POST', '/api/auth/otp', { body: { phone: '9876500991' } });
    const session = await call(srv.port, 'POST', '/api/auth/otp/verify', { body: { phone: '9876500991', otp: otp.json.otp, lang: 'te', ward: 1 } });
    const villager = { Cookie: cookie(session) };
    const blocked = await call(srv.port, 'GET', '/api/admin/groups', { headers: villager });
    assert.equal(blocked.status, 401);
    const staffTry = await call(srv.port, 'POST', '/api/admin/staff', { headers: villager, body: { username: 'evil', name: 'Evil', role: 'sarpanch', password: 'long-enough' } });
    assert.equal(staffTry.status, 401);

    const secLogin = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
    const sec = { Cookie: cookie(secLogin) };
    const groups = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: sec });
    const open = groups.json.groups.find((g) => g.status === 'open' && !g.onAgenda);
    const agenda = groups.json.groups.find((g) => g.onAgenda && g.ward !== 1);
    const jump = await call(srv.port, 'POST', '/api/admin/updates', { headers: sec, body: { groupId: open.id, template: 'ST-06', note: 'skip' } });
    assert.equal(jump.status, 400);
    const reject = await call(srv.port, 'POST', `/api/admin/groups/${agenda.id}/stage`, { headers: sec, body: { stage: 'reject', note: 'no' } });
    assert.equal(reject.status, 403);
    const mint = await call(srv.port, 'POST', '/api/admin/staff', { headers: sec, body: { username: 'newpadma', name: 'New', role: 'sarpanch', password: 'long-enough' } });
    assert.equal(mint.status, 403);

    const other = await call(srv.port, 'POST', '/api/auth/otp', { body: { phone: '9876500992' } });
    await call(srv.port, 'POST', '/api/auth/otp/verify', { body: { phone: '9876500992', otp: other.json.otp, lang: 'te', ward: 1 } });
    await call(srv.port, 'POST', '/api/admin/residents', { headers: sec, body: { name: 'Voter', phone: '9876500991', ward: 1, houseNo: '1-9' } });
    const again = await call(srv.port, 'POST', '/api/auth/otp', { body: { phone: '9876500991' } });
    const back = await call(srv.port, 'POST', '/api/auth/otp/verify', { body: { phone: '9876500991', otp: again.json.otp, lang: 'te', ward: 1 } });
    const vote = await call(srv.port, 'POST', '/api/votes', { headers: { Cookie: cookie(back) }, body: { groupId: agenda.id, value: 'yes' } });
    assert.equal(vote.status, 403);
    assert.equal(vote.json.error.code, 'WRONG_WARD');
  } finally {
    srv.child.kill('SIGTERM');
  }
});
