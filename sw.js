const cachePrefix = 'jianlu:' + self.registration.scope + ':';
const cacheName = cachePrefix + '2.0.0-home-divider';
const shell = new URL('./', self.registration.scope).href;
const assets = [
  shell, './parts.js?v=2.0.0', './apple-touch-icon.png?v=2.0.0', './app.js?v=2.0.0', './app.css?v=2.0.0',
  './expense.js?v=2.0.0', './expense-ui.css?v=2.0.0',
  './storage.js?v=2.0.0', './theme.css?v=2.0.0',
  './manifest.webmanifest?v=2.0.0', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(url => new Request(url, {cache:'reload'})))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => (key.startsWith(cachePrefix) || key === 'jianlu-preview-v2-0-1-b1') && key !== cacheName)
    .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(shell)) return;

  const rootPath = new URL(shell).pathname;
  const path = new URL(request.url).pathname;
  if (request.mode === 'navigate') {
    if (path === rootPath + 'expense.html' || path === rootPath + 'expense') {
      event.respondWith(Response.redirect(shell + '#expense'));
      return;
    }
    if (path !== rootPath && path !== rootPath + 'index.html') return;
    event.respondWith(fetch(request, {cache:'no-store'}).catch(async () => {
      const cache = await caches.open(cacheName);
      return await cache.match(shell) || Response.error();
    }));
    return;
  }

  if (!assets.some(asset => new URL(asset, shell).href === request.url)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(request) || fetch(request)
  ));
});
