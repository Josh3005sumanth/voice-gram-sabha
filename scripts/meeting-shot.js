#!/usr/bin/env node
'use strict';
/* Sarpanch approves the first Gram Sabha agenda item. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4194);

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-meet-'));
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

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const server = await start();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await page.fill('[data-testid=staff-user]', 'padma');
    await page.fill('[data-testid=staff-pass]', 'padma-demo');
    await page.click('[data-testid=signin]');
    await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    await page.click('[data-act=nav][data-v=meeting]');
    await page.waitForSelector('[data-testid=decide-approve]');
    const title = await page.locator('h1').innerText();
    console.log('item', title.replace(/\s+/g, ' '));
    await page.click('[data-testid=decide-approve]');
    await page.waitForSelector('#toast');
    const toast = await page.locator('#toast').innerText();
    console.log('toast', toast);
    if (/FORBIDDEN|secretary/i.test(toast)) throw new Error('approve failed: ' + toast);
    await page.waitForSelector('[data-testid=next-step]');
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('.mm, .mm__body, .stage').forEach((el) => { el.scrollTop = 0; });
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/meeting-approve-1440.png') });
    await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/meeting-steps-1440.png') });
    console.log('shot meeting-approve-1440');
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
