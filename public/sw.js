const SHELL_CACHE = 'animo-shell-v1';
const FONT_CACHE = 'animo-fonts-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== FONT_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (url.origin === self.location.origin) {
    const isNav =
      req.mode === 'navigate' ||
      url.pathname === '/' ||
      url.pathname === '/index.html';

    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cacheKey = isNav ? '/' : url.pathname;
      const cached =
        (await cache.match(cacheKey)) ||
        (isNav ? await cache.match('/index.html') : null);

      const netFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            cache.put(cacheKey, res.clone()).catch(() => {});
            if (isNav) {
              cache.put('/index.html', res.clone()).catch(() => {});
            }
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(netFetch);
        return cached;
      }

      const netRes = await netFetch;
      if (netRes) return netRes;
      return new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    })());
    return;
  }

  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch (e) {
        if (url.origin === 'https://fonts.googleapis.com') {
          return new Response('', {
            status: 200,
            headers: { 'Content-Type': 'text/css; charset=utf-8' },
          });
        }
        return Response.error();
      }
    })());
  }
});
