
const OFFLINE_FILES=[
  './',
  './index.html',
  './assets/glb/tree/blade.glb',
  './assets/glb/tree/tree1.glb',
  './assets/grass/grass.png',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.core.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js',
  'https://cdn.jsdelivr.net/npm/effekseer-for-web@1.80.8/dist/index.js',
  'https://cdn.jsdelivr.net/npm/effekseer-for-web@1.80.8/dist/effekseer-webgl.js',
  'https://cdn.jsdelivr.net/npm/effekseer-for-web@1.80.8/dist/effekseer-webgl.wasm',
  'https://raw.githubusercontent.com/effekseer/ResourceData/master/samples/00_Basic/Simple_Ribbon_Sword.efkefc',
  'https://raw.githubusercontent.com/effekseer/ResourceData/master/samples/00_Basic/Simple_Ring_Shape2.efkefc',
  'https://raw.githubusercontent.com/effekseer/ResourceData/master/samples/00_Basic/Laser01.efkefc'
];
const CACHE_NAME='pvp-offline-v2';
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    await cache.addAll(['./','./index.html','./game.html','./manifest.json','./assets/pvp-icon.svg','./assets/pvp-icon-192.png','./assets/pvp-icon-512.png']);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k.startsWith('pvp-offline-')&&k!==CACHE_NAME).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='GET_OFFLINE_FILES')event.ports[0]?.postMessage(OFFLINE_FILES);
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin&&!['cdn.jsdelivr.net','raw.githubusercontent.com'].includes(url.hostname))return;

  const isPage=request.mode==='navigate' ||
    (url.origin===self.location.origin && (url.pathname.endsWith('/index.html') || url.pathname.endsWith('/game.html') || url.pathname.endsWith('/manifest.json') || url.pathname.endsWith('/sw.js')));

  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const cached=await cache.match(request,{ignoreSearch:true});
    if(isPage){
      try{
        const fresh=await fetch(request,{cache:'no-cache'});
        if(fresh.ok)await cache.put(request,fresh.clone());
        return fresh;
      }catch(error){
        return cached||Response.error();
      }
    }
    if(cached)return cached;
    try{
      const response=await fetch(request);
      if(response.ok&&(response.type==='basic'||response.type==='cors'))cache.put(request,response.clone()).catch(()=>{});
      return response;
    }catch(error){
      return cached||Response.error();
    }
  })());
});
