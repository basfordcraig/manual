// Spring Collection 3D: offline service worker. Written by scripts/build-sw.mjs; do not edit by hand.
const CACHE = "spring-collection-3d-brokenbrokenbrok";
const PREFIX = "spring-collection-3d-";
const FILES = [
 "./",
 "./assets/index-V2V2V2V2.js",
 "./assets/style-Crfe-9W7.css",
 "./icons/icon-192.png",
 "./icons/icon-512.png",
 "./icons/icon-maskable-512.png",
 "./icons/icon.svg",
 "./index.html",
 "./manifest.webmanifest"
];
const INDEX = new URL('./index.html', self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((u) => new Request(new URL(u, self.location).href, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only this app's own files are ever answered; nothing else is touched.
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // Matched by address only: a "?query" is ignored, and so is any Vary header the host sent
      // (some hosts send "Vary: Origin", which would otherwise hide the saved copy).
      const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const page = await cache.match(INDEX, { ignoreVary: true });
        if (page) return page;
      }
      try {
        return await fetch(req);
      } catch (err) {
        return new Response('Offline, and this file was not saved on the phone.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    }),
  );
});
