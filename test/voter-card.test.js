'use strict';
/* v2.21: Voter ID (EPIC) card sign-in over HTTP with no keys. */
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-voter-'));
  const port = 21500 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start\n' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d; if (buf.includes('on http')) { clearTimeout(t); resolve({ child, port, dir }); } });
    child.stderr.on('data', (d) => { buf += d; });
    child.on('exit', (code) => { if (code) reject(new Error('exit ' + code + '\n' + buf)); });
  });
}
function cookieOf(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return '';
  return (Array.isArray(raw) ? raw : [raw]).map((c) => c.split(';')[0]).join('; ');
}
function call(port, method, pathname, { body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({
      hostname: '127.0.0.1', port, method, path: pathname,
      headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { const raw = Buffer.concat(chunks).toString('utf8'); let json = null; try { json = JSON.parse(raw); } catch { /* text */ } resolve({ status: res.statusCode, headers: res.headers, json }); });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
async function staffCookie(port) {
  const r = await call(port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
  return cookieOf(r);
}

test('Voter ID card sign-in: valid EPIC, sample card, unknown EPIC, session and audit', async (t) => {
  const srv = await start();
  t.after(() => srv.child.kill('SIGTERM'));
  const { port } = srv;

  await t.test('a valid EPIC (any case, with spaces) signs Lakshmi in and sets the villager cookie', async () => {
    const r = await call(port, 'POST', '/api/auth/voter-card', { body: { voterId: 'tsk 1842901', lang: 'te', scanMode: 'camera' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.villager.name, 'Lakshmi');
    assert.equal(r.json.villager.ward, 3);
    assert.equal(r.json.villager.verification, 'verified');
    assert.equal(r.json.villager.lang, 'te');
    assert.match(r.json.villager.voterIdMasked, /^TSK•+901$/);
    assert.equal(JSON.stringify(r.json).includes('TSK1842901'), false, 'the full EPIC is never echoed back');
    const raw = [].concat(r.headers['set-cookie'] || []).join(';');
    assert.match(raw, /vgs_villager=/);
    assert.match(raw, /HttpOnly/);
  });

  await t.test('the session persists: /api/me and /api/me/requests work with the cookie', async () => {
    const r = await call(port, 'POST', '/api/auth/voter-card', { body: { voterId: 'TSK1842901', lang: 'en' } });
    const cookie = cookieOf(r);
    const me = await call(port, 'GET', '/api/me', { cookie });
    assert.equal(me.status, 200);
    assert.equal(me.json.villager.id, r.json.villager.id);
    assert.equal(me.json.villager.verification, 'verified');
    const mine = await call(port, 'GET', '/api/me/requests', { cookie });
    assert.equal(mine.status, 200);
    assert.ok(Array.isArray(mine.json.requests));
    const out = await call(port, 'POST', '/api/auth/logout', { body: {}, cookie });
    assert.equal(out.status, 200);
    const gone = await call(port, 'GET', '/api/me', { cookie });
    assert.equal(gone.status, 401);
  });

  await t.test('the demo sample card signs in the same villager as the real EPIC', async () => {
    const real = await call(port, 'POST', '/api/auth/voter-card', { body: { voterId: 'TSK1842901', lang: 'hi' } });
    const r = await call(port, 'POST', '/api/auth/voter-card', { body: { sample: true, lang: 'hi', scanMode: 'sample' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.villager.id, real.json.villager.id);
    assert.equal(r.json.villager.verification, 'verified');
    assert.match(cookieOf(r), /vgs_villager=/);
  });

  await t.test('an unknown EPIC gets a localized 404 VOTER_NOT_FOUND and no cookie', async () => {
    const r = await call(port, 'POST', '/api/auth/voter-card', { body: { voterId: 'ZZZ0000000', lang: 'te' } });
    assert.equal(r.status, 404);
    assert.equal(r.json.error.code, 'VOTER_NOT_FOUND');
    assert.match(r.json.error.message, /ఓటర్ కార్డు/);
    assert.equal(r.headers['set-cookie'], undefined);
    const en = await call(port, 'POST', '/api/auth/voter-card', { body: { voterId: 'ZZZ0000000', lang: 'en' } });
    assert.match(en.json.error.message, /phone number/);
    const empty = await call(port, 'POST', '/api/auth/voter-card', { body: {} });
    assert.equal(empty.status, 404);
  });

  await t.test('each sign-in writes a villager.voter_card_login audit row with masked phone and EPIC prefix only', async () => {
    await call(port, 'POST', '/api/auth/voter-card', { body: { voterId: 'TSK1842901', lang: 'te', scanMode: 'barcode' } });
    const cookie = await staffCookie(port);
    assert.ok(cookie, 'secretary can sign in');
    // Read the audit rows straight from the store file (flushed in batches).
    await new Promise((r) => setTimeout(r, 400));
    const db = JSON.parse(fs.readFileSync(path.join(srv.dir, 'db.json'), 'utf8'));
    const rows = db.audit.filter((a) => a.action === 'villager.voter_card_login');
    assert.ok(rows.length >= 4);
    const last = rows[rows.length - 1];
    const text = JSON.stringify(last);
    assert.equal(last.detail.epicPrefix, 'TSK');
    assert.equal(last.detail.scanMode, 'barcode');
    assert.equal(text.includes('9876500012'), false, 'never the raw phone');
    assert.equal(text.includes('1842901'), false, 'never the full EPIC');
    assert.match(last.detail.phone, /••/);
  });
});

test('service: voterCardLogin verifies from the roll and the seed gives Lakshmi a realistic EPIC', () => {
  const { Store } = require('../src/store');
  const { seed } = require('../src/seed');
  const { createService } = require('../src/service');
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-voter-svc-')));
  seed(store);
  const svc = createService(store);
  const row = store.data.residents.find((r) => r.voterId === 'TSK1842901');
  assert.ok(row);
  assert.equal(row.name, 'Lakshmi');
  svc.addResident({ name: 'Sita', phone: '9002223344', ward: 2, houseNo: '2-4', voterId: 'ABC1234567' });
  const out = svc.voterCardLogin({ voterId: 'abc1234567', lang: 'en' });
  assert.equal(out.ok, true);
  assert.equal(out.villager.name, 'Sita');
  assert.equal(out.villager.ward, 2);
  assert.equal(svc.villagerByToken(out.token).verifiedBy, 'voter_card');
  assert.equal(svc.voterCardLogin({ voterId: 'ABC7654321' }).status, 404);
});
