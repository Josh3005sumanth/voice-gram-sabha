'use strict';
/* Farm water stays out of drinking water, and a dangerous road keeps both asks. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL', 'SMS_WEBHOOK_URL']) delete process.env[k];

const { classify, splitNeeds } = require('../src/classify');
const { scripted } = require('../src/sahayak');
const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');

const FARM = {
  te: 'వ్యవసాయానికి నీళ్లు లేవు, కాలువ ఎండిపోయింది',
  hi: 'खेती के लिए पानी नहीं, नहर सूख गई, फसल सूख रही है',
  en: 'There is no water for farming. The canal and borewell are dry and the crops are drying',
};
const ROAD = {
  te: 'కొండ మీద గుడి దాకా రోడ్డు జిగ్‌జాగ్‌గా ఉంది, ప్రమాదం. మేము మంచి రోడ్డు మరియు మలుపులకు గార్డు రేలింగ్ కావాలి',
  hi: 'पहाड़ी पर मंदिर तक की सड़क टेढ़ी और खतरनाक है। बेहतर सड़क और मोड़ों पर रेलिंग चाहिए',
  en: 'The road up to the temple on the hill is zigzag and dangerous. We need a better road and guardrails on the bends',
};
const BOTH = `${FARM.te}. ${ROAD.te}`;

function boot() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-farm-')));
  seed(store);
  return { store, svc: createService(store) };
}

function verified(svc, phone, ward, lang) {
  const opened = svc.ensureVillager({ phone, lang, ward });
  const v = svc.villagerByToken(opened.token);
  v.name = 'Ramu';
  v.claim = { name: 'Ramu', houseNo: `${ward}-44` };
  svc.decideUser(v.id, { decision: 'approve', reason: 'Farms the canal fields in this ward' }, 'staff:anil');
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  return v;
}

test('farm water is irrigation in Telugu, Hindi and English, not a handpump or a drain', () => {
  for (const [lang, text] of Object.entries(FARM)) {
    const c = classify(text, { lang, ward: 2 });
    assert.equal(c.object, 'irrigation', lang);
    assert.equal(c.topic, 'irrigation', lang);
    assert.equal(c.urgency, 'high', lang);
    assert.equal(c.safety, false, lang);
    assert.match(c.summary, /farming/i);
    assert.equal(splitNeeds(text, { ward: 2 }).length, 0, lang);
  }
  assert.equal(classify('మా ఇంటి దగ్గర చేతి పంపు పాడైంది', { lang: 'te' }).object, 'handpump');
  assert.equal(classify('नाली जाम है, गंदा पानी घरों में घुस रहा है', { lang: 'hi' }).object, 'drain');
  assert.equal(classify('No drinking water from the tap', { lang: 'en' }).object, 'water');
});

test('a zigzag temple road is Roads, Safety, high, and keeps the guardrails', () => {
  for (const [lang, text] of Object.entries(ROAD)) {
    const c = classify(text, { lang, ward: 2 });
    assert.equal(c.topic, 'roads', lang);
    assert.equal(c.object, 'road', lang);
    assert.equal(c.urgency, 'high', lang);
    assert.equal(c.safety, true, lang);
    assert.deepEqual((c.asks || []).map((a) => a.key).sort(), ['guardrail', 'repair']);
    assert.match(c.need[lang], /guardrail|రేలింగ్|रेलिंग/);
  }
  assert.equal(splitNeeds('Big potholes on the road to school in ward 2', { ward: 1 }).length, 0);
});

test('one utterance with farm water and a road splits into two needs', () => {
  const parts = splitNeeds(BOTH, { lang: 'te', ward: 2 });
  assert.deepEqual(parts.map((p) => p.object).sort(), ['irrigation', 'road']);
  const road = parts.find((p) => p.object === 'road');
  assert.equal(road.safety, true);
  assert.ok(road.asks.some((a) => a.key === 'guardrail'));
  assert.ok(road.asks.some((a) => a.key === 'repair'));
  const turn = scripted({ lang: 'te', ward: 2, transcript: BOTH, slots: {}, step: 'problem' });
  assert.equal(turn.step, 'split');
  assert.match(turn.say, /రెండు/);
  assert.match(turn.say, /వ్యవసాయానికి/);
  assert.match(turn.say, /రేలింగ్/);
});

test('Sahayak asks about fields, acres and the crop, and does not join the handpump', async () => {
  const { svc } = boot();
  const v = verified(svc, '9876500044', 3, 'te');
  let turn = await svc.sahayakTurn(v, { transcript: FARM.te, lang: 'te', step: 'problem' });
  assert.equal(turn.slots.object, 'irrigation');
  assert.equal(turn.step, 'where');
  assert.match(turn.say, /పొలాలు/);
  assert.doesNotMatch(turn.say, /ఇళ్లు/);
  turn = await svc.sahayakTurn(v, { transcript: 'కాలువ పక్కన పొలాలు', lang: 'te', step: turn.step, slots: turn.slots });
  assert.equal(turn.step, 'many');
  assert.match(turn.say, /ఎకరాలు/);
  turn = await svc.sahayakTurn(v, { transcript: 'ఇరవై ఎకరాలు, పది మంది రైతులు', lang: 'te', step: turn.step, slots: turn.slots });
  assert.equal(turn.step, 'since');
  turn = await svc.sahayakTurn(v, { transcript: 'పది రోజులు', lang: 'te', step: turn.step, slots: turn.slots });
  assert.equal(turn.step, 'crop');
  assert.match(turn.say, /పంట/);
  turn = await svc.sahayakTurn(v, { transcript: 'వరి', lang: 'te', step: turn.step, slots: turn.slots });
  assert.equal(turn.step, 'confirm');
  assert.equal(turn.duplicate, null);
  assert.match(turn.say, /వ్యవసాయానికి నీళ్లు లేవు/);
  assert.match(turn.say, /వరి/);
  const filed = await svc.sahayakTurn(v, { action: 'file', lang: 'te', slots: turn.slots });
  assert.equal(filed.ticket.object, 'irrigation');
  assert.equal(filed.ticket.topic, 'irrigation');
  const group = svc.ranked({ status: 'all' }).find((g) => g.id === filed.ticket.groupId);
  assert.equal(group.object, 'irrigation');
  assert.equal(group.department.en, 'Irrigation / Agriculture');
  assert.notEqual(group.object, 'handpump');
  const hand = svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump' && g.ward === 3);
  assert.equal(hand.why.score, 68.4);
  assert.equal(hand.why.D, 23);
});

test('two needs are filed apart, neighbours move the score, and the update is in Telugu', async () => {
  const { svc } = boot();
  const before = svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump').why.score;
  const v = verified(svc, '9876500044', 2, 'te');
  assert.equal(v.verifyReason, 'Farms the canal fields in this ward');
  const heard = await svc.sahayakTurn(v, { transcript: BOTH, lang: 'te', step: 'problem' });
  assert.equal(heard.step, 'split');
  const sent = await svc.sahayakTurn(v, { action: 'split', lang: 'te', slots: heard.slots });
  assert.equal(sent.tickets.length, 2);
  const objects = sent.tickets.map((t) => t.object).sort();
  assert.deepEqual(objects, ['irrigation', 'road']);
  const road = svc.ranked({ status: 'all' }).find((g) => g.object === 'road' && g.ward === 2 && /guardrail/i.test(g.title.en));
  const farm = svc.ranked({ status: 'all' }).find((g) => g.object === 'irrigation' && g.ward === 2);
  assert.ok(road && farm);
  assert.equal(road.why.urgency, 'high');
  assert.equal(road.why.safety, true);
  assert.equal(road.department.en, 'Roads');
  assert.equal(farm.department.en, 'Irrigation / Agriculture');
  const queue = svc.reviewQueue('needs');
  assert.ok(queue.items.some((r) => r.object === 'irrigation'));
  assert.ok(queue.items.some((r) => r.object === 'road' && /రేలింగ్|guardrail/i.test(r.transcript)));
  const score0 = farm.why.score;
  for (let i = 0; i < 4; i++) {
    const n = verified(svc, `987650010${i}`, 2, 'te');
    svc.vote(n, { groupId: farm.id, value: 'yes' });
    svc.vote(n, { groupId: road.id, value: 'yes' });
  }
  const farm2 = svc.ranked({ status: 'open' }).find((g) => g.id === farm.id);
  const road2 = svc.ranked({ status: 'open' }).find((g) => g.id === road.id);
  assert.ok(farm2.why.score > score0);
  assert.equal(farm2.why.Y, 4);
  assert.equal(road2.why.Y, 4);
  svc.addToAgenda(farm.id, 'staff:padma');
  svc.addToAgenda(road.id, 'staff:padma');
  const agenda = svc.agenda();
  const onFarm = agenda.items.find((g) => g.id === farm.id);
  const onRoad = agenda.items.find((g) => g.id === road.id);
  assert.equal(onFarm.department.en, 'Irrigation / Agriculture');
  assert.equal(onRoad.topic, 'roads');
  assert.equal(onRoad.why.safety, true);
  svc.decide(farm.id, { decision: 'approve', note: 'Gram Sabha approved the canal water' }, 'staff:padma');
  svc.advanceNeed(farm.id, { stage: 'in_progress', note: 'Irrigation team has started' }, 'staff:anil');
  svc.advanceNeed(farm.id, { stage: 'done', note: 'Water is back in the canal' }, 'staff:anil');
  const news = svc.myUpdates(v);
  const done = news.find((u) => u.statusKey === 'done' && u.groupId === farm.id);
  assert.ok(done, 'spoken update');
  assert.match(done.text, /సాగు నీరు/);
  assert.match(done.text, /పని పూర్తయింది/);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump').why.score, before);
});
