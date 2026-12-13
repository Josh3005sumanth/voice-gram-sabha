#!/usr/bin/env node
'use strict';
/* Phone journeys for /app. No API keys. Mobile Chrome, 390 and 360, slow 3G on first open.
 *   node scripts/villager-e2e.js
 *   LIVE=1 node scripts/villager-e2e.js   also opens the public v2 site for the first screen
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4212);
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const shots = [];

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-ve2e-'));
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

async function throttle(page, slow) {
  const client = await page.context().newCDPSession(page);
  await client.send('Network.emulateNetworkConditions', slow
    ? { offline: false, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024, latency: 400 }
    : { offline: false, downloadThroughput: -1, uploadThroughput: -1, latency: 0 });
}

async function shot(page, name) {
  const file = path.join(os.tmpdir(), `vgs-strip-${shots.length}-${name}.png`);
  await page.screenshot({ path: file });
  shots.push(file);
  console.log('shot', name);
}

async function noOverflow(page, label) {
  const wide = await page.evaluate(() => {
    const doc = document.documentElement;
    const limit = Math.min(window.innerWidth, doc.clientWidth, window.visualViewport ? window.visualViewport.width : window.innerWidth);
    return doc.scrollWidth <= limit + 1 && doc.scrollWidth <= window.innerWidth + 1;
  });
  if (!wide) throw new Error('horizontal scroll on ' + label);
}

/* Phone Chrome can report innerWidth as the zoomed-out layout width, so a
   412px screen whose content is 650px wide still has scrollWidth === innerWidth.
   Compare against the visual viewport as well. */
async function fitsWidth(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const inner = window.innerWidth;
    const client = doc.clientWidth;
    const visual = window.visualViewport ? Math.round(window.visualViewport.width) : client;
    const scroll = doc.scrollWidth;
    const limit = Math.min(inner, client, visual);
    const stuck = [];
    for (const el of document.querySelectorAll('img, h1, h2, .phone, .fl, .cta, .nav, .trust, .ctas, .band')) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      if (r.left < -1 || r.right > client + 1) stuck.push((el.className && String(el.className).slice(0, 24)) || el.tagName);
    }
    return { scroll, inner, client, visual, stuck: stuck.slice(0, 6), ok: scroll <= limit + 1 && scroll <= inner + 1 && !stuck.length };
  });
}

async function widthAudit(browser) {
  const widths = [360, 390, 412, 430];
  const open = ['/', '/app', '/admin', '/demo'];
  for (const w of widths) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA,
    });
    const page = await ctx.newPage();
    for (const pathName of open) {
      await page.goto(`http://127.0.0.1:${PORT}${pathName}`, { waitUntil: 'domcontentloaded' });
      const m = await fitsWidth(page);
      if (!m.ok) throw new Error(pathName + ' overflows at ' + w + ' ' + JSON.stringify(m));
    }
    await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await page.fill('[data-testid=staff-user]', 'padma');
    await page.fill('[data-testid=staff-pass]', 'padma-demo');
    await page.click('[data-testid=signin]');
    await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    const dash = await fitsWidth(page);
    if (!dash.ok) throw new Error('admin dashboard overflows at ' + w + ' ' + JSON.stringify(dash));
    await page.locator('button[data-v=meeting]').first().click();
    await page.waitForFunction(() => document.body.dataset.s === '15');
    const meet = await fitsWidth(page);
    if (!meet.ok) throw new Error('meeting mode overflows at ' + w + ' ' + JSON.stringify(meet));
    if (w === 412) {
      await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/landing-phone-412.png'), fullPage: true });
    }
    await ctx.close();
  }
  console.log('width audit ok');
}

async function unlock(page) {
  await page.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act=go]', { timeout: 25000 });
  await page.click('[data-act=go]');
  await page.waitForFunction(() => document.body.dataset.screen === 'lang');
}

async function consent(page) {
  await page.click('[data-act=yes]');
  await page.waitForTimeout(400);
  await page.click('[data-act=yes]');
  await page.waitForFunction(() => document.body.dataset.screen === 'phone');
}

async function dial(page, digits, act) {
  for (const d of String(digits)) await page.click(`[data-act=${act || 'key'}][data-k="${d}"]`);
}

