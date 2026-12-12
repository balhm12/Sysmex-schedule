const CACHE = 'orbit-runner-1';
const SCOPE = self.registration.scope;
const HOME = new URL('./', SCOPE).href;
const PRECACHE = [
  HOME, './index.html', './manifest.webmanifest',
  './icons/apple-touch-icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './icons/maskable-512.png', './art/accretion-disk.webp', './art/asteroid-belt.webp',
  './art/distortion-tunnel.webp', './art/event-horizon.webp', './art/gravity-lens.webp',
  './art/limestone.webp', './art/lunar-orbit.webp', './art/orbital-cover.webp',
  './art/orbiter-abyss.webp', './art/orbiter-ivory.webp', './art/orbiter-reef.webp',
  './art/reef-cutter.webp', './art/reef-mine.webp', './art/reef-spike.webp',
  './art/ringed-giant.webp', './art/singularity.webp', './art/stardust.webp',
  './art/wormhole-exit.webp', './art/wormhole-inlet.webp', './art/wormhole.webp',
  './fonts/tide-heading.woff', './fonts/tide-text-bold.woff', './fonts/tide-text.woff',
].map(path => new URL(path, SCOPE).href);
const ASSETS = new Set(PRECACHE);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('orbit-runner-') && key !== CACHE)
      .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;
  const url = new URL(request.url);
  url.search = '';
  if (!ASSETS.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode !== 'navigate') {
      const cached = await cache.match(url.href);
      if (cached) return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(url.href, response.clone());
      return response;
    } catch (error) {
      const fallback = await cache.match(url.href);
      if (fallback) return fallback;
      throw error;
    }
  })());
});
