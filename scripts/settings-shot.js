#!/usr/bin/env node
'use strict';
/* Settings: console at 1440 and 390, villager app at 390. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4198);

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-setshot-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '', SMS_WEBHOOK_URL: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server timeout')), 20000);
    child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); resolve(child); } });
  });
}

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const server = await start();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const shots = path.join(ROOT, 'docs/screenshots');
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await page.fill('[data-testid=staff-user]', 'padma');
    await page.fill('[data-testid=staff-pass]', 'padma-demo');
    await page.click('[data-testid=signin]');
    await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    await page.click('button[aria-label="Settings"]');
    await page.waitForSelector('[data-testid=settings]');
    await page.fill('[name=district]', 'Sangareddy');
    await page.waitForFunction(() => document.querySelector('[data-testid=savebar]')?.dataset.dirty === 'true');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'settings-1440.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid=settings] details.set-card');
    await page.fill('[name=nameEn]', 'Kondapur');
    await page.waitForFunction(() => document.querySelector('[data-testid=savebar]')?.dataset.dirty === 'true');
    await page.evaluate(() => document.querySelector('h1').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'settings-390.png') });

    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await phone.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
    await phone.click('[data-act=go]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'lang');
    await phone.click('[data-act=pick][data-lang=en]');
    await phone.click('[data-act=ok]');
    await phone.click('[data-act=yes]');
    await phone.waitForTimeout(200);
    await phone.click('[data-act=yes]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'phone');
    for (const d of '9876500012') await phone.click(`[data-act=key][data-k="${d}"]`);
    await phone.click('[data-act=ok]');
    await phone.waitForSelector('[data-testid=demo-otp]');
    const code = await phone.getAttribute('[data-testid=demo-otp]', 'data-code');
    for (const d of code) await phone.click(`[data-act=key][data-k="${d}"]`);
    await phone.click('[data-testid=otp-ok]');
    await phone.waitForFunction(() => document.body.dataset.screen === 'home');
    await phone.click('button[aria-label="Settings"]');
    await phone.waitForSelector('[data-testid=app-settings]');
    await phone.waitForTimeout(250);
    await phone.screenshot({ path: path.join(shots, 'app-settings-390.png') });
    console.log('settings shots ok');
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