async function signPhone(page, phone) {
  await page.waitForFunction(() => document.body.dataset.screen === 'phone');
  await dial(page, phone);
  await page.click('[data-act=ok]');
  await page.waitForSelector('[data-testid=demo-otp]');
}

async function enterOtp(page, code) {
  await dial(page, code);
  await page.click('[data-testid=otp-ok]');
}

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const server = await start();
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  });
  const base = { viewport: { width: 390, height: 844 }, userAgent: UA, isMobile: true, hasTouch: true };
  try {
    if (process.env.ONLY === 'farmer') {
      await farmerJourney(browser);
      console.log('farmer only ok');
      return;
    }
    const ctx = await browser.newContext(base);
    const page = await ctx.newPage();
    page.setDefaultTimeout(25000);
    await throttle(page, true);
    await page.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.waking, [data-act=go]');
    await page.waitForSelector('[data-act=go]');
    await shot(page, 'start');
    await noOverflow(page, 'start-390');
    await page.click('[data-act=go]');
    await page.waitForFunction(() => document.body.dataset.screen === 'lang');
    await shot(page, 'lang');
    const telugu = await page.locator('.lang__name').first().innerText();
    if (!/తెలుగు|Telugu/.test(telugu)) throw new Error('language tiles missing: ' + telugu);
    await page.click('[data-act=pick][data-lang=en]');
    await page.click('[data-act=ok]');
    await consent(page);
    await throttle(page, false);

    await page.setViewportSize({ width: 360, height: 740 });
    await noOverflow(page, 'phone-360');
    await page.setViewportSize({ width: 390, height: 844 });

    // Wrong code, then resend, then the new code.
    await signPhone(page, '9800002777');
    await shot(page, 'otp');
    const wait = await page.locator('[data-testid=otp-wait]').innerText();
    if (!/Resend in/.test(wait)) throw new Error('resend timer missing: ' + wait);
    await enterOtp(page, '000000');
    await page.waitForSelector('[data-testid=otp-err]');
    const wrong = await page.locator('[data-testid=otp-err]').innerText();
    if (!/Wrong code/.test(wrong)) throw new Error('wrong-code copy: ' + wrong);
    await page.evaluate(() => { const s = window.__vgs.state(); s.otpSentAt = Date.now() - 30000; });
    await page.evaluate(() => { const b = document.querySelector('[data-testid=otp-wait]'); if (b) b.textContent = '0'; });
    await page.waitForTimeout(600);
    await page.waitForSelector('[data-testid=otp-resend]');
    const previous = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
    await page.click('[data-testid=otp-resend]');
    await page.waitForFunction((old) => {
      const el = document.querySelector('[data-testid=demo-otp]');
      return el && el.getAttribute('data-code') && el.getAttribute('data-code') !== old;
    }, previous);
    const code = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
    await enterOtp(page, code);
    await page.waitForFunction(() => document.body.dataset.screen === 'ward');
    await page.click('[data-act=pick][data-w="2"]');
    await page.click('[data-act=ok]');
    await page.waitForFunction(() => document.body.dataset.screen === 'home');
    await shot(page, 'home-new');

    // Session survives a reload. Sign out returns to the phone pad.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-act=go]');
    await page.click('[data-act=go]');
    await page.waitForFunction(() => document.body.dataset.screen === 'home', null, { timeout: 15000 });
    await page.click('button[aria-label="Settings"]');
    await page.waitForSelector('[data-testid=app-settings]');
    await page.click('[data-act=signout]');
    await page.waitForFunction(() => document.body.dataset.screen === 'phone');

    // Pending claim, secretary approves, the phone updates without a reload.
    await signPhone(page, '9800002777');
    const code2 = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
    await enterOtp(page, code2);
    await page.waitForFunction(() => document.body.dataset.screen === 'home');
    await page.click('[data-testid=verify-state]');
    await page.waitForSelector('[data-testid=verify-name]');
    await page.fill('[data-testid=verify-name]', 'Neeharika');
    await page.fill('[data-testid=verify-house]', '2-77');
    await page.click('[data-testid=verify-send]');
    await page.waitForFunction(() => document.querySelector('[data-testid=verify-card]')?.getAttribute('data-state') === 'pending');
    await shot(page, 'pending');

    const admin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const staff = await admin.newPage();
    await staff.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
    await staff.fill('[data-testid=staff-user]', 'anil');
    await staff.fill('[data-testid=staff-pass]', 'anil-demo');
    await staff.click('[data-testid=signin]');
    await staff.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    await staff.evaluate(async () => {
      const list = await fetch('/api/admin/users?q=9800002777', { credentials: 'include' }).then((r) => r.json());
      const row = list.users.find((u) => u.phone === '9800002777');
      if (!row) throw new Error('pending user missing');
      await fetch('/api/admin/users/' + row.id + '/decision', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'approve', reason: 'House 2-77 is on the ward roll' }) });
    });
    await page.waitForFunction(() => document.querySelector('[data-testid=verify-card]')?.getAttribute('data-state') === 'verified', null, { timeout: 12000 });

    // Rejected, with the reason on the phone.
    const other = await browser.newContext(base);
    const rejected = await other.newPage();
    await unlock(rejected);
    await rejected.click('[data-act=pick][data-lang=en]');
    await rejected.click('[data-act=ok]');
    await consent(rejected);
    await signPhone(rejected, '9800002778');
    await enterOtp(rejected, await rejected.getAttribute('[data-testid=demo-otp]', 'data-code'));
    await rejected.waitForFunction(() => document.body.dataset.screen === 'ward');
    await rejected.click('[data-act=pick][data-w="4"]');
    await rejected.click('[data-act=ok]');
    await rejected.waitForFunction(() => document.body.dataset.screen === 'home');
    await rejected.click('[data-testid=verify-state]');
    await rejected.fill('[data-testid=verify-name]', 'Someone Else');
    await rejected.fill('[data-testid=verify-house]', '9-99');
    await rejected.click('[data-testid=verify-send]');
    await rejected.waitForFunction(() => document.querySelector('[data-testid=verify-card]')?.getAttribute('data-state') === 'pending');
    await staff.evaluate(async () => {
      const list = await fetch('/api/admin/users?q=9800002778', { credentials: 'include' }).then((r) => r.json());
      const row = list.users.find((u) => u.phone === '9800002778');
      await fetch('/api/admin/users/' + row.id + '/decision', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'reject', reason: 'House number does not match the ward roll' }) });
    });
    await rejected.waitForFunction(() => document.querySelector('[data-testid=verify-card]')?.getAttribute('data-state') === 'rejected', null, { timeout: 12000 });
    const why = await rejected.locator('[data-testid=verify-card]').innerText();
    if (!/does not match/.test(why)) throw new Error('rejection reason missing: ' + why);
    await shot(rejected, 'rejected');
    await rejected.click('[data-act=home]');
    await rejected.click('[data-act=needs]');
    await rejected.waitForSelector('.need, .pnote');
    const blocked = await rejected.locator('body').innerText();
    if (!/verified resident|cannot|వార్డు/.test(blocked) && !/Voting needs/.test(blocked)) throw new Error('unverified vote was not explained');

    // Verified resident: mic blocked, type a need, edit, fail once, retry, see the number.
    const lak = await browser.newContext({ ...base, permissions: [] });
    const v = await lak.newPage();
    await unlock(v);
    await v.click('[data-act=pick][data-lang=en]');
    await v.click('[data-act=ok]');
    await consent(v);
    await signPhone(v, '9876500012');
    await enterOtp(v, await v.getAttribute('[data-testid=demo-otp]', 'data-code'));
    await v.waitForFunction(() => document.body.dataset.screen === 'home');
    const state = await v.getAttribute('[data-testid=verify-state]', 'data-state');
    if (state !== 'verified') throw new Error('Lakshmi should be verified, got ' + state);
    await shot(v, 'verified-home');

    await v.evaluate(() => { window.MediaRecorder = undefined; if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = undefined; });
    await v.click('[data-act=mic]');
    await v.waitForSelector('[data-testid=type-need]');
    await shot(v, 'mic-fallback');
    await v.fill('[data-testid=type-need]', 'The clinic on the temple road has had no doctor');
    await v.route('**/api/requests', (route) => route.abort());
    await v.click('[data-testid=type-send]');
    await v.waitForFunction(() => document.body.dataset.screen === 'offline');
    await shot(v, 'offline');
    await v.unroute('**/api/requests');
    await v.click('[data-act=retry]');
    await v.waitForFunction(() => document.body.dataset.screen === 'my' || document.body.dataset.screen === 'confirm' || document.body.dataset.screen === 'sent', null, { timeout: 20000 });
    if (await v.evaluate(() => document.body.dataset.screen) === 'confirm') {
      await v.fill('[data-testid=edit-words]', 'The clinic on the temple road has had no doctor for a month');
      await shot(v, 'confirm');
      await v.click('[data-act=yes]');
      await v.waitForSelector('[data-testid=req-number]');
    }
    if (await v.evaluate(() => document.body.dataset.screen) === 'sent') {
      const num = await v.locator('[data-testid=req-number]').innerText();
      if (!/^\d+$/.test(num.trim())) throw new Error('ticket number missing: ' + num);
      await shot(v, 'sent');
      await v.click('[data-testid=see-mine]');
    }
    await v.waitForSelector('[data-testid=my-request]');
    await shot(v, 'my-requests');
    const filed = await v.evaluate(async () => {
      const r = await fetch('/api/me/requests', { credentials: 'include' }).then((x) => x.json());
      const hit = (r.requests || []).find((x) => /doctor|clinic|temple road/i.test(x.transcript || ''));
      return hit ? { id: hit.groupId, number: hit.number, object: hit.object } : null;
    });
    if (!filed) throw new Error('typed clinic need did not appear in My requests');

    // Sahayak, no keys: handpump in ward 3 is already open, so this adds a voice.
    await v.click('[data-act=back]').catch(() => {});
    if (await v.evaluate(() => document.body.dataset.screen) !== 'home') await v.evaluate(() => window.__vgs.go('home'));
    await v.waitForFunction(() => document.body.dataset.screen === 'home');
    const before = await v.evaluate(async () => {
      const g = await fetch('/api/votes/open', { credentials: 'include' }).then((r) => r.json());
      const pump = g.needs.find((n) => /handpump|Handpump|చేతి/i.test((n.title && n.title.en) || ''));
      return pump ? pump.votes.yes : null;
    });
    await v.click('[data-testid=sahayak]');
    await v.waitForFunction(() => /What is the problem|సమస్య|समस्या/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
    const turns = [
      ['The handpump is broken', /Where is it|ఎక్కడ|कहाँ/],
      ['near the temple', /Since when|ఎప్పటి|कब से/],
      ['two months', /How many|ఎన్ని|कितने/],
      ['ten houses', /Shall I send|పంపమంటారా|भेज दूँ/],
    ];
    for (const [line, expect] of turns) {
      await v.fill('[data-testid=sahayak-say]', line);
      await v.click('[data-testid=sahayak-send]');
      try {
        await v.waitForFunction((src) => new RegExp(src, 'u').test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''), expect.source, { timeout: 15000 });
      } catch (e) {
        const cap = await v.locator('[data-testid=sahayak-caption]').innerText().catch(() => '');
        throw new Error('Sahayak stuck after "' + line + '": ' + cap);
      }
    }
    await v.waitForSelector('[data-testid=sahayak-join]', { timeout: 15000 });
    await shot(v, 'sahayak-join');
    await v.click('[data-testid=sahayak-join]');
    await v.waitForFunction(() => /added|కలిసింది|जुड़/.test(document.body.innerText));
    const after = await v.evaluate(async () => {
      const g = await fetch('/api/votes/open', { credentials: 'include' }).then((r) => r.json());
      const pump = g.needs.find((n) => /handpump|Handpump/i.test((n.title && n.title.en) || ''));
      return pump ? pump.votes.yes : null;
    });
    if (!(after > before)) throw new Error('vote did not land: ' + before + ' -> ' + after);

    const dash = await admin.newPage();
    await dash.goto(`http://127.0.0.1:${PORT}/admin#/needs`, { waitUntil: 'domcontentloaded' });
    await dash.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
    await v.evaluate(() => window.__vgs.go('needs'));
    await v.waitForSelector('.need');
    await shot(v, 'needs');
    const voted = await v.locator('body').innerText();
    if (!/Your vote: yes|మీ ఓటు/.test(voted)) throw new Error('vote result not shown');

    // Staff move the clinic need. The phone grows a badge without a reload.
    await staff.evaluate(async (id) => {
      async function post(url, body) {
        const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error(url + ' ' + r.status + ' ' + await r.text());
      }
      await post('/api/admin/agenda', { groupId: id });
      await post('/api/admin/login', { username: 'padma', password: 'padma-demo' });
      await post('/api/admin/agenda/' + id + '/decision', { decision: 'approve' });
      await post('/api/admin/groups/' + id + '/stage', { stage: 'in_progress', assignee: 'Raju', workDate: '2026-12-02' });
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      await post('/api/admin/groups/' + id + '/stage', { stage: 'done', note: 'Door replaced', photo: png });
    }, filed.id);
    await v.evaluate(() => window.__vgs.go('home'));
    await v.waitForSelector('[data-testid=inbox-badge]', { timeout: 15000 });
    await shot(v, 'badge');
    await v.click('[data-testid=inbox-badge]');
    await v.waitForSelector('[data-testid=inbox]');
    await shot(v, 'inbox');

    // Settings persist.
    await v.evaluate(() => window.__vgs.go('settings'));
    await v.waitForSelector('[data-testid=app-settings]');
    await v.check('[name=textSize][value=lg]', { force: true });
    await v.click('.lang-seg__b[data-lang=te]');
    await v.locator('[name=speed]').fill('1.3');
    await v.uncheck('[name=replayIntro]');
    await shot(v, 'settings');
    await v.click('[data-testid=save-prefs]');
    await v.waitForFunction(() => document.body.dataset.screen === 'home');
    const applied = await v.evaluate(() => ({
      text: document.documentElement.dataset.text,
      rate: document.documentElement.dataset.rate,
      lang: document.documentElement.lang,
    }));
    if (applied.text !== 'lg' || Number(applied.rate) !== 1.3 || applied.lang !== 'te') throw new Error('settings did not apply ' + JSON.stringify(applied));
    await v.reload({ waitUntil: 'domcontentloaded' });
    await v.click('[data-act=go]');
    await v.waitForFunction(() => document.body.dataset.screen === 'home');
    const again = await v.evaluate(() => document.documentElement.dataset.text + ':' + document.documentElement.dataset.rate);
    if (again !== 'lg:1.3') throw new Error('settings did not persist ' + again);
    await noOverflow(v, 'home-te');

    await farmerJourney(browser);
    if (process.env.LIVE === '1') await liveSmoke(browser);
    await reviewQueue(browser);
    await consolePhone(browser);
    await villagerPolish(browser);
    await widthAudit(browser);

    await stitch();
    console.log('villager e2e ok', shots.length, 'frames');
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

