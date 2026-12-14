const SW_CACHE_PREFIX = 'first-reach-sw-';
const SW_CACHE_NAME = 'first-reach-sw-v39';
const LEGACY_GAME_CACHE = 'first-reach-assets-v20';

self.addEventListener('install', event => {
  // Activate the updated worker without waiting for every old tab to close.
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Remove only caches owned by this service worker. The game downloader
    // owns LEGACY_GAME_CACHE, so it must remain available for offline play.
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith(SW_CACHE_PREFIX) && name !== SW_CACHE_NAME)
      .map(name => caches.delete(name)));

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isThreeCdn = url.hostname === 'cdn.jsdelivr.net';
  if (!isSameOrigin && !isThreeCdn) return;

  event.respondWith((async () => {
    const cache = await caches.open(SW_CACHE_NAME);
    const legacyCache = await caches.open(LEGACY_GAME_CACHE);

    const findCachedResponse = async () => {
      const current = await cache.match(request);
      if (current) return current;

      // Preserve offline access to files cached by the game's existing
      // download/update screen before this service-worker version.
      const legacy = await legacyCache.match(request);
      if (legacy) {
        await cache.put(request, legacy.clone());
        return legacy;
      }
      return null;
    };

    const forceUpdate = request.cache === 'no-cache' || request.cache === 'reload';
    const isHtml = request.mode === 'navigate' ||
      (request.headers.get('accept') || '').includes('text/html');

    // Always check the network for page navigations so a newly deployed
    // index.html is not trapped behind an old cached copy.
    const networkFirst = forceUpdate || isHtml;

    if (networkFirst) {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await findCachedResponse();
        if (cached) return cached;
        throw error;
      }
    }

    // Static assets are cache-first for fast repeat loads and offline play.
    const cached = await findCachedResponse();
    if (cached) return cached;

    const response = await fetch(request);
    if (response && response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});