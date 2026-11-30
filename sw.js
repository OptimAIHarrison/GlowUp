// Network first, cached copy when offline. Updates from GitHub show up on the next online load.
const CACHE = 'glowup-v5';
const FILES = ['./','index.html','styles.css','js/data.js','js/icons.js','yt.html','fonts/BricolageGrotesque-Bold.ttf','fonts/DMSans.ttf','js/figure.js','js/store.js','js/player.js','js/app.js','js/sync.js','manifest.webmanifest','favicon.svg','favicon.ico','icon-maskable-512.png','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request)));
});
