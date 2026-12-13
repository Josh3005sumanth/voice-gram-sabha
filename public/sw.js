/* Offline shell for the villager app.
   CSS and JS are network-first. A cache-first stylesheet kept the console
   on a pre-Settings site.css after deploy, because this worker's scope is
   the whole origin. VERSION changes every release so activate drops old caches. */
const VERSION = 'vgs-2026-12-13.9';
const SHELL = [
  '/app', '/manifest.webmanifest', '/favicon.ico',
  '/css/tokens.css?v=2026-12-13.2', '/css/components.css?v=2026-12-13.2', '/css/screens.css?v=2026-12-13.2', '/css/app.css?v=2026-12-13.2', '/css/flagship.css?v=2026-12-13.2',
  '/js/icons.js', '/js/audio.js', '/js/recorder.js', '/js/outbox.js', '/js/app.js',
  '/shared/catalog.js',
  '/audio/silence.mp3', '/audio/chime.mp3', '/audio/beep-start.mp3', '/audio/beep-stop.mp3',
  '/img/icon.svg', '/img/icon-192.png', '/img/favicon.svg',
  '/fonts/NotoSansTelugu.woff2', '/fonts/NotoSansDevanagari.woff2', '/fonts/Poppins-SemiBold.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const CODE = (pathname) => pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/shared/') || pathname === '/sw.js' || pathname === '/app' || pathname === '/admin' || pathname.endsWith('.html') || pathname.endsWith('.webmanifest');

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (CODE(url.pathname)) {
    event.respondWith((async () => {
      try {
        const res = await fetch(event.request);
        if (res.ok) caches.open(VERSION).then((cache) => cache.put(event.request, res.clone())).catch(() => {});
        return res;
      } catch (e) {
        const cached = await caches.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        if (url.pathname === '/app' || url.pathname === '/admin') return (await caches.match('/app')) || Promise.reject(e);
        throw e;
      }
    })());
    return;
  }
  if (url.pathname.startsWith('/audio/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/img/')) {
    event.respondWith(caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(event.request);
      const net = fetch(event.request).then((res) => {
        if (res.ok) cache.put(event.request, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request).then((hit) => hit || caches.match('/app'))));
});
