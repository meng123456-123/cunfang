const CACHE = 'cunfang-v102';
const ASSETS = ['./','./index.html','./manifest.webmanifest','./apple-touch-icon.png','./assets/icon-192.png','./assets/icon-512.png'];

/* 兜底页：网络和缓存都拿不到时也不留白屏，自动再试一次 */
const FALLBACK = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
+ '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
+ '<title>东西在哪儿</title><style>'
+ 'html,body{height:100%;margin:0}body{background:#fdf8f5;color:#2b2320;'
+ 'font:15px/1.7 -apple-system,"PingFang SC",system-ui,sans-serif;'
+ 'display:flex;align-items:center;justify-content:center;text-align:center;padding:24px}'
+ '.ring{width:26px;height:26px;margin:0 auto 14px;border-radius:50%;'
+ 'border:2.5px solid #f0e4dc;border-top-color:#e2503a;animation:s .8s linear infinite}'
+ '@keyframes s{to{transform:rotate(360deg)}}'
+ 'p{margin:0;font-weight:700}b{display:block;margin-top:6px;font-size:12.5px;color:#8a7a70;font-weight:400}'
+ '</style></head><body><div><div class="ring"></div><p>正在载入最新版本…</p>'
+ '<b>马上就好，不用关掉</b></div>'
+ '<script>setTimeout(function(){location.replace(location.pathname);},1200)<\/script>'
+ '</body></html>';

function fallbackHTML(){
  return new Response(FALLBACK,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}

self.addEventListener('install', e=>{
  e.waitUntil((async()=>{
    // 先把新缓存装满，再让新版本接管，避免中间出现“缓存已清空、新页面还没到”的空窗
    for(let i=0;i<3;i++){
      try{ const c = await caches.open(CACHE); await c.addAll(ASSETS); break; }
      catch(err){ await new Promise(r=>setTimeout(r,1200)); }
    }
    try{ await self.skipWaiting(); }catch(err){}
  })());
});

self.addEventListener('activate', e=>{
  e.waitUntil((async()=>{
    try{
      // 只有新缓存真的装进了页面，才删旧版缓存；否则保留旧版，网络抖时还能打开
      const cur = await caches.open(CACHE);
      const hasShell = await cur.match('./index.html');
      if(hasShell){
        const ks = await caches.keys();
        await Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
      }
    }catch(err){}
    try{ await self.clients.claim(); }catch(err){}
  })());
});

self.addEventListener('message', e=>{
  const d=e.data||{};
  if(d.type==='SKIP_WAITING'){ self.skipWaiting(); }
  if(d.type==='GET_VERSION'){ e.source && e.source.postMessage({type:'VERSION',version:CACHE}); }
});

async function shell(){
  return (await caches.match('./index.html')) || (await caches.match('./'));
}

self.addEventListener('fetch', e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==location.origin)return;

  // 页面导航：网络优先并绕过本地 HTTP 缓存；失败才回落缓存；再失败给兜底页，绝不留白
  if(req.mode==='navigate'){
    const force = url.search.indexOf('t=') > -1;   // 点「刷新」才带 t=，才强制走网络
    e.respondWith((async()=>{
      // 平时打开：缓存里有的先秒出来，同时在后台悄悄拿新版，下次打开就是新的
      if(!force){
        const s = await shell();
        if(s){
          fetch(req).then(r=>{
            if(r && r.ok) caches.open(CACHE).then(c=>c.put('./index.html', r.clone())).catch(()=>{});
          }).catch(()=>{});
          return s;
        }
      }
      // 点刷新 / 首次没有缓存：网络优先并绕过本地缓存，拿到的一定是最新版
      try{
        const r = await fetch(req,{cache:'reload'});
        if(r && r.ok){
          try{ const c = await caches.open(CACHE); await c.put('./index.html', r.clone()); }catch(err){}
          return r;
        }
        const s = await shell();
        return s || fallbackHTML();
      }catch(err){
        const s = await shell();
        return s || fallbackHTML();
      }
    })());
    return;
  }

  e.respondWith(
    caches.match(req).then(r=>r||fetch(req).then(res=>{
      if(res && res.ok){
        const cp=res.clone(); caches.open(CACHE).then(c=>c.put(req,cp)).catch(()=>{});
      }
      return res;
    }).catch(()=>r))
  );
});
