/* Offline cache: serve the app from the cache, refresh it from the network in the background. */
const CACHE = 'habits-v36';
const FILES = ['./', 'index.html', 'styles.css', 'fonts/nunito.woff2', 'fonts/hello.woff2', 'themes.js', 'biology.js', 'scenes.js', 'patterns.js', 'insights.js', 'groups.js', 'steady.js', 'late.js', 'pad.js', 'drag.js', 'swipe.js', 'days.js', 'charts.js', 'review.js', 'picture.js', 'time.js', 'tally.js', 'points.js', 'hello.js', 'finish.js', 'app.js', 'firebase-config.js', 'cloud.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('habits-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
