#!/usr/bin/env node
'use strict';
/* Design review screenshots for v2.20: desktop 1280x800 and phone 390x844, light and dark.
   OUT=/workspace/design-review-v220 PREFIX=after- node scripts/design-review-shots.js */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4261);
const OUT = process.env.OUT || path.join(ROOT, 'docs/screenshots/v220');
const PREFIX = process.env.PREFIX || '';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
fs.mkdirSync(OUT, { recursive: true });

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
const B = 'http://127.0.0.1:' + PORT;
async function login(page) {
  await page.goto(B + '/admin', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-testid=staff-user], .d-side'));
  if (await page.locator('[data-testid=staff-user]').count()) {
    await page.fill('[data-testid=staff-user]', 'padma');
    await page.fill('[data-testid=staff-pass]', 'padma-demo');
    await page.click('[data-testid=signin]');
    await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
  }
}
async function villager(page) {
  await page.goto(B + '/app', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act=go]', { timeout: 20000 });
  await page.click('.v-footer [data-act=go]');
  await page.waitForFunction(() => document.body.dataset.screen === 'lang', null, { timeout: 8000 }).catch(() => page.evaluate(() => window.__vgs.go('lang')));
  await page.click('[data-act=pick][data-lang=te]');
  await page.click('[data-act=ok]');
  await page.click('[data-act=yes]');
  await page.waitForTimeout(200);
  await page.click('[data-act=yes]');
  await page.waitForFunction(() => document.body.dataset.screen === 'phone');
  for (const d of '9876500012') await page.click('[data-act=key][data-k="' + d + '"]');
  await page.click('[data-act=ok]');
  await page.waitForSelector('[data-testid=demo-otp]');
  const code = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
  for (const d of code) await page.click('[data-act=key][data-k="' + d + '"]');
  await page.click('[data-testid=otp-ok]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home' || document.body.dataset.screen === 'ward');
  if (await page.evaluate(() => document.body.dataset.screen) === 'ward') {
    await page.click('[data-act=ward][data-w="3"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'home');
  }
}
async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const server = await start();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const saved = [];
  const errors = [];
  async function shot(page, name, full) {
    if (ONLY && !ONLY.some((o) => name.includes(o))) return;
    await page.waitForTimeout(700);
    const p = path.join(OUT, PREFIX + name + '.png');
    await page.screenshot({ path: p, fullPage: !!full });
    saved.push(p);
  }
  try {
    for (const scheme of ['light', 'dark']) {
      for (const [w, h, tag] of [[1280, 800, 'desktop'], [390, 844, 'mobile']]) {
        const phone = w < 700;
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, colorScheme: scheme, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        page.on('pageerror', (e) => errors.push(scheme + ' ' + tag + ' ' + e.message));
        const sfx = '-' + tag + '-' + scheme;
        await villager(page);
        await shot(page, 'villager-home' + sfx);
        for (const s of ['needs', 'my']) {
          try { await page.evaluate((x) => window.__vgs.go(x), s); await shot(page, 'villager-' + s + sfx); } catch (e) { errors.push(s + ' ' + e.message); }
        }
        await login(page);
        await shot(page, 'console-needs' + sfx);
        const gid = await page.evaluate(async () => (await fetch('/api/admin/groups', { credentials: 'include' }).then((r) => r.json())).groups[0].id);
        await page.goto(B + '/admin#/group/' + gid, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.factors');
        await shot(page, 'console-group' + sfx);
        await page.evaluate((ph) => { const f = document.querySelector('.factors'); f.scrollIntoView({ block: 'start' }); window.scrollBy(0, ph ? -80 : -20); }, phone);
        await shot(page, 'console-group-voice-samples' + sfx);
        for (const v of ['agenda', 'promises', 'briefing', 'mandal']) {
          try {
            await page.goto(B + '/admin#/' + v, { waitUntil: 'domcontentloaded' });
            await page.waitForTimeout(500);
            await shot(page, 'console-' + v + sfx);
          } catch (e) { errors.push(v + ' ' + e.message); }
        }
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
    server.kill('SIGTERM');
  }
  console.log(saved.length + ' screenshots in ' + OUT);
  if (errors.length) console.log('errors:\n' + errors.join('\n'));
}
main().catch((e) => { console.error(e); process.exit(1); });
