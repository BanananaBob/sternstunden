// Service Worker: Sternstunden startet sofort und auch ohne Empfang.
// Jede Fassung hat ihren eigenen Speicher (__VERSION__ setzt werkzeuge/bauen.sh ein).
// Kreis-Abgleich, Wetter und Adresssuche laufen immer direkt übers Netz.
const APP = 'sternstunden-__VERSION__';
const DATEIEN = ['./', 'index.html', 'app.js', 'kreis.js', 'weiser.js', 'magnet.js', 'himmel.js', 'astronomy.js', 'orte.js',
  'manifest.json', 'fonts/figtree.woff2', 'fonts/newsreader.woff2', 'fonts/newsreader-kursiv.woff2', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then((c) => c.addAll(DATEIEN.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('sternstunden-') && k !== APP) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(APP);
    const alt = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html'));
    return alt || fetch(e.request);
  })());
});
