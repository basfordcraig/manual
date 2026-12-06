// Writes dist/sw.js: the service worker that makes the installed app work with
// no signal. Run after `vite build` (npm run build does this).
//
// What the worker does:
//   - on install, saves EVERY built file on the phone (the list is made here);
//   - answers every request from that saved copy (cache first), so after the
//     first visit nothing is fetched from the network;
//   - the cache name carries a hash of the files' contents, so a new build gets
//     a new cache and the old one is deleted;
//   - all addresses are relative to sw.js itself, so the app works from any
//     folder on any host.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const SW_NAME = 'sw.js';
const CACHE_PREFIX = 'spring-collection-3d-';

function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('build-sw: dist/index.html not found. Run "vite build" first.');
  process.exit(1);
}

// Host-only files are not part of the app (Netlify reads them, the phone never asks for them).
const SKIP = new Set([SW_NAME, '_headers', '_redirects']);
const files = walk(dist)
  .filter((f) => !SKIP.has(f) && !f.endsWith('.map') && !f.startsWith('.'))
  .sort();

const hash = crypto.createHash('sha256');
let bytes = 0;
for (const f of files) {
  const buf = fs.readFileSync(path.join(dist, f));
  bytes += buf.length;
  hash.update(f).update('\0').update(buf).update('\0');
}
const version = hash.digest('hex').slice(0, 16);

// './' is the folder address itself (what the phone opens); it is the same page as index.html.
const urls = ['./', ...files.map((f) => `./${f.split('/').map(encodeURIComponent).join('/')}`)];

const sw = `// Spring Collection 3D: offline service worker. Written by scripts/build-sw.mjs; do not edit by hand.
const CACHE = ${JSON.stringify(CACHE_PREFIX + version)};
const PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const FILES = ${JSON.stringify(urls, null, 1)};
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
`;

fs.writeFileSync(path.join(dist, SW_NAME), sw);
console.log(`build-sw: dist/${SW_NAME} pre-caches ${files.length} files (${(bytes / 1024).toFixed(0)} kB), cache ${CACHE_PREFIX}${version}`);
