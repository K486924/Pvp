const CACHE_NAME='pvp-offline-v6';
const OFFLINE_FILES=[
  './index.html','./manifest.json','./assets/pvp-icon.svg','./assets/pvp-icon-192.png','./assets/pvp-icon-512.png',
  './assets/glb/tree/blade.glb','./assets/glb/tree/tree1.glb','./assets/grass/grass.png',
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
const ALLOWED_HOSTS=new Set(['cdn.jsdelivr.net','raw.githubusercontent.com']);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    for(const file of ['./index.html','./manifest.json','./assets/pvp-icon.svg','./assets/pvp-icon-192.png','./assets/pvp-icon-512.png']){
      try{
        const response=await fetch(file,{cache:'reload'});
        if(response.ok)await cache.put(file,response);
      }catch(error){console.warn('Precache skipped:',file,error);}
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('pvp-offline-')&&key!==CACHE_NAME).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='GET_OFFLINE_MANIFEST'){
    const port=event.ports&&event.ports[0];
    if(port)port.postMessage({cacheName:CACHE_NAME,files:OFFLINE_FILES});
  }
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin&&!ALLOWED_HOSTS.has(url.hostname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const cached=await cache.match(request,{ignoreSearch:true});
    if(request.mode==='navigate'){
      try{
        const fresh=await fetch(request);
        if(fresh.ok)await cache.put(request,fresh.clone());
        return fresh;
      }catch(error){
        return cached||await cache.match(new URL('./index.html',self.registration.scope).href)||Response.error();
      }
    }
    if(cached)return cached;
    try{
      const response=await fetch(request);
      if(response.ok&&(response.type==='basic'||response.type==='cors')){
        await cache.put(request,response.clone()).catch(()=>{});
      }
      return response;
    }catch(error){return cached||Response.error();}
  })());
});
