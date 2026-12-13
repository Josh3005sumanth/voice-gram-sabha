'use strict';
/* Finale depth: understanding, duplicates, promises, dictation, health, bad input. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OPENAI_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL']) delete process.env[k];

const { understand } = require('../src/pipeline');
const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');
const insight = require('../src/insight');

const tmp = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-fin-')));
const fresh = () => { const store = tmp(); seed(store); return { store, svc: createService(store) }; };
const DAY = 86400000;

function villager(svc, phone, ward, lang) {
  svc.addResident({ name: 'Finale Resident', phone, ward, houseNo: `${ward}-9` });
  const opened = svc.ensureVillager({ phone, lang, ward });
  const v = svc.villagerByToken(opened.token);
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  return v;
}

test('language detection covers Telugu, Hindi, English, Hinglish, Tenglish, and silence', () => {
  assert.equal(insight.detectLanguage('చేతి పంపు పని చేయడం లేదు', 'te').code, 'te');
  assert.equal(insight.detectLanguage('हैंडपंप दो महीने से खराब है', 'hi').code, 'hi');
  assert.equal(insight.detectLanguage('The handpump near the temple is broken', 'en').code, 'en');
  assert.equal(insight.detectLanguage('handpump పాడైంది near the temple', 'te').code, 'tenglish');
  assert.equal(insight.detectLanguage('pani nahi aa raha hai bhai', 'hi').code, 'hinglish');
  assert.equal(insight.detectLanguage('   ', 'te').code, 'none');
  assert.equal(insight.detectLanguage('!!!', 'en').code, 'none');
});

test('urgency lens is supporters × severity × overdue and does not replace the rank', () => {
  const quiet = insight.priorityBreakdown({ supporters: 4, urgency: 'low', text: 'a small repair' });
  assert.equal(quiet.severity.weight, 1);
  assert.equal(quiet.overdue.factor, 1);
  assert.equal(quiet.score, 4);
  const late = insight.priorityBreakdown({ supporters: 23, urgency: 'high', safety: true, text: 'broken for two months' });
  assert.equal(late.severity.weight, 2);
  assert.equal(late.overdue.days, 60);
  assert.equal(late.overdue.factor, 1.3);
  assert.equal(late.score, Math.round(23 * 2 * 1.3 * 10) / 10);
  assert.match(late.formula, /23 supporters/);
});

test('understanding panel names the engine, the place, and a spoken read-back', async () => {
  const u = await understand({ lang: 'te', ward: 3, browserTranscript: 'గుడి దగ్గర చేతి పంపు రెండు నెలలుగా పాడైంది' });
  assert.equal(u.object, 'handpump');
  assert.equal(u.understanding.language.code, 'te');
  assert.equal(u.understanding.category.object, 'handpump');
  assert.equal(u.understanding.location.place, 'temple');
  assert.equal(u.understanding.engine.ran, 'offline-rules');
  assert.equal(u.understanding.engine.fallback, true);
  assert.match(u.understanding.spoken.te, /వార్డు 3/);
  assert.ok(u.understanding.priority.overdue.factor > 1);
});

test('empty, noisy, and non-string speech still returns a draft', async () => {
  for (const transcript of ['', '   ', '...', 'uh', 12, null, { nope: true }]) {
    const u = await understand({ lang: 'hi', ward: 2, browserTranscript: transcript });
    assert.equal(typeof u.object, 'string');
    assert.ok(u.understanding);
    assert.equal(u.understanding.engine.offlineReady, true);
    assert.ok(u.lowConfidence || u.confidence === 1 || u.confidence >= 0);
  }
});

test('a similar open need can be supported without a second ticket, or filed apart', async () => {
  const { store, svc } = fresh();
  const hand = svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump' && g.ward === 3);
  assert.equal(hand.why.score, 68.4);
  const beforeD = hand.why.D;
  const beforeY = hand.why.Y;
  const v = villager(svc, '9000001111', 3, 'te');
  const draft = await svc.createDraft(v, { transcript: 'గుడి దగ్గర చేతి పంపు పాడైంది', lang: 'te', idempotencyKey: 'dup-1' });
  assert.ok(draft.similar.some((s) => s.groupId === hand.id));
  assert.ok(draft.understanding.transcript);
  const supported = svc.supportExisting(v, draft.id, hand.id);
  assert.equal(supported.supported, true);
  assert.equal(supported.yes, beforeY + 1);
  const again = svc.ranked({ status: 'open' }).find((g) => g.id === hand.id);
  assert.equal(again.why.D, beforeD, 'a co-sign does not add another person to the rank');
  assert.ok(again.why.Y >= beforeY + 1);
  assert.equal(store.get('requests', draft.id).status, 'discarded');
  const twice = svc.supportExisting(v, draft.id, hand.id);
  assert.equal(twice.already, true);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === hand.id).why.Y, beforeY + 1);

  const other = villager(svc, '9000002222', 3, 'en');
  const apart = await svc.createDraft(other, { transcript: 'the temple handpump is still broken', lang: 'en', idempotencyKey: 'dup-2' });
  const sent = await svc.confirm(other, apart.id, { separate: true });
  assert.notEqual(sent.groupId, hand.id);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === hand.id).why.D, beforeD);
});

test('dictated notes become a commitment, an owner, and a due date', () => {
  const now = Date.parse('2026-12-12T06:00:00Z');
  const out = insight.extractActions('Water department will repair the handpump by 20 December 2026. Roads will fill the potholes within 7 days.', { now });
  assert.equal(out.engine, 'rules');
  assert.ok(out.items.length >= 2);
  assert.equal(out.items[0].owner, 'Water department');
  assert.equal(out.items[0].due, '2026-12-20');
  assert.match(out.items[0].commitment, /handpump/i);
  assert.equal(out.items[1].owner, 'Roads department');
  assert.equal(out.items[1].due, '2026-12-19');
  const one = insight.extractActions('Anil will inspect the drain by Friday', { now });
  assert.equal(one.items[0].owner, 'Anil');
  assert.equal(one.items[0].due, '2026-12-18');
  assert.deepEqual(insight.extractActions('').items, []);
  assert.deepEqual(insight.extractActions(null).items, []);
  assert.deepEqual(insight.extractActions('!!!').items, []);
});

test('promise tracker flags overdue work and the printed agenda lists it', async () => {
  const { svc } = fresh();
  const board = svc.promiseBoard();
  assert.ok(board.summary.overdue >= 1);
  assert.ok(board.summary.resolved >= 1);
  const late = board.items.find((p) => p.state === 'overdue');
  assert.ok(late.daysOverdue >= 1);
  assert.match(late.lead, /Water/);
  const sheet = svc.agendaSheet();
  assert.match(sheet.village.en, /Kondapur/);
  assert.ok(sheet.items.length >= 1);
  assert.equal(sheet.items[0].order, 1);
  assert.ok(sheet.items[0].people >= 1);
  assert.ok(sheet.overdue.some((p) => p.groupId === late.groupId));
  assert.equal(sheet.signoff.sarpanch.name, 'Padma');
  assert.ok(sheet.signoff.secretary.name);

  const open = svc.ranked({ status: 'open' }).find((g) => g.status === 'on_agenda' && g.object !== 'handpump');
  svc.decide(open.id, { decision: 'approve', note: 'Electricity department will fix the line by 2026-12-20.', workDate: '2026-12-20' }, 'Sarpanch Padma');
  const saved = svc.promiseBoard().items.find((p) => p.groupId === open.id);
  assert.equal(saved.state, 'on_track');
  assert.equal(saved.due, '2026-12-20');
  assert.equal(saved.lead, 'Electricity department');
  const moved = svc.setPromise(open.id, { due: '2026-12-01', lead: 'Line staff', commitment: 'Fix the line' }, 'secretary:Anil');
  assert.equal(moved.promise.state, 'overdue');
  const minutes = svc.saveMinutes('Secretary will read the overdue list by Monday.', 'secretary:Anil');
  assert.equal(minutes.actions[0].owner, 'Panchayat secretary');
  assert.ok(minutes.actions[0].due);
  const noted = svc.saveInspection(open.id, 'Anil will inspect this street by Friday.', 'secretary:Anil');
  assert.equal(noted.inspection.actions[0].owner, 'Anil');
});

test('the handpump rank is unchanged and a bad date is refused', () => {
  const { svc } = fresh();
  assert.equal(svc.ranked({ status: 'open' })[0].why.score, 68.4);
  const hand = svc.ranked({ status: 'open' })[0];
  assert.throws(() => svc.setPromise(hand.id, { due: 'next friday' }, 'sarpanch:Padma'), (e) => e.code === 'BAD_STAGE' || e.code === 'BAD_DATE');
});

test('health reports voice and NLU fallbacks, and bad JSON does not crash', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-fin-http-'));
  const port = 21000 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('no boot\n' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d; if (buf.includes('on http')) { clearTimeout(t); resolve(); } });
    child.stderr.on('data', (d) => { buf += d; });
  });
  const call = (method, pathname, raw, headers) => new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path: pathname, headers: headers || {} }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(body); } catch { /* text */ }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
  try {
    const health = await call('GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.version, '2.21.0');
    assert.equal(health.json.capabilities.fallbackReady, true);
    assert.equal(health.json.capabilities.nlu.active, 'offline-rules');
    assert.equal(health.json.capabilities.nlu.duplicateDetection, true);
    assert.equal(health.json.capabilities.voice.stt, 'browser');
    assert.equal(health.json.providers.llm, 'keywords');
    const bad = await call('POST', '/api/requests', '{{{', { 'Content-Type': 'application/json', 'Content-Length': 3 });
    assert.equal(bad.status, 400);
    const odd = await call('POST', '/api/admin/dictate', '{"text":', { 'Content-Type': 'application/json', 'Content-Length': 8 });
    assert.equal(odd.status, 400);
  } finally {
    child.kill('SIGTERM');
  }
});
