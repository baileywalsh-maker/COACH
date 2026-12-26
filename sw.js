const CACHE = 'coach-v249';
// v132: the food tables and the UK packets sit in their own cache, which is
// kept from one app version to the next. Their file names change only when
// their contents do, so an app update no longer downloads ~7 MB again.
const DATA_CACHE = 'coach-data';
const DATA_ASSETS = ["./foods.96a332b7c2.js", "./packets.e1c06d1f51.txt"];
// The barcode library now ships with the app rather than loading from a CDN,
// so it is a normal first-party asset and cannot fail independently.
const ASSETS = ['./index.html', './manifest.json', './zxing.js', './icon-180.png', './icon-192.png', './icon-512.png', './favicon.svg', './favicon-32.png'];
const EXTRA = [];

self.addEventListener('install', e=>{
  e.waitUntil(
    caches.open(CACHE).then(async c=>{
      await c.addAll(ASSETS);
      // Only the data files this version does not already have are fetched.
      const dc = await caches.open(DATA_CACHE);
      for(const u of DATA_ASSETS){ if(!(await dc.match(u))) await dc.add(u); }
      // Best effort: a third-party fetch failing must not break the install.
      await Promise.all(EXTRA.map(u=>c.add(u).catch(()=>{})));
    }).then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate', e=>{
  e.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>k!==CACHE && k!==DATA_CACHE && k!=='coach-rem').map(k=>caches.delete(k))))
      // Old data files this version no longer uses.
      .then(()=>caches.open(DATA_CACHE)).then(dc=>dc.keys().then(reqs=>Promise.all(reqs.map(r=>{
        const p = './' + new URL(r.url).pathname.split('/').pop();
        return DATA_ASSETS.indexOf(p) >= 0 ? null : dc.delete(r);
      }))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch', e=>{
  const url = new URL(e.request.url);
  if(e.request.method !== 'GET') return;

  // Live data — never cache.
  if(url.hostname.includes('openfoodfacts')) return;

  // App shell (HTML): network-first, so a redeploy lands immediately when online.
  // Falls back to cache when offline.
  const isDoc = e.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/';
  if(isDoc){
    e.respondWith(
      fetch(e.request)
        .then(res=>{
          // fetch() resolves for 402, 404, 503 and every other error status, so
          // without this check a paused host or a billing wall gets cached over
          // the app and served from then on, offline, forever. Only a response
          // the server actually called OK is allowed to replace the shell.
          if(!res || !res.ok) throw new Error('bad shell response ' + (res && res.status));
          const clone = res.clone();
          caches.open(CACHE).then(c=>c.put('./index.html', clone));
          return res;
        })
        // Offline, or the server returned something that is not the app: keep
        // running the last good copy rather than replacing it with an error.
        .catch(()=>caches.match('./index.html').then(hit=> hit || Response.error()))
    );
    return;
  }

  // Data files: named by their contents, so the cached copy is always right.
  const file = './' + url.pathname.split('/').pop();
  if(DATA_ASSETS.indexOf(file) >= 0){
    e.respondWith(caches.open(DATA_CACHE).then(dc=>dc.match(e.request, {ignoreSearch:true}).then(hit=> hit || fetch(e.request).then(res=>{
      if(res && res.ok){ const c = res.clone(); dc.put(e.request, c); }
      return res;
    }))));
    return;
  }

  // Everything else (icons, CDN fonts, libraries): cache-first, refreshed in background.
  e.respondWith(
    caches.match(e.request).then(hit=>{
      const network = fetch(e.request).then(res=>{
        if(res && (res.ok || res.type==='opaque')){
          const clone = res.clone();
          caches.open(CACHE).then(c=>c.put(e.request, clone));
        }
        return res;
      }).catch(()=> hit || Response.error());   // never resolve to undefined
      return hit || network;
    })
  );
});

self.addEventListener('message', e=>{
  if(e.data === 'skipWaiting') self.skipWaiting();
});

// v205: fuel reminders. Jot's reminder helper sends only an id like "f-2026-12-16"; the words
// were written by COACH into the coach-rem cache. iPhone needs every push to show something.
self.addEventListener('push', e=>{
  let d = {}; try{ d = e.data ? e.data.json() : {}; }catch(x){}
  e.waitUntil((async()=>{
    // v218: ONE push handler. There used to be a second, older one (weigh-in) that also ran on
    // every push and showed "undefined", because the helper's message has no title. A push that
    // does carry its own words still shows them.
    if(d.title && !d.id) return self.registration.showNotification(d.title, {body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png'});
    let msg = null;
    try{ const c = await caches.open('coach-rem'); const r = await c.match('./rem/' + (d.kind === 'test' ? 'test' : d.id)); if(r) msg = await r.json(); }catch(x){}
    const ds = (msg && msg.ds) || (/^[fg]-(\d{4}-\d{2}-\d{2})$/.exec(d.id || '') || [])[1] || '';
    const title = msg ? msg.title : (d.kind === 'test' ? 'COACH' : '⚡ Fuel check');
    const body = msg ? msg.body : (d.kind === 'test' ? 'Fuel reminders are working.' : 'Gym soon. Open COACH to see your Fuel Gauge.');
    return self.registration.showNotification(title, {body, tag: d.id || 'coach-fuel', icon: 'icon-192.png', badge: 'icon-192.png', data: {ds}});
  })());
});
self.addEventListener('notificationclick', e=>{
  e.notification.close();
  const ds = (e.notification.data || {}).ds || '';
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws=>{
    for(const c of ws){ if('focus' in c){ c.postMessage({type: 'fuel-snap', ds}); return c.focus(); } }
    return clients.openWindow('./index.html' + (ds ? '#fuel-' + ds : ''));
  }));
});