function overlaps(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function consolePhone(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-who=anil]');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  if (!wide) throw new Error('login page scrolls sideways');
  const sign = await page.locator('[data-testid=signin]').boundingBox();
  const fill = await page.locator('[data-who=anil]').boundingBox();
  if (overlaps(sign, fill)) throw new Error('Fill secretary covers Sign in');
  await page.locator('[data-testid=signin]').scrollIntoViewIfNeeded();
  const expired = await page.locator('text=session expired').count();
  if (expired) throw new Error('fresh login says the session expired');
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/console-phone-login-390.png') });
  await page.fill('[data-testid=staff-user]', 'padma');
  await page.fill('[data-testid=staff-pass]', 'padma-demo');
  await page.click('[data-testid=signin]');
  await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
  const reset = await page.evaluate(async () => {
    const r = await fetch('/api/demo/reset', { method: 'POST', credentials: 'include' });
    return r.status;
  });
  if (reset !== 200) throw new Error('sarpanch reset returned ' + reset);
  await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-who=anil]');
  await page.click('[data-who=anil]');
  await page.click('[data-testid=signin]');
  await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
  const dash = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  if (!dash) throw new Error('dashboard scrolls sideways');
  const card = page.locator('table.t tbody tr').first();
  await card.scrollIntoViewIfNeeded();
  const cardText = await card.innerText();
  if (!/68\.4/.test(cardText)) throw new Error('handpump card is not the seeded score: ' + cardText.replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/console-phone-dashboard-390.png') });
  console.log('console phone ok');
}

