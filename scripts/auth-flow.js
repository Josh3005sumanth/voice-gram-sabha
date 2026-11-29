#!/usr/bin/env node
'use strict';
/* Villager OTP sign-up, a live ticket on the sarpanch desk, a status change, then re-login. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const PORT = Number(process.env.E2E_PORT || 4188);

function tone(file) {
  const rate = 16000;
  const n = rate * 6;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 14000), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-authflow-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server timeout')), 20000);
    child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); resolve(child); } });
  });
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
  console.log('shot', name);
}

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const wav = path.join(os.tmpdir(), 'vgs-auth-mic.wav');
  tone(wav);
  const server = await start();
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const staffCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const staff = await staffCtx.newPage();
    await staff.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await staff.waitForSelector('[data-testid=staff-user]');
    await shot(staff, 'auth-staff-login');
    await staff.fill('[data-testid=staff-user]', 'padma');
    await staff.fill('[data-testid=staff-pass]', 'padma-demo');
    await staff.click('[data-testid=signin]');
    await staff.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    await staff.evaluate(async () => {
      await fetch('/api/admin/residents', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Asha', phone: '9001234567', ward: 4, houseNo: '4-2' }) });
    });
    const before = await staff.locator('body').innerText();
    if (before.includes('Handpump repair')) throw new Error('seed already has a Handpump repair group');

    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
    const phone = await phoneCtx.newPage();
    const base = `http://127.0.0.1:${PORT}/app`;
    await phone.goto(base, { waitUntil: 'domcontentloaded' });
    await phone.click('[data-act=go]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'lang');
    await phone.click('[data-act=pick][data-lang=te]');
    await phone.click('[data-act=ok]');
    await phone.click('[data-act=yes]');
    await phone.waitForTimeout(200);
    await phone.click('[data-act=yes]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'phone');
    for (const d of '9001234567') await phone.click(`[data-act=key][data-k="${d}"]`);
    await phone.click('[data-act=ok]');
    await phone.waitForSelector('[data-testid=demo-otp]');
    await shot(phone, 'auth-otp');
    const code = await phone.getAttribute('[data-testid=demo-otp]', 'data-code');
    for (const d of code) await phone.click(`[data-act=key][data-k="${d}"]`);
    await phone.click('[data-testid=otp-ok]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'ward', { timeout: 10000 });
    await phone.click('[data-act=pick][data-w="4"]');
    await phone.click('[data-act=ok]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'home', { timeout: 15000 });
    await shot(phone, 'auth-villager-home');

    await phone.click('[data-act=mic]');
    await phone.waitForFunction(() => document.body.classList.contains('is-recording'), null, { timeout: 12000 });
    await phone.waitForTimeout(1600);
    await phone.click('[data-act=stop]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'confirm', { timeout: 20000 });
    if (await phone.$('[data-act=pic][data-o=handpump]')) await phone.click('[data-act=pic][data-o=handpump]');
    await phone.waitForTimeout(300);
    await phone.click('[data-act=yes]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'sent', { timeout: 15000 });
    const number = (await phone.textContent('[data-testid=req-number]')).trim();
    console.log('ticket', number);
    await shot(phone, 'ticket-flow-sent');

    await staff.waitForFunction(() => /Handpump repair/.test(document.body.innerText), null, { timeout: 15000 });
    await staff.evaluate(() => {
      const el = [...document.querySelectorAll('[data-act=open]')].find((b) => /Handpump repair/.test(b.innerText));
      if (el) el.scrollIntoView({ block: 'center' });
    });
    await staff.waitForTimeout(200);
    await shot(staff, 'ticket-flow-live');
    await staff.evaluate(() => { history.pushState(null, '', '#/review'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await staff.waitForFunction((n) => document.body.innerText.includes('#' + n) && /Ward 4/.test(document.body.innerText), number, { timeout: 10000 });
    await shot(staff, 'ticket-flow-review');

    const gid = await staff.evaluate((n) => {
      const row = [...document.querySelectorAll('.qi')].find((el) => el.innerText.includes('#' + n));
      return row ? null : null;
    }, number);
    await staff.evaluate(() => { history.pushState(null, '', '#/needs'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await staff.waitForFunction(() => /Handpump repair/.test(document.body.innerText));
    const id = await staff.evaluate(() => {
      const el = [...document.querySelectorAll('[data-act=open]')].find((b) => /Handpump repair/.test(b.innerText));
      return el && el.getAttribute('data-id');
    });
    if (!id) throw new Error('new group not on the dashboard');
    const add = await staff.$(`[data-act=add][data-id="${id}"]`);
    if (add) await add.click();
    await staff.click('[data-act=nav][data-v=meeting]');
    await staff.waitForFunction(() => document.body.dataset.s === '15');
    const item = await staff.$(`[data-act=meet][data-id="${id}"]`);
    if (item) await item.click();
    await staff.click('[data-testid=decide-approve]');
    await staff.waitForSelector('#toast', { timeout: 10000 });
    await shot(staff, 'ticket-flow-status');
    void gid;

    await phone.evaluate(() => window.__vgs.go('data'));
    await phone.waitForSelector('[data-act=out]');
    await shot(phone, 'auth-logout');
    await phone.click('[data-act=out]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'phone');
    for (const d of '9001234567') await phone.click(`[data-act=key][data-k="${d}"]`);
    await phone.click('[data-act=ok]');
    await phone.waitForSelector('[data-testid=demo-otp]');
    const code2 = await phone.getAttribute('[data-testid=demo-otp]', 'data-code');
    for (const d of code2) await phone.click(`[data-act=key][data-k="${d}"]`);
    await phone.click('[data-testid=otp-ok]');
    await phone.waitForFunction(() => ['home', 'ward', 'my', 'req'].includes(document.body.dataset.screen), { timeout: 10000 });
    if (await phone.evaluate(() => document.body.dataset.screen) === 'ward') {
      await phone.click('[data-act=pick][data-w="4"]');
      await phone.click('[data-act=ok]');
    }
    await phone.waitForFunction(() => ['home', 'my', 'req'].includes(document.body.dataset.screen), { timeout: 10000 });
    await phone.evaluate(() => window.__vgs.go('my'));
    await phone.waitForFunction(() => /ఆమోదం|Approved|మీ నంబర్|Request/.test(document.body.innerText), { timeout: 10000 });
    await shot(phone, 'ticket-flow-relogin');
    const text = await phone.locator('body').innerText();
    if (!text.includes(number) && !/ఆమోదం|Approved/.test(text)) throw new Error('re-login did not show the ticket or the update: ' + text.slice(0, 240));
    console.log('auth flow ok', number);
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
