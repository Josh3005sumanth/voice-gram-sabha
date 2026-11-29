#!/usr/bin/env node
'use strict';
/* Screenshots: Users (390 and 1440), verification states, Sahayak conversation. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const PORT = Number(process.env.E2E_PORT || 4191);

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-shots-'));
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

async function otp(page, phone) {
  await page.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
  await page.click('[data-act=go]');
  await page.waitForFunction(() => document.body.dataset.screen === 'lang');
  await page.click('[data-act=pick][data-lang=en]');
  await page.click('[data-act=ok]');
  await page.click('[data-act=yes]');
  await page.waitForTimeout(200);
  await page.click('[data-act=yes]');
  await page.waitForFunction(() => document.body.dataset.screen === 'phone');
  for (const d of phone) await page.click(`[data-act=key][data-k="${d}"]`);
  await page.click('[data-act=ok]');
  await page.waitForSelector('[data-testid=demo-otp]');
  const code = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
  for (const d of code) await page.click(`[data-act=key][data-k="${d}"]`);
  await page.click('[data-testid=otp-ok]');
}

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const server = await start();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const staff = await desk.newPage();
    await staff.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await staff.fill('[data-testid=staff-user]', 'anil');
    await staff.fill('[data-testid=staff-pass]', 'anil-demo');
    await staff.click('[data-testid=signin]');
    await staff.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    await staff.evaluate(async () => {
      await fetch('/api/admin/residents', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Sita', phone: '9007770011', ward: 3, houseNo: '3-11', voterId: 'TS311', aadhaarLast4: '4321' }) });
    });

    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const v = await phone.newPage();
    await otp(v, '9007770011');
    await v.waitForFunction(() => document.body.dataset.screen === 'ward');
    await v.click('[data-act=pick][data-w="3"]');
    await v.click('[data-act=ok]');
    await v.waitForFunction(() => document.body.dataset.screen === 'home');
    await v.waitForSelector('[data-testid=verify-state][data-state=verified]');
    await shot(v, 'verify-verified-390');

    await v.click('[data-testid=sahayak]');
    await v.waitForSelector('[data-testid=sahayak-caption]');
    await shot(v, 'sahayak-390');
    for (const line of ['The handpump is broken', 'near the temple', 'two months', 'ten houses']) {
      await v.fill('[data-testid=sahayak-say]', line);
      await v.click('[data-testid=sahayak-send]');
      await v.waitForTimeout(400);
    }
    await v.waitForSelector('[data-testid=sahayak-join]', { timeout: 10000 });
    await shot(v, 'sahayak-join-390');
    await v.setViewportSize({ width: 1440, height: 900 });
    await shot(v, 'sahayak-1440');

    const strangerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const stranger = await strangerCtx.newPage();
    await otp(stranger, '9007770022');
    await stranger.waitForFunction(() => document.body.dataset.screen === 'ward');
    await stranger.click('[data-act=pick][data-w="2"]');
    await stranger.click('[data-act=ok]');
    await stranger.waitForFunction(() => document.body.dataset.screen === 'home');
    await stranger.click('[data-testid=verify-state]');
    await stranger.waitForSelector('[data-testid=verify-card]');
    await shot(stranger, 'verify-none-390');
    await stranger.fill('[data-testid=verify-name]', 'Ravi');
    await stranger.fill('[data-testid=verify-house]', '2-18');
    await stranger.fill('[data-testid=verify-voter]', 'TS218');
    await stranger.fill('[data-testid=verify-aadhaar]', '9088');
    await stranger.click('[data-testid=verify-send]');
    await stranger.waitForFunction(() => document.querySelector('[data-testid=verify-card]')?.getAttribute('data-state') === 'pending');
    await shot(stranger, 'verify-pending-390');

    await staff.click('[data-act=nav][data-v=users]');
    await staff.waitForSelector('[data-testid=users-table]');
    await staff.waitForFunction(() => /Saritha/.test(document.body.innerText) && /pending/.test(document.body.innerText));
    await shot(staff, 'users-1440');
    await staff.click('[data-testid=open-add-resident]');
    await staff.waitForSelector('[data-testid=add-resident-panel]');
    await shot(staff, 'add-resident-1440');
    await staff.setViewportSize({ width: 390, height: 844 });
    await shot(staff, 'add-resident-390');
    await staff.click('.roll-actions [data-act=close-add]');
    await staff.waitForTimeout(200);
    await staff.evaluate(() => {
      const el = document.querySelector('[data-testid=users-table]');
      if (el) el.scrollIntoView({ block: 'start' });
    });
    await shot(staff, 'users-390');
    const wide = await stranger.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    console.log('villager 390 overflow', !wide);
    console.log('shots ok');
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
