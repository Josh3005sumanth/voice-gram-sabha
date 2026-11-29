'use strict';
/*
 * Voice Gram Sabha — server entry point.
 * `node server.js` (or `docker compose up`) and open http://localhost:3000
 */
const http = require('http');
const path = require('path');
const { Router, send, readJson, serveStatic } = require('./src/http');
const { Store } = require('./src/store');
const { seed } = require('./src/seed');
const { register } = require('./src/routes');
const ai = require('./src/ai');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PUBLIC = path.join(__dirname, 'public');
const SHARED = path.join(__dirname, 'shared');

const store = new Store(DATA_DIR);
if (store.isEmpty || process.env.RESEED === 'true') {
  const r = seed(store);
  console.log(`[seed] loaded ${r.requests} sample requests in ${r.groups} issues`);
}

const router = new Router();
register(router, store);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    const match = router.match(req.method, url.pathname);
    if (match) {
      const body = req.method === 'POST' ? await readJson(req) : {};
      return await match.handler(req, res, { params: match.params, query: url.searchParams, body });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    // Pretty URLs: / = landing for judges, /app = villager app, /admin = sarpanch, /demo = guided demo.
    const pages = { '/': '/landing.html', '/app': '/index.html', '/admin': '/admin.html', '/demo': '/demo.html' };
    if (pages[url.pathname]) return serveStatic(req, res, PUBLIC, pages[url.pathname], { maxAge: 60 }) || send(res, 404, 'Not found');
    if (url.pathname.startsWith('/shared/') && serveStatic(req, res, SHARED, url.pathname.slice(7), { maxAge: 3600 })) return;
    if (url.pathname.startsWith('/audio/') && serveStatic(req, res, store.audioDir, url.pathname.slice(6), { maxAge: 86400 })) return;
    if (serveStatic(req, res, PUBLIC, url.pathname, { maxAge: 60 })) return;
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' });
    send(res, 404, 'Not found');
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[error]', req.method, url.pathname, err);
    if (!res.headersSent) send(res, status, { error: err.message });
  }
});

server.listen(PORT, async () => {
  await ai.probeOllama(true);
  setInterval(() => ai.probeOllama(true), 30000).unref();
  const s = ai.status();
  console.log(`Voice Gram Sabha running on http://localhost:${PORT}  (villager: /app, sarpanch: /admin, demo: /demo, PIN ${!process.env.ADMIN_PIN || process.env.ADMIN_PIN === '1234' ? '1234 (demo)' : 'custom from env'})`);
  const ollamaNote = s.ollama ? ` (Ollama at ${s.ollama.url}: ${s.ollama.up ? 'reachable' : 'not reachable'})` : '';
  console.log(`[ai] LLM: ${s.llm || 'none → keyword classifier'}${ollamaNote} | Sarvam: ${s.sarvam ? 'on' : 'key not set → browser speech'}`);
});

const shutdown = () => { store.flush(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
