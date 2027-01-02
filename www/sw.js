// Offline support: caches the game and the eye-tracking files after the first visit.
// Duel and the leaderboard still need a connection.
const CACHE = 'staredown-v7';
const CORE = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png", "config.js", ...["core","monsters","eyes","sound","game","calibration","daily","duel","draw","recorder","main"].map(n => "js/" + n + ".js")];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.includes('/api/') || url.pathname.endsWith('/ws')) return;
  const isLib = url.pathname.includes('/vendor/');
  if (isLib) {
    // bundled eye-tracker library + model: cache first (they never change)
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
    })));
  } else if (url.origin === location.origin) {
    // the game itself: network first so updates show up, cache when offline
    e.respondWith(fetch(e.request).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
    }).catch(() => caches.match(e.request)));
  }
});