async function villagerPolish(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA });
  const page = await ctx.newPage();
  await unlock(page);
  const picked = await page.locator('.lang--on .lang__name').innerText();
  if (!/తెలుగు/.test(picked)) throw new Error('Telugu was not pre-selected: ' + picked);
  await page.click('[data-act=pick][data-lang=en]');
  await page.click('[data-act=ok]');
  await consent(page);
  await signPhone(page, '9876500012');
  await enterOtp(page, await page.getAttribute('[data-testid=demo-otp]', 'data-code'));
  await page.waitForFunction(() => document.body.dataset.screen === 'home');
  if (!/Lakshmi/.test(await page.locator('body').innerText())) throw new Error('home did not greet Lakshmi');
  await page.evaluate(() => window.__vgs.go('needs'));
  await page.waitForSelector('[data-testid=vote-block][data-block=ward]');
  const msg = await page.locator('[data-testid=vote-block][data-block=ward]').first().innerText();
  if (!/Only Ward/.test(msg)) throw new Error('other-ward copy: ' + msg);
  await page.locator('[data-testid=vote-block][data-block=ward]').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/village-needs-otherward-390.png') });
  await page.evaluate(() => window.__vgs.go('settings'));
  await page.waitForSelector('.lang-seg');
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/villager-settings-390.png') });
  console.log('villager polish ok');
}

