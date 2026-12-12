'use strict';
/* Capture the finale screens at 1280x800 and 390x844. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts/finale';
const PORT = Number(process.env.E2E_PORT || 3217);

function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-shots-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server timeout')), 20000);
    child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); resolve(child); } });
  });
}

async function signVillager(page) {
  await page.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act=go]', { timeout: 20000 });
  await page.click('.v-footer [data-act=go]');
  const moved = await page.waitForFunction(() => document.body.dataset.screen === 'lang', null, { timeout: 8000 }).then(() => true).catch(() => false);
  if (!moved) await page.evaluate(() => window.__vgs.go('lang'));
  await page.waitForFunction(() => document.body.dataset.screen === 'lang');
  await page.click('[data-act=pick][data-lang=te]');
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
  if (await page.evaluate(() => document.body.dataset.screen) === 'ward') {
    await page.click('[data-act=ward][data-w="3"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'home');
  }
}

async function signStaff(page) {
  await page.goto(`http://127.0.0.1:${PORT}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid=staff-user]');
  await page.fill('[data-testid=staff-user]', 'padma');
  await page.fill('[data-testid=staff-pass]', 'padma-demo');
  await page.click('[data-testid=signin]');
  await page.waitForFunction(() => /Ranked needs/.test(document.querySelector('h1') && document.querySelector('h1').textContent || ''));
}

async function goAdmin(page, view) {
  const link = page.locator(`.d-side [data-v="${view}"]`);
  if (await link.count()) {
    if (!(await link.isVisible()) && await page.locator('.d-menu').isVisible()) await page.click('.d-menu');
    if (await link.isVisible()) {
      await link.click();
      await page.waitForTimeout(250);
      if (await page.locator('.d-backdrop').isVisible().catch(() => false)) await page.click('.d-backdrop');
      return;
    }
  }
  await page.goto(`http://127.0.0.1:${PORT}/admin#/${view}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
}

async function shot(page, name) {
  const file = path.join(OUT, name + '.png');
  await page.screenshot({ path: file, fullPage: true });
  console.log('wrote', file);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require('playwright');
  const server = await start();
  try {
    const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    for (const size of [{ w: 1280, h: 800, tag: '1280' }, { w: 390, h: 844, tag: '390' }]) {
      const phone = size.w < 700;
      const vctx = await browser.newContext({
        viewport: { width: size.w, height: size.h },
        isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1,
      });
      const v = await vctx.newPage();
      v.setDefaultTimeout(20000);
      await signVillager(v);
      await shot(v, `villager-home-${size.tag}`);
      const draft = await v.evaluate(async () => {
        const r = await fetch('/api/requests', {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: 'గుడి దగ్గర చేతి పంపు రెండు నెలలుగా పాడైంది', lang: 'te', idempotencyKey: 'shot-' + Date.now() }),
        });
        if (!r.ok) throw new Error('draft ' + r.status);
        return r.json();
      });
      await v.evaluate((d) => window.__vgs.showDraft(d), draft);
      await v.waitForSelector('[data-testid=understood]');
      await v.waitForSelector('[data-testid=similar-need]');
      await shot(v, `villager-understood-${size.tag}`);
      await vctx.close();

      const actx = await browser.newContext({
        viewport: { width: size.w, height: size.h },
        isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1,
      });
      const a = await actx.newPage();
      a.setDefaultTimeout(20000);
      await signStaff(a);
      await goAdmin(a, 'briefing');
      await a.click('[data-act=brief-ask][data-q="Read the top 3 village issues"]');
      await a.waitForSelector('[data-testid=brief-card]');
      await shot(a, `console-briefing-${size.tag}`);
      await goAdmin(a, 'promises');
      await a.waitForSelector('[data-testid=promise-summary]');
      await shot(a, `console-promises-${size.tag}`);
      await goAdmin(a, 'agenda');
      await a.waitForSelector('#minutes');
      await a.fill('#minutes', 'Water department will repair the handpump by 20 December 2026.');
      await a.waitForSelector('.dictate__chip');
      await shot(a, `console-wispr-${size.tag}`);
      await goAdmin(a, 'sheet');
      await a.waitForSelector('[data-testid=print-sheet]');
      await shot(a, `console-agenda-${size.tag}`);
      await goAdmin(a, 'mandal');
      await a.waitForSelector('[data-testid=mandal-banner]');
      await shot(a, `console-mandal-${size.tag}`);
      await actx.close();
    }
    await browser.close();
  } finally {
    server.kill('SIGTERM');
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
