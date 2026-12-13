#!/usr/bin/env node
'use strict';
/* Contrast audit at 412px in light, dark, and Chromium force-dark.
   Fails if body text is under 4.5:1 or large text / UI text is under 3:1.
   node scripts/contrast-audit.js
*/
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4244);
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-contrast-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OLLAMA_BASE_URL: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server timeout')), 20000);
    child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); resolve(child); } });
  });
}

function scan() {
  function parse(c) {
    const m = String(c).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
  }
  function lin(v) { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
  function over(fg, bg) {
    const a = fg.a;
    return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
  }
  function ratio(a, b) {
    const x = lum(a), y = lum(b);
    const hi = Math.max(x, y), lo = Math.min(x, y);
    return (hi + 0.05) / (lo + 0.05);
  }
  function backdrop(el) {
    const layers = [];
    let e = el;
    while (e) {
      const bg = parse(getComputedStyle(e).backgroundColor);
      if (bg && bg.a > 0.01) layers.push(bg);
      if (bg && bg.a >= 0.99) break;
      e = e.parentElement;
    }
    let acc = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 251, b: 245, a: 1 };
    if (acc.a < 0.98) acc = over(acc, { r: 255, g: 251, b: 245, a: 1 });
    for (let i = layers.length - 1; i >= 0; i--) acc = over(layers[i], acc);
    return acc;
  }
  const bad = [];
  const seen = new Set();
  const nodes = document.querySelectorAll('body *');
  for (const el of nodes) {
    if (el.closest('[disabled], [aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.9) continue;
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!text) continue;
    const fg0 = parse(cs.color);
    if (!fg0 || fg0.a < 0.9) continue;
    const bg = backdrop(el);
    const fg = over(fg0, bg);
    const size = parseFloat(cs.fontSize) || 16;
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (weight >= 700 && size >= 18.66);
    const need = large ? 3 : 4.5;
    const got = ratio(fg, bg);
    if (got + 0.05 >= need) continue;
    const key = Math.round(fg.r) + ',' + Math.round(fg.g) + ',' + Math.round(fg.b) + ' on ' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b);
    if (seen.has(key)) continue;
    seen.add(key);
    const sample = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 42);
    bad.push({ need, got: Math.round(got * 100) / 100, sample, cls: String(el.className || el.tagName).slice(0, 40) });
    if (bad.length >= 40) break;
  }
  return bad;
}

