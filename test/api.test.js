'use strict';
/* HTTP loop with no keys: health, villager, ranking, agenda, decision, IVR, reset. */
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-api-'));
  const port = 19000 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(port), DATA_DIR: dir,
      SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start\n' + buf)), 20000);
    child.stdout.on('data', (d) => {
      buf += d;
      if (buf.includes('on http')) { clearTimeout(t); resolve({ child, port, dir }); }
    });
    child.stderr.on('data', (d) => { buf += d; });
    child.on('exit', (code) => { if (code) reject(new Error('exit ' + code + '\n' + buf)); });
  });
}
function stop(child) { child.kill('SIGTERM'); }

function cookieHeader(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return '';
  return (Array.isArray(raw) ? raw : [raw]).map((c) => c.split(';')[0]).join('; ');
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
        resolve({ status: res.statusCode, headers: res.headers, raw, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

test('health, prompts, the full loop, IVR keys and a repeatable reset', async () => {
  const srv = await start();
  try {
    const health = await call(srv.port, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.ok(health.json.version);
    assert.ok(health.json.commit);
    assert.equal(health.json.providers.llm, 'keywords');
    assert.equal(health.json.data.sample, true);
    assert.ok(health.json.audio.clips >= 900);

    const manifest = await call(srv.port, 'GET', '/api/prompts/te/manifest');
    assert.equal(manifest.status, 200);
    assert.ok(manifest.json.clips['VP-05'].url.endsWith('/audio/te/VP-05.mp3'));
    const clip = await call(srv.port, 'GET', '/audio/te/VP-05.mp3');
    assert.equal(clip.status, 200);
    assert.match(clip.headers['content-type'], /audio/);

    const tts = await call(srv.port, 'GET', '/api/tts?lang=te&text=hello');
    assert.equal(tts.status, 503);

    const anon = await call(srv.port, 'GET', '/api/admin/groups');
    assert.equal(anon.status, 401);
    const bad = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'nope' } });
    assert.equal(bad.status, 401);
    const secretary = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
    assert.equal(secretary.status, 200);
    assert.equal(secretary.json.role, 'secretary');
    assert.match(cookieHeader(secretary), /vgs_staff=/);
    const sec = { Cookie: cookieHeader(secretary) };
    const sarpanch = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    assert.equal(sarpanch.json.role, 'sarpanch');
    const sar = { Cookie: cookieHeader(sarpanch) };

    const groups = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: sec });
    assert.equal(groups.json.groups[0].why.score, 68.4);
    const detail = await call(srv.port, 'GET', '/api/admin/groups/' + groups.json.groups[0].id, { headers: sec });
    assert.equal(detail.json.requests.some((r) => r.number === 12), true);
    const lakshmi = detail.json.requests.find((r) => r.number === 12);
    assert.match(lakshmi.phone, /^9876500012$/);
    assert.equal(detail.json.clips.length > 0, true);
    const masked = await call(srv.port, 'GET', '/api/admin/groups/' + groups.json.groups[0].id, { headers: sar });
    assert.match(masked.json.requests.find((r) => r.number === 12).phone, /•/);
    const forbidden = await call(srv.port, 'POST', '/api/admin/agenda/' + groups.json.groups[0].id + '/decision', { headers: sec, body: { decision: 'approve' } });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.json.error.code, 'FORBIDDEN');
    assert.match(forbidden.json.error.message, /Only the sarpanch can record this decision/);
    assert.match(forbidden.json.error.message, /secretary/);

    await call(srv.port, 'POST', '/api/admin/residents', { headers: sec, body: { name: 'Api Resident', phone: '9000000077', ward: 3, houseNo: '3-7', aadhaarLast4: '9077' } });
    await call(srv.port, 'POST', '/api/admin/residents', { headers: sec, body: { name: 'Ivr Resident', phone: '9811100123', ward: 3, houseNo: '3-2' } });
    const otp = await call(srv.port, 'POST', '/api/auth/otp', { body: { phone: '9000000077' } });
    assert.equal(otp.json.demo, true);
    assert.match(otp.json.otp, /^\d{6}$/);
    const ver = await call(srv.port, 'POST', '/api/auth/otp/verify', { body: { phone: '9000000077', otp: otp.json.otp, lang: 'te', ward: 3 } });
    assert.equal(ver.status, 200);
    const bearer = { Cookie: cookieHeader(ver) };
    const again = await call(srv.port, 'GET', '/api/me', { headers: bearer });
    assert.equal(again.json.villager.ward, 3);
    await call(srv.port, 'POST', '/api/consents', { headers: bearer, body: { purpose: 'intake', granted: true, method: 'tap' } });
    const draft = await call(srv.port, 'POST', '/api/requests', { headers: bearer, body: { transcript: 'చేతి పంపు పాడైంది', lang: 'te', idempotencyKey: 'api-1' } });
    assert.equal(draft.status, 200);
    assert.equal(draft.json.object, 'handpump');
    const sent = await call(srv.port, 'POST', '/api/requests/' + draft.json.id + '/confirm', { headers: bearer, body: {} });
    assert.ok(sent.json.number > 12);
    assert.ok(sent.json.others >= 23);

    const ranked = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: sar });
    const row = ranked.json.groups.find((g) => g.id === sent.json.groupId);
    assert.equal(row.why.D, 24);

    await call(srv.port, 'POST', '/api/admin/agenda', { headers: sar, body: { groupId: sent.json.groupId } });
    const vote = await call(srv.port, 'POST', '/api/votes', { headers: bearer, body: { groupId: sent.json.groupId, value: 'yes' } });
    assert.equal(vote.json.value, 'yes');
    const decision = await call(srv.port, 'POST', '/api/admin/agenda/' + sent.json.groupId + '/decision', { headers: sar, body: { decision: 'approve', note: 'Approved, work starts Monday', workDate: '2026-11-30' } });
    assert.equal(decision.status, 200);
    assert.match(decision.json.update.text.te, /ఆమోదం/);

    const mine = await call(srv.port, 'GET', '/api/me/requests', { headers: bearer });
    const mineReq = mine.json.requests.find((r) => r.id === sent.json.id);
    assert.equal(mineReq.updates[0].template, 'ST-03');
    assert.match(mineReq.updates[0].text, /ఆమోదం|సోమవారం|Monday|పని/);

    const csvDenied = await call(srv.port, 'GET', '/api/admin/export/requests.csv', { headers: sar });
    assert.equal(csvDenied.status, 403);
    const csv = await call(srv.port, 'GET', '/api/admin/export/requests.csv', { headers: sec });
    assert.match(csv.headers['content-type'], /csv/);
    assert.equal(csv.raw.includes('9000000077'), false);

    const missed = await call(srv.port, 'POST', '/api/ivr/webhook/missed-call', { body: { CallFrom: '9811100123' } });
    assert.equal(missed.json.step, 'lang');
    assert.equal(missed.json.play.length, 3);
    const lang = await call(srv.port, 'POST', '/api/ivr/webhook/flow', { body: { callSid: missed.json.callSid, digits: '1' } });
    assert.equal(lang.json.step, 'record');
    const recorded = await call(srv.port, 'POST', '/api/ivr/webhook/flow', { body: { callSid: missed.json.callSid, digits: '1' } });
    assert.equal(recorded.json.step, 'confirm');
    assert.equal(recorded.json.simulated, true);
    const confirmed = await call(srv.port, 'POST', '/api/ivr/webhook/flow', { body: { callSid: missed.json.callSid, digits: '1' } });
    assert.equal(confirmed.json.step, 'after');
    assert.ok(confirmed.json.request.number);

    const home = await call(srv.port, 'GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.raw, /Gram Sabha/);
    const app = await call(srv.port, 'GET', '/app');
    assert.match(app.raw, /vgs-voice|app.js/);
    const admin = await call(srv.port, 'GET', '/admin');
    assert.match(admin.raw, /admin.js/);

    const resetLogin = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const reset = await call(srv.port, 'POST', '/api/demo/reset', { headers: { Cookie: cookieHeader(resetLogin) }, body: {} });
    const resetLogin2 = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const reset2 = await call(srv.port, 'POST', '/api/demo/reset', { headers: { Cookie: cookieHeader(resetLogin2) }, body: {} });
    assert.equal(reset.json.requests, reset2.json.requests);
    const after = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const top = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: { Cookie: cookieHeader(after) } });
    assert.equal(top.json.groups[0].why.score, 68.4);
    assert.equal(top.json.groups[0].why.D, 23);
  } finally {
    stop(srv.child);
  }
});

