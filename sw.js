/* Coach OS service worker — v1
   Strategy: NETWORK-FIRST for everything, cache as offline fallback.
   Why: this app ships code as versioned dropins; a cache-first SW is how
   iPads end up running last month's logic at the rack. Network-first means
   devices always get the newest commit when online, and the gym's dead-
   corner wifi still gets the last good copy offline.

   Only a plain 200 from this site, of the kind the file name promises, is
   ever saved. A sign-in page, an error page or a redirect is never saved.
   Page opens keep their redirects, so when a sign-in has run out the browser
   goes to it. /daily/ has its own worker and its own caches: hands off. */
const CACHE='coachos-v1'; // sw rev 3: safe behind a sign-in
const HOME=new URL('./',self.location).href;
self.addEventListener('install',e=>{
  self.skipWaiting();
  // so the very first visit already works offline
  e.waitUntil(fetch(HOME,{cache:'no-cache'}).then(r=>keep(HOME,r)).catch(()=>{}));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.startsWith('coachos-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
const KIND={js:/javascript/,json:/json/,css:/css/,png:/^image\//,jpg:/^image\//,jpeg:/^image\//,svg:/^image\//,woff:/font|octet/,woff2:/font|octet/,html:/html/};
function good(url,r){
  if(!r||r.status!==200||r.type!=='basic'||r.redirected)return false;
  const ext=(/\.([a-z0-9]+)$/i.exec(new URL(url).pathname)||[])[1], type=r.headers.get('Content-Type')||'';
  return (KIND[(ext||'html').toLowerCase()]||{test:()=>!/html/.test(type)}).test(type);
}
/* ?ts= only defeats caches; saving each one would pile up copies */
const plain=url=>{const u=new URL(url);u.hash='';u.searchParams.delete('ts');return u.href;};
function keep(url,r){if(!good(url,r))return;const c=r.clone();return caches.open(CACHE).then(x=>x.put(plain(url),c)).catch(()=>{});}
/* one page can be asked for as "/", "/index.html", "/speed.html" or "/speed" depending on the host */
async function saved(req){
  const c=await caches.open(CACHE), hit=await c.match(plain(req.url));
  if(hit||req.mode!=='navigate')return hit;
  const u=new URL(req.url);u.search='';u.hash='';
  const p=u.pathname, base=p.replace(/index(\.html)?$/,'').replace(/\.html$/,'');
  for(const x of base.endsWith('/')?[base,base+'index.html']:[base,base+'.html']){u.pathname=x;const h=await c.match(u.href);if(h)return h;}
}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;   // never intercept sync/API traffic
  if(u.href.startsWith(HOME+'daily/')||u.pathname.startsWith('/cdn-cgi/'))return;
  const nav=e.request.mode==='navigate';
  e.respondWith((async()=>{
    let r;
    // cache:'no-cache' revalidates with the host so its browser cache can't serve an old index.html
    try{r=await fetch(e.request,{cache:'no-cache'});}
    catch(err){
      // second try with the browser's own request: it may carry a sign-in redirect the first could not
      if(nav&&self.navigator.onLine!==false)try{r=await fetch(e.request);}catch(x){}
      if(!r){const h=await saved(e.request);if(h)return h;throw err;}
    }
    // the site is down or gone: the last good copy still opens, so nothing on this device is locked away
    if(nav&&(r.status===404||r.status>=500)){const h=await saved(e.request);if(h)return h;}
    const k=keep(e.request.url,r);if(k)e.waitUntil(k);
    return r;
  })());
});
