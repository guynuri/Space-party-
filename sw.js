// Network-first service worker: always fetch fresh files (re-checking past the browser's HTTP cache, which
// GitHub Pages sets to 10 minutes), and fall back to the cache only when offline.
const CACHE = 'space-party-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = e.request.mode === 'navigate' ? new Request(url.href, { cache: 'no-cache' }) : new Request(e.request, { cache: 'no-cache' });
  const keep = !url.pathname.includes('/data/t/'); // topic files are big and only useful online
  e.respondWith(fetch(fresh).then(res => {
    if (keep && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
