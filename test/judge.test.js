'use strict';
/* Judge-readiness: state machine, reset auth, sign-out-all, phones, other-ward copy. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL', 'ALLOW_OPEN_RESET']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');
const auth = require('../src/auth');

function fresh() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-judge-')));
  seed(store);
  return { store, svc: createService(store) };
}

test('a need cannot jump to done, and a decision requires the agenda', () => {
  const { svc } = fresh();
  const open = svc.ranked({ status: 'open' });
  const pump = open.find((g) => g.object === 'handpump');
  assert.equal(pump.status, 'on_agenda');
  assert.equal(pump.why.score, 68.4);
  const ration = open.find((g) => g.object === 'ration' && g.ward === 2);
  assert.equal(ration.status, 'open');
  assert.throws(() => svc.advanceNeed(ration.id, { stage: 'done' }, 'sarpanch:Padma'), (e) => e.code === 'BAD_STAGE' && /Start the work/.test(e.message));
  assert.throws(() => svc.decide(ration.id, { decision: 'approve' }, 'Sarpanch Padma'), (e) => e.code === 'NOT_ON_AGENDA' && /agenda/.test(e.message));
  assert.throws(() => svc.advanceNeed(pump.id, { stage: 'in_progress' }, 'sarpanch:Padma'), (e) => /Gram Sabha/.test(e.message));
  svc.decide(pump.id, { decision: 'approve' }, 'Sarpanch Padma');
  svc.advanceNeed(pump.id, { stage: 'in_progress', assignee: 'Raju' }, 'secretary:Anil');
  const done = svc.advanceNeed(pump.id, { stage: 'done', note: 'Pump repaired' }, 'sarpanch:Padma');
  assert.equal(done.group.status, 'done');
});

test('phone numbers must be 10 digits starting 6-9, and another ward is named', () => {
  const { svc } = fresh();
  assert.throws(() => auth.mobileDigits('5123456789'), (e) => e.code === 'BAD_PHONE');
  assert.throws(() => auth.mobileDigits('98765'), (e) => e.code === 'BAD_PHONE');
  assert.equal(auth.mobileDigits('9876500012'), '9876500012');
  assert.equal(auth.mobileDigits('919876500012'), '9876500012');
  const lak = svc.villagerByToken(svc.ensureVillager({ phone: '9876500012', lang: 'en', ward: 3 }).token);
  const needs = svc.openNeeds(lak);
  assert.equal(needs[0].ward, 3);
  const other = needs.find((g) => g.ward !== 3);
  assert.ok(other);
  assert.equal(other.block, 'ward');
  assert.equal(other.canVote, false);
});

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-judge-http-'));
  const port = 23000 + Math.floor(Math.random() * 1500);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', ALLOW_OPEN_RESET: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start\n' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d; if (buf.includes('on http')) { clearTimeout(t); resolve({ child, port }); } });
    child.stderr.on('data', (d) => { buf += d; });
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
function cookie(res) {
  const raw = res.headers['set-cookie'] || [];
  return (Array.isArray(raw) ? raw : [raw]).map((c) => String(c).split(';')[0]).join('; ');
}

test('reset and sign-out-all require the sarpanch', async () => {
  const srv = await start();
  try {
    const open = await call(srv.port, 'POST', '/api/demo/reset', { body: {} });
    assert.equal(open.status, 401);
    const sec = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
    const denied = await call(srv.port, 'POST', '/api/demo/reset', { headers: { Cookie: cookie(sec) }, body: {} });
    assert.equal(denied.status, 403);
    const all = await call(srv.port, 'POST', '/api/admin/sessions/revoke', { headers: { Cookie: cookie(sec) }, body: {} });
    assert.equal(all.status, 403);
    const sar = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const ok = await call(srv.port, 'POST', '/api/demo/reset', { headers: { Cookie: cookie(sar) }, body: {} });
    assert.equal(ok.status, 200);
    assert.ok(ok.json.requests);
  } finally {
    srv.child.kill('SIGTERM');
  }
});