test('after approval, sarpanch or secretary can start work and mark it done', async () => {
  const srv = await start();
  try {
    const sar = { Cookie: cookieHeader(await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } })) };
    const sec = { Cookie: cookieHeader(await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } })) };
    const agenda = await call(srv.port, 'GET', '/api/admin/agenda', { headers: sar });
    const item = agenda.json.items.find((g) => g.title.en.includes('Streetlights'));
    assert.ok(item);
    const approved = await call(srv.port, 'POST', '/api/admin/agenda/' + item.id + '/decision', { headers: sar, body: { decision: 'approve' } });
    assert.equal(approved.json.group.pipeline.next.label, 'Start work');
    const started = await call(srv.port, 'POST', '/api/admin/groups/' + item.id + '/stage', { headers: sec, body: { stage: 'in_progress', assignee: 'Ward 1 electrician', workDate: '2026-12-02' } });
    assert.equal(started.status, 200);
    assert.equal(started.json.group.status, 'in_progress');
    assert.equal(started.json.group.work.assignee, 'Ward 1 electrician');
    assert.equal(started.json.group.pipeline.next.label, 'Mark done');
    assert.ok(started.json.update.audience > 0);
    const listed = await call(srv.port, 'GET', '/api/admin/groups?status=in_progress', { headers: sar });
    assert.ok(listed.json.groups.some((g) => g.id === item.id));
    const done = await call(srv.port, 'POST', '/api/admin/groups/' + item.id + '/stage', { headers: sar, body: { stage: 'done', note: 'Lights are on' } });
    assert.equal(done.json.group.status, 'done');
    assert.equal(done.json.group.pipeline.current, 'done');
    const back = await call(srv.port, 'POST', '/api/admin/groups/' + item.id + '/stage', { headers: sec, body: { stage: 'back' } });
    assert.equal(back.json.group.status, 'in_progress');
  } finally {
    stop(srv.child);
  }
});

