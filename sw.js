const CACHE_PREFIX = 'lightfit-offline-';
const CACHE_NAME = CACHE_PREFIX + 'v10';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './assets/fonts/lightfit-cute.woff2',
  './assets/fonts/lightfit-marker.woff2',
  './assets/fonts/lightfit-kuaile.woff2',
  './assets/duole/01_idle.gif',
  './assets/duole/02_workout.gif',
  './assets/duole/03_water.gif',
  './assets/duole/04_eat.gif',
  './assets/duole/05_sleep.gif',
  './assets/duole/06_success.gif'
];

const ROOT_URL = new URL('./', self.location.href).href;
const INDEX_URL = new URL('./index.html', self.location.href).href;

function isCacheable(res) {
  return Boolean(res && res.ok && res.type === 'basic');
}

async function precache() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    PRECACHE_URLS.map(async (path) => {
      const target = new URL(path, self.location.href).href;
      const res = await fetch(new Request(target, { cache: 'reload' }));
      if (!res.ok) throw new Error('Failed to precache ' + path + ': ' + res.status);
      await cache.put(target, res);
    })
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precache().then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function refreshPage(cache) {
  try {
    const res = await fetch(new Request(INDEX_URL, { cache: 'no-cache' }));
    if (isCacheable(res)) {
      await cache.put(INDEX_URL, res.clone());
      await cache.put(ROOT_URL, res);
    }
  } catch {
    // Offline or network unavailable; keep serving cached copy.
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match(INDEX_URL)) ||
          (await cache.match(ROOT_URL)) ||
          (await cache.match(req, { ignoreSearch: true }));

        if (cached) {
          event.waitUntil(refreshPage(cache));
          return cached;
        }

        const res = await fetch(req);
        if (isCacheable(res)) {
          await cache.put(INDEX_URL, res.clone());
          await cache.put(ROOT_URL, res.clone());
        }
        return res;
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;

      const res = await fetch(req);
      if (isCacheable(res)) {
        const cleanUrl = url.origin + url.pathname;
        await cache.put(cleanUrl, res.clone());
      }
      return res;
    })()
  );
});
