/* Offline support for the subway. Page code and data: network first (edits show up as soon as there's signal),
   cached copy when there's none. Photos and Leaflet: cache first. OSM map tiles: the ones you've seen, kept. */
const SHELL = 'nyc26-shell-v2';
const MEDIA = 'nyc26-media-v1';
const TILES = 'nyc26-tiles-v1';
const KEEP = [SHELL, MEDIA, TILES];
const MAX_TILES = 500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll([
    './', 'style.css', 'app.js', 'data.js', 'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
    '../signature.svg', 'img/hero-800.avif', 'img/hero-800.webp'
  ])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('nyc26-') && !KEEP.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 5000))]);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    return (await cache.match(req, { ignoreSearch: req.mode === 'navigate' })) || (req.mode === 'navigate' ? cache.match('./') : Response.error());
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function tile(req) {
  const cache = await caches.open(TILES);
  const hit = await cache.match(req);
  const fresh = fetch(req).then(async (res) => {
    if (res.ok) {
      await cache.put(req, res.clone());
      const keys = await cache.keys();
      for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
    }
    return res;
  }).catch(() => hit || Response.error());
  return hit || fresh;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'tile.openstreetmap.org') { e.respondWith(tile(req)); return; }
  if (url.origin !== location.origin) return;
  if (/\/(img|vendor)\//.test(url.pathname) || url.pathname.endsWith('.webp') || url.pathname.endsWith('.svg') || url.pathname.endsWith('.png')) {
    e.respondWith(cacheFirst(req, MEDIA));
    return;
  }
  e.respondWith(networkFirst(req));
});