test('meeting decisions: the sarpanch can approve an agenda item, the secretary cannot', async () => {
  const srv = await start();
  try {
    const secLogin = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
    const sarLogin = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const sec = { Cookie: cookieHeader(secLogin) };
    const sar = { Cookie: cookieHeader(sarLogin) };
    const agenda = await call(srv.port, 'GET', '/api/admin/agenda', { headers: sar });
    const item = agenda.json.items.find((g) => g.status === 'on_agenda');
    assert.ok(item, 'an agenda item is open in meeting mode');
    const denied = await call(srv.port, 'POST', '/api/admin/agenda/' + item.id + '/decision', { headers: sec, body: { decision: 'approve', note: 'secretary try' } });
    assert.equal(denied.status, 403);
    assert.match(denied.json.error.message, /Only the sarpanch/);
    assert.doesNotMatch(denied.json.error.message, /^FORBIDDEN$/);
    const still = await call(srv.port, 'GET', '/api/admin/groups/' + item.id, { headers: sar });
    assert.equal(still.json.decision, null);
    const approved = await call(srv.port, 'POST', '/api/admin/agenda/' + item.id + '/decision', { headers: sar, body: { decision: 'approve', note: 'Approved in the meeting' } });
    assert.equal(approved.status, 200);
    assert.equal(approved.json.group.status, 'approved');
    assert.match(approved.json.update.text.en, /approved/i);
  } finally {
    stop(srv.child);
  }
});
