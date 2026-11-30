'use strict';
/* Villager product rules that the phone app depends on. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');

function fresh() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-app-')));
  seed(store);
  return { store, svc: createService(store) };
}

test('a villager can edit the words before sending, and a joined vote shows without a second ticket', async () => {
  const { store, svc } = fresh();
  const before = svc.ranked({ status: 'open' })[0];
  assert.equal(before.why.score, 68.4);
  const opened = svc.ensureVillager({ phone: '9876500012', lang: 'en', ward: 3 });
  const v = svc.villagerByToken(opened.token);
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  const draft = await svc.createDraft(v, { transcript: 'the clinic has no doctor', lang: 'en', topicPicture: 'clinic', idempotencyKey: 'clinic-1' });
  const edited = svc.editDraft(v, draft.id, 'The clinic on the temple road has had no doctor for a month');
  assert.match(edited.transcript, /temple road/);
  const sent = await svc.confirm(v, draft.id, {});
  assert.ok(sent.number);
  const mine = svc.myRequests(v);
  assert.ok(mine.some((r) => r.number === sent.number && /temple road/.test(r.transcript)));
  const pump = svc.ranked({ status: 'open' }).find((g) => g.id === before.id);
  const votesBefore = pump.why.Y;
  svc.vote(v, { groupId: pump.id, value: 'yes' });
  const after = svc.myRequests(v);
  assert.ok(after.some((r) => r.number === sent.number));
  assert.equal(after.filter((r) => r.joined).length, 0);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === pump.id).why.Y, votesBefore + 1);
  assert.equal(svc.ranked({ status: 'open' }).find((g) => g.id === pump.id).why.D, before.why.D);
});

test('status updates reach the raiser, with the finished photo', async () => {
  const { svc } = fresh();
  const opened = svc.ensureVillager({ phone: '9800002771', lang: 'en', ward: 2 });
  const v = svc.villagerByToken(opened.token);
  svc.addResident({ name: 'Test Resident', phone: '9800002771', ward: 2, houseNo: '2-71' });
  svc.setProfile(v, { ward: 2 });
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  const draft = await svc.createDraft(v, { transcript: 'the clinic door is broken', lang: 'en', topicPicture: 'clinic', idempotencyKey: 'clinic-2' });
  const sent = await svc.confirm(v, draft.id, {});
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  svc.addToAgenda(sent.groupId, 'secretary:Anil');
  svc.decide(sent.groupId, { decision: 'approve' }, 'Sarpanch Padma');
  svc.advanceNeed(sent.groupId, { stage: 'in_progress', assignee: 'Raju', workDate: '2026-12-02' }, 'secretary:Anil');
  svc.advanceNeed(sent.groupId, { stage: 'done', note: 'Door replaced', photo: png }, 'secretary:Anil');
  const updates = svc.myUpdates(v);
  assert.ok(updates.some((u) => u.template === 'ST-03' && u.new));
  const done = updates.find((u) => u.template === 'ST-06');
  assert.ok(done && done.proof && done.proof.includes('proof'));
  const stranger = svc.ensureVillager({ phone: '9800002772', lang: 'en', ward: 1 });
  assert.equal(stranger.villager.verification, 'none');
  assert.throws(() => svc.vote(svc.villagerByToken(stranger.token), { groupId: sent.groupId, value: 'yes' }), (e) => e.code === 'NOT_VERIFIED');
});
