
const CACHE_NAME = 'guardianlink-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/index.css',
  '/favicon.ico'
];

// Install: cache only the critical, production-ready assets.
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS).catch(() => undefined))
  );
});

// Activate: remove old caches and take control immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
          return Promise.resolve();
        })
      )
    ).then(() => self.clients.claim())
  );
});

// Fetch: try cache first, fall back to network, then cache dynamic responses where appropriate
self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Ignore non-GET requests
  if (req.method !== 'GET') return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          // Only cache successful same-origin GETs for better privacy
          try {
            const cloned = res.clone();
            if (req.url.startsWith(self.location.origin) && res.ok) {
              caches.open(CACHE_NAME).then((cache) => cache.put(req, cloned));
            }
          } catch (e) {
            // ignore caching errors
          }
          return res;
        })
        .catch(() => caches.match('/index.html'));
    })
  );
});

// Simulated Background Sync for SOS (keeps existing behavior)
self.addEventListener('sync', (event) => {
  if (event.tag === 'wearable-sos-trigger') {
    event.waitUntil(
      self.registration.showNotification('GuardianLink SOS', {
        body: 'EMERGENCY TRIGGERED: Broadcasting location to responders.',
        vibrate: [500, 200, 500],
        tag: 'sos-alert'
      })
    );
  }
});