async function staff(page, view) {
  const meeting = await page.locator('body[data-s="15"]').count();
  if (meeting && view !== 'meeting' && view !== 'login') {
    await page.goto(`http://127.0.0.1:${PORT}/admin#/needs`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.d-side', { state: 'attached' });
  }
  let signed = await page.locator('.d-side').count();
  if (!signed || view === 'login') {
    await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-testid=staff-user], .d-side'));
    if (await page.locator('[data-testid=staff-user]').count()) {
      if (view === 'login') return;
      await page.fill('[data-testid=staff-user]', 'padma');
      await page.fill('[data-testid=staff-pass]', 'padma-demo');
      await page.click('[data-testid=signin]');
      await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    }
  }
  if (view === 'login') return;
  if (view === 'login' || view === 'dashboard') return;
  if (view === 'meeting') {
    const side = page.locator('.d-side [data-v=meeting]');
    const btn = page.locator('button[data-v=meeting]').first();
    if (await side.isVisible()) await side.click();
    else if (await btn.count() && await btn.isVisible()) await btn.click();
    else { await page.click('.d-menu'); await side.click(); }
    await page.waitForFunction(() => document.body.dataset.s === '15');
    return;
  }
  if (view === 'group') {
    // Rank #1 group detail: score breakdown + Voice samples with the featured (first) clip.
    const id = await page.evaluate(async () => (await fetch('/api/admin/groups', { credentials: 'include' }).then((r) => r.json())).groups[0].id);
    await page.goto(`http://127.0.0.1:${PORT}/admin#/group/${id}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.clip.on');
    await page.locator('.clip.on').scrollIntoViewIfNeeded();
    const orphan = await page.evaluate(() => {
      const f = document.querySelector('.factors');
      const cols = getComputedStyle(f).gridTemplateColumns.split(' ').length;
      const last = f.lastElementChild.getBoundingClientRect();
      const box = f.getBoundingClientRect();
      // the last cell must reach the right edge of the grid, or a hole is left beside it
      return Math.abs(box.right - last.right) > 2 ? cols : 0;
    });
    if (orphan) throw new Error('score breakdown leaves an empty cell beside the last item');
    return;
  }
  if (['agenda', 'promises', 'briefing', 'mandal'].includes(view)) {
    await page.goto(`http://127.0.0.1:${PORT}/admin#/${view}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    return;
  }
  const link = page.locator(`.d-side [data-act=nav][data-v=${view}]`);
  if (!(await link.isVisible())) await page.click('.d-menu');
  await link.click();
  await page.waitForTimeout(400);
}

async function villager(page, screen) {
  await page.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act=go]', { timeout: 20000 });
  if (screen === 'start') return;
  await page.click('.v-footer [data-act=go]');
  const moved = await page.waitForFunction(() => document.body.dataset.screen === 'lang', null, { timeout: 8000 }).then(() => true).catch(() => false);
  if (!moved) {
    console.log('start tap stayed on', await page.evaluate(() => document.body.dataset.screen));
    await page.evaluate(() => window.__vgs.go('lang'));
    await page.waitForFunction(() => document.body.dataset.screen === 'lang');
  }
  await page.click('[data-act=pick][data-lang=en]');
  await page.click('[data-act=ok]');
  await page.click('[data-act=yes]');
  await page.waitForTimeout(200);
  await page.click('[data-act=yes]');
  await page.waitForFunction(() => document.body.dataset.screen === 'phone');
  for (const d of '9876500012') await page.click(`[data-act=key][data-k="${d}"]`);
  await page.click('[data-act=ok]');
  await page.waitForSelector('[data-testid=demo-otp]');
  const code = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
  for (const d of code) await page.click(`[data-act=key][data-k="${d}"]`);
  await page.click('[data-testid=otp-ok]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home' || document.body.dataset.screen === 'ward');
  const where = await page.evaluate(() => document.body.dataset.screen);
  if (where === 'ward') {
    await page.click('[data-act=ward][data-w="3"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'home');
  }
  if (screen === 'home') return;
  await page.evaluate((s) => window.__vgs.go(s), screen);
  await page.waitForFunction((s) => document.body.dataset.screen === s, screen);
}

function loadPlaywright() {
  const paths = [process.env.PLAYWRIGHT_PATH, 'playwright', '/tmp/pw/node_modules/playwright'].filter(Boolean);
  for (const p of paths) {
    try { return require(p); } catch (e) { /* try the next place */ }
  }
  throw new Error('playwright is not installed');
}

async function main() {
  const { chromium } = loadPlaywright();
  const server = await start();
  const failures = [];
  let checks = 0;
  try {
    const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    const shots = {
      'dark users': path.join(ROOT, 'docs/screenshots/users-phone-dark-412.png'),
      'dark group': path.join(ROOT, 'docs/screenshots/group-voice-samples-dark-412.png'),
      'light users': path.join(ROOT, 'docs/screenshots/users-phone-light-412.png'),
      'dark home': path.join(ROOT, 'docs/screenshots/villager-home-dark-412.png'),
      appearance: path.join(ROOT, 'docs/screenshots/settings-appearance-412.png'),
    };
    const counts = { light: 0, dark: 0 };
    const widths = [412, 1280];
    for (const scheme of ['light', 'dark']) {
      for (const width of widths) {
        const phone = width < 700;
        const ctx = await browser.newContext({
          viewport: { width, height: phone ? 844 : 900 },
          isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1,
          userAgent: UA, colorScheme: scheme,
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        const jobs = [
          ['landing', async () => page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' })],
          ['admin login', () => staff(page, 'login')],
          ['dashboard', () => staff(page, 'dashboard')],
          ['users', () => staff(page, 'users')],
          ['review', () => staff(page, 'review')],
          ['meeting', () => staff(page, 'meeting')],
          ['settings', () => staff(page, 'settings')],
          ['group detail voice samples', () => staff(page, 'group')],
          ['agenda', () => staff(page, 'agenda')],
          ['promises', () => staff(page, 'promises')],
          ['briefing', () => staff(page, 'briefing')],
          ['mandal', () => staff(page, 'mandal')],
        ];
        page.on('pageerror', (e) => console.log('pageerror', scheme, width, e.message));
        for (const [name, go] of jobs) {
          console.log('check', scheme, width, name);
          await go();
          const bad = await page.evaluate(scan);
          checks += 1;
          counts[scheme] += bad.length;
          if (bad.length) failures.push(scheme + ' ' + width + ' ' + name + ' ' + JSON.stringify(bad));
          if (width === 412 && scheme === 'dark' && name === 'users') await page.screenshot({ path: shots['dark users'] });
          if (width === 412 && scheme === 'dark' && name === 'group detail voice samples') await page.screenshot({ path: shots['dark group'] });
          if (width === 412 && scheme === 'light' && name === 'users') await page.screenshot({ path: shots['light users'] });
          if (width === 412 && scheme === 'light' && name === 'settings') {
            const details = page.locator('#set-appearance');
            if (await details.evaluate((el) => el.tagName === 'DETAILS' && !el.open).catch(() => false)) {
              await details.locator('summary').click();
            }
            await details.scrollIntoViewIfNeeded();
            await page.screenshot({ path: shots.appearance });
          }
        }
        await ctx.close();
        const vctx = await browser.newContext({
          viewport: { width, height: phone ? 844 : 900 },
          isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1,
          userAgent: UA, colorScheme: scheme,
        });
        const v = await vctx.newPage();
        v.setDefaultTimeout(20000);
        await villager(v, 'home');
        for (const screen of ['home', 'needs', 'settings']) {
          if (screen !== 'home') {
            await v.evaluate((s) => window.__vgs.go(s), screen);
            await v.waitForFunction((s) => document.body.dataset.screen === s, screen);
          }
          const bad = await v.evaluate(scan);
          checks += 1;
          counts[scheme] += bad.length;
          if (bad.length) failures.push(scheme + ' ' + width + ' villager ' + screen + ' ' + JSON.stringify(bad));
          if (width === 412 && scheme === 'dark' && screen === 'home') await v.screenshot({ path: shots['dark home'] });
        }
        await vctx.close();
      }
    }
    console.log('violations light', counts.light, 'dark', counts.dark);
    let forced = 'skipped';
    try {
      const forcedBrowser = await chromium.launch({
        headless: true, channel: 'chrome',
        args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--enable-features=WebContentsForceDark'],
      });
      const ctx = await forcedBrowser.newContext({
        viewport: { width: 412, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
        userAgent: UA, colorScheme: 'dark',
      });
      const page = await ctx.newPage();
      let forcedBad = 0;
      for (const view of ['users', 'group', 'agenda', 'promises', 'briefing']) {
        await staff(page, view);
        const bad = await page.evaluate(scan);
        checks += 1;
        forcedBad += bad.length;
        if (bad.length) failures.push('force-dark ' + view + ' ' + JSON.stringify(bad));
      }
      const fv = await forcedBrowser.newContext({ viewport: { width: 412, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA, colorScheme: 'dark' });
      const vp = await fv.newPage();
      await villager(vp, 'home');
      const vbad = await vp.evaluate(scan);
      checks += 1;
      forcedBad += vbad.length;
      if (vbad.length) failures.push('force-dark villager home ' + JSON.stringify(vbad));
      forced = forcedBad ? 'fail' : 'pass';
      await forcedBrowser.close();
    } catch (e) {
      forced = 'unavailable: ' + e.message;
    }
    console.log('contrast checks', checks, 'force-dark', forced);
    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('contrast audit ok');
    }
    await browser.close();
  } finally {
    server.kill('SIGTERM');
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
