'use strict';
/* Sarpanch login + console spacing shots/audit. OUT=dir node scripts/v2234-spacing-shots.js */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4281);
const OUT = process.env.OUT || '/workspace/design-review-v2234-spacing/shots';
const B = 'http://127.0.0.1:' + PORT;
fs.mkdirSync(OUT, { recursive: true });
function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgs-sp-'));
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: '', OPENROUTER_API_KEY: '', OLLAMA_BASE_URL: '', OLLAMA_URL: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), 20000); child.stdout.on('data', (d) => { if (String(d).includes('on http')) { clearTimeout(t); res(child); } }); });
}
function audit() {
  const out = { overflow: document.documentElement.scrollWidth > window.innerWidth, sw: document.documentElement.scrollWidth, iw: window.innerWidth, touching: [], clipped: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden'; };
  const ctrls = [...document.querySelectorAll('#app button, #app a, #app input, #app .chip, #app .pill, #app [class*=badge]')].filter(vis);
  const boxes = ctrls.map((el) => ({ el, r: el.getBoundingClientRect() }));
  const fixed = (el) => { for (; el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).position === 'fixed') return true; return false; };
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el.contains(b.el) || b.el.contains(a.el) || fixed(a.el) !== fixed(b.el)) continue;
    const gx = Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right), gy = Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom);
    const name = (e) => (e.className && e.className.baseVal === undefined ? e.className : e.tagName) + ':' + (e.textContent || '').trim().slice(0, 18);
    if ((gx < 0 && gy < 0)) out.touching.push('OVERLAP ' + name(a.el) + ' | ' + name(b.el));
    else if ((gx < 4 && gy < 0 && gx > -1) || (gy < 4 && gx < 0 && gy > -1)) out.touching.push('TOUCH(' + Math.round(Math.max(gx, gy)) + ') ' + name(a.el) + ' | ' + name(b.el));
  }
  document.querySelectorAll('#app *').forEach((el) => { if (!vis(el)) return; const r = el.getBoundingClientRect(); if (r.right > innerWidth + 1 && !el.closest('table, .tbl, [style*=overflow]')) out.clipped.push('offscreen ' + el.className + ' ' + (el.textContent || '').trim().slice(0, 20)); });
  out.touching = out.touching.slice(0, 25); out.clipped = out.clipped.slice(0, 10);
  return out;
}
(async () => {
  const { chromium } = require('/tmp/pw/node_modules/playwright');
  const server = await start();
  const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-sandbox'] });
  const sizes = (process.env.SIZES || '360x800,390x844,1280x800').split(',').map((s) => s.split('x').map(Number));
  const schemes = (process.env.SCHEMES || 'light,dark').split(',');
  const views = (process.env.VIEWS || 'login,needs,agenda,promises,briefing,impact,settings,users').split(',');
  const report = [];
  try {
    for (const [w, h] of sizes) for (const scheme of schemes) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: w < 600, deviceScaleFactor: 1, colorScheme: scheme });
      const page = await ctx.newPage();
      await page.goto(B + '/admin', { waitUntil: 'networkidle' });
      await page.waitForSelector('#staff-user');
      await page.waitForTimeout(500);
      const tag = w + 'x' + h + '-' + scheme;
      if (views.includes('login')) {
        await page.screenshot({ path: path.join(OUT, 'login-' + tag + '.png'), fullPage: true });
        report.push(tag + ' login ' + JSON.stringify(await page.evaluate(audit)));
      }
      await page.click('[data-act=fill][data-who=padma]');
      await page.click('[data-testid=signin]');
      await page.waitForSelector('header, .d-top', { timeout: 10000 });
      await page.waitForTimeout(900);
      for (const v of views.filter((x) => x !== 'login')) {
        await page.evaluate((x) => { location.hash = '#/' + x; }, v);
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(OUT, v + '-' + tag + '.png'), fullPage: true, clip: { x: 0, y: 0, width: w, height: Math.min(h * 1.7, await page.evaluate(() => document.documentElement.scrollHeight)) } });
        report.push(tag + ' ' + v + ' ' + JSON.stringify(await page.evaluate(audit)));
      }
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  fs.writeFileSync(path.join(OUT, 'audit.txt'), report.join('\n'));
  console.log(report.map((l) => l.length > 700 ? l.slice(0, 700) + '…' : l).join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
