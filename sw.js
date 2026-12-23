// Bump this version when deploying a change, so old cached app files are replaced.
const VERSION = '2026-12-23-2';
const PREFIX = 'runwear-pwa:' + self.registration.scope + ':';
const CACHE = PREFIX + VERSION;
const ROOT = self.registration.scope;
const files = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const assetURLs = new Set(files.map(file => new URL(file, ROOT).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(files);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const navigation = request.mode === 'navigate' && url.href.startsWith(ROOT);
  const asset = assetURLs.has(url.href);
  if (!navigation && !asset) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request, {cache:'no-cache'});
      if (response.ok && asset) await cache.put(request, response.clone());
      if (response.ok) return response;
      const fallback = await cache.match(request) || (navigation ? await cache.match(new URL('./index.html', ROOT).href) : undefined);
      return fallback || response;
    } catch (error) {
      const fallback = await cache.match(request) || (navigation ? await cache.match(new URL('./index.html', ROOT).href) : undefined);
      if (fallback) return fallback;
      return new Response('Runwear is not cached yet. Reconnect to the internet and reopen the app.', {status:503,headers:{'Content-Type':'text/plain'}});
    }
  })());
});
