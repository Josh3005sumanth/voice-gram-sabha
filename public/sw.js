/* Cache the villager shell and prompt recordings so a return visit still speaks offline. */
const VERSION = 'vgs-shell-2';
const SHELL = [
  '/app', '/manifest.webmanifest', '/favicon.ico',
  '/css/tokens.css', '/css/components.css', '/css/screens.css', '/css/app.css',
  '/js/icons.js', '/js/audio.js', '/js/recorder.js', '/js/outbox.js', '/js/app.js',
  '/shared/catalog.js',
  '/audio/silence.mp3', '/audio/chime.mp3', '/audio/beep-start.mp3', '/audio/beep-stop.mp3',
  '/img/icon.svg', '/img/icon-192.png', '/img/favicon.svg',
  '/fonts/NotoSansTelugu.woff2', '/fonts/NotoSansDevanagari.woff2', '/fonts/Poppins-SemiBold.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/audio/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/img/') || url.pathname.startsWith('/css/')) {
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
