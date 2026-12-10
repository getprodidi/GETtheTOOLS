// Offline cache for GETtheTOOLS static shell and vendored libraries.
const CACHE = 'getthetools-v10';
const PRECACHE = [
  './',
  './index.html',
  './browse/',
  './settings/',
  './assets/css/app.css',
  './assets/favicon.svg',
  './manifest.webmanifest',
  './assets/js/main.js',
  './assets/js/app/registry.js',
  './assets/js/app/i18n.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function freshRequest(request, url) {
  if (request.mode === 'navigate' || /\.(?:js|mjs|css|html?)$/i.test(url.pathname)) {
    return new Request(request, { cache: 'no-cache' });
  }
  return request;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_stats')) return;

  event.respondWith(
    fetch(freshRequest(request, url))
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('./index.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }),
  );
});
