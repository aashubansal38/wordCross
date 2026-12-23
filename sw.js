/**
 * WordCross Offline Service Worker
 * - Uses a network-first caching strategy for same-origin app files.
 * - Never intercepts cross-origin APIs (Dictionary, Datamuse, MQTT/Firebase multiplayer).
 * - Automatically cleans up outdated caches whenever CACHE_NAME is bumped.
 */

const CACHE_NAME = 'wordcross-pwa-2026.12.23.02';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// Install: pre-cache core local assets and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_ASSETS.map((asset) =>
          cache.add(asset).catch(() => {
            // Ignore missing optional assets so SW install never fails
          })
        )
      )
    )
  );
  self.skipWaiting();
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

  event.respondWith(
    fetch(event.request)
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
        const cachedMatch = await caches.match(event.request);
        if (cachedMatch) return cachedMatch;

        // For page navigations while offline (including ?room=... URLs), serve index.html
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return Response.error();
      })
  );
});