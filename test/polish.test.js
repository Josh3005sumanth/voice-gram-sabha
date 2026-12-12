'use strict';
/* Briefing, mandal rollup, and demo sample lines. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OPENAI_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL']) delete process.env[k];

const { answerBriefing } = require('../src/briefing');
const { buildMandal } = require('../src/mandal');
const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');

const tmp = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-pol-')));
const fresh = () => { const store = tmp(); seed(store); return { store, svc: createService(store) }; };

const snap = {
  village: 'Kondapur',
  wards: [{ n: 2, name: 'Water tank' }, { n: 3, name: 'Hanuman temple' }],
  issues: [
    { rank: 1, title: 'Handpump broken near temple', ward: 3, people: 23, score: 68.4, urgency: 'high' },
    { rank: 2, title: 'Streetlights out', ward: 1, people: 17, score: 40, urgency: 'medium' },
    { rank: 3, title: 'Drain overflow', ward: 4, people: 14, score: 30, urgency: 'high' },
    { rank: 4, title: 'Ration shop shut', ward: 2, people: 18, score: 20, urgency: 'medium' },
  ],
  promises: [
    { title: 'Borewell near the tank', ward: 2, state: 'overdue', due: '2026-11-30', lead: 'Water department', daysOverdue: 12 },
    { title: 'School gate', ward: 1, state: 'resolved', due: '2026-11-01', lead: 'Roads', daysOverdue: 0 },
  ],
};

test('a spoken briefing answers top issues, overdue promises, and one ward', () => {
  const top = answerBriefing('Read the top 3 village issues', snap);
  assert.equal(top.intent, 'top');
  assert.equal(top.items.length, 3);
  assert.match(top.spoken, /Handpump broken near temple/);
  assert.match(top.spoken, /68\.4/);
  const late = answerBriefing('What promises are overdue?', snap);
  assert.equal(late.intent, 'overdue');
  assert.equal(late.items.length, 1);
  assert.match(late.spoken, /Borewell/);
  const ward = answerBriefing('Summary for Ward 2', snap);
  assert.equal(ward.intent, 'ward');
  assert.equal(ward.ward, 2);
  assert.equal(ward.items[0].title, 'Ration shop shut');
  assert.match(ward.spoken, /Water tank/);
  assert.match(ward.spoken, /Borewell/);
  const te = answerBriefing('వార్డు 3 సమస్యలు', snap);
  assert.equal(te.ward, 3);
  const empty = answerBriefing('   ', snap);
  assert.equal(empty.intent, 'help');
  assert.match(empty.spoken, /top village issues/);
  const junk = answerBriefing(null, {});
  assert.equal(junk.intent, 'help');
});

test('the mandal view keeps Kondapur live and labels neighbours as samples', () => {
  const view = buildMandal({
    name: 'Kondapur', open: 14, resolved: 1, overdue: 1, voices: 186,
    topics: { water: 2, roads: 1, sanitation: 3, power: 2 },
  });
  assert.match(view.banner, /not government records/);
  assert.equal(view.villages[0].live, true);
  assert.equal(view.villages[0].sample, false);
  assert.equal(view.villages[0].name, 'Kondapur');
  assert.ok(view.villages.slice(1).every((v) => v.sample === true && v.live !== true));
  assert.equal(view.heat.length, 4);
  assert.ok(view.totals.voices > 186);
});

test('demo lines understand mixed speech, and support does not raise the handpump count', async () => {
  const { svc } = fresh();
  assert.equal(svc.ranked({ status: 'open' })[0].why.score, 68.4);
  const heard = await svc.demoPreview({ id: 'te' });
  assert.equal(heard.understanding.language.code, 'te');
  assert.equal(heard.understanding.category.object, 'handpump');
  assert.ok(heard.understanding.priority.formula);
  assert.ok(heard.similar.some((s) => s.object === 'handpump' && s.ward === 3));
  const mix = await svc.demoPreview({ id: 'hinglish' });
  assert.equal(mix.understanding.language.code, 'hinglish');
  const quiet = await svc.demoPreview({ transcript: '', lang: 'en', ward: 1 });
  assert.equal(quiet.understanding.language.code, 'none');
  const before = svc.ranked({ status: 'open' })[0].why.D;
  const joined = await svc.demoFile({ id: 'te', support: true });
  assert.equal(joined.supported, true);
  assert.equal(svc.ranked({ status: 'open' })[0].why.D, before);
  const brief = svc.briefing('Read top 3 village issues');
  assert.equal(brief.items[0].title, 'Handpump broken near temple');
  assert.equal(brief.fallback, 'browser-speech');
  const mandal = svc.mandalView();
  assert.equal(mandal.villages[0].live, true);
  assert.ok(mandal.villages[0].open >= 1);
  assert.ok(mandal.villages.some((v) => v.sample && v.name === 'Ghanpur'));
});
