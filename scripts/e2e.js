#!/usr/bin/env node
'use strict';
/**
 * End-to-end: no API keys, fake microphone, headless Chrome.
 * Walks the villager loop at 390×844 and 1440×900, then the console:
 * record → confirm → ranked → agenda → decision → villager timeline.
 * Also checks every prompt MP3 is served, and writes docs/screenshots/.
 *
 *   node scripts/e2e.js
 * Requires playwright resolvable (npm install --no-save playwright) and Google Chrome.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const PORT = Number(process.env.E2E_PORT || 4173);

function startServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-e2e-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(PORT), DATA_DIR: dir,
      SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '',
      OLLAMA_BASE_URL: '', OLLAMA_URL: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('server timeout\n' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d; if (buf.includes('on http')) { clearTimeout(t); resolve(child); } });
    child.stderr.on('data', (d) => { buf += d; });
  });
}

function get(pathname) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: '127.0.0.1', port: PORT, path: pathname }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    }).on('error', reject);
  });
}

async function checkAudio() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'audio', 'manifest.json'), 'utf8'));
  const urls = ['/audio/beep-start.mp3', '/audio/beep-stop.mp3', '/audio/chime.mp3', '/audio/silence.mp3'];
  for (const lang of Object.keys(manifest.langs)) {
    for (const id of Object.keys(manifest.langs[lang])) urls.push(`/audio/${lang}/${id}.mp3`);
  }
  let bad = 0;
  const queue = urls.slice();
  async function worker() {
    while (queue.length) {
      const u = queue.pop();
      const status = await get(u);
      if (status !== 200) { bad++; console.error('AUDIO', status, u); }
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker));
  if (bad) throw new Error(bad + ' prompt files failed to load');
  console.log(`audio ok: ${urls.length} files`);
}

async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const file = path.join(SHOTS, name + '.png');
  await page.screenshot({ path: file, fullPage: name.startsWith('18-') || name === 'demo' });
  console.log('shot', name);
}

async function villagerLoop(page, label) {
  const base = `http://127.0.0.1:${PORT}`;
  await page.goto(base + '/app', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-act=go]', { timeout: 15000 });
  await page.click('[data-act=go]');
  await page.waitForFunction(() => {
    const a = document.getElementById('vgs-voice');
    return !!(a && /\/audio\//.test(a.currentSrc) && a.currentTime > 0);
  }, null, { timeout: 8000 });
  const src = await page.evaluate(() => document.getElementById('vgs-voice').currentSrc);
  if (!/\/audio\//.test(src)) throw new Error('first tap did not play a prompt: ' + src);
  console.log(label, 'audio unlocked', src.split('/').slice(-2).join('/'));

  await page.waitForFunction(() => document.body.dataset.screen === 'lang');
  await shot(page, label + '-01-language');
  await page.click('[data-act=pick][data-lang=te]');
  await page.click('[data-act=ok]');
  await page.waitForFunction(() => document.body.dataset.screen === 'consent');
  await shot(page, label + '-02-consent');
  await page.click('[data-act=yes]');
  await page.waitForTimeout(300);
  await page.click('[data-act=yes]');
  await page.waitForFunction(() => document.body.dataset.screen === 'phone');
  await shot(page, label + '-phone');
  const digits = label === '390' ? '9000001234' : '9000005678';
  for (const d of digits) await page.click(`[data-act=key][data-k="${d}"]`);
  await page.click('[data-act=ok]');
  await page.waitForSelector('[data-testid=demo-otp]');
  const otp = await page.getAttribute('[data-testid=demo-otp]', 'data-code');
  for (const d of otp) await page.click(`[data-act=key][data-k="${d}"]`);
  await page.click('[data-testid=otp-ok]');
  await page.waitForFunction(() => document.body.dataset.screen === 'ward');
  await shot(page, label + '-ward');
  await page.click('[data-act=pick][data-w="3"]');
  await page.click('[data-act=ok]');
  await page.waitForFunction(() => document.body.dataset.screen === 'home', { timeout: 15000 });
  await shot(page, label + '-03-home');

  await page.click('[data-act=mic]');
  await page.waitForFunction(() => document.body.classList.contains('is-recording'), null, { timeout: 12000 });
  await page.waitForTimeout(500);
  await shot(page, label + '-04-listening');
  await page.waitForTimeout(1800);
  await page.click('[data-act=stop]');
  await page.waitForFunction(() => ['processing', 'confirm', 'home', 'mic'].includes(document.body.dataset.screen), { timeout: 8000 });
  if (await page.evaluate(() => document.body.dataset.screen) === 'processing') await shot(page, label + '-05-processing');
  await page.waitForFunction(() => ['confirm', 'home', 'mic', 'error'].includes(document.body.dataset.screen), { timeout: 20000 });
  const after = await page.evaluate(() => document.body.dataset.screen);
  if (after !== 'confirm') throw new Error(label + ' recording did not reach confirm, screen=' + after);
  if (await page.$('[data-act=pic][data-o=handpump]')) {
    await page.click('[data-act=pic][data-o=handpump]');
    await page.waitForTimeout(400);
  }
  await shot(page, label + '-06-confirm');
  await page.click('[data-act=yes]');
  await page.waitForFunction(() => document.body.dataset.screen === 'sent', { timeout: 15000 });
  const number = await page.textContent('[data-testid=req-number]');
  console.log(label, 'request', number);
  await shot(page, label + '-07-sent');
  return number.trim();
}

function writeTone(file) {
  const rate = 16000;
  const seconds = 8;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const s = Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 12000 + Math.sin((2 * Math.PI * 540 * i) / rate) * 6000);
    data.writeInt16LE(Math.max(-32767, Math.min(32767, s)), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([header, data]));
}

async function main() {
  const pwPath = process.env.PLAYWRIGHT_PATH || '/tmp/pw/node_modules/playwright';
  const { chromium } = require(pwPath);
  const tone = path.join(os.tmpdir(), 'vgs-mic.wav');
  writeTone(tone);
  const server = await startServer();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${tone}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const results = { audio: false, loops: {}, scroll360: null };
  try {
    await checkAudio();
    const login = await fetch(`http://127.0.0.1:${PORT}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'anil', password: 'anil-demo' }) });
    const setCookie = typeof login.headers.getSetCookie === 'function' ? login.headers.getSetCookie() : [login.headers.get('set-cookie') || ''];
    const cookie = setCookie.map((c) => String(c).split(';')[0]).join('; ');
    for (const phone of ['9000001234', '9000005678']) {
      await fetch(`http://127.0.0.1:${PORT}/api/admin/residents`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ name: 'E2E ' + phone.slice(-4), phone, ward: 3, houseNo: '3-1' }) });
    }
    results.audio = true;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error('PAGE', e.message));
    const num390 = await villagerLoop(page, '390');
    results.loops['390'] = num390;

    await page.evaluate(() => window.__vgs.go('needs'));
    await page.waitForTimeout(600);
    await shot(page, '390-08-village-needs');
    await page.evaluate(() => window.__vgs.go('my'));
    await page.waitForTimeout(800);
    await shot(page, '390-09-my-request');
    await page.evaluate(() => window.__vgs.go('offline'));
    await page.waitForTimeout(300);
    await shot(page, '390-10-offline');
    await page.evaluate(() => window.__vgs.go('mic'));
    await page.waitForTimeout(300);
    await shot(page, '390-11-mic-denied');

    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => window.__vgs.go('home', {}, { silent: true }));
    await page.waitForTimeout(300);
    results.scroll360 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    await shot(page, '360-home');
    await context.close();

    const wide = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone'] });
    const desk = await wide.newPage();
    desk.on('pageerror', (e) => console.error('PAGE', e.message));
    const num1440 = await villagerLoop(desk, '1440');
    results.loops['1440'] = num1440;

    await desk.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
    await shot(desk, '18-landing');
    await desk.goto(`http://127.0.0.1:${PORT}/demo`, { waitUntil: 'networkidle' });
    await shot(desk, 'demo');
    await desk.goto(`http://127.0.0.1:${PORT}/ivr`, { waitUntil: 'networkidle' });
    await shot(desk, 'ivr');

    await desk.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'networkidle' });
    await desk.waitForSelector('[data-act=signin], h1');
    await shot(desk, '12-login');
    await desk.fill('[data-testid=staff-user]', 'padma');
    await desk.fill('[data-testid=staff-pass]', 'padma-demo');
    await desk.click('[data-testid=signin]');
    await desk.waitForFunction(() => document.querySelector('h1') && /Ranked needs/.test(document.querySelector('h1').textContent), { timeout: 10000 });
    await desk.waitForTimeout(400);
    await shot(desk, '13-dashboard');
    await desk.click('[data-act=why]');
    await desk.waitForSelector('[data-testid=why]');
    await shot(desk, '13-dashboard-why');
    const topId = await desk.getAttribute('[data-act=why]', 'data-id');
    await desk.click(`[data-act=open][data-id="${topId}"]`);
    await desk.waitForFunction(() => document.body.dataset.s === '14');
    await desk.waitForTimeout(300);
    await shot(desk, '14-group-detail');
    const add = await desk.$('[data-act=add]');
    if (add) await add.click();
    await desk.waitForTimeout(400);
    await desk.click('[data-act=nav][data-v=agenda]');
    await desk.waitForFunction(() => /Agenda/.test(document.querySelector('h1')?.textContent || ''));
    await shot(desk, 'agenda');
    await desk.click('[data-act=nav][data-v=meeting]');
    await desk.waitForFunction(() => document.body.dataset.s === '15', { timeout: 10000 });
    await desk.waitForTimeout(400);
    const meetItem = await desk.$(`[data-act=meet][data-id="${topId}"]`);
    if (meetItem) await meetItem.click();
    await desk.waitForTimeout(200);
    await shot(desk, '15-meeting-mode');
    await desk.click('[data-testid=decide-approve]');
    await desk.waitForSelector('#toast', { timeout: 10000 });
    await shot(desk, '15-meeting-decided');
    await desk.click('.mm__btn');
    await desk.waitForFunction(() => document.body.dataset.s === '13', { timeout: 10000 });
    await desk.evaluate((id) => { history.pushState(null, '', '#/update/' + id); window.dispatchEvent(new PopStateEvent('popstate')); }, topId);
    await desk.waitForFunction(() => /Record a decision/.test(document.querySelector('h1')?.textContent || ''), { timeout: 10000 });
    await shot(desk, '16-post-update');
    await desk.click('[data-act=nav][data-v=review]');
    await desk.waitForFunction(() => /Review queue/.test(document.querySelector('h1')?.textContent || ''), { timeout: 10000 });
    await shot(desk, '17-review-queue');

    const phone = await wide.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
    // The 390 context already has the villager. Re-open that storage by repeating is heavy.
    // Confirm the update via the API using the number we created, from inside the page after a fresh login is unnecessary:
    const check = await desk.evaluate(async (number) => {
      const login = await fetch('/api/admin/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'padma', password: 'padma-demo' }) }).then((r) => r.json());
      const groups = await fetch('/api/admin/groups?status=decided', { credentials: 'include' }).then((r) => r.json());
      const otp = await fetch('/api/auth/otp', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: '9000001234' }) }).then((r) => r.json());
      await fetch('/api/auth/otp/verify', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: '9000001234', otp: otp.otp, lang: 'te' }) });
      const mine = await fetch('/api/me/requests', { credentials: 'include' }).then((r) => r.json());
      const req = (mine.requests || []).find((r) => String(r.number) === String(number));
      return { decided: (groups.groups || []).some((g) => g.object === 'handpump' && g.ward === 3 && g.status === 'approved'), update: req && req.updates && req.updates[0] && req.updates[0].text };
    }, num390);
    results.decision = check;
    console.log('decision check', JSON.stringify(check));
    if (!check.decided) throw new Error('handpump was not approved');
    if (!check.update || !/ఆమోదం|approved/i.test(check.update)) throw new Error('villager timeline has no spoken update: ' + check.update);

    await wide.close();
    fs.writeFileSync(path.join(SHOTS, 'e2e-result.json'), JSON.stringify(results, null, 2));
    console.log('E2E OK', JSON.stringify(results));
  } finally {
    await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
