'use strict';
/* Ranking, classifier, seed and the no-key pipeline. Run: npm test */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OPENAI_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL']) delete process.env[k];

const { classify } = require('../src/classify');
const { breakdown, explain } = require('../src/ranking');
const { understand } = require('../src/pipeline');
const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');
const catalog = require('../shared/catalog');

const tmp = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-')));
const round1 = (n) => Math.round(n * 10) / 10;

test('classifies Telugu, Hindi and English needs, and a ward said aloud', () => {
  const te = classify('మా ఇంటి దగ్గర చేతి పంపు రెండు నెలల నుంచి పని చేస్తలేదు', { lang: 'te', ward: 1 });
  assert.equal(te.object, 'handpump');
  assert.equal(te.topic, 'water');
  assert.equal(classify('हमारे वार्ड 4 का हैंडपंप दो महीने से खराब है', { lang: 'hi', ward: 1 }).ward, 4);
  assert.equal(classify('Big potholes on the road to school in ward 2', { lang: 'en', ward: 1 }).topic, 'roads');
  assert.equal(classify('మూడు నెలలుగా పింఛన్ రాలేదు', { lang: 'te', ward: 2 }).topic, 'pension');
  assert.equal(classify('नाली जाम है, गंदा पानी घरों में घुस रहा है', { lang: 'hi' }).object, 'drain');
});

test('a topic picture wins over a weak transcript', async () => {
  const u = await understand({ lang: 'te', ward: 3, browserTranscript: '', topicPicture: 'handpump' });
  assert.equal(u.object, 'handpump');
  assert.equal(u.confidence, 1);
  assert.equal(u.engines.stt, 'none');
  assert.equal(u.engines.classify, 'picture');
});

test('keyword engine understands a Telugu handpump with no keys', async () => {
  const u = await understand({ lang: 'te', ward: 3, browserTranscript: 'వార్డు 3 లో చేతి పంపు పని చేయడం లేదు' });
  assert.equal(u.object, 'handpump');
  assert.equal(u.ward, 3);
  assert.equal(u.engines.classify, 'keywords');
  assert.ok(u.confidence >= 0.5);
});

test('ranking formula: (D + 0.5 × net yes) × urgency × recency', () => {
  const now = Date.now();
  const requests = [
    { villagerId: 'a', urgency: 'high', createdAt: new Date(now - 2 * 86400000).toISOString() },
    { villagerId: 'a', urgency: 'low', createdAt: new Date(now - 10 * 86400000).toISOString() },
    { villagerId: 'b', urgency: 'high', createdAt: new Date(now - 86400000).toISOString() },
  ];
  const votes = [
    { villagerId: 'a', value: 'yes', ts: new Date(now - 1000).toISOString() },
    { villagerId: 'a', value: 'no', ts: new Date(now).toISOString() },
    { villagerId: 'c', value: 'yes', ts: new Date(now).toISOString() },
  ];
  const w = breakdown(requests, votes, now);
  assert.equal(w.D, 2);
  assert.equal(w.Y, 1);
  assert.equal(w.N, 1);
  assert.equal(w.net, 0);
  // One person, one urgency: the earliest request is kept, so A is low and B is high. Median is 1.5.
  assert.equal(w.U, 1.5);
  assert.equal(w.R, 1.2);
  assert.equal(w.score, round1((2 + 0.5 * 0) * 1.5 * 1.2));
  assert.match(explain(w), /2 people/);
});

test('safety override forces urgency weight 2', () => {
  const w = breakdown([{ villagerId: 'a', urgency: 'low', safety: true, createdAt: new Date(Date.now() - 30 * 86400000).toISOString() }], [], Date.now());
  assert.equal(w.U, 2);
  assert.equal(w.R, 1);
  assert.equal(w.score, 2);
});

test('seed is Kondapur, Lakshmi is request 12, handpump ranks first at 68.4', () => {
  const store = tmp();
  const out = seed(store);
  assert.equal(store.data.gp.name.en, 'Kondapur');
  assert.equal(store.data.gp.district, 'Siddipet');
  assert.equal(store.data.gp.wards.length, 4);
  assert.equal(store.data.gp.sample, true);
  assert.ok(out.requests >= 30);
  const lakshmi = store.data.requests.find((r) => r.number === 12);
  assert.ok(lakshmi, 'request 12');
  assert.equal(lakshmi.ward, 3);
  assert.equal(lakshmi.object, 'handpump');
  assert.equal(lakshmi.lang, 'te');
  const svc = createService(store);
  const ranked = svc.ranked({ status: 'open' });
  assert.equal(ranked[0].object, 'handpump');
  assert.equal(ranked[0].ward, 3);
  assert.equal(ranked[0].why.score, 68.4);
  assert.equal(ranked[0].why.D, 23);
  assert.ok(ranked.every((g, i) => i === 0 || ranked[i - 1].why.score >= g.why.score));
  const second = seed(store);
  const again = createService(store).ranked({ status: 'open' });
  assert.equal(second.requests, out.requests);
  assert.equal(again[0].why.score, 68.4);
});

