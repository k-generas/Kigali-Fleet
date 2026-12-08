const SHELL_CACHE = 'modokalinka-shell-v1';
const BOOKING_SYNC_TAG = 'modokalinka-booking-sync';
const PRECACHE_URLS = ['/', '/index.html', '/favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('modokalinka-') && k !== SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws')) return;

  // Network-first for HTML navigation so fresh deploys load cleanly, falling back to cached shell offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Stale-while-revalidate for static bundles, styles, images, and fonts
  if (
    url.pathname.startsWith('/assets/') ||
    /\.(js|css|png|jpg|jpeg|webp|svg|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});

let pendingSyncResolver = null;

self.addEventListener('sync', (event) => {
  if (event.tag !== BOOKING_SYNC_TAG) return;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (!clients || clients.length === 0) {
        return undefined;
      }
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingSyncResolver = null;
          resolve(undefined);
        }, 15000);

        pendingSyncResolver = () => {
          clearTimeout(timer);
          pendingSyncResolver = null;
          resolve(undefined);
        };

        for (const client of clients) {
          client.postMessage({ type: 'MODOKALINKA_FLUSH_BOOKING_QUEUE' });
        }
      });
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'MODOKALINKA_SYNC_ACK' && typeof pendingSyncResolver === 'function') {
    pendingSyncResolver();
  }
});
