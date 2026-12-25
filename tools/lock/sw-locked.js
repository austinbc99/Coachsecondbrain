/* Second Brain, public copy. Locked files are listed in locked.json and opened here, on the device,
   with the key this device keeps after the passphrase was entered once. Only locked copies are cached.
   Without the key, pages show the unlock screen. Everything else is network-first with a saved copy. */
importScripts('lock.js');
const CACHE='coachos-locked-1', HOME=new URL('./',self.location).href, L=self.SBLOCK;
const TYPE={html:'text/html; charset=utf-8',js:'text/javascript',json:'application/json',css:'text/css',jpg:'image/jpeg',png:'image/png'};
const PLAIN=['','lock.js','locked.json','manifest.json','apple-touch-icon.png','icon-192.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil((async()=>{
  const m=await list();await Promise.all(PLAIN.map(p=>get(HOME+p).catch(()=>{})));
  if(m&&m.files['index.html'])await sealed(m.files['index.html'].f).catch(()=>{});
})().catch(()=>{}));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.startsWith('coachos-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
const plain=url=>{const u=new URL(url);u.hash='';u.search='';return u.href;};
const saved=async url=>(await caches.open(CACHE)).match(plain(url));
/* newest copy when there is signal, saved copy when there is not (or the signal is too weak to finish) */
async function get(url,ms){
  const ac=new AbortController(), t=ms&&setTimeout(()=>ac.abort(),ms);
  let r;try{r=await fetch(url,{cache:'no-cache',signal:ac.signal});}catch(e){}finally{clearTimeout(t);}
  if(r&&r.status===200&&!r.redirected){const c=r.clone();await (await caches.open(CACHE)).put(plain(url),c).catch(()=>{});return r;}
  const s=await saved(url);if(s)return s;
  if(r)return r;throw new Error('offline');
}
async function list(){try{const m=await (await get(HOME+'locked.json',5000)).json();return m&&m.files?m:null;}catch(e){return null;}}
/* a sealed file never changes under the same name, so a saved one is always right */
async function sealed(f){
  const c=await caches.open(CACHE), hit=await c.match(HOME+f);if(hit)return hit;
  const r=await fetch(HOME+f);if(r.status!==200||r.redirected)throw new Error('missing');
  await c.put(HOME+f,r.clone()).catch(()=>{});return r;
}
async function tidy(m){const keep=new Set(Object.values(m.files).map(x=>HOME+x.f)),c=await caches.open(CACHE);for(const k of await c.keys())if(/\/locked\/[^/]+$/.test(k.url)&&!keep.has(k.url))await c.delete(k);}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin||!u.href.startsWith(HOME)||u.href.startsWith(HOME+'daily/'))return;
  const name=decodeURIComponent(plain(u.href).slice(HOME.length))||'index.html', nav=e.request.mode==='navigate';
  if(name==='locked.json'||name.startsWith('locked/'))return;
  e.respondWith((async()=>{
    const m=await list(), f=m&&m.files[name];
    if(!f)return get(e.request.url);
    const key=await L.held(m.code);
    if(key)try{
      const b=await L.open(key,await (await sealed(f.f)).arrayBuffer(),name);
      e.waitUntil(tidy(m).catch(()=>{}));
      return new Response(b,{headers:{'Content-Type':TYPE[name.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store'}});
    }catch(err){}
    return nav?get(HOME):new Response('',{status:403});
  })());
});
