const CACHE_NAME = 'wordcross-pwa-2026.12.23.06';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// Install: pre-cache fresh core local assets into the new version cache,
// and WAIT until the user chooses "Update Now" (do not auto-skipWaiting).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_ASSETS.map((asset) =>
          fetch(asset, { cache: 'reload' })
            .then((response) => {
              if (response && response.status === 200) {
                return cache.put(asset, response);
              }
            })
            .catch(() => {
              // Ignore missing optional assets so SW install never fails
            })
        )
      )
    )
  );
});

// Listen for explicit user confirmation to activate the waiting update
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Activate: remove old caches and take control of open clients right away
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((oldName) => caches.delete(oldName))
      )
    ).then(() => self.clients.claim())
  );
});

// Fetch: network-first for same-origin GET requests; bypass external APIs & live multiplayer
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);

  // Do not intercept external CDNs, dictionary APIs, or live 2-player WebSocket/broker traffic
  if (requestUrl.origin !== self.location.origin) return;

  // Bypass cache for explicit version-check probes so startup checks always see the latest release
  if (requestUrl.searchParams.has('vcheck')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  // Cache-first for same-origin app assets so users who decline an update stay on their current version
  // until they explicitly choose to update.
  event.respondWith(
    caches.match(event.request).then((cachedMatch) => {
      if (cachedMatch) return cachedMatch;

      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME)
              .then((cache) => cache.put(event.request, responseClone))
              .catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          // For page navigations while offline (including ?room=... URLs), serve index.html
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return Response.error();
        });
    })
  );
});