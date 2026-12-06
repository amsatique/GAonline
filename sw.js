// Service worker : le jeu reste jouable hors ligne une fois chargé.
// - Page (navigation) : réseau d'abord, pour recevoir tout de suite une nouvelle version ; cache si hors ligne.
// - Le reste (scripts versionnés ?v=…, images, cartes, sons) : cache d'abord, puis réseau, et mise en cache au passage.
// Le numéro de version arrive dans l'URL d'enregistrement (sw.js?v=…) : une nouvelle version installe un nouveau cache.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = `gaonline-${VERSION}`;
const CORE = ['./', 'manifest.webmanifest', 'assets/title/title-screen.png',
  ...['styles.css', 'data.js', 'engine.js', 'ai.js', 'card-download.js', 'mapgen.js', 'game.js'].map(file => `${file}?v=${VERSION}`)];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('gaonline-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/ws')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone(); caches.open(CACHE).then(cache => cache.put('./', copy)); return response;
    }).catch(() => caches.match('./')));
    return;
  }
  event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => {
    if (response.ok && response.type === 'basic') { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); }
    return response;
  })));
});