async function reviewQueue(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
  await page.fill('[data-testid=staff-user]', 'padma');
  await page.fill('[data-testid=staff-pass]', 'padma-demo');
  await page.click('[data-testid=signin]');
  await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
  await page.click('[data-act=nav][data-v=review]');
  await page.waitForSelector('[data-testid=review-panel]');
  const rows = page.locator('[data-testid=review-row]');
  const n = await rows.count();
  if (n < 2) throw new Error('review queue has too few rows: ' + n);
  await rows.nth(1).click();
  const num = await page.locator('[data-testid=review-panel] b').first().innerText();
  const rowNum = await rows.nth(1).locator('b').first().innerText();
  if (!num.includes(rowNum.replace('#', ''))) throw new Error('panel did not follow the row ' + num + ' vs ' + rowNum);
  const box = rows.nth(1).locator('input[type=checkbox]');
  if (!(await box.isChecked())) throw new Error('checkbox and highlight disagree');
  if (await rows.nth(0).locator('input[type=checkbox]').isChecked()) throw new Error('the other row stayed checked');
  await page.click('[data-testid=play-clip]');
  await page.waitForTimeout(300);
  const playing = await page.locator('[data-testid=play-clip]').innerText();
  const note = await page.locator('[data-testid=clip-note], #toast').first().innerText().catch(() => '');
  if (!/Stop|No recording|could not be played|read aloud/.test(playing + ' ' + note)) throw new Error('play clip gave no state: ' + playing + ' / ' + note);
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/review-queue-fixed-1024.png') });
  page.once('dialog', (d) => d.accept('Needs a second listen'));
  await page.click('[data-testid=review-flag]');
  await page.waitForSelector('[data-testid=rtab-flagged]');
  await page.click('[data-testid=rtab-flagged]');
  await page.waitForFunction(() => /Needs a second listen|Flagged/.test(document.body.innerText));
  await page.click('[data-testid=rtab-needs]');
  await page.waitForSelector('[data-testid=review-row]');
  const count = await page.locator('[data-testid=review-row]').count();
  let found = false;
  for (let i = 0; i < count; i++) {
    await page.locator('[data-testid=review-row]').nth(i).click();
    if (await page.locator('[data-testid=review-merge]').count()) { found = true; break; }
  }
  if (!found) throw new Error('no request had a group to merge into');
  const before = await page.locator('[data-testid=rtab-needs] span').innerText();
  await page.click('[data-testid=review-merge]');
  await page.waitForFunction(() => /Merged/.test(document.querySelector('#toast')?.textContent || ''));
  const toast = await page.locator('#toast').innerText();
  if (!/Merged/.test(toast) || !/Undo/.test(toast)) throw new Error('merge toast: ' + toast);
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/review-queue-after-merge-1024.png') });
  const after = await page.locator('[data-testid=rtab-needs] span').innerText();
  if (Number(after) >= Number(before)) throw new Error('needs count did not drop ' + before + ' -> ' + after);
  const sec = await browser.newContext({ viewport: { width: 1024, height: 900 } });
  const anil = await sec.newPage();
  await anil.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
  await anil.fill('[data-testid=staff-user]', 'anil');
  await anil.fill('[data-testid=staff-pass]', 'anil-demo');
  await anil.click('[data-testid=signin]');
  await anil.click('[data-act=nav][data-v=review]');
  await anil.waitForSelector('[data-testid=review-done]');
  await anil.click('[data-testid=review-done]');
  await anil.waitForSelector('#toast');
  if (!/Marked reviewed/.test(await anil.locator('#toast').innerText())) throw new Error('secretary could not mark reviewed');
  console.log('review queue ok');
}

