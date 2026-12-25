/* Second Brain lock: shared by the setup screen, the unlock page, the service worker and the build.
   Files are sealed to a public key, so anyone can publish an update without the passphrase.
   Only the private key opens them. It is stored wrapped by the passphrase (PBKDF2 600,000 -> AES-256-GCM).
   Sealed file = 65-byte one-time public key | 12-byte iv | AES-256-GCM(gzip(file)), bound to its path. */
(function(g){
'use strict';
const L=g.SBLOCK={ITER:600000}, sub=crypto.subtle, te=new TextEncoder(), EC={name:'ECDH',namedCurve:'P-256'};
L.b64=u=>{let s='';u=new Uint8Array(u);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
L.un=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
L.ABC='ACDEFHJKMNPQRTVWXY3479';
L.newPass=()=>{const n=L.ABC.length,lim=256-256%n;let s='';while(s.length<25)for(const x of crypto.getRandomValues(new Uint8Array(64)))if(x<lim&&s.length<25)s+=L.ABC[x%n];return s.match(/.{5}/g).join('-');};
/* typed by hand: lower case, spaces and missing dashes are all fine */
L.tidy=p=>String(p||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const wrapKey=async(pass,salt)=>sub.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:L.ITER},await sub.importKey('raw',te.encode(L.tidy(pass)),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const priv=pk=>sub.importKey('pkcs8',pk,EC,false,['deriveBits']);
/* -> {code: safe to share, key: stays on this device} */
L.setup=async pass=>{
  const kp=await sub.generateKey(EC,true,['deriveBits']), pub=new Uint8Array(await sub.exportKey('raw',kp.publicKey)), pk=await sub.exportKey('pkcs8',kp.privateKey);
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const w=await sub.encrypt({name:'AES-GCM',iv,additionalData:pub},await wrapKey(pass,salt),pk);
  return {code:['SBLOCK1',L.b64(pub),L.b64(salt),L.b64(iv),L.b64(w)].join('.'),key:await priv(pk)};
};
L.parse=code=>{const p=String(code||'').trim().split('.');if(p.length!==5||p[0]!=='SBLOCK1')throw new Error('not a lock code');const [pub,salt,iv,w]=p.slice(1).map(L.un);if(pub.length!==65||salt.length!==16||iv.length!==12)throw new Error('damaged lock code');return {pub,salt,iv,w};};
L.unlock=async(code,pass)=>{const c=L.parse(code);return priv(await sub.decrypt({name:'AES-GCM',iv:c.iv,additionalData:c.pub},await wrapKey(pass,c.salt),c.w));};
const fileKey=async(key,other,eph,use)=>{
  const bits=await sub.deriveBits({name:'ECDH',public:await sub.importKey('raw',other,EC,false,[])},key,256);
  return sub.deriveKey({name:'HKDF',hash:'SHA-256',salt:eph,info:te.encode('second-brain-lock-1')},await sub.importKey('raw',bits,'HKDF',false,['deriveKey']),{name:'AES-GCM',length:256},false,[use]);
};
const pipe=async(u,s)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
L.seal=async(pub,data,path)=>{
  const kp=await sub.generateKey(EC,true,['deriveBits']), eph=new Uint8Array(await sub.exportKey('raw',kp.publicKey)), iv=crypto.getRandomValues(new Uint8Array(12));
  const c=new Uint8Array(await sub.encrypt({name:'AES-GCM',iv,additionalData:te.encode(path)},await fileKey(kp.privateKey,pub,eph,'encrypt'),await pipe(data,new CompressionStream('gzip'))));
  const o=new Uint8Array(77+c.length);o.set(eph);o.set(iv,65);o.set(c,77);return o;
};
L.open=async(key,data,path)=>{
  const u=new Uint8Array(data), eph=u.slice(0,65);
  return pipe(new Uint8Array(await sub.decrypt({name:'AES-GCM',iv:u.slice(65,77),additionalData:te.encode(path)},await fileKey(key,eph,eph,'decrypt'),u.slice(77))),new DecompressionStream('gzip'));
};
/* the opened key lives in this device's database and cannot be read back out of it */
const db=(mode,fn)=>new Promise((ok,no)=>{const r=indexedDB.open('coachos-lock',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>no(r.error);r.onsuccess=()=>{const d=r.result,t=d.transaction('k',mode),q=fn(t.objectStore('k'));t.oncomplete=()=>{d.close();ok(q&&q.result);};t.onerror=t.onabort=()=>{d.close();no(t.error);};};});
L.keep=(code,key)=>db('readwrite',s=>s.put({pub:code.split('.')[1],key},'now'));
L.held=async code=>{try{const h=await db('readonly',s=>s.get('now'));return h&&(!code||h.pub===code.split('.')[1])?h.key:null;}catch(e){return null;}};
L.forget=()=>db('readwrite',s=>s.delete('now'));
})(typeof self!=='undefined'?self:globalThis);
