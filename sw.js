'use strict';
const root = self.registration.scope;
const prefix = 'jianlu:' + root + ':';
const cacheName = prefix + 'manual';
const versionPattern = /^\d+\.\d+\.\d+$/;
const localURL = path => new URL(path, root).href;
let installing = null;

async function fetchFile(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(url, {cache: 'no-store', signal: controller.signal});
    if (!response.ok || response.redirected) throw Error('Missing asset');
    const data = await response.blob();
    if (!data.size) throw Error('Empty asset');
    const type = response.headers.get('content-type') || data.type;
    return new Response(data, {headers: {'Content-Type': type}});
  } finally {
    clearTimeout(timer);
  }
}

async function installFiles(cache, expected) {
  const index = await fetchFile(root);
  const html = await index.clone().text();
  const version = html.match(/src="app\.js\?v=(\d+\.\d+\.\d+)"/)?.[1];
  if (!version || (expected && expected !== version)) throw Error('Deployment incomplete');
  const urls = new Set([localURL('icon-192.png'), localURL('icon-512.png')]);
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = localURL(match[1]);
    if (!url.startsWith(root)) throw Error('Unexpected asset origin');
    urls.add(url);
  }
  const files = await Promise.all([...urls].map(async url => {
    const response = await fetchFile(url);
    if (/text\/html/i.test(response.headers.get('content-type'))) throw Error('Invalid asset');
    if (url === localURL('app.js?v=' + version)) {
      const script = await response.clone().text();
      if (!script.includes("const APP_VERSION='" + version + "'")) throw Error('Version mismatch');
    }
    return {url, response};
  }));
  // The previous index still references its own versioned files until this last write.
  await Promise.all(files.map(({url, response}) => cache.put(url, response)));
  await cache.put(root, index);
  try {
    const keys = await cache.keys();
    await Promise.all(keys.filter(key => key.url !== root && !urls.has(key.url))
      .map(key => cache.delete(key)));
  } catch {
    // Cleanup is optional after a successful switch.
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    if (!await cache.match(root)) await installFiles(cache);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  const data = event.data;
  if (!port || data?.type !== 'install-release' || !versionPattern.test(data.version)) return;
  if (installing) {
    port.postMessage({ok: false});
    return;
  }
  installing = caches.open(cacheName).then(cache => installFiles(cache, data.version))
    .then(() => port.postMessage({ok: true}), () => port.postMessage({ok: false}))
    .finally(() => { installing = null; });
  event.waitUntil(installing);
});

async function cachedFile(key, request) {
  try {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(key);
    if (cached) return cached;
  } catch {
    return fetch(request);
  }
  return fetch(request);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(root)) return;
  const url = new URL(request.url);
  if (url.pathname === new URL('version.json', root).pathname) return;
  if (request.mode === 'navigate') {
    const path = url.pathname.slice(new URL(root).pathname.length);
    if (path === 'expense.html' || path === 'expense') {
      event.respondWith(Response.redirect(root + '#expense'));
    } else if (path === '' || path === 'index.html') {
      event.respondWith(cachedFile(root, request));
    }
    return;
  }
  event.respondWith(cachedFile(request, request));
});
