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

    const bad = await call(srv.port, 'POST', '/api/admin/login', { body: { pin: '0000', role: 'sarpanch' } });
    assert.equal(bad.status, 401);
    const login = await call(srv.port, 'POST', '/api/admin/login', { body: { pin: '1234', role: 'secretary' } });
    assert.equal(login.status, 200);
    const session = login.json.token;
    const auth = { 'X-Session': session };

    const groups = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: auth });
    assert.equal(groups.json.groups[0].why.score, 68.4);
    const detail = await call(srv.port, 'GET', '/api/admin/groups/' + groups.json.groups[0].id, { headers: auth });
    assert.equal(detail.json.requests.some((r) => r.number === 12), true);
    const lakshmi = detail.json.requests.find((r) => r.number === 12);
    assert.match(lakshmi.phone, /^9876500012$/);
    assert.equal(detail.json.clips.length > 0, true);
    const sarpanch = await call(srv.port, 'POST', '/api/admin/login', { body: { pin: '1234', role: 'sarpanch' } });
    const masked = await call(srv.port, 'GET', '/api/admin/groups/' + groups.json.groups[0].id, { headers: { 'X-Session': sarpanch.json.token } });
    assert.match(masked.json.requests.find((r) => r.number === 12).phone, /•/);
    auth['X-Session'] = sarpanch.json.token;

    const reg = await call(srv.port, 'POST', '/api/auth/villager', { body: { phone: '9000000077', lang: 'te', ward: 3 } });
    const bearer = { Authorization: 'Bearer ' + reg.json.token };
    await call(srv.port, 'POST', '/api/consents', { headers: bearer, body: { purpose: 'intake', granted: true, method: 'tap' } });
    const draft = await call(srv.port, 'POST', '/api/requests', { headers: bearer, body: { transcript: 'చేతి పంపు పాడైంది', lang: 'te', idempotencyKey: 'api-1' } });
    assert.equal(draft.status, 200);
    assert.equal(draft.json.object, 'handpump');
    const sent = await call(srv.port, 'POST', '/api/requests/' + draft.json.id + '/confirm', { headers: bearer, body: {} });
    assert.ok(sent.json.number > 12);
    assert.ok(sent.json.others >= 23);

    const ranked = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: auth });
    const row = ranked.json.groups.find((g) => g.id === sent.json.groupId);
    assert.equal(row.why.D, 24);

    await call(srv.port, 'POST', '/api/admin/agenda', { headers: auth, body: { groupId: sent.json.groupId } });
    const vote = await call(srv.port, 'POST', '/api/votes', { headers: bearer, body: { groupId: sent.json.groupId, value: 'yes' } });
    assert.equal(vote.json.value, 'yes');
    const decision = await call(srv.port, 'POST', '/api/admin/agenda/' + sent.json.groupId + '/decision', { headers: auth, body: { decision: 'approve', note: 'Approved, work starts Monday', workDate: '2026-11-30' } });
    assert.equal(decision.status, 200);
    assert.match(decision.json.update.text.te, /ఆమోదం/);

    const mine = await call(srv.port, 'GET', '/api/me/requests', { headers: bearer });
    const mineReq = mine.json.requests.find((r) => r.id === sent.json.id);
    assert.equal(mineReq.updates[0].template, 'ST-03');
    assert.match(mineReq.updates[0].text, /ఆమోదం|సోమవారం|Monday|పని/);

    const csv = await call(srv.port, 'GET', '/api/admin/export/requests.csv', { headers: auth });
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

    const reset = await call(srv.port, 'POST', '/api/demo/reset', { body: {} });
    const reset2 = await call(srv.port, 'POST', '/api/demo/reset', { body: {} });
    assert.equal(reset.json.requests, reset2.json.requests);
    const after = await call(srv.port, 'POST', '/api/admin/login', { body: { pin: '1234', role: 'sarpanch' } });
    const top = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: { 'X-Session': after.json.token } });
    assert.equal(top.json.groups[0].why.score, 68.4);
    assert.equal(top.json.groups[0].why.D, 23);
  } finally {
    stop(srv.child);
  }
});
