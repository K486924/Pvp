const CACHE_NAME='first-reach-assets-v3';
self.addEventListener('install',event=>{self.skipWaiting()});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 const eligible=url.origin===self.location.origin||url.hostname==='cdn.jsdelivr.net';
 if(!eligible)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE_NAME);
  const forceUpdate=request.cache==='no-cache'||request.cache==='reload';
  if(forceUpdate){
   try{const fresh=await fetch(request);if(fresh.ok)await cache.put(request,fresh.clone());return fresh}
   catch(error){const old=await cache.match(request);if(old)return old;throw error}
  }
  const cached=await cache.match(request);
  if(cached)return cached;
  const response=await fetch(request);
  if(response.ok)await cache.put(request,response.clone());
  return response;
 })());
});