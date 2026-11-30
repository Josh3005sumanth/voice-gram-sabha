#!/usr/bin/env node
'use strict';
/* Approved need detail: the step bar and Start work, at 1440 and 390. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4195);

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-need-'));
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
    const id = await page.evaluate(async () => {
      const agenda = await fetch('/api/admin/agenda', { credentials: 'include' }).then((r) => r.json());
      const item = agenda.items.find((g) => /Streetlights/.test(g.title.en));
      await fetch('/api/admin/agenda/' + item.id + '/decision', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approve' }) });
      return item.id;
    });
    await page.goto(`http://127.0.0.1:${PORT}/admin#/group/${id}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid=next-step]');
    const label = await page.locator('[data-testid=next-step]').innerText();
    if (!/Start work/.test(label)) throw new Error('expected Start work, got ' + label);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/need-detail-1440.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.querySelector('[data-testid=workflow]').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/need-detail-390.png') });
    console.log('shots ok', id);
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
