/* ═══════════════════════════════════════════════════════════════════════
   movedevice-dropin.js — MOVE THIS DEVICE

   Browser storage belongs to one address, so a new address starts empty.
   This makes one locked file with everything Second Brain keeps on a device
   (app data, AI key, sync address and code, looks, speed-tool history and
   every "already installed" flag) and opens it on another device or address.

   Lock: PBKDF2-SHA256 (600,000 rounds) -> AES-256-GCM. The passphrase is
   never stored. A checksum tells a damaged file from a wrong passphrase.
   Opening: preview -> undo copy (IndexedDB) -> merge -> read back -> restart
   -> count again after the starter installers have had their turn.
   Day Sheet keeps its own data and has its own move file.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.MOVE)return;
const P=window.PSYNC, SY=window.RX&&RX.sync; if(!P||!SY)return;
const M=window.MOVE={ver:'1.0',ITER:600000,SETTLE:20000,sealed:null,file:null};
const APP='coachos-move', STATE='fctsb_fct_brain_v1', CHECK='fct_move_check', LAST='fct_move_last', MOVED='fct_sync_moved';
const URLK='fctsb_fct_sync_url', CODEK='fctsb_fct_sync_code', AK=['fctsb_fct_apikey','fct_ak_1','fct_ak_2','fct_apikey_backup'];
const $=id=>document.getElementById(id);
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const ls=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
const parse=s=>{try{return JSON.parse(s);}catch(e){return undefined;}};
const N=(n,w)=>n+' '+w+(n===1?'':'s');
const skip=k=>k===STATE||k.indexOf('daysheet.')===0||/^fctsb__/.test(k)||['fct_ps_pending','fct_demo_ids',CHECK,LAST].includes(k);
const keys=()=>{const o=[];for(let i=0;i<localStorage.length;i++)o.push(localStorage.key(i));return o;};
class Bad extends Error{}

/* ---------- lock and unlock ---------- */
const enc=new TextEncoder(), dec=new TextDecoder();
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
const un64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
const tidyPass=p=>String(p||'').normalize('NFKC').trim().replace(/\s+/g,' ');
async function keyFor(pass,salt,iter){
  const k=await crypto.subtle.importKey('raw',enc.encode(tidyPass(pass)),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const head=e=>enc.encode([e.app,e.v,e.iter,e.salt,e.iv].join('|'));
const sum=async u=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',u)));
M.seal=async function(data,pass){
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const e={app:APP,v:1,iter:M.ITER,salt:b64(salt),iv:b64(iv)};
  const c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:head(e)},await keyFor(pass,salt,e.iter),enc.encode(JSON.stringify(data))));
  e.sum=await sum(c);e.data=b64(c);
  return JSON.stringify(e);
};
/* checks the outside of the file; says so if it is another app's file */
M.read=async function(text){
  const e=parse(text);
  if(!obj(e))throw new Bad('That file is damaged or is not a move file. Nothing was changed.');
  if(e.app==='daily-move'||e.app==='daily')throw new Bad('That is a Day Sheet file. Open it in Day Sheet, under Settings.');
  if(e.app!==APP)throw new Bad(e.athletes?'That is a plain backup. Use Merge from file, under Devices.':'That is not a Second Brain move file. Nothing was changed.');
  if(e.v!==1)throw new Bad('That file was made by a newer version. Update this app first. Nothing was changed.');
  let c;try{c=un64(e.data);if(un64(e.salt).length!==16||un64(e.iv).length!==12)throw 0;}catch(x){throw new Bad('That file is damaged. Make a new one. Nothing was changed.');}
  if(!(e.iter>=100000&&e.iter<=5000000)||e.sum!==await sum(c))throw new Bad('That file is damaged. Make a new one. Nothing was changed.');
  return {e,c};
};
M.unseal=async function(f,pass){
  let d;
  try{d=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(f.e.iv),additionalData:head(f.e)},await keyFor(pass,un64(f.e.salt),f.e.iter),f.c);}
  catch(x){throw new Bad('That passphrase does not open this file. Nothing was changed.');}
  d=parse(dec.decode(d));
  if(!obj(d)||!obj(d.state)||!Array.isArray(d.state.athletes)||!obj(d.ls))throw new Bad('That file has no roster in it. Nothing was changed.');
  Object.keys(d.ls).forEach(k=>{if(typeof d.ls[k]!=='string'||skip(k))delete d.ls[k];});
  return d;
};

