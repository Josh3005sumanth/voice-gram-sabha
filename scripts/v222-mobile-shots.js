#!/usr/bin/env node
'use strict';
/* v2.22 native mobile UI kit review: Android 360x800 + iPhone 390x844, light + dark.
   OUT=/workspace/design-review-v221-mobile node scripts/v222-mobile-shots.js */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4272);
const OUT = process.env.OUT || path.join(ROOT, 'docs/screenshots/v222');
const B = 'http://127.0.0.1:' + PORT;
const DEVICES = [
  { id: 'android-360', viewport: { width: 360, height: 800 }, ua: 'Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
  { id: 'iphone-390', viewport: { width: 390, height: 844 }, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' },
];
fs.mkdirSync(OUT, { recursive: true });
function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-v222-'));
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server timeout')), 20000);
    child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); resolve(child); } });
  });
}
function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright', '/tmp/pw/node_modules/playwright'].filter(Boolean)) { try { return require(p); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}
const waitScreen = (page, s) => page.waitForFunction((x) => document.body.dataset.screen === x, s, { timeout: 15000 });
// Layout audit: no horizontal overflow, every control >= 44px tall, no clipped text, no overlapping controls.
function audit() {
  const out = { overflow: document.documentElement.scrollWidth > window.innerWidth, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, small: [], clipped: [], overlap: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[hidden], details:not([open]) > :not(summary)'); };
  const ctrls = [...document.querySelectorAll('#screen button, #screen [role=button], #screen label.vc__tile, #screen a, #screen summary, #screen input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file])')].filter(vis);
  for (const el of ctrls) { const r = el.getBoundingClientRect(); if (r.height < 43.5) out.small.push((el.className || el.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + (el.textContent || '').trim().slice(0, 24)); }
  document.querySelectorAll('#screen *').forEach((el) => {
    if (!vis(el) || el.closest('.vc__sample')) return;
    const own = [...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim());
    if (!own) return;
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && cs.overflowX !== 'visible') out.clipped.push(el.className + ' "' + el.textContent.trim().slice(0, 24) + '"');
    const r = el.getBoundingClientRect();
    if (r.right > window.innerWidth + 1 || r.left < -1) out.clipped.push('offscreen ' + el.className + ' "' + el.textContent.trim().slice(0, 24) + '"');
  });
  const boxes = ctrls.filter((el) => !el.closest('.v-tabbar') || true).map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const fixed = (el) => { for (; el && el !== document.body; el = el.parentElement) { if (getComputedStyle(el).position === 'fixed') return true; } return false; };
    const fa = fixed(a.el), fb = fixed(b.el);
    if (fa !== fb) continue; // fixed bar floats over scrolled content by design
    const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ix > 2 && iy > 2) out.overlap.push((a.el.className || a.el.tagName) + ' x ' + (b.el.className || b.el.tagName));
  }
  return out;
}
async function toVoter(page) {
  await page.goto(B + '/app', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act=go]', { timeout: 20000 });
  await page.click('.v-footer [data-act=go]');
  await waitScreen(page, 'lang');
  await page.click('[data-act=pick][data-lang=te]');
  await page.click('[data-act=ok]');
  await page.click('[data-act=yes]');
  await page.waitForTimeout(200);
  await page.click('[data-act=yes]');
  await waitScreen(page, 'voter');
  await page.waitForTimeout(900);
}
const calm = async (page) => { await page.waitForTimeout(1100); await page.evaluate(() => { const c = document.getElementById('vcap'); if (c) c.style.display = 'none'; window.scrollTo(0, 0); }); };
async function main() {
  const { chromium } = loadPlaywright();
  const server = await start();
  const lines = [];
  let fails = 0;
  const check = async (page, label) => {
    const a = await page.evaluate(audit);
    const bad = a.overflow || a.small.length || a.clipped.length || a.overlap.length;
    if (bad) fails++;
    lines.push((bad ? 'FAIL ' : 'PASS ') + label + ': scrollWidth ' + a.scrollWidth + ' <= ' + a.innerWidth + (a.small.length ? ' small=' + JSON.stringify(a.small) : '') + (a.clipped.length ? ' clipped=' + JSON.stringify(a.clipped) : '') + (a.overlap.length ? ' overlap=' + JSON.stringify(a.overlap) : ''));
  };
  try {
    const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    for (const dev of DEVICES) for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: dev.viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: dev.ua, colorScheme: scheme });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      const tag = dev.id + '-' + scheme;
      await toVoter(page);
      await calm(page);
      await check(page, tag + ' voter-card');
      await page.screenshot({ path: path.join(OUT, dev.id + '-voter-card-' + scheme + '.png') });
      await page.click('[data-testid=voter-demo]');
      await waitScreen(page, 'home');
      await page.waitForTimeout(1200);
      await calm(page);
      await check(page, tag + ' home');
      await page.screenshot({ path: path.join(OUT, dev.id + '-home-' + scheme + '.png') });
      await page.click('.v-tab[data-tab=my]');
      await waitScreen(page, 'my');
      await page.waitForSelector('[data-testid=status-pill]', { timeout: 10000 });
      await calm(page);
      await check(page, tag + ' my-requests');
      await page.screenshot({ path: path.join(OUT, dev.id + '-my-requests-' + scheme + '.png') });
      await page.click('.v-tab[data-tab=needs]');
      await waitScreen(page, 'needs');
      await page.waitForTimeout(1500);
      await calm(page);
      await check(page, tag + ' needs');
      await page.screenshot({ path: path.join(OUT, dev.id + '-needs-' + scheme + '.png') });
      await page.evaluate(() => window.__vgs.go('settings'));
      await waitScreen(page, 'settings');
      await calm(page);
      await check(page, tag + ' settings');
      await page.screenshot({ path: path.join(OUT, dev.id + '-settings-' + scheme + '.png'), fullPage: true });
      lines.push((errors.length ? 'FAIL ' : 'PASS ') + tag + ' no page errors ' + JSON.stringify(errors));
      if (errors.length) fails++;
      await ctx.close();
    }
    await browser.close();
  } finally { server.kill('SIGTERM'); }
  console.log(lines.join('\n'));
  console.log((fails ? fails + ' FAILED' : 'ALL PASS') + ' · screenshots in ' + OUT);
  if (fails) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exit(1); });
