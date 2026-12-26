const CACHE = 'cunfang-v32';
const ASSETS = ['./','./index.html','./manifest.webmanifest','./apple-touch-icon.png','./assets/icon-192.png','./assets/icon-512.png'];

self.addEventListener('install', e=>{
  self.skipWaiting();                     // 新版本不等旧页面关闭，立刻待命
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));
});
self.addEventListener('activate', e=>{
  e.waitUntil((async()=>{
    const ks = await caches.keys();
    await Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();            // 立刻接管现有页面
  })());
});
self.addEventListener('message', e=>{
  const d=e.data||{};
  if(d.type==='SKIP_WAITING'){ self.skipWaiting(); }
  if(d.type==='GET_VERSION'){ e.source && e.source.postMessage({type:'VERSION',version:CACHE}); }
});
self.addEventListener('fetch', e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==location.origin)return;
  // 页面导航：网络优先并强制绕过本地 HTTP 缓存，保证推完就能拿到新页面
  if(req.mode==='navigate'){
    e.respondWith(
      fetch(req,{cache:'reload'}).then(r=>{
        if(r && r.ok){
          const cp=r.clone(); caches.open(CACHE).then(c=>c.put('./index.html',cp)).catch(()=>{});
          return r;
        }
        return caches.match('./index.html').then(c=>c || r);
      }).catch(()=>caches.match('./index.html').then(r=>r||caches.match('./')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(r=>r||fetch(req).then(res=>{
      const cp=res.clone(); caches.open(CACHE).then(c=>c.put(req,cp)); return res;
    }).catch(()=>r))
  );
});
