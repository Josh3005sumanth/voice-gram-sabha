#!/usr/bin/env node
'use strict';
/* v2.21 phone screenshots + a smoke run of the voice-guided Voter ID sign-in.
   OUT=/workspace/design-review-v221 node scripts/v221-shots.js */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4271);
const OUT = process.env.OUT || path.join(ROOT, 'docs/screenshots/v221');
const B = 'http://127.0.0.1:' + PORT;
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
fs.mkdirSync(OUT, { recursive: true });

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-v221-'));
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
const screen = (page) => page.evaluate(() => document.body.dataset.screen);
const waitScreen = (page, s) => page.waitForFunction((x) => document.body.dataset.screen === x, s, { timeout: 15000 });

// Text contrast on what is visible now (WCAG: 4.5 body, 3 large/bold >= 18.66px).
function contrast() {
  function parse(c) { const m = String(c).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] } : null; }
  function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
  function bgOf(el) { while (el) { const cs = getComputedStyle(el); if (cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c && c.a > 0.9) return c; el = el.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; }
  const bad = [];
  let n = 0;
  document.querySelectorAll('#screen *').forEach((el) => {
    const own = [...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim());
    if (!own) return;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('.vc__sample, details:not([open]) > :not(summary), [aria-hidden=true]')) return;
    const fg = parse(cs.color), bg = bgOf(el);
    if (!fg || !bg) return;
    n++;
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.6 && +cs.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) bad.push({ text: el.textContent.trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100 });
  });
  return { n, bad };
}

async function toVoter(page, lang) {
  await page.goto(B + '/app', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act=go]', { timeout: 20000 });
  await page.click('.v-footer [data-act=go]');
  await waitScreen(page, 'lang');
  await page.click('[data-act=pick][data-lang=' + lang + ']');
  await page.click('[data-act=ok]');
  await page.click('[data-act=yes]');
  await page.waitForTimeout(200);
  await page.click('[data-act=yes]');
  await waitScreen(page, 'voter');
  await page.waitForTimeout(900);
}

const calm = async (page) => { await page.waitForTimeout(1200); await page.evaluate(() => { const c = document.getElementById('vcap'); if (c) c.style.display = 'none'; }); };
async function main() {
  const { chromium } = loadPlaywright();
  const server = await start();
  const results = { contrast: [], checks: [] };
  const ok = (name, cond) => { results.checks.push((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
  try {
    const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA, colorScheme: scheme });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await toVoter(page, 'te');
      const st = await page.getAttribute('[data-testid=voter-status]', 'data-state');
      ok(scheme + ': voter screen opens after consent (state ' + st + ')', true);
      ok(scheme + ': guide pill visible in top bar', await page.isVisible('[data-testid=guide-pill]'));
      const c1 = await page.evaluate(contrast);
      results.contrast.push(scheme + ' voter: ' + c1.n + ' text nodes, ' + c1.bad.length + ' below WCAG ' + JSON.stringify(c1.bad));
      await calm(page);
      await page.screenshot({ path: path.join(OUT, 'voter-card-mobile-' + scheme + '.png') });
      await page.click('[data-testid=voter-demo]');
      await page.waitForFunction(() => document.querySelector('[data-testid=voter-status]') && document.querySelector('[data-testid=voter-status]').getAttribute('data-state') === 'ok', null, { timeout: 8000 });
      if (scheme === 'light') await page.screenshot({ path: path.join(OUT, 'voter-card-verified-mobile-light.png') });
      await waitScreen(page, 'home');
      ok(scheme + ': sample card signs in and lands on Home', (await screen(page)) === 'home');
      ok(scheme + ': Home shows native language chips', await page.isVisible('[data-testid=lang-chips]'));
      await page.waitForTimeout(1200);
      const c2 = await page.evaluate(contrast);
      results.contrast.push(scheme + ' home: ' + c2.n + ' text nodes, ' + c2.bad.length + ' below WCAG ' + JSON.stringify(c2.bad));
      if (scheme === 'light') { await calm(page); await page.screenshot({ path: path.join(OUT, 'villager-home-v221-mobile-light.png') }); }
      await page.click('.tile[data-act=my]');
      await waitScreen(page, 'my');
      await page.waitForSelector('[data-testid=status-pill]', { timeout: 10000 });
      const c3 = await page.evaluate(contrast);
      results.contrast.push(scheme + ' my: ' + c3.n + ' text nodes, ' + c3.bad.length + ' below WCAG ' + JSON.stringify(c3.bad));
      ok(scheme + ': My requests shows status pills', (await page.$$('[data-testid=status-pill]')).length > 0);
      if (scheme === 'light') { await calm(page); await page.screenshot({ path: path.join(OUT, 'villager-my-v221-mobile-light.png') }); }
      if (scheme === 'light') {
        await page.evaluate(() => window.__vgs.go('home'));
        await page.click('[data-act=setlang][data-lang=en]');
        await page.waitForTimeout(500);
        ok('language chip switches to English', (await page.evaluate(() => window.__vgs.state().lang)) === 'en');
        await page.evaluate(() => window.__vgs.go('settings'));
        await waitScreen(page, 'settings');
        const c4 = await page.evaluate(contrast);
        results.contrast.push('light settings: ' + c4.n + ' text nodes, ' + c4.bad.length + ' below WCAG ' + JSON.stringify(c4.bad));
        await page.click('[data-act=signout]');
        await waitScreen(page, 'voter');
        ok('sign out returns to the Voter ID screen', true);
        await page.screenshot({ path: path.join(OUT, 'voter-card-mobile-light-en.png') });
        await page.click('[data-testid=voter-use-phone]');
        await waitScreen(page, 'phone');
        for (const d of '9876500012') await page.click('[data-act=key][data-k="' + d + '"]');
        await page.click('[data-act=ok]');
        await waitScreen(page, 'otp');
        const filled = await page.evaluate(() => window.__vgs.state().otp);
        ok('OTP fallback pre-fills the demo code', /^\d{6}$/.test(filled || ''));
        await page.click('[data-testid=otp-ok]');
        await waitScreen(page, 'home');
        ok('phone + OTP fallback still signs in', true);
        await page.click('[data-act=mic]').catch(() => {});
        await page.waitForTimeout(800);
        const sc = await screen(page);
        ok('mic opens listen or the mic help screen (' + sc + ')', ['listen', 'mic'].includes(sc));
        if (sc === 'listen') ok('Tap to stop is a real button', await page.isVisible('button.tapstop[data-act=stop]'));
      }
      ok(scheme + ': no page errors ' + JSON.stringify(errors), errors.length === 0);
      await ctx.close();
    }
    await browser.close();
  } finally {
    server.kill('SIGTERM');
  }
  console.log(results.checks.join('\n'));
  console.log(results.contrast.join('\n'));
  console.log('screenshots in', OUT);
}
main().catch((e) => { console.error(e); process.exit(1); });
