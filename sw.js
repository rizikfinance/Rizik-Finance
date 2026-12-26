const CACHE='rizik-finance-v11';
const APP_SCOPE='/Rizik-Finance/';
const CORE=[APP_SCOPE,APP_SCOPE+'index.html',APP_SCOPE+'style.css',APP_SCOPE+'app.js',APP_SCOPE+'supabase.js',APP_SCOPE+'config.js',APP_SCOPE+'manifest.json',APP_SCOPE+'icon-180.png',APP_SCOPE+'icon-192.png',APP_SCOPE+'icon-512.png'];
const FRESH=[APP_SCOPE,APP_SCOPE+'index.html',APP_SCOPE+'style.css',APP_SCOPE+'app.js',APP_SCOPE+'sw.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET') return;
  const url=new URL(e.request.url);
  if(url.origin!==self.location.origin) return;
  const isFresh=FRESH.some(path=>url.pathname===path||url.pathname.endsWith(path.replace(APP_SCOPE,'')));
  if(e.request.mode==='navigate'||isFresh){
    e.respondWith(fetch(e.request).then(res=>{
      if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});}
      return res;
    }).catch(()=>caches.match(e.request).then(hit=>hit||caches.match(APP_SCOPE+'index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(res=>{
    if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});}
    return res;
  }).catch(()=>caches.match(APP_SCOPE+'index.html'))));
});
