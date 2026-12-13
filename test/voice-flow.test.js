'use strict';
/* v2.23: voice-first villager flow — intents, localized voice lines, details step and live ticket stream. */
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const catalog = require('../shared/catalog');

const ROOT = path.join(__dirname, '..');
function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-flow-'));
  const port = 23600 + Math.floor(Math.random() * 1500);
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = '';
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start\n' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d; if (buf.includes('on http')) { clearTimeout(t); resolve({ child, port }); } });
    child.stderr.on('data', (d) => { buf += d; });
  });
}
function call(port, method, pathname, { body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({ hostname: '127.0.0.1', port, method, path: pathname, headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(cookie ? { Cookie: cookie } : {}) } }, (res) => {
      let raw = ''; res.on('data', (c) => { raw += c; });
      res.on('end', () => { let json = null; try { json = JSON.parse(raw); } catch { /* not json */ } resolve({ status: res.statusCode, headers: res.headers, json }); });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

test('conversational intents understand te / hi / en replies on every step', () => {
  const m = catalog.matchIntent;
  assert.equal(m('English please', ['te', 'hi', 'en']), 'en');
  assert.equal(m('తెలుగు', ['te', 'hi', 'en']), 'te');
  assert.equal(m('हिंदी में', ['te', 'hi', 'en']), 'hi');
  assert.equal(m('I want to listen to previous problems', ['listen', 'create']), 'listen');
  assert.equal(m('create a new ticket', ['listen', 'create']), 'create');
  assert.equal(m('టికెట్ కావాలి', ['listen', 'create']), 'create');
  assert.equal(m('पुरानी समस्याएँ सुनना', ['listen', 'create']), 'listen');
  assert.equal(m('avunu', ['yes', 'no']), 'yes');
  assert.equal(m('skip this one', ['yes', 'no', 'skip']), 'skip');
  assert.equal(m('scan', ['scan', 'sample', 'phone']), 'scan');
  assert.equal(m('share', ['share', 'listen']), 'share');
  assert.equal(m('', ['yes', 'no']), null);
});

test('every new voice line is localized in Telugu, Hindi and English', () => {
  for (const k of ['loc_ok', 'loc_pick', 'lang_ask', 'proof_ask', 'details_ask', 'details_updated', 'details_ok', 'hub_ask', 'not_heard', 'sent_vote', 'ticket_update', 'live_update', 'shared_ok', 'needs_vote2']) {
    for (const l of ['te', 'hi', 'en']) assert.ok(catalog.GUIDE[k] && catalog.GUIDE[k][l], k + ' ' + l);
  }
  assert.match(catalog.guide('sent_vote', 'en'), /Ask other people in your ward to vote/);
  assert.match(catalog.guide('proof_ask', 'en'), /address proof/);
  for (const k of ['loc_allow', 'hub_listen', 'hub_create', 'ask_vote_t', 'share_btn', 'hear_update', 'member_ok', 'd_confirm', 'talk_listen']) {
    for (const l of ['te', 'hi', 'en']) assert.ok(catalog.UI[k][l], k + ' ' + l);
  }
});

test('details step saves the spoken name and area; villagers get a live status stream', async (t) => {
  const srv = await start();
  t.after(() => srv.child.kill('SIGTERM'));
  const login = await call(srv.port, 'POST', '/api/auth/voter-card', { body: { sample: true, scanMode: 'sample', lang: 'en' } });
  assert.equal(login.status, 200);
  const cookie = [].concat(login.headers['set-cookie']).map((c) => c.split(';')[0]).join('; ');
  const ward = login.json.villager.ward;
  const me = await call(srv.port, 'POST', '/api/me', { cookie, body: { name: '  Lakshmi   Devi <b>', area: 'Kondapur · Ward 3, Siddipet, Telangana', contactPhone: '98765 43210', lang: 'te' } });
  assert.equal(me.status, 200);
  assert.equal(me.json.villager.name, 'Lakshmi Devi b');
  assert.equal(me.json.villager.area, 'Kondapur · Ward 3, Siddipet, Telangana');
  assert.equal(me.json.villager.ward, ward);
  assert.equal(me.json.villager.verification, 'verified');
  const mine = await call(srv.port, 'GET', '/api/me/requests', { cookie });
  assert.ok(Array.isArray(mine.json.requests));
  assert.equal((await call(srv.port, 'GET', '/api/me/stream')).status, 401);
  const first = await new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port: srv.port, path: '/api/me/stream', headers: { Cookie: cookie } }, (res) => {
      res.once('data', (d) => { resolve({ type: res.headers['content-type'], chunk: String(d) }); req.destroy(); });
    });
    req.on('error', reject);
  });
  assert.match(first.type, /text\/event-stream/);
  assert.match(first.chunk, /^data: \{"rev":/);
});
