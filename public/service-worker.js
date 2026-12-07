self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keyList) => Promise.all(keyList.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
  );
});

// VERSION: 72274fcc963ad78c