/* ---------- what goes in ---------- */
M.collect=async function(){
  if(P.busy||ls('fct_ps_pending'))throw new Bad('A code switch is still finishing. Try again in a minute.');
  await _saveLocal();
  const o={};keys().forEach(k=>{if(!skip(k))o[k]=ls(k);});
  return {at:Date.now(),state:JSON.parse(JSON.stringify(S)),ls:o};
};
M.counts=st=>({athletes:(st.athletes||[]).length,programs:Object.keys(st.programs||{}).length,notes:Object.values(st.sessions||{}).reduce((n,l)=>n+(Array.isArray(l)?l.length:0),0)});

/* ---------- joining settings and small stores ---------- */
const stampOf=x=>{if(!obj(x))return 0;const v=x.updatedAt||x.ts||x.at||x.updated;return typeof v==='number'?v:Date.parse(v)||0;};
M.join=function(l,f,fresh){
  if(l==null||l==='')return f;
  if(f==null||f==='')return l;
  if(Array.isArray(l)&&Array.isArray(f)){
    const seen=new Set(l.map(x=>JSON.stringify(x))), ids=new Set(l.filter(x=>obj(x)&&x.id!=null).map(x=>x.id));
    const out=l.concat(f.filter(x=>!seen.has(JSON.stringify(x))&&!(obj(x)&&x.id!=null&&ids.has(x.id))));
    if(out.length&&out.every(x=>obj(x)&&typeof x.id==='number'))out.sort((a,b)=>b.id-a.id);        // speed-tool runs, newest first
    return out;
  }
  if(obj(l)&&obj(f)){
    const o=Object.assign({},l);
    Object.keys(f).forEach(k=>{
      if(!(k in o)){o[k]=f[k];return;}
      const a=stampOf(o[k]),b=stampOf(f[k]);
      if(a!==b?b>a:fresh)o[k]=f[k];
    });
    return o;
  }
  return fresh?f:l;
};
/* a device that has only ever held the starter roster: born on this build, never synced, never moved into */
M.fresh=()=>!syncOn()&&!ls('fct_ps_synced')&&!ls(LAST)&&!!ls('fct_demo_ids');

