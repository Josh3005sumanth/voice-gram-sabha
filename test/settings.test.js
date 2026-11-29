'use strict';
/* Panchayat settings and personal prefs. Defaults must keep the handpump at 68.4. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

for (const k of ['SARVAM_API_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_URL', 'SMS_WEBHOOK_URL']) delete process.env[k];

const { Store } = require('../src/store');
const { seed } = require('../src/seed');
const { createService } = require('../src/service');
const settings = require('../src/settings');
const auth = require('../src/auth');

function fresh() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-set-')));
  seed(store);
  return { store, svc: createService(store) };
}

test('defaults keep the handpump score at 68.4 and clamp out-of-range settings', () => {
  const { svc } = fresh();
  const open = svc.ranked({ status: 'open' });
  assert.equal(open[0].why.score, 68.4);
  assert.equal(open[0].why.U, 2);
  const next = settings.save(null, {
    voice: { speed: 9, defaultLang: 'no' },
    ranking: { recencyDays: 0, recencyBoost: 8, minVotesForAgenda: 500, urgency: { high: 99, low: 0 } },
    security: { sessionHours: 0 },
    appearance: { theme: 'neon', textSize: 'xl' },
  }, 'sarpanch');
  assert.equal(next.voice.speed, 1.4);
  assert.equal(next.voice.defaultLang, 'te');
  assert.equal(next.ranking.recencyDays, 1);
  assert.equal(next.ranking.recencyBoost, 2);
  assert.equal(next.ranking.minVotesForAgenda, 100);
  assert.equal(next.ranking.urgency.high, 3);
  assert.equal(next.ranking.urgency.low, 0.5);
  assert.equal(next.security.sessionHours, 1);
  assert.equal(next.appearance.theme, 'system');
  assert.equal(next.appearance.textSize, 'md');
});

test('ranking weights take effect, and a secretary cannot change them', () => {
  const { svc } = fresh();
  const before = svc.ranked({ status: 'open' });
  const pump = before[0];
  const tap = before.find((g) => g.title.en === 'Street tap leaking');
  assert.equal(pump.why.score, 68.4);
  assert.ok(tap);
  const tapBefore = tap.why.score;
  svc.updateSettings({ settings: { ranking: { urgency: { medium: 2.5 } }, voice: { speed: 1.2 } } }, 'secretary', 'secretary:Anil');
  let view = svc.viewSettings();
  assert.equal(view.settings.ranking.urgency.medium, 1.5);
  assert.equal(view.settings.voice.speed, 1.2);
  assert.equal(svc.ranked({ status: 'open' })[0].why.score, 68.4);
  svc.updateSettings({ settings: { ranking: { urgency: { medium: 2.5 } } } }, 'sarpanch', 'sarpanch:Padma');
  const tapAfter = svc.ranked({ status: 'all' }).find((g) => g.id === tap.id);
  assert.ok(tapAfter.why.score > tapBefore);
  assert.equal(tapAfter.why.U, 2.5);
  const pumpStill = svc.ranked({ status: 'open' }).find((g) => g.id === pump.id);
  assert.equal(pumpStill.why.score, 68.4);
  assert.equal(pumpStill.why.U, 2);
  svc.updateSettings({ settings: { ranking: { recencyBoost: 1 } } }, 'sarpanch', 'sarpanch:Padma');
  const slowed = svc.ranked({ status: 'open' }).find((g) => g.id === pump.id);
  assert.equal(slowed.why.R, 1);
  assert.ok(slowed.why.score < 68.4);
  assert.ok(svc.viewSettings().staff.some((s) => s.username === 'padma' && s.role === 'sarpanch'));
  assert.equal(view.smsConfigured, false);
  assert.equal(view.voiceProvider, 'Recorded clips');
});

test('auto-verify off leaves a new roll match unverified and keeps Lakshmi verified', () => {
  const { store, svc } = fresh();
  const lakshmi = store.data.villagers.find((v) => v.name === 'Lakshmi');
  assert.equal(lakshmi.verification, 'verified');
  svc.updateSettings({ settings: { verification: { autoVerify: false, reasons: ['Not on this roll'] } }, gp: { nameEn: 'Kondapur Gram Panchayat' } }, 'sarpanch', 'sarpanch:Padma');
  svc.addResident({ name: 'New Resident', phone: '9800002999', ward: 2, houseNo: '2-99' });
  const opened = svc.ensureVillager({ phone: '9800002999', lang: 'te', ward: 2 });
  assert.equal(opened.villager.verification, 'none');
  svc.setProfile(lakshmi, { ward: 3 });
  assert.equal(lakshmi.verification, 'verified');
  assert.equal(svc.viewSettings().gp.nameEn, 'Kondapur Gram Panchayat');
  assert.deepEqual(svc.viewSettings().settings.verification.reasons, ['Not on this roll']);
  assert.ok(store.data.audit.some((a) => a.action === 'settings.save'));
});

test('password change, staff add, personal prefs, and spoken updates can be switched off', () => {
  const { store, svc } = fresh();
  svc.changeStaffPassword('padma', 'padma-demo', 'padma-new1');
  assert.equal(auth.verifyPassword('padma-new1', store.data.staff.find((s) => s.username === 'padma').passwordHash), true);
  assert.throws(() => svc.changeStaffPassword('padma', 'wrong-pass', 'padma-new2'), (e) => e.code === 'BAD_LOGIN' && /current password/.test(e.message));
  assert.throws(() => svc.changeStaffPassword('padma', 'padma-new1', 'short'), (e) => e.code === 'WEAK_PASSWORD');
  const added = svc.addStaffAccount({ username: 'sita', name: 'Sita Rao', role: 'secretary', password: 'sita-demo' }, 'secretary:Anil');
  assert.equal(added.role, 'secretary');
  assert.throws(() => svc.addStaffAccount({ username: 'sita', name: 'Sita', role: 'secretary', password: 'sita-demo' }, 'secretary:Anil'), (e) => e.code === 'TAKEN');
  const opened = svc.ensureVillager({ phone: '9876500012', lang: 'te', ward: 3 });
  const v = svc.villagerByToken(opened.token);
  const prefs = svc.setPrefs(v, { textSize: 'lg', speed: 9, lang: 'hi', notifySpoken: false, replayIntro: false });
  assert.equal(prefs.villager.lang, 'hi');
  assert.equal(prefs.villager.prefs.textSize, 'lg');
  assert.equal(prefs.villager.prefs.speed, 1.4);
  assert.equal(prefs.villager.prefs.notifySpoken, false);
  assert.equal(prefs.villager.prefs.replayIntro, false);
  assert.equal(prefs.villager.verification, 'verified');
  const pump = svc.ranked({ status: 'open' })[0];
  svc.updateSettings({ settings: { notifications: { spoken: false, on: ['approved'] } } }, 'sarpanch', 'sarpanch:Padma');
  const before = store.data.deliveries.length;
  const published = svc.publishUpdate(pump.id, { template: 'ST-03', note: 'Approved in the sabha' }, 'Sarpanch Padma');
  const row = store.get('updates', published.id);
  assert.equal(row.audience, 0);
  assert.equal(store.data.deliveries.length, before);
  svc.updateSettings({ settings: { voice: { defaultLang: 'en', enabled: ['en'] } } }, 'sarpanch', 'sarpanch:Padma');
  const newbie = svc.ensureVillager({ phone: '9800002888', ward: 1 });
  assert.equal(newbie.villager.lang, 'en');
});

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-set-http-'));
  const port = 21000 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', SMS_WEBHOOK_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start\n' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d; if (buf.includes('on http')) { clearTimeout(t); resolve({ child, port }); } });
    child.stderr.on('data', (d) => { buf += d; });
    child.on('exit', (code) => { if (code) reject(new Error('exit ' + code + '\n' + buf)); });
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
  const raw = res.headers['set-cookie'];
  return (Array.isArray(raw) ? raw : [raw]).map((c) => c.split(';')[0]).join('; ');
}

test('the settings API refuses a secretary ranking change and accepts the rest', async () => {
  const srv = await start();
  try {
    const meta = await call(srv.port, 'GET', '/api/meta');
    assert.equal(meta.status, 200);
    assert.equal(meta.json.settings.voice.defaultLang, 'te');
    assert.equal(meta.json.providers.sms, false);
    assert.equal(meta.json.providers.tts, 'Recorded clips');
    const sec = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'anil', password: 'anil-demo' } });
    const sar = await call(srv.port, 'POST', '/api/admin/login', { body: { username: 'padma', password: 'padma-demo' } });
    const denied = await call(srv.port, 'POST', '/api/admin/settings', {
      headers: { Cookie: cookie(sec) },
      body: { settings: { ranking: { recencyBoost: 1 }, voice: { speed: 1.1 } } },
    });
    assert.equal(denied.status, 403);
    assert.match(denied.json.error.message, /sarpanch/);
    const saved = await call(srv.port, 'POST', '/api/admin/settings', {
      headers: { Cookie: cookie(sec) },
      body: { settings: { voice: { speed: 1.1 }, appearance: { theme: 'dark', textSize: 'lg' } } },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.settings.voice.speed, 1.1);
    assert.equal(saved.json.settings.ranking.recencyBoost, 1.2);
    assert.equal(saved.json.settings.appearance.theme, 'dark');
    const ranked = await call(srv.port, 'GET', '/api/admin/groups?status=open', { headers: { Cookie: cookie(sar) } });
    assert.equal(ranked.json.groups[0].why.score, 68.4);
  } finally {
    srv.child.kill('SIGTERM');
  }
});
