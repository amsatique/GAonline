// Service worker : le jeu reste jouable hors ligne.
// - Page (navigation) : réseau d'abord, pour recevoir tout de suite une nouvelle version ; cache si hors ligne.
// - Code (scripts versionnés ?v=…) : cache de la version, rempli à l'installation.
// - Images et sons (assets/) : un cache à part, conservé d'une version à l'autre. Après l'installation, tout est
//   téléchargé d'avance d'après /asset-list.json (chemin + empreinte du contenu) ; ensuite, seuls les fichiers
//   modifiés ou nouveaux sont retéléchargés. Les sons sont lus par morceaux (requêtes « Range », Safari) : on y
//   répond depuis le cache avec une réponse partielle 206.
// Le numéro de version arrive dans l'URL d'enregistrement (sw.js?v=…) : une nouvelle version installe un nouveau cache.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = `gaonline-${VERSION}`;
const ASSETS = 'gaonline-assets';
const MANIFEST_KEY = '/__asset-manifest__';
const CORE = ['./', 'manifest.webmanifest',
  ...['styles.css', 'data.js', 'engine.js', 'ai.js', 'card-download.js', 'mapgen.js', 'qr.js', 'game.js'].map(file => `${file}?v=${VERSION}`)];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('gaonline-') && key !== CACHE && key !== ASSETS).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
    .then(() => { precacheAssets(); }));
});
// La page le redemande à chaque ouverture : reprend un téléchargement interrompu et récupère les fichiers modifiés.
self.addEventListener('message', event => {
  if (event.data === 'precache-assets') event.waitUntil(precacheAssets());
});

let precaching = null;
function precacheAssets() {
  if (precaching) return precaching;
  precaching = (async () => {
    const response = await fetch('asset-list.json', { cache: 'no-store' });
    if (!response.ok) return;
    const list = await response.json();
    const cache = await caches.open(ASSETS);
    const previous = await cache.match(MANIFEST_KEY).then(r => (r ? r.json() : {})).catch(() => ({}));
    const done = {};
    const todo = [];
    for (const item of list) {
      const key = assetKey(item.path);
      if (previous[item.path] === item.hash && await cache.match(key)) done[item.path] = item.hash;
      else todo.push(item);
    }
    // Quelques téléchargements en parallèle ; le manifeste est enregistré au fur et à mesure pour pouvoir reprendre.
    let index = 0, sinceSave = 0;
    const save = () => cache.put(MANIFEST_KEY, new Response(JSON.stringify(done), { headers: { 'content-type': 'application/json' } }));
    const worker = async () => {
      while (index < todo.length) {
        const item = todo[index++];
        try {
          const file = await fetch(item.path, { cache: 'no-cache' });
          if (file.ok && file.status === 200) { await cache.put(assetKey(item.path), file); done[item.path] = item.hash; }
        } catch { /* hors ligne ou coupure : on réessaiera à la prochaine ouverture */ }
        if (++sinceSave >= 20) { sinceSave = 0; await save(); }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    // Fichiers retirés du jeu : on libère la place.
    const wanted = new Set(list.map(item => assetKey(item.path)));
    for (const request of await cache.keys()) {
      const path = new URL(request.url).pathname;
      if (path !== MANIFEST_KEY && !wanted.has(path)) await cache.delete(request);
    }
    await save();
    const clients = await self.clients.matchAll();
    for (const client of clients) client.postMessage({ t: 'assets-ready', count: Object.keys(done).length, total: list.length });
  })().catch(() => {}).finally(() => { precaching = null; });
  return precaching;
}
function assetKey(path) { return new URL(path, self.registration.scope).pathname; }

// Réponse partielle (206) à une requête « Range » à partir du fichier complet en cache.
async function rangeResponse(request, full) {
  const match = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  const blob = await full.blob();
  if (!match) return new Response(blob, { status: 200, headers: full.headers });
  let start = match[1] === '' ? NaN : Number(match[1]), end = match[2] === '' ? NaN : Number(match[2]);
  if (Number.isNaN(start)) { start = Math.max(0, blob.size - (Number.isNaN(end) ? 0 : end)); end = blob.size - 1; }
  if (Number.isNaN(end) || end >= blob.size) end = blob.size - 1;
  if (start >= blob.size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${blob.size}` } });
  const part = blob.slice(start, end + 1);
  return new Response(part, { status: 206, statusText: 'Partial Content', headers: {
    'content-type': full.headers.get('content-type') || 'application/octet-stream',
    'content-range': `bytes ${start}-${end}/${blob.size}`, 'content-length': String(part.size), 'accept-ranges': 'bytes' } });
}

// Notification « À vous de jouer » (partie en ligne) : un clic ramène sur le jeu.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const client = list.find(c => 'focus' in c);
    return client ? client.focus() : self.clients.openWindow('./');
  }));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/ws') || url.pathname === '/asset-list.json') return;
  if (request.mode === 'navigate') {
    // Seule une vraie page du jeu remplace la copie hors ligne (pas une erreur 404/502 pendant un redéploiement).
    event.respondWith(fetch(request).then(response => {
      if (response.ok && response.type === 'basic') { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put('./', copy)); }
      return response;
    }).catch(() => caches.match('./')));
    return;
  }
  if (url.pathname.includes('/assets/')) {
    // Images et sons : clé sans « ?v=… », le contenu est suivi par empreinte.
    event.respondWith(caches.open(ASSETS).then(async cache => {
      const hit = await cache.match(url.pathname);
      if (hit) return request.headers.has('range') ? rangeResponse(request, hit) : hit;
      const response = await fetch(request);
      if (response.status === 200 && response.type === 'basic') cache.put(url.pathname, response.clone());
      return response;
    }));
    return;
  }
  event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => {
    if (response.ok && response.type === 'basic') { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); }
    return response;
  })));
});
