'use strict';
/* Review queue: both roles, tabs, merge undo, and a friendly failure. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');

function fresh() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-rev-')));
  seed(store);
  return { store, svc: createService(store) };
}

test('needs, flagged and reviewed are separate, and a human category is certain', () => {
  const { store, svc } = fresh();
  const needs = svc.reviewQueue('needs');
  assert.equal(needs.counts.needs, needs.items.length);
  assert.ok(needs.items.every((it) => it.review.state === 'needs'));
  assert.ok(needs.items.length >= 2);
  const flagged = svc.reviewQueue('flagged');
  assert.ok(flagged.items.every((it) => it.review.state === 'flagged'));
  assert.ok(!needs.items.some((it) => it.review.state === 'flagged'));
  const one = needs.items[0];
  svc.recategorise(one.id, { object: 'clinic', ward: one.ward }, 'sarpanch:Padma');
  const again = svc.reviewQueue('needs');
  assert.ok(!again.items.some((it) => it.id === one.id));
  assert.equal(store.get('requests', one.id).confidence, 1);
  assert.equal(store.get('requests', one.id).review.state, 'reviewed');
  assert.equal(svc.reviewQueue('reviewed').items.some((it) => it.id === one.id), true);
  const next = again.items[0];
  svc.moderate(next.id, 'flag', 'sarpanch:Padma', { reason: 'Needs a second listen' });
  assert.equal(store.get('requests', next.id).review.state, 'flagged');
  assert.equal(store.get('requests', next.id).review.reason, 'Needs a second listen');
  assert.ok(svc.reviewQueue('flagged').items.some((it) => it.id === next.id));
  assert.ok(!svc.reviewQueue('needs').items.some((it) => it.id === next.id));
});

test('merging moves the request, raises the group count, and undo puts it back', () => {
  const { store, svc } = fresh();
  const item = svc.reviewQueue('needs').items.find((it) => it.similar && it.similar.length);
  assert.ok(item);
  const into = item.similar[0];
  const beforePeople = into.people;
  const merged = svc.mergeRequest(item.id, into.id, 'secretary:Anil');
  assert.ok(merged.people >= beforePeople);
  assert.equal(store.get('requests', item.id).groupId, into.id);
  assert.equal(store.get('requests', item.id).review.state, 'reviewed');
  assert.ok(!svc.reviewQueue('needs').items.some((it) => it.id === item.id));
  svc.restoreRequest(item.id, merged.undo, 'secretary:Anil');
  assert.equal(store.get('requests', item.id).groupId, merged.undo.groupId);
  assert.equal(store.get('requests', item.id).review.state, 'needs');
  assert.ok(svc.reviewQueue('needs').items.some((it) => it.id === item.id));
  const split = svc.splitRequest(item.id, 'sarpanch:Padma');
  assert.notEqual(split.group.id, into.id);
  assert.equal(store.get('requests', item.id).review.state, 'reviewed');
});

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-rev-http-'));
  const port = 22000 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '' },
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
  return (Array.isArray(raw) ? raw : [raw]).map((c) => c.split(';')[0]).join('; ');
}

test('the sarpanch and the secretary can both mark a request reviewed', async () => {
  const srv = await start();
  try {
    const padma = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const queue = await call(srv.port, 'GET', '/api/admin/review?tab=needs', { headers: { Cookie: cookie(padma) } });
    assert.equal(queue.status, 200);
    assert.ok(queue.json.items.length);
    const id = queue.json.items[0].id;
    const saved = await call(srv.port, 'POST', '/api/admin/requests/' + id + '/approve', { headers: { Cookie: cookie(padma) }, body: {} });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.review.state, 'reviewed');
    const anil = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
    const left = await call(srv.port, 'GET', '/api/admin/review?tab=needs', { headers: { Cookie: cookie(anil) } });
    const other = left.json.items[0];
    const flagged = await call(srv.port, 'POST', '/api/admin/requests/' + other.id + '/flag', { headers: { Cookie: cookie(anil) }, body: { reason: 'Listen again' } });
    assert.equal(flagged.status, 200);
    assert.equal(flagged.json.review.reason, 'Listen again');
  } finally {
    srv.child.kill('SIGTERM');
  }
});
