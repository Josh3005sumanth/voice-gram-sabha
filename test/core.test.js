'use strict';
/* Run with: npm test  (node's built-in test runner, no dependencies) */
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const fs = require('fs');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OPENAI_API_KEY', 'OLLAMA_BASE_URL']) delete process.env[k];

const { classifyLocal } = require('../src/classify');
const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { rankGroups } = require('../src/grouping');
const { processRequest } = require('../src/pipeline');
const { impactMetrics } = require('../src/metrics');
const I18N = require('../shared/i18n');

const tmpStore = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-')));

test('classifies Hindi handpump request with ward from speech', () => {
  const r = classifyLocal('हमारे वार्ड 4 का हैंडपंप दो महीने से खराब है', { lang: 'hi', ward: 1 });
  assert.equal(r.topic, 'water');
  assert.equal(r.object, 'handpump');
  assert.equal(r.ward, 4);
  assert.match(r.translation, /handpump/i);
});

test('classifies Telugu pension and English road requests', () => {
  assert.equal(classifyLocal('మూడు నెలలుగా పింఛన్ రాలేదు', { lang: 'te', ward: 2 }).topic, 'pension');
  const road = classifyLocal('Big potholes on the road to school in ward 2', { lang: 'en', ward: 1 });
  assert.equal(road.topic, 'roads');
  assert.equal(road.ward, 2);
});

test('drain complaint with "dirty water" is not misread as drinking water', () => {
  assert.equal(classifyLocal('नाली जाम है, गंदा पानी घरों में घुस रहा है', { lang: 'hi' }).object, 'drain');
});

test('ward is found from a hamlet name', () => {
  assert.equal(classifyLocal('Nehru Colony handpump broken', { lang: 'en', ward: 1 }).ward, 4);
});

test('seed creates 30 requests in 4 wards, grouped and ranked', () => {
  const store = tmpStore();
  const out = seed(store);
  assert.equal(out.requests, 30);
  assert.equal(new Set(store.data.requests.map((r) => r.ward)).size, 4);
  const ranked = rankGroups(store);
  assert.equal(ranked[0].object, 'handpump');
  assert.ok(ranked.every((g, i) => i === 0 || ranked[i - 1].score >= g.score));
});

test('new voice request joins the existing issue without any API key', async () => {
  const store = tmpStore();
  seed(store);
  const before = rankGroups(store).find((g) => g.object === 'handpump').count;
  const out = await processRequest(store, { phone: '9000000001', lang: 'te', ward: 4, transcript: 'వార్డు 4 లో బోరు పంపు పనిచేయడం లేదు' });
  assert.equal(out.request.engine, 'keywords');
  assert.equal(out.group.people, before + 1);
});

test('yes/no understood across languages', () => {
  for (const w of ['haan', 'हाँ', 'అవును', 'ஆம்', 'হ্যাঁ', 'yes']) assert.equal(I18N.parseYesNo(w), 'yes', w);
  for (const w of ['nahi', 'नहीं', 'లేదు', 'இல்லை', 'না', 'no']) assert.equal(I18N.parseYesNo(w), 'no', w);
});

test('every prompt exists in all six languages', () => {
  for (const { code } of I18N.LANGS) {
    for (const key of Object.keys(I18N.PROMPTS.en)) assert.ok(I18N.PROMPTS[code][key], `${code}.${key}`);
    for (const s of Object.values(I18N.STATUS)) assert.ok(s[code]);
  }
});

test('impact metrics computed from seed', () => {
  const store = tmpStore();
  seed(store);
  const m = impactMetrics(store);
  assert.equal(m.reach.voices, 30);
  assert.ok(m.inclusion.womenPct >= 50);
  assert.ok(m.inclusion.nonLiteratePct > 30);
});
