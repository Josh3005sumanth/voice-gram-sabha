'use strict';
/* Ward roll, verification gate, verified-only votes, Sahayak script, status pipeline. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL', 'SMS_WEBHOOK_URL']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');

function boot() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-roll-')));
  seed(store);
  return { store, svc: createService(store) };
}

test('a phone and ward on the roll is verified, and a full Aadhaar is refused', async () => {
  const { store, svc } = boot();
  assert.throws(() => svc.addResident({ name: 'Bad', phone: '9002223344', ward: 2, aadhaar: '123456789012' }), (e) => e.code === 'BAD_AADHAAR');
  svc.addResident({ name: 'Sita', phone: '9002223344', ward: 2, houseNo: '2-4', voterId: 'TS2', aadhaarLast4: '6789' });
  const row = store.data.residents.find((r) => r.voterId === 'TS2');
  assert.equal(row.aadhaarLast4, '6789');
  assert.equal(JSON.stringify(row).includes('123456789012'), false);
  const opened = svc.ensureVillager({ phone: '9002223344', lang: 'te', ward: 2 });
  assert.equal(opened.villager.verification, 'verified');
  assert.equal(opened.villager.name, 'Sita');
  const stranger = svc.ensureVillager({ phone: '9002223355', lang: 'te', ward: 2 });
  const v = svc.villagerByToken(stranger.token);
  assert.equal(v.verification, 'none');
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  await assert.rejects(() => svc.createDraft(v, { transcript: 'చేతి పంపు', lang: 'te' }), (e) => e.code === 'NOT_VERIFIED');
  assert.throws(() => svc.vote(v, { groupId: store.data.groups[0].id, value: 'yes' }), (e) => e.code === 'NOT_VERIFIED' || e.code === 'WRONG_WARD');
});

test('an unmatched villager stays pending until the secretary approves, then can file', async () => {
  const { svc } = boot();
  const opened = svc.ensureVillager({ phone: '9003334455', lang: 'hi', ward: 1 });
  const v = svc.villagerByToken(opened.token);
  const claim = svc.submitClaim(v, { name: 'Ramesh', ward: 1, houseNo: '1-8', voterId: 'TS1', aadhaarLast4: '1111' });
  assert.equal(claim.villager.verification, 'pending');
  const users = svc.listUsers({ status: 'pending', role: 'sarpanch' });
  const row = users.users.find((u) => u.name === 'Ramesh');
  assert.ok(row);
  assert.match(row.phone, /^90xxxxx455$/);
  const full = svc.listUsers({ status: 'pending', role: 'secretary' }).users.find((u) => u.name === 'Ramesh');
  assert.equal(full.phone, '9003334455');
  svc.decideUser(v.id, { decision: 'approve', reason: 'Lives in ward 1' }, 'secretary:Anil Kumar');
  assert.equal(svc.villagerByToken(opened.token).verification, 'verified');
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  const draft = await svc.createDraft(v, { transcript: 'వీధి దీపాలు వెలగడం లేదు', lang: 'te', idempotencyKey: 'roll-1' });
  assert.equal(draft.object, 'streetlight');
  const audit = svc.listUsers({ role: 'secretary' }).audit.some((a) => a.action === 'verify.approve');
  assert.equal(audit, true);
});

test('only a verified resident of that ward votes, and an unverified vote does not change the score', () => {
  const { store, svc } = boot();
  const hand = svc.ranked({ status: 'open' }).find((g) => g.object === 'handpump' && g.ward === 3);
  const before = hand.why.score;
  const ghost = svc.ensureVillager({ phone: '9004445566', lang: 'te', ward: 3 });
  const g = svc.villagerByToken(ghost.token);
  store.insert('votes', { id: 'vt-ghost', groupId: hand.id, villagerId: g.id, value: 'yes', channel: 'app', method: 'tap', ts: new Date().toISOString() });
  const after = svc.ranked({ status: 'open' }).find((x) => x.id === hand.id);
  assert.equal(after.why.score, before);
  assert.equal(after.why.Y, hand.why.Y);
  svc.addResident({ name: 'Other ward', phone: '9004445577', ward: 1, houseNo: '1-1' });
  const other = svc.villagerByToken(svc.ensureVillager({ phone: '9004445577', lang: 'te', ward: 1 }).token);
  assert.throws(() => svc.vote(other, { groupId: hand.id, value: 'yes' }), (e) => e.code === 'WRONG_WARD');
});

test('Sahayak fills the slots without a key and offers to join an open need', async () => {
  const { svc } = boot();
  svc.addResident({ name: 'Padma neighbour', phone: '9005556677', ward: 3, houseNo: '3-11' });
  const v = svc.villagerByToken(svc.ensureVillager({ phone: '9005556677', lang: 'en', ward: 3 }).token);
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'tap' });
  let turn = await svc.sahayakTurn(v, { transcript: 'The handpump is broken', lang: 'en', step: 'problem' });
  assert.equal(turn.engine, 'script');
  assert.equal(turn.step, 'where');
  turn = await svc.sahayakTurn(v, { transcript: 'near the temple', lang: 'en', step: turn.step, slots: turn.slots });
  turn = await svc.sahayakTurn(v, { transcript: 'two months', lang: 'en', step: turn.step, slots: turn.slots });
  turn = await svc.sahayakTurn(v, { transcript: 'ten houses', lang: 'en', step: turn.step, slots: turn.slots });
  assert.equal(turn.step, 'confirm');
  assert.equal(turn.slots.object, 'handpump');
  assert.ok(turn.duplicate);
  assert.match(turn.say, /Handpump/);
  const joined = await svc.sahayakTurn(v, { action: 'join', groupId: turn.duplicate.groupId, lang: 'en' });
  assert.equal(joined.joined, true);
  assert.equal(joined.vote.value, 'yes');
});

test('forty named sample residents span every ward without moving the handpump score', () => {
  const { store, svc } = boot();
  const named = store.data.villagers.filter((v) => v.sampleNamed);
  assert.equal(named.length, 40);
  for (const ward of [1, 2, 3, 4]) assert.equal(named.filter((v) => v.ward === ward).length, 10);
  assert.equal(named.filter((v) => v.verification === 'verified').length, 32);
  assert.equal(named.filter((v) => v.verification === 'pending').length, 6);
  const rejected = named.filter((v) => v.verification === 'rejected');
  assert.equal(rejected.length, 2);
  assert.ok(rejected.every((v) => v.verifyReason && v.verifyReason.length > 8));
  const onRoll = store.data.residents.filter((r) => named.some((v) => v.phoneHash === r.phoneHash));
  assert.equal(onRoll.length, 32);
  assert.ok(onRoll.every((r) => /^\d{4}$/.test(r.aadhaarLast4)));
  assert.equal(JSON.stringify(onRoll).includes('123456789012'), false);
  const lakshmi = svc.ensureVillager({ phone: '9876500012', lang: 'te', ward: 3 });
  assert.equal(lakshmi.villager.name, 'Lakshmi');
  assert.equal(lakshmi.villager.verification, 'verified');
  const ranked = svc.ranked({ status: 'open' });
  assert.equal(ranked[0].why.score, 68.4);
  assert.equal(ranked[0].why.D, 23);
  assert.ok(named.some((v) => store.data.requests.some((r) => r.villagerId === v.id && r.status === 'confirmed')));
  assert.ok(named.some((v) => store.data.votes.some((x) => x.villagerId === v.id)));
  const tap = ranked.find((g) => g.object === 'water' && g.ward === 1);
  assert.ok(tap);
  assert.ok(tap.why.score < 68.4);
});

test('marking a need done stores a photo and queues a spoken update', async () => {
  const { store, svc } = boot();
  const hand = store.data.groups.find((g) => g.object === 'handpump' && g.ward === 3);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  svc.decide(hand.id, { decision: 'approve' }, 'Sarpanch Padma');
  svc.advanceNeed(hand.id, { stage: 'in_progress' }, 'sarpanch:Padma');
  const out = svc.advanceNeed(hand.id, { stage: 'done', photo: png, note: 'Pump repaired' }, 'sarpanch:Padma');
  assert.equal(out.group.status, 'done');
  assert.equal(out.group.pipeline.current, 'done');
  assert.ok(out.proof.url.endsWith('.png'));
  const delivery = store.data.deliveries.some((d) => d.updateId === out.update.id);
  assert.equal(delivery, true);
  const again = svc.ranked({ status: 'open' }).find((g) => g.id === hand.id);
  assert.equal(again, undefined);
});