async function sayTo(page, text) {
  const before = await page.locator('[data-testid=sahayak-caption]').innerText();
  await page.fill('[data-testid=sahayak-say]', text);
  await page.click('[data-testid=sahayak-send]');
  await page.waitForFunction((old) => {
    const t = document.querySelector('[data-testid=sahayak-caption]')?.textContent || '';
    return t && t !== old;
  }, before);
}

async function farmerJourney(browser) {
  const shotAt = path.join(ROOT, 'docs/screenshots');
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, userAgent: UA, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  await unlock(page);
  await page.click('[data-act=pick][data-lang=te]');
  await page.click('[data-act=ok]');
  await consent(page);
  await signPhone(page, '9876500044');
  const code = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
  await enterOtp(page, code);
  await page.waitForFunction(() => document.body.dataset.screen === 'ward');
  await page.click('[data-act=pick][data-w="2"]');
  await page.click('[data-act=ok]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home');
  await page.click('[data-testid=verify-state]');
  await page.waitForSelector('[data-testid=verify-name]');
  await page.fill('[data-testid=verify-name]', 'Ramu');
  await page.fill('[data-testid=verify-house]', '2-44');
  await page.click('[data-testid=verify-send]');
  await page.waitForFunction(() => document.querySelector('[data-testid=verify-card]')?.getAttribute('data-state') === 'pending');

  const admin = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const staff = await admin.newPage();
  await staff.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
  await staff.fill('[data-testid=staff-user]', 'anil');
  await staff.fill('[data-testid=staff-pass]', 'anil-demo');
  await staff.click('[data-testid=signin]');
  await staff.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1')?.textContent || ''));
  const reason = await staff.evaluate(async () => {
    const list = await fetch('/api/admin/users?q=9876500044', { credentials: 'include' }).then((r) => r.json());
    const row = list.users.find((u) => String(u.phone).includes('0044') || u.phone === '9876500044');
    if (!row) throw new Error('farmer missing from the roll');
    const res = await fetch('/api/admin/users/' + row.id + '/decision', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', reason: 'Farms the canal fields in Ward 2' }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.message || body.error || 'verify failed');
    return body.verifyReason || body.verification;
  });
  if (!/canal fields|verified/.test(String(reason))) throw new Error('reason not recorded: ' + reason);

  await page.waitForFunction(() => {
    const card = document.querySelector('[data-testid=verify-card]');
    return card && card.getAttribute('data-state') === 'verified';
  }, null, { timeout: 20000 });
  await page.click('[data-act=home]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home');
  await page.click('[data-testid=sahayak]');
  await page.waitForSelector('[data-testid=sahayak-say]');
  await sayTo(page, 'వ్యవసాయానికి నీళ్లు లేవు, కాలువ ఎండిపోయింది');
  await page.waitForFunction(() => /పొలాలు/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
  await sayTo(page, 'కాలువ పక్కన పొలాలు');
  await page.waitForFunction(() => /ఎకరాలు/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
  await sayTo(page, 'ఇరవై ఎకరాలు');
  await sayTo(page, 'పది రోజులు');
  await page.waitForFunction(() => /పంట/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
  await sayTo(page, 'వరి');
  await page.waitForFunction(() => /వ్యవసాయానికి నీళ్లు లేవు/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
  const water = await page.locator('[data-testid=sahayak-caption]').innerText();
  if (/తాగునీరు|చేతి పంపు|ఇళ్లు/.test(water)) throw new Error('farm water misread: ' + water);
  if (!/వరి/.test(water)) throw new Error('crop missing from read-back: ' + water);
  await page.screenshot({ path: path.join(shotAt, 'farmer-sahayak-water-390.png') });

  await page.setViewportSize({ width: 412, height: 915 });
  const wide = await fitsWidth(page);
  if (!wide.ok) throw new Error('sahayak overflows at 412 ' + JSON.stringify(wide));
  await page.setViewportSize({ width: 390, height: 844 });

  await page.evaluate(() => { window.__vgs.state().sahayak = null; });
  await page.click('[data-act=back]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home');
  await page.click('[data-testid=sahayak]');
  await page.waitForSelector('[data-testid=sahayak-say]');
  await sayTo(page, 'వ్యవసాయానికి నీళ్లు లేవు, కాలువ ఎండిపోయింది. కొండ మీద గుడి దాకా రోడ్డు ప్రమాదం, గార్డు రేలింగ్ కావాలి');
  await page.waitForSelector('[data-testid=sahayak-split]');
  const split = await page.locator('[data-testid=sahayak-caption]').innerText();
  if (!/రెండు/.test(split) || !/రేలింగ్/.test(split)) throw new Error('split offer missed a need: ' + split);
  await page.screenshot({ path: path.join(shotAt, 'farmer-two-needs-split-390.png') });
  await page.click('[data-testid=sahayak-one]');
  await page.waitForSelector('[data-testid=sahayak-number]');

  await page.evaluate(() => { window.__vgs.state().sahayak = null; });
  await page.click('[data-act=home]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home');
  await page.click('[data-testid=sahayak]');
  await page.waitForSelector('[data-testid=sahayak-say]');
  await sayTo(page, 'కొండ మీద గుడి దాకా రోడ్డు జిగ్‌జాగ్‌గా ఉంది, ప్రమాదం. మేము మంచి రోడ్డు మరియు మలుపులకు గార్డు రేలింగ్ కావాలి');
  await page.waitForFunction(() => /ఎక్కడ/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
  await sayTo(page, 'కొండ మీద గుడి దగ్గర');
  await sayTo(page, 'ఒక నెల');
  await sayTo(page, 'ఊరంతా');
  await page.waitForFunction(() => /రేలింగ్/.test(document.querySelector('[data-testid=sahayak-caption]')?.textContent || ''));
  const road = await page.locator('[data-testid=sahayak-caption]').innerText();
  if (!/రోడ్డు/.test(road)) throw new Error('road read-back dropped the road: ' + road);
  await page.screenshot({ path: path.join(shotAt, 'farmer-road-guardrail-390.png') });
  await page.click('[data-testid=sahayak-file]');
  await page.waitForSelector('[data-testid=sahayak-number]');

  await page.click('[data-act=home]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home');
  await page.click('[data-act=my]');
  await page.waitForFunction(() => /వ్యవసాయ|రోడ్డు|సాగు/.test(document.body.innerText));

  await staff.fill('#q', 'Ward 2');
  await staff.waitForTimeout(600);
  await staff.waitForFunction(() => /Farm irrigation/.test(document.body.innerText) && /guardrail/.test(document.body.innerText));
  await staff.evaluate(() => {
    const row = [...document.querySelectorAll('b')].find((b) => /Farm irrigation/i.test(b.textContent || ''));
    if (row) row.scrollIntoView({ block: 'center' });
  });
  await staff.waitForTimeout(200);
  await staff.screenshot({ path: path.join(shotAt, 'admin-farmer-needs-1280.png') });
  await staff.setViewportSize({ width: 1024, height: 800 });
  await staff.waitForTimeout(200);
  await staff.evaluate(() => {
    const row = [...document.querySelectorAll('b')].find((b) => /Farm irrigation/i.test(b.textContent || ''));
    if (row) row.scrollIntoView({ block: 'center' });
  });
  await staff.screenshot({ path: path.join(shotAt, 'ranked-needs-1024.png') });
  console.log('farmer journey ok', water.slice(0, 80));
  await ctx.close();
  await admin.close();
}

async function liveSmoke(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(40000);
  await throttle(page, true);
  const health = await page.evaluate(async () => {
    const r = await fetch('https://voice-gram-sabha-v2.onrender.com/api/health');
    return r.json();
  }).catch(() => null);
  await page.goto('https://voice-gram-sabha-v2.onrender.com/app', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.waking, [data-act=go]', { timeout: 40000 });
  await page.waitForSelector('[data-act=go]', { timeout: 40000 });
  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/live-app-start-390.png') });
  console.log('live start ok', health && health.version, health && health.commit);
}

async function stitch() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const imgs = shots.map((f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  await page.setContent('<!doctype html><body style="margin:0;background:#1c1916">' + imgs.map((src) => '<img src="' + src + '" style="width:390px;display:block;margin:0 auto 8px">').join('') + '</body>');
  const out = path.join(ROOT, 'docs/screenshots/villager-e2e-strip.png');
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  console.log('strip', out);
}

main().catch((err) => { console.error(err); process.exit(1); });
