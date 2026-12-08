/* Pixel Blade — offline app shell and runtime cache.
   Bump CACHE_VERSION whenever the app shell/cache strategy changes. */
'use strict';

const CACHE_VERSION = 'pixelblade-pvp-v15';
const APP_CACHE = CACHE_VERSION + '-app';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';
const PEER_CACHE = CACHE_VERSION + '-peer';
const PEER_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const TREE_RUNTIME_URLS = ["https://unpkg.com/three@0.128.0/examples/js/loaders/DRACOLoader.js","https://unpkg.com/three@0.128.0/examples/js/loaders/GLTFLoader.js","https://unpkg.com/three@0.128.0/examples/js/libs/draco/gltf/draco_decoder.js","https://unpkg.com/three@0.128.0/examples/js/libs/draco/gltf/draco_wasm_wrapper.js","https://unpkg.com/three@0.128.0/examples/js/libs/draco/gltf/draco_decoder.wasm"];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    const base = self.registration.scope;
    await cache.addAll([base, base + 'index.html', base + 'assets/warrior.glb', base + 'assets/nature/ConiferTree001_LOD2.opt.glb', base + 'assets/nature/Tree+1.opt.glb', base + 'assets/nature/lroc_color_2k.jpg', base + 'assets/nature/grassy.png', base + 'assets/nature/path.png']);
    // Cache the matching r128 GLTF/Draco runtime so compressed tree assets also work offline.
    for (const url of TREE_RUNTIME_URLS) {
      try {
        const response = await fetch(url, { mode: 'cors', cache: 'reload' });
        if (response && response.ok) await cache.put(url, response);
      } catch (_) {
        // Keep installation available if the CDN is temporarily unreachable.
      }
    }
    // PeerJS is an optional enhancement for multiplayer. Cache an opaque
    // no-cors response too, so its classic script can still load offline.
    try {
      const response = await fetch(PEER_URL, { mode: 'no-cors', cache: 'reload' });
      if (response && (response.type === 'opaque' || response.ok)) {
        const peerCache = await caches.open(PEER_CACHE);
        await peerCache.put(PEER_URL, response);
      }
    } catch (_) {
      // The app itself can still be installed if the CDN is temporarily down.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([APP_CACHE, RUNTIME_CACHE, PEER_CACHE]);
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key.startsWith('pixelblade-pvp-') && !keep.has(key)
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // PeerJS: use the cached library immediately when available, otherwise
  // fetch it and save it for the next offline launch.
  if (url.href === PEER_URL) {
    event.respondWith((async () => {
      const cache = await caches.open(PEER_CACHE);
      const cached = await cache.match(PEER_URL);
      if (cached) {
        fetch(request).then(response => {
          if (response && (response.type === 'opaque' || response.ok)) {
            cache.put(PEER_URL, response.clone());
          }
        }).catch(() => {});
        return cached;
      }
      try {
        const response = await fetch(request);
        if (response && (response.type === 'opaque' || response.ok)) {
          await cache.put(PEER_URL, response.clone());
        }
        return response;
      } catch (error) {
        return new Response('PeerJS is unavailable offline. Single-player mode can still run.', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // The GLTF/Draco runtime is explicitly cached for offline tree decoding.
  if (TREE_RUNTIME_URLS.includes(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(APP_CACHE);
      const cached = await cache.match(url.href);
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok) await cache.put(url.href, response.clone());
      return response;
    })());
    return;
  }

  // Only handle this game's own origin; do not interfere with other CDNs.
  if (url.origin !== self.location.origin) return;

  // Navigation: try the latest deployed game first, then use the saved shell.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(APP_CACHE);
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) {
          await cache.put(self.registration.scope, response.clone());
          await cache.put(self.registration.scope + 'index.html', response.clone());
        }
        return response;
      } catch (_) {
        return (await cache.match(request)) ||
          (await cache.match(self.registration.scope)) ||
          (await cache.match(self.registration.scope + 'index.html'));
      }
    })());
    return;
  }

  // Runtime same-origin assets: network-first refresh with cached fallback.
  event.respondWith((async () => {
    const cache = await caches.open(RUNTIME_CACHE);
    try {
      const response = await fetch(request);
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    } catch (_) {
      const cached = await cache.match(request);
      if (cached) return cached;
      // Also honor the dedicated Asset Downloader and Map Downloader packs.
      const downloaded = await caches.match(request);
      if (downloaded) return downloaded;
      const appCache = await caches.open(APP_CACHE);
      const appCached = await appCache.match(request);
      if (appCached) return appCached;
      throw _;
    }
  })());
});
