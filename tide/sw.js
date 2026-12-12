const CACHE = 'tide-runner-renewal-11';
const SCOPE = self.registration.scope;
const HOME = new URL('./', SCOPE).href;
const PRECACHE = [
  HOME, './index.html', './manifest.webmanifest', './icons/icon-192.png',
  './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon-180.png',
  './art/kelp-sub.webp', './art/kelp.webp', './art/reef.webp', './art/abyss.webp', './art/limestone.webp',
  './art/jelly.webp', './art/nautilus.webp', './art/shadow.webp',
  './art/kelp-maze.webp', './art/coral-rift.webp', './art/current-gate.webp',
  './art/basalt-drop.webp', './art/lightless-trench.webp', './art/abyssal-edge.webp',
  './art/reef-spike.webp', './art/reef-cutter.webp', './art/reef-mine.webp',
  './art/manta-ivory.webp', './art/manta-reef.webp', './art/manta-abyss.webp',
  './art/foreground-kelp.webp', './art/foreground-reef.webp', './art/foreground-abyss.webp',
  './fonts/tide-text.woff', './fonts/tide-text-bold.woff', './fonts/tide-heading.woff'
].map(path => new URL(path, SCOPE).href);
const ASSETS = new Set(PRECACHE);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('tide-runner-renewal-') && key !== CACHE)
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
