
const CACHE_NAME = 'guardianlink-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/index.tsx',
  '/App.tsx',
  '/types.ts'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});

// Simulated Background Sync for SOS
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