/* ---------- undo copy (IndexedDB: too big for a second localStorage copy) ---------- */
const idb=(mode,fn)=>new Promise((ok,no)=>{
  const r=indexedDB.open('coachos-undo',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('copy');
  r.onerror=()=>no(r.error);
  r.onsuccess=()=>{const d=r.result,t=d.transaction('copy',mode),q=fn(t.objectStore('copy'));t.oncomplete=()=>{d.close();ok(q.result);};t.onerror=t.onabort=()=>{d.close();no(t.error);};};
});
const restore=function(all){
  keys().forEach(k=>{if(k.indexOf('daysheet.')!==0&&!(k in all))localStorage.removeItem(k);});
  Object.keys(all).forEach(k=>localStorage.setItem(k,all[k]));
};

/* ---------- bring it in ---------- */
M.apply=async function(d){
  await P.begin();
  let snap=null;
  const mem=JSON.stringify(S);
  try{
    await _saveLocal();
    const all={};keys().forEach(k=>{if(k.indexOf('daysheet.')!==0)all[k]=ls(k);});snap=all;
    let undo=true;try{await idb('readwrite',s=>s.put({at:Date.now(),all},'last'));}catch(e){undo=false;}
    const fresh=M.fresh(), f=JSON.parse(JSON.stringify(d.state));
    if(fresh)P.prepFresh(f);
    await P.fold(f);
    // parts of the state the device merge does not know about
    const known=new Set(SY.KINDS.map(k=>k.k).concat('meta','selAth','page'));
    Object.keys(f).forEach(k=>{if(!known.has(k)&&k[0]!=='_')S[k]=M.join(S[k],f[k],fresh);});
    // settings and flags
    const put=(k,v)=>{localStorage.setItem(k,v);want[k]=v;}, want={};
    const own=syncOn(), hasKey=AK.some(k=>ls(k));
    let otherCode=false;
    Object.keys(d.ls).forEach(k=>{
      const v=d.ls[k], l=ls(k);
      if(k===URLK||k===CODEK){if(!own)put(k,v);else if(l!==v)otherCode=true;return;}
      if(AK.includes(k)){if(!hasKey)put(k,v);return;}
      if(k===MOVED){if(l==null)put(k,v);return;}
      if(l===v){want[k]=v;return;}
      if(l==null){put(k,v);return;}
      const a=parse(l),b=parse(v);
      if(typeof a==='object'&&a&&typeof b==='object'&&b)put(k,JSON.stringify(M.join(a,b,fresh)));
      else if(fresh)put(k,v);
    });
    await _saveLocal();
    // read everything back
    for(const k of Object.keys(want))if(ls(k)!==want[k])throw new Bad('a setting did not save');
    const got=parse(ls(STATE));
    if(!obj(got))throw new Bad('the roster did not save');
    const now=JSON.parse(JSON.stringify(S));now.filmAnalyses=got.filmAnalyses;
    const bad=P.compare(now,got);if(bad)throw new Bad(bad);
    const gone=(K,id)=>((S.meta&&S.meta.del||{})[K]||{})[id], people=new Set(S.athletes.map(a=>a.id));
    const lost=d.state.athletes.filter(a=>a&&a.id&&!people.has(a.id)&&!gone('athletes',a.id)).length
      +['programs','sessions'].reduce((n,K)=>n+Object.keys(d.state[K]||{}).filter(id=>!(S[K]||{})[id]&&!gone(K,id)&&!gone('athletes',id)).length,0);
    if(lost)throw new Bad(N(lost,'record')+' did not arrive');
    const c=M.counts(S);
    localStorage.setItem(CHECK,JSON.stringify({at:Date.now(),c,ids:[...people],progs:Object.fromEntries(Object.entries(S.programs||{}).map(([id,p])=>[id,(p&&p.programVersion)||''])),otherCode,undo}));
    localStorage.setItem(LAST,String(Date.now()));
    if(ls(CHECK)==null||ls(LAST)==null)throw new Bad('this device is out of space');
    return c;
  }catch(e){
    if(snap){try{restore(snap);}catch(x){}const o=JSON.parse(mem);Object.keys(S).forEach(k=>{if(!(k in o))delete S[k];});Object.assign(S,o);SY.stamp();await _saveLocal();}
    if(!(e instanceof Bad))console.warn('[MOVE]',e);
    throw new Bad('Stopped: '+(e instanceof Bad?e.message:'this device could not store it')+'. Everything was put back the way it was.');
  }finally{P.end();}
};
M.undo=async function(){
  if(!confirm('Go back to how this device was before the move file was opened? Anything entered here since then is removed from this device.'))return;
  let u=null;try{u=await idb('readonly',s=>s.get('last'));}catch(e){}
  if(!u){M.say('There is no undo copy on this device.','bad');return;}
  try{await P.begin();}catch(e){M.say('Sync is still running. Try again in a moment.','bad');return;}
  window._saveLocal=async()=>{};                      // nothing may write the current state over the restored one
  restore(u.all);
  await idb('readwrite',s=>s.delete('last'));
  location.reload();
};

/* ---------- after the restart: count again once the starter installers have run ---------- */
M.verify=function(){
  const k=parse(ls(CHECK)); if(!k)return null;
  const have=new Set((S.athletes||[]).map(a=>a.id)), del=(S.meta&&S.meta.del||{}).athletes||{};
  const missing=k.ids.filter(id=>!have.has(id)&&!del[id]).length;
  const extra=(S.athletes||[]).filter(a=>!k.ids.includes(a.id)).length;
  const swapped=Object.keys(k.progs).filter(id=>S.programs[id]&&(S.programs[id].programVersion||'')!==k.progs[id]).length;
  const c=M.counts(S), cloud=syncOn();
  const ok=!missing&&(cloud||(!extra&&!swapped));
  let t=N(c.athletes,'athlete')+', '+N(c.programs,'program')+' and '+N(c.notes,'session note')+' are here.';
  if(missing)t+=' '+N(missing,'athlete')+' from the file did not stay. Tap Undo in Settings and try again.';
  else if(!cloud&&(extra||swapped))t+=' Starter data was added back: '+N(extra+swapped,'record')+'. Tap Undo in Settings.';
  else t+=(extra?' '+N(extra,'athlete')+' came from the cloud.':'')+' No starter data came back.';
  if(k.otherCode)t+=' This device was already connected to a different sync code, so its own code was kept.';
  localStorage.removeItem(CHECK);
  return {ok,t,missing,extra,swapped};
};
M.card=function(title,text,done){
  let b=$('move-note');if(!b){b=document.createElement('div');b.id='move-note';b.setAttribute('role','status');document.body.appendChild(b);}
  b.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(124px + env(safe-area-inset-bottom,0px));max-width:560px;margin:0 auto;z-index:901;background:#1b1d1a;color:#fff;border:1px solid var(--border2);border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.45;display:flex;gap:12px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.35);';
  b.innerHTML='<div style="flex:1;"><b></b><br><span></span></div>'+(done?'<button class="btn btn-sm btn-primary" style="min-height:44px;">OK</button>':'');
  b.querySelector('b').textContent=title;b.querySelector('span').textContent=text;
  if(done)b.querySelector('button').onclick=()=>b.remove();
};
if(ls(CHECK)){
  M.card('Move file opened.','Checking everything arrived. This takes about 20 seconds.');
  setTimeout(()=>{const r=M.verify();if(r){M.result=r;M.card(r.ok?'Move complete.':'Something needs a look.',r.t,true);}},M.SETTLE);
}

/* ---------- Settings panel ---------- */
M.say=function(t,tone){const e=$('move-msg');if(!e)return;e.textContent=t||'';e.style.color=tone==='bad'?'var(--orange)':tone==='ok'?'var(--accent)':'var(--text2)';};
const small='font-size:10px;color:var(--text2);line-height:1.6;margin-top:8px;';
const passBox='<div class="fg" style="margin-top:8px;"><label for="move-pass">Passphrase</label><input type="text" id="move-pass" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></div>';
M.close=function(){M.sealed=null;M.file=null;M.data=null;const b=$('move-body');if(b)b.innerHTML='';M.say('');};
M.openOut=function(){
  M.close();
  $('move-body').innerHTML='<div style="'+small+'">Choose a passphrase of 12 characters or more. You will type it on the other side. It is not saved anywhere, and the file cannot be opened without it.</div>'+passBox
    +'<div class="flex" style="flex-wrap:wrap;gap:7px;"><button class="btn btn-sm btn-primary" onclick="MOVE.make()">Lock the file</button><button class="btn btn-sm" onclick="MOVE.suggest()">Make one for me</button><button class="btn btn-sm" onclick="MOVE.close()">Cancel</button></div>';
};
M.suggest=function(){$('move-pass').value=P.newCode().split('-').slice(0,4).join('-');M.say('Write this down or copy it before you go on.');};
M.busy=function(on){document.querySelectorAll('#move button').forEach(b=>b.disabled=on);};
M.make=async function(){
  const pass=tidyPass($('move-pass').value);
  if(pass.length<12){M.say('Use at least 12 characters.','bad');return;}
  M.busy(true);M.say('Locking…');
  try{
    const d=await M.collect(), text=await M.seal(d,pass);
    await M.unseal(await M.read(text),pass);             // prove it opens before trusting it
    M.sealed=text;const c=M.counts(d.state);
    $('move-body').innerHTML='<div style="'+small+'">Ready: '+N(c.athletes,'athlete')+', '+N(c.programs,'program')+', '+N(c.notes,'session note')+' and your settings. Send it with AirDrop or save it to Files. Keep the passphrase apart from the file, and delete the file when both devices are done.</div>'
      +'<div class="flex" style="flex-wrap:wrap;gap:7px;margin-top:8px;"><button class="btn btn-sm btn-primary" onclick="MOVE.send()">Save or share</button><button class="btn btn-sm" onclick="MOVE.close()">Done</button></div>';
    M.say('');
  }catch(e){M.say(e instanceof Bad?e.message:'The file could not be made on this device.','bad');if(!(e instanceof Bad))console.warn('[MOVE]',e);}
  finally{M.busy(false);}
};
/* its own tap: iPhone only opens the share sheet straight from a tap */
M.send=async function(){
  const f=new File([M.sealed],'second-brain-move-'+today()+'.json',{type:'application/json'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f]});M.say('Sent. Check that you can see the file before you close this.','ok');return;}
    catch(e){if(e.name==='AbortError')return;}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  M.say('Saved. Look in Files, under Downloads.','ok');
};
M.pick=async function(ev){
  const f=ev.target.files&&ev.target.files[0];ev.target.value='';if(!f)return;
  await M.take(await f.text());
};
M.take=async function(text){
  M.close();
  try{M.file=await M.read(text);}catch(e){M.say(e instanceof Bad?e.message:'That file could not be read. Nothing was changed.','bad');return;}
  $('move-body').innerHTML=passBox+'<div class="flex" style="flex-wrap:wrap;gap:7px;"><button class="btn btn-sm btn-primary" onclick="MOVE.preview()">Open</button><button class="btn btn-sm" onclick="MOVE.close()">Cancel</button></div>';
  M.say('Type the passphrase for this file.');
};
M.preview=async function(){
  M.busy(true);M.say('Opening…');
  try{
    M.data=await M.unseal(M.file,$('move-pass').value);
    const d=M.data,a=M.counts(d.state),b=M.counts(S),fr=M.fresh();
    const row=(n,k)=>'<tr><td style="padding:4px 14px 4px 0;">'+n+'</td><td style="padding:4px 14px 4px 0;text-align:right;">'+a[k]+'</td><td style="padding:4px 0;text-align:right;">'+b[k]+'</td></tr>';
    const has=x=>x?'yes':'no';
    $('move-body').innerHTML='<table style="font-size:12px;color:var(--text);margin-top:8px;"><tr style="color:var(--text2);"><td></td><td style="padding-right:14px;">In the file</td><td>Here now</td></tr>'+row('Athletes','athletes')+row('Programs','programs')+row('Session notes','notes')+'</table>'
      +'<div style="'+small+'">Made '+new Date(d.at).toLocaleString()+'. AI key: '+has(AK.some(k=>d.ls[k]))+'. Sync: '+has(d.ls[CODEK]&&d.ls[URLK])+'. Settings and install flags: '+Object.keys(d.ls).length+'.</div>'
      +'<div style="'+small+'">'+(fr?'This device only has the starter roster. Where both have the same athlete or program, the one in the file is used. Session notes from both are kept.':'Both sides are kept. Where both have the same record, the newer one is used.')+' You can undo this afterwards. The app restarts by itself.</div>'
      +'<div class="flex" style="flex-wrap:wrap;gap:7px;margin-top:8px;"><button class="btn btn-sm btn-primary" onclick="MOVE.go()">Bring it in</button><button class="btn btn-sm" onclick="MOVE.close()">Cancel</button></div>';
    M.say('');
  }catch(e){M.say(e instanceof Bad?e.message:'That file could not be opened. Nothing was changed.','bad');}
  finally{M.busy(false);}
};
M.go=async function(){
  M.busy(true);M.say('Bringing it in. Keep the app open…');
  try{await M.apply(M.data);window._saveLocal=async()=>{};location.reload();}
  catch(e){M.say(e.message,'bad');M.busy(false);try{if(pageInits[S.page])pageInits[S.page]();SY.paint();}catch(x){}}
};
M.mount=function(){
  const modal=document.querySelector('#m-settings .modal');if(!modal||$('move'))return;
  const d=document.createElement('div');d.id='move';d.style.cssText='margin-top:16px;padding-top:14px;border-top:1px solid var(--border);';
  d.innerHTML='<div class="card-title">Move this device</div><div style="'+small+'margin-bottom:8px;">One locked file with everything here: athletes, programs, notes, AI key, sync, looks and speed runs. Open it on a new device or at a new address.</div>'
    +'<div class="flex" style="flex-wrap:wrap;gap:7px;"><button class="btn btn-sm" onclick="MOVE.openOut()">Make a move file</button><label for="move-in" class="btn btn-sm" style="cursor:pointer;">Open a move file</label><input type="file" id="move-in" accept=".json,application/json" style="display:none;" onchange="MOVE.pick(event)"><button class="btn btn-sm" id="move-undo" style="display:none;" onclick="MOVE.undo()">Undo the last move</button></div>'
    +'<div id="move-body"></div><div id="move-msg" role="status" style="font-size:10px;margin-top:8px;line-height:1.6;"></div>';
  modal.appendChild(d);
  if(ls(LAST))idb('readonly',s=>s.get('last')).then(u=>{if(u)$('move-undo').style.display='';}).catch(()=>{});
};
M.mount();
/* a move file chosen under Import would otherwise be offered as "Replace ALL data" */
const ib0=window.importBackup;
window.importBackup=async function(e){
  const f=e.target.files&&e.target.files[0]; if(!f)return;
  const t=await f.text(), o=parse(t);
  if(obj(o)&&/-move$/.test(o.app||'')){e.target.value='';await M.take(t);$('move').scrollIntoView({block:'center'});return;}
  return ib0.call(this,{target:{files:[f],value:''}});
};
})();
