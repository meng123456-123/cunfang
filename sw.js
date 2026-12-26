const CACHE = 'cunfang-v28';
const ASSETS = ['./','./index.html','./manifest.webmanifest','./apple-touch-icon.png','./assets/icon-192.png','./assets/icon-512.png'];

self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));
});
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));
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
  // 页面导航：网络优先，但只在成功(2xx)时更新缓存；404/500 或断网一律回落本地壳
  if(req.mode==='navigate'){
    e.respondWith(
      fetch(req).then(r=>{
        if(r && r.ok){
          const cp=r.clone(); caches.open(CACHE).then(c=>c.put('./index.html',cp)).catch(()=>{});
          return r;
        }
        return caches.match('./index.html').then(c=>c || r);
      }).catch(()=>caches.match('./index.html').then(r=>r||caches.match('./')))
    );
    return;
  }
  // 其他静态资源：缓存优先
  e.respondWith(
    caches.match(req).then(r=>r||fetch(req).then(res=>{
      const cp=res.clone(); caches.open(CACHE).then(c=>c.put(req,cp)); return res;
    }).catch(()=>r))
  );
});