test('one person counts once, a second vote replaces the first, and delete keeps the count', async () => {
  const store = tmp();
  seed(store);
  const svc = createService(store);
  svc.addResident({ name: 'Test Resident', phone: '9000000099', ward: 3, houseNo: '3-9', voterId: 'TS99' });
  const reg = svc.registerVillager({ phone: '9000000099', lang: 'te', ward: 3 });
  const v = svc.villagerByToken(reg.token);
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  const hand = svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump' && g.ward === 3);
  const before = hand.why.D;
  const a = await svc.createDraft(v, { transcript: 'చేతి పంపు పాడైంది', lang: 'te', idempotencyKey: 'k1' });
  const sent = await svc.confirm(v, a.id, {});
  assert.equal(sent.groupId, hand.id);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === hand.id).why.D, before + 1);
  const b = await svc.createDraft(v, { transcript: 'మళ్ళీ చేతి పంపు పాడైంది', lang: 'te', idempotencyKey: 'k2' });
  await svc.confirm(v, b.id, {});
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === hand.id).why.D, before + 1, 'same phone does not raise D');

  svc.addToAgenda(hand.id, 'test');
  const yes = svc.vote(v, { groupId: hand.id, value: 'yes' });
  const no = svc.vote(v, { groupId: hand.id, value: 'no' });
  assert.equal(no.value, 'no');
  assert.equal(store.data.votes.filter((x) => x.groupId === hand.id && x.villagerId === v.id).length, 1);

  const peopleBefore = svc.ranked({ status: 'open' }).find((g) => g.id === hand.id).why.D;
  svc.deleteMe(v);
  assert.equal(v.phoneEnc, null);
  assert.equal(svc.villagerByToken(reg.token), null);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === hand.id).why.D, peopleBefore);
  assert.equal(yes.value, 'yes');
});

test('agenda, decision and spoken update reach the villager in their language', async () => {
  const store = tmp();
  seed(store);
  const svc = createService(store);
  svc.addResident({ name: 'Hindi Resident', phone: '9000000088', ward: 3, houseNo: '3-8' });
  const reg = svc.registerVillager({ phone: '9000000088', lang: 'hi', ward: 3 });
  const v = svc.villagerByToken(reg.token);
  svc.recordConsent(v, { purpose: 'intake', granted: true });
  const draft = await svc.createDraft(v, { transcript: 'हैंडपंप खराब है', lang: 'hi', idempotencyKey: 'k' });
  const sent = await svc.confirm(v, draft.id, {});
  const decided = svc.decide(sent.groupId, { decision: 'approve', note: 'Approved, work starts Monday', workDate: '2026-11-30' }, 'Sarpanch Padma');
  assert.equal(decided.group.status, 'approved');
  assert.match(decided.update.text.hi, /मंज़ूरी/);
  assert.ok(decided.update.clips.hi.includes('ST-03'));
  const mine = svc.myRequests(v).find((r) => r.id === sent.id);
  assert.equal(mine.updates[0].template, 'ST-03');
  assert.equal(mine.updates[0].new, true);
  const csv = svc.exportCsv();
  assert.match(csv, /^"request_no"/);
  assert.equal(csv.includes('9000000088'), false);
  assert.equal(csv.includes(v.phoneEnc || 'nope'), false);
});

test('yes and no are understood, and every prompt file in the manifest exists', () => {
  for (const w of ['haan', 'हाँ', 'అవును', 'yes', 'avunu']) assert.equal(catalog.matchAnswer(w), 'yes', w);
  for (const w of ['nahi', 'नहीं', 'లేదు', 'కాదు', 'no']) assert.equal(catalog.matchAnswer(w), 'no', w);
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'audio', 'manifest.json'), 'utf8'));
  for (const lang of ['te', 'hi', 'en']) {
    const ids = Object.keys(manifest.langs[lang]);
    assert.ok(ids.length >= 300, lang);
    for (const id of ids) {
      const file = path.join(__dirname, '..', 'public', 'audio', lang, id + '.mp3');
      assert.ok(fs.existsSync(file), file);
      assert.ok(fs.statSync(file).size > 200, id + ' ' + lang);
    }
  }
  for (const name of ['beep-start', 'beep-stop', 'chime', 'silence']) {
    assert.ok(fs.statSync(path.join(__dirname, '..', 'public', 'audio', name + '.mp3')).size > 100);
  }
});
