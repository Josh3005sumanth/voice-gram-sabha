#!/usr/bin/env node
'use strict';
/* v2.23 voice-first Villager App flow review: Location -> Language -> Voter/Address card -> Voice details ->
   Listen-or-Create hub -> Previous problems -> Ticket + Ask neighbours to vote -> My Updates.
   Android 360x800 + iPhone 390x844, light + dark, with the layout audit from v222-mobile-shots.js.
   OUT=/workspace/design-review-v222-flow node scripts/v223-flow-shots.js */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4273);
const OUT = process.env.OUT || path.join(ROOT, 'docs/screenshots/v223');
const B = 'http://127.0.0.1:' + PORT;
const DEVICES = [
  { id: 'android-360', viewport: { width: 360, height: 800 }, ua: 'Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', gps: true },
  { id: 'iphone-390', viewport: { width: 390, height: 844 }, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', gps: true },
];
const LANG = process.env.FLOW_LANG || 'en';
fs.mkdirSync(OUT, { recursive: true });
function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-v223-'));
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
const waitScreen = (page, s) => page.waitForFunction((x) => document.body.dataset.screen === x, s, { timeout: 20000 });
const { audit } = require('./v222-mobile-shots-audit');
const calm = async (page) => { await page.waitForTimeout(700); await page.evaluate(() => { const c = document.getElementById('vcap'); if (c) c.style.display = 'none'; window.scrollTo(0, 0); window.__vgs.audio.stop && window.__vgs.audio.stop(); }); await page.waitForTimeout(150); };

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
  let n = 0;
  const shot = async (page, dev, scheme, name, label, full) => {
    await calm(page);
    await check(page, dev.id + '-' + scheme + ' ' + label);
    n++;
    await page.screenshot({ path: path.join(OUT, dev.id + '-' + name + '-' + scheme + '.png'), fullPage: Boolean(full) });
  };
  try {
    const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    for (const dev of DEVICES) for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: dev.viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: dev.ua, colorScheme: scheme,
        permissions: dev.gps ? ['geolocation'] : [], geolocation: { latitude: 18.0496, longitude: 78.9512 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(B + '/app', { waitUntil: 'domcontentloaded' });
      // Step 1: location
      await waitScreen(page, 'location');
      await shot(page, dev, scheme, '01-location', 'location-ask');
      await page.click('[data-testid=loc-allow]');
      await page.waitForSelector('[data-testid=loc-status][data-state=ok], [data-testid=loc-status][data-state=pick]', { timeout: 10000 });
      if (await page.$('[data-testid=loc-ward]')) await page.click('[data-testid=loc-ward]');
      await page.evaluate(() => window.__vgs.audio.stop());
      if (await page.evaluate(() => document.body.dataset.screen) === 'location') {
        await page.evaluate(() => window.__vgs.talk('listen'));
        await shot(page, dev, scheme, '02-location-captured', 'location-captured');
        await page.click('[data-testid=loc-continue]');
      }
      // Step 2: language (voice asks, tiles mirror)
      await waitScreen(page, 'lang');
      await page.evaluate(() => window.__vgs.talk('listen'));
      await shot(page, dev, scheme, '03-language', 'language');
      await page.click('[data-testid=lang-' + LANG + ']');
      // Step 3: voter / address proof card
      await waitScreen(page, 'voter');
      await page.waitForTimeout(900);
      await shot(page, dev, scheme, '04-proof-card', 'proof-card');
      await page.click('[data-testid=voter-demo]');
      // Step 4: voice details
      await waitScreen(page, 'details');
      await page.evaluate(() => window.__vgs.talk('listen'));
      await shot(page, dev, scheme, '05-voice-details', 'voice-details');
      await page.click('[data-testid=details-confirm]');
      // Step 5: hub
      await waitScreen(page, 'home');
      await page.waitForFunction(() => /\d/.test((document.querySelector('[data-testid=hub-listen] small') || {}).textContent || '') && !/ 0 /.test(' ' + document.querySelector('[data-testid=hub-listen] small').textContent + ' '), null, { timeout: 10000 }).catch(() => {});
      await page.evaluate(() => window.__vgs.talk('listen'));
      await shot(page, dev, scheme, '06-hub-listen-or-create', 'hub');
      await page.click('[data-testid=hub-listen]');
      await waitScreen(page, 'needs');
      await page.waitForSelector('.need--on, .v-card.need:not(.skel)', { timeout: 10000 });
      await shot(page, dev, scheme, '07-previous-problems', 'previous-problems');
      // Step 6: ticket submitted + ask neighbours to vote (ticket created over the API, then the screen opens)
      const d = await page.evaluate(async () => {
        const j = (r) => r.json();
        const draft = await fetch('/api/requests', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript: 'The handpump near the school is broken for two weeks', lang: document.documentElement.lang || 'en', durationS: 5, idempotencyKey: 'shot-' + Date.now() }) }).then(j);
        return fetch('/api/requests/' + draft.id + '/confirm', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ separate: true }) }).then(j);
      });
      await page.evaluate((x) => window.__vgs.showSent(x), d);
      await waitScreen(page, 'sent');
      await shot(page, dev, scheme, '08-ticket-ask-neighbors-vote', 'ticket-sent');
      await shot(page, dev, scheme, '08b-ticket-full', 'ticket-sent-full', true);
      await page.click('[data-testid=see-mine]');
      await waitScreen(page, 'my');
      await page.waitForSelector('[data-testid=hear-update]', { timeout: 10000 });
      await shot(page, dev, scheme, '09-my-updates-voice', 'my-updates');
      lines.push((errors.length ? 'FAIL ' : 'PASS ') + dev.id + '-' + scheme + ' no page errors ' + JSON.stringify(errors));
      if (errors.length) fails++;
      await ctx.close();
    }
    await browser.close();
  } finally { server.kill('SIGTERM'); }
  console.log(lines.join('\n'));
  console.log((fails ? fails + ' FAILED' : 'ALL PASS') + ' · ' + n + ' screenshots in ' + OUT);
  if (fails) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exit(1); });
