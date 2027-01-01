const CACHE="ldk-study-v10-rwanda-time-network-first";
const FILES=["./","./index.html","./styles.css","./app.js","./focus3.js","./library.js","./manifest.json","./assets/ldk-mark.svg"];
self.addEventListener("install",event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);for(const file of FILES){try{const response=await fetch(new Request(file,{cache:"reload"}));if(response.ok)await cache.put(file,response);}catch(error){}}await self.skipWaiting();})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim();})()));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET")return;
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin)return;
 event.respondWith((async()=>{
  try{const response=await fetch(event.request,{cache:"no-store"});if(response&&response.ok){const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());}return response;}
  catch(error){const cached=await caches.match(event.request)||await caches.match("./index.html");if(cached)return cached;throw error;}
 })());
});
