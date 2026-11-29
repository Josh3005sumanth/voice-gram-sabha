'use strict';
/*
 * Voice Gram Sabha: server entry point. Zero npm dependencies.
 *   node server.js   (or docker compose up)  ->  http://localhost:3000
 *   /       landing          /app    villager app (mobile PWA)
 *   /admin  panchayat console (demo PIN 1234)   /demo  guided walkthrough
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

// Optional .env next to the app. Real environment variables win. Placeholders are ignored later.
(function loadEnv(file) {
  try {
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i < 1) continue;
      const k = t.slice(0, i).trim();
      if (process.env[k] != null && process.env[k] !== '') continue;
      process.env[k] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  } catch { /* a missing or unreadable .env just means defaults */ }
}(path.join(__dirname, '.env')));
const { Router, send, readJson, serveStatic } = require('./src/http');
const { Store } = require('./src/store');
const { seed } = require('./src/seed');
const { createService } = require('./src/service');
const { register } = require('./src/routes');
const ai = require('./src/ai');
const { version, build } = require('./src/version');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PUBLIC = path.join(__dirname, 'public');
const SHARED = path.join(__dirname, 'shared');
const startedAt = Date.now();

const store = new Store(DATA_DIR);
const SCHEMA = 2;
if (store.isEmpty || process.env.RESEED === 'true' || store.data.schema !== SCHEMA) {
  const r = seed(store);
  store.data.schema = SCHEMA;
  store.flush();
  console.log(`[seed] sample data: ${r.requests} requests, ${r.groups} groups, ${r.villagers} villagers`);
}
const svc = createService(store);
const router = new Router();
register(router, { store, svc, startedAt, reseed: () => { const r = seed(store); store.data.schema = SCHEMA; store.flush(); return r; } });

const PAGES = { '/': 'landing.html', '/app': 'app.html', '/admin': 'admin.html', '/demo': 'demo.html', '/ivr': 'ivr.html' };
const SECURITY = {
  'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // Production: the mic only works over HTTPS, so redirect plain HTTP behind a proxy.
  if (req.headers['x-forwarded-proto'] === 'http' && process.env.FORCE_HTTPS !== 'false') {
    res.writeHead(301, { Location: `https://${req.headers.host}${req.url}` });
    return res.end();
  }
  try {
    const match = router.match(req.method, url.pathname);
    if (match) {
      const body = req.method === 'POST' || req.method === 'DELETE' ? await readJson(req) : {};
      return await match.handler(req, res, { params: match.params, query: url.searchParams, body });
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: { code: 'NOT_FOUND', message_key: 'VP-32' } });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    const page = PAGES[url.pathname.replace(/\/$/, '') || '/'];
    if (page && serveStatic(req, res, PUBLIC, page, { maxAge: 0, headers: { ...SECURITY, 'Cache-Control': 'no-cache' } })) return;
    if (url.pathname === '/sw.js' && serveStatic(req, res, PUBLIC, 'sw.js', { maxAge: 0, headers: { 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' } })) return;
    if (url.pathname.startsWith('/shared/') && serveStatic(req, res, SHARED, url.pathname.slice(8), { maxAge: 0, headers: { 'Cache-Control': 'no-cache' } })) return;
    if (url.pathname.startsWith('/media/') && serveStatic(req, res, store.mediaDir, url.pathname.slice(7), { maxAge: 86400 })) return;
    const long = /^\/(fonts|audio|img)\//.test(url.pathname) ? 7 * 86400 : 0;
    if (serveStatic(req, res, PUBLIC, url.pathname, { maxAge: long, headers: long ? {} : { 'Cache-Control': 'no-cache' } })) return;
    send(res, 404, 'Not found');
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[error]', req.method, url.pathname, err);
    if (!res.headersSent) send(res, status, { error: { code: err.code || 'SERVER_ERROR', message: err.message, message_key: err.messageKey || 'VP-32' } });
  }
});

server.listen(PORT, async () => {
  console.log(`Voice Gram Sabha ${version} (${build}) on http://localhost:${PORT}  villager /app · console /admin (PIN ${process.env.ADMIN_PIN ? 'from env' : '1234 demo'}) · demo /demo`);
  await ai.probeOllama(true);
  const sv = await ai.probeSarvam();
  setInterval(() => ai.probeOllama(true), 30000).unref();
  setInterval(() => ai.probeSarvam(), 30 * 60000).unref();
  const s = ai.status();
  console.log(`[ai] STT: ${s.sarvam ? 'Sarvam saaras:v4' : `browser Web Speech (Sarvam: ${sv})`} · LLM: ${s.llm || 'keyword classifier'} · prompts: pre-recorded`);
});

const shutdown = () => { store.flush(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
