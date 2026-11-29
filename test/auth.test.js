'use strict';
/* Passwords, OTP, and a store that still has the ticket after a restart. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');
const auth = require('../src/auth');

test('demo staff passwords are scrypt hashes, not the password itself', () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-auth-')));
  seed(store);
  const padma = store.data.staff.find((s) => s.username === 'padma');
  const anil = store.data.staff.find((s) => s.username === 'anil');
  assert.equal(padma.role, 'sarpanch');
  assert.equal(anil.role, 'secretary');
  assert.ok(padma.passwordHash.startsWith('scrypt$'));
  assert.equal(padma.passwordHash.includes('padma-demo'), false);
  assert.equal(auth.verifyPassword('padma-demo', padma.passwordHash), true);
  assert.equal(auth.verifyPassword('anil-demo', padma.passwordHash), false);
  assert.equal(auth.verifyPassword('anil-demo', anil.passwordHash), true);
});

test('a ticket survives a new store on the same directory, and OTP is one-time', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-auth-'));
  const store = new Store(dir);
  seed(store);
  const { digits, code } = auth.requestOtp(store, '9001112233');
  assert.equal(auth.checkOtp(store, digits, '000000'), null);
  assert.equal(auth.checkOtp(store, digits, code), digits);
  assert.equal(auth.checkOtp(store, digits, code), null);
  auth.requestOtp(store, digits);
  const again = store.data.otps.filter((o) => o.phone === digits && o.exp > Date.now()).pop();
  const svc = createService(store);
  svc.addResident({ name: 'Ward Four', phone: digits, ward: 4, houseNo: '4-1', aadhaarLast4: '2468' });
  const opened = svc.ensureVillager({ phone: digits, lang: 'te', ward: 4 });
  const v = svc.villagerByToken(opened.token);
  svc.recordConsent(v, { purpose: 'intake', granted: true, method: 'otp' });
  const draft = await svc.createDraft(v, { transcript: 'వార్డు 4 లో చేతి పంపు పాడైంది', lang: 'te', idempotencyKey: 'auth-1' });
  const sent = await svc.confirm(v, draft.id, {});
  assert.equal(sent.ward, 4);
  assert.equal(sent.object, 'handpump');
  assert.equal(store.get('requests', sent.id).review.reason, 'new_ticket');
  store.flush();

  const restarted = new Store(dir);
  const svc2 = createService(restarted);
  const back = svc2.villagerByToken(opened.token);
  assert.ok(back);
  assert.equal(svc2.myRequests(back).length, 1);
  assert.equal(svc2.myRequests(back)[0].number, sent.number);
  assert.ok(again);
});

test('an expired code is reported separately from a wrong code', () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-otp-')));
  seed(store);
  const { digits, code } = auth.requestOtp(store, '9001110099');
  const row = store.data.otps.find((o) => o.phone === digits);
  row.exp = Date.now() - 1000;
  assert.throws(() => auth.checkOtp(store, digits, code), (e) => e.code === 'OTP_EXPIRED' && /expired/.test(e.message));
  assert.equal(auth.checkOtp(store, digits, '000000'), null);
});
