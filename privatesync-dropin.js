/* ═══════════════════════════════════════════════════════════════════════
   privatesync-dropin.js — move Cloud Sync to a private code

   Why: whoever has the sync code can read and overwrite the roster, and the
   first code was printed in this public repo. This gives the coach a random
   code that is never in the source.

   Switch order (a failure at any step leaves this device on its old code):
     read old code -> merge -> make code -> new code must be empty -> write
     -> read back and compare every record -> save code on this device ->
     check old code did not change -> replace old record with {moved:true}
     -> read that back.
   Core fetchRemote/pushState refuse a retired code; this file adds the
   notice, the safer Connect, and the re-check that clears the old code again
   if a device running an old cached build puts the roster back.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.PSYNC)return;
const SY=window.RX&&RX.sync; if(!SY)return;
const P=window.PSYNC={busy:false,ver:'1.0'};
const PEND='fct_ps_pending', OLDS='fct_ps_retired', SYNCED='fct_ps_synced';
const $=id=>document.getElementById(id);
const jget=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d;}catch(e){return d;}};
const jset=(k,v)=>{try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const roster=st=>!!(st&&Array.isArray(st.athletes)&&st.athletes.length);
const isMoved=st=>!!(st&&st.moved===true);
const people=n=>n+' athlete'+(n===1?'':'s');
const refresh=()=>{try{if(pageInits[S.page])pageInits[S.page]();}catch(e){}try{SY.paint();}catch(e){}};
class Stop extends Error{}

/* ---------- network (explicit url + code, never the live globals) ---------- */
P.TIMEOUT=45000;P.SETTLE=2500;
P.http=async function(u,c,body){
  const ac=new AbortController(), t=setTimeout(()=>ac.abort(),P.TIMEOUT);
  try{
    const o={cache:'no-store',signal:ac.signal};
    if(body!==undefined){o.method='POST';o.headers={'Content-Type':'application/json'};o.body=body;}
    const r=await fetch(u+'/state?code='+encodeURIComponent(c),o);
    if(!r.ok)throw new Stop('the cloud answered with error '+r.status);
    if(body!==undefined)return true;
    const d=await r.json();
    if(!d||typeof d!=='object')return {};
    return d.state?d.state:d;
  }catch(e){
    if(e instanceof Stop)throw e;
    throw new Stop('the cloud could not be reached');
  }finally{clearTimeout(t);}
};

/* ---------- the code: 25 characters, none that look alike (~111 bits) ---------- */
P.ABC='ACDEFHJKMNPQRTVWXY3479';
P.newCode=function(){
  const n=P.ABC.length, lim=256-256%n; let s='';
  while(s.length<25){
    const b=crypto.getRandomValues(new Uint8Array(64));
    for(const x of b)if(x<lim&&s.length<25)s+=P.ABC[x%n];
  }
  return s.match(/.{5}/g).join('-');
};
/* typed by hand: spaces, missing dashes and lower case are all fine */
P.tidy=function(c){
  c=String(c||'').trim();
  const r=c.toUpperCase().replace(/[\s\-\u2010-\u2015]/g,'');
  return r.length===25&&[...r].every(x=>P.ABC.includes(x))?r.match(/.{5}/g).join('-'):c;
};
P.isPrivate=c=>/^(\w{5}-){4}\w{5}$/.test(c)&&P.tidy(c)===c;

/* ---------- compare what was sent with what came back ---------- */
const same=(a,b)=>{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const ka=Object.keys(a),kb=Object.keys(b);
  return ka.length===kb.length&&ka.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&same(a[k],b[k]));
};
P.compare=function(sent,got){
  const ids=(st,k)=>(k==='athletes'?(st[k]||[]).map(a=>a&&a.id):Object.keys(st[k]||{})).map(String).sort();
  for(const k of ['athletes','programs','sessions']){
    const a=ids(sent,k),b=ids(got||{},k);
    if(a.length!==b.length)return k+' count is '+b.length+', expected '+a.length;
    if(a.join('\n')!==b.join('\n'))return k+' do not match';
  }
  for(const kind of SY.KINDS)if(!same(sent[kind.k],got[kind.k]))return kind.k+' came back different';
  return '';
};

/* ---------- local config ---------- */
P.useCode=async function(u,c){
  await window.storage.set('fct_sync_url',u);
  await window.storage.set('fct_sync_code',c);
  const ru=await window.storage.get('fct_sync_url'), rc=await window.storage.get('fct_sync_code');
  if(!ru||!rc||ru.value!==u||rc.value!==c)throw new Stop('this device could not save the code');
  _su=u;_sc=c;
  if($('sync-url'))$('sync-url').value=u;
  if($('sync-code'))$('sync-code').value=c;
  updateSyncDot();P.notice();
};
P.fold=async function(remote){
  SY.stamp();
  const {rep}=SY.merge(S,remote);
  SY.stamp();
  await _saveLocal();
  SY.last={at:Date.now(),rep};
  return rep;
};

/* ---------- hold every other push while a switch or connect is running ---------- */
let flying=0, waiting=false;
const push0=window.pushState;
window.pushState=async function(m){
  if(P.busy){waiting=true;if(m)setSyncMsg('Busy. This will upload when it finishes.','var(--text3)');return;}
  flying++;try{return await push0.apply(this,arguments);}finally{flying--;}
};
P.begin=async function(){
  P.busy=true;
  for(let i=0;flying&&i<600;i++)await new Promise(r=>setTimeout(r,100));
  if(flying){P.busy=false;throw new Stop('another sync is still running');}
};
P.end=function(){P.busy=false;if(waiting){waiting=false;autoPush();}};

/* ---------- write the full state to a code and prove it arrived ---------- */
P.writeVerified=async function(u,c){
  const sent=JSON.stringify({...S,_ts:Date.now()});
  await P.http(u,c,sent);
  const bad=P.compare(JSON.parse(sent),await P.http(u,c));
  if(bad)throw new Stop('the copy did not check out ('+bad+')');
};
/* retire the old code. Anything another device added to it meanwhile is merged first */
P.ours=r=>isMoved(r)&&((jget(PEND,null)||{}).marks||[]).includes(r._ts);
P.retire=async function(old,neu,seen){
  let why='';
  for(let i=0;i<6;i++){
    const r=await P.http(old.u,old.c);
    if(P.ours(r))return;
    if(isMoved(r)){const e=new Stop('another device moved to its own private code at the same time. Enter the code from that device above');e.foreign=true;throw e;}
    const h=SY.hash(r);
    if(h!==seen){
      if(roster(r)){await P.fold(r);await P.writeVerified(neu.u,neu.c);}
      seen=h;continue;                                  // read again right before writing
    }
    // note the marker before sending it, so an answer lost on the way can still be recognised later
    const ts=Date.now()+i, p=jget(PEND,null)||{old,neu};
    p.marks=(p.marks||[]).concat(ts);jset(PEND,p);
    await P.http(old.u,old.c,JSON.stringify({moved:true,_ts:ts}));
    const back=await P.http(old.u,old.c);
    // wait, then look again: two devices switching together would otherwise both think they won
    if(P.ours(back)&&!back.athletes){await new Promise(r=>setTimeout(r,P.SETTLE));continue;}
    why='the old record did not clear';
  }
  throw new Stop(why||'another device kept changing the old record');
};
P.remember=function(old){
  const l=jget(OLDS,[]).filter(x=>!(x.u===old.u&&x.c===old.c));l.push(old);jset(OLDS,l.slice(-5));
};
/* an earlier attempt lost its connection right at the end and the old code
   turned out to be retired after all: finish onto the code already verified */
P.adopt=async function(){
  const p=jget(PEND,null);
  if(!p||p.old.u!==_su||p.old.c!==_sc)return false;
  if(!P.ours(await P.http(p.old.u,p.old.c)))return false;   // another device retired it, not this one
  const r=await P.http(p.neu.u,p.neu.c);
  if(!roster(r))return false;
  await P.fold(r);
  await P.useCode(p.neu.u,p.neu.c);
  await P.writeVerified(p.neu.u,p.neu.c);
  P.remember(p.old);jset(PEND,null);
  return true;
};

/* ---------- the switch ---------- */
P.switchCode=async function(){
  if(P.busy)return false;
  if(!syncOn()){P.say('Connect Cloud Sync first, then switch.','bad');return false;}
  const old={u:_su,c:_sc}; let neu=null, wrote=false, onNew=false, marking=false;
  P.buttons(false);
  try{
    P.say('1 of 5 · Reading the cloud and merging it with this device…');
    await P.begin();
    const r0=await P.http(old.u,old.c);
    if(isMoved(r0)){
      if(await P.adopt()){P.done(_sc);return true;}
      localStorage.setItem('fct_sync_moved',old.u+'|'+old.c);P.notice();
      throw new Stop('this code was already retired on another device. Enter the new code from that device above');
    }
    if(roster(r0))await P.fold(r0);
    if(!roster(S))throw new Stop('there are no athletes to move');
    P.say('2 of 5 · Making a new code and checking it is unused…');
    neu={u:old.u,c:P.newCode()};
    const r1=await P.http(neu.u,neu.c);
    if(roster(r1)||isMoved(r1)||Object.keys(r1.programs||{}).length)throw new Stop('the new code is not empty');
    P.say('3 of 5 · Copying everything to the new code and checking it…');
    wrote=true;
    await P.writeVerified(neu.u,neu.c);
    P.say('4 of 5 · Saving the new code on this device…');
    jset(PEND,{old,neu});
    onNew=true;
    await P.useCode(neu.u,neu.c);
    P.say('5 of 5 · Clearing the old code…');
    marking=true;
    await P.retire(old,neu,SY.hash(r0));
    jset(PEND,null);P.remember(old);
    P.done(neu.c);
    setTimeout(P.recheck,20000);
    return true;
  }catch(e){
    if(marking&&!e.foreign){
      // the marker may have landed even though its answer was lost
      try{if(P.ours(await P.http(old.u,old.c))){jset(PEND,null);P.remember(old);P.done(neu.c);return true;}}catch(e2){}
    }
    if(onNew){
      try{await P.useCode(old.u,old.c);}
      catch(e2){_su=old.u;_sc=old.c;}
    }
    if(e.foreign){localStorage.setItem('fct_sync_moved',old.u+'|'+old.c);P.notice();}
    if(e.foreign||!((jget(PEND,null)||{}).marks||[]).length){  // this device did not retire the old code
      jset(PEND,null);
      // leave no roster behind under a code nobody will use
      if(wrote)try{await P.http(neu.u,neu.c,JSON.stringify({cleared:true,_ts:Date.now()}));}catch(e2){}
    }
    if(!(e instanceof Stop))console.warn('[PSYNC]',e);
    P.say('Switch stopped: '+(e instanceof Stop?e.message:'something went wrong')+'. This device is still on its old code and nothing on it was deleted. You can try again.','bad');
    return false;
  }finally{P.end();P.buttons(true);refresh();}
};

/* ---------- Connect: merge both sides, never wipe either ---------- */
/* A device that has never synced holds only starter records stamped "today".
   They must not beat the coach's real edits, so there the cloud copy wins. */
P.prepFresh=function(r){
  const meta=SY.meta(), rm=SY.meta(r);
  jget('fct_demo_ids',[]).forEach(([id,notes])=>{
    const a=S.athletes.find(x=>x.id===id);
    if(!a||a.notes!==notes||(S.programs||{})[id])return;
    S.athletes=S.athletes.filter(x=>x!==a);if(S.sessions)delete S.sessions[id];
    (S.groups||[]).forEach(g=>{if(g&&Array.isArray(g.athIds))g.athIds=g.athIds.filter(x=>x!==id);});
  });
  // the bundled starter roster already ran on the coach's own devices: if someone
  // on it is missing from the cloud, the coach deleted them. Same for its groups.
  const cloudNames=new Set((r.athletes||[]).map(SY.nameKey)), starter=new Set((RX.ROSTER||[]).concat((window.CRX&&CRX.ROSTER)||[],(RX.AUSTIN&&RX.AUSTIN.athlete)||[]).map(SY.nameKey));
  const drop=new Set(S.athletes.filter(a=>starter.has(SY.nameKey(a))&&!cloudNames.has(SY.nameKey(a))).map(a=>a.id));
  if(drop.size){
    S.athletes=S.athletes.filter(a=>!drop.has(a.id));
    SY.KINDS.forEach(k=>{if(k.shape==='map'&&S[k.k])drop.forEach(id=>{delete S[k.k][id];});});
    (S.groups||[]).forEach(g=>{if(g&&Array.isArray(g.athIds))g.athIds=g.athIds.filter(x=>!drop.has(x));});
  }
  const gn=g=>String(g&&g.name||'').toLowerCase().trim(), cloudGroups=new Set((r.groups||[]).map(gn));
  if(Array.isArray(S.groups))S.groups=S.groups.filter(g=>!cloudGroups.has(gn(g)));
  const byName={};(r.athletes||[]).forEach(a=>{if(a&&a.id&&SY.nameKey(a))byName[SY.nameKey(a)]=a.id;});
  S.athletes.forEach(a=>{
    const from=a.id, to=byName[SY.nameKey(a)];
    if(!to||to===from||S.athletes.some(x=>x.id===to))return;
    a.id=to;
    SY.KINDS.forEach(k=>{const m=S[k.k];if(k.shape==='map'&&m&&m[from]!==undefined){if(m[to]===undefined)m[to]=m[from];else if(k.list)m[to]=SY.mergeList(m[to],m[from]);delete m[from];}});
    (S.groups||[]).forEach(g=>{if(g&&Array.isArray(g.athIds))g.athIds=[...new Set(g.athIds.map(x=>x===from?to:x))];});
    (S.filmAnalyses||[]).forEach(f=>{if(f&&f.athId===from)f.athId=to;});
    if(S.selAth===from)S.selAth=to;
  });
  SY.stamp();
  SY.KINDS.forEach(kind=>{
    const K=kind.k, R=new Map(SY.records(r,kind)), gone=(rm.del||{})[K]||{}, ts=meta.ts[K]||{};
    SY.records(S,kind).forEach(([id,l])=>{
      if(!R.has(id)){if(gone[id])delete ts[id];return;}
      delete ts[id];
      if(kind.list)return;                               // logs are joined by the merge
      SY.fieldMerge(K,R.get(id),l);
      if(kind.shape==='array')S[K]=S[K].filter(x=>x!==l);else delete S[K][id];
    });
  });
};
P.connect=async function(){
  if(P.busy)return;
  const u=($('sync-url').value||'').trim().replace(/\/$/,''), c=P.tidy($('sync-code').value);
  if(!u||!c){setSyncMsg('Enter URL and code','var(--orange)');return;}
  if(!/^https:\/\//.test(u)){setSyncMsg('URL needs https://','var(--orange)');return;}
  const prev={u:_su,c:_sc}, was=syncOn(), stuck=syncMoved(), key=u+'|'+c;
  const fresh=!was&&!jget(SYNCED,0);
  const stay=was?' This device is still on its previous code.':'';
  setSyncMsg('Connecting...','var(--text3)');
  try{
    await P.begin();
    const r=await P.http(u,c);
    if(isMoved(r)){
      if(!was||key===prev.u+'|'+prev.c){if(!was)await P.useCode(u,c);localStorage.setItem('fct_sync_moved',key);P.notice();}
      setSyncMsg(MOVED_MSG,'var(--orange)');return;
    }
    const retired=localStorage.getItem('fct_sync_moved')===key;
    if(roster(r)){
      if(retired&&!confirm('This code was retired when you moved to a private code. Go back to it only if that switch was cancelled. Use the old code anyway?')){setSyncMsg(MOVED_MSG,'var(--orange)');return;}
      if(!confirm('Cloud has '+people(r.athletes.length)+'. Merge it with this device?'+(fresh?' This device has not synced before, so if both have the same athlete the cloud copy is kept.':' Nothing on either side is replaced by an older copy.'))){
        setSyncMsg('Not connected. Nothing was changed. Tap Connect again and choose OK to merge your roster.'+stay,'var(--orange)');return;
      }
      if(retired)localStorage.removeItem('fct_sync_moved');
      if(fresh)P.prepFresh(r);
      const rep=await P.fold(r);
      await P.useCode(u,c);
      jset(SYNCED,1);
      if(stuck)P.remember(prev);
      let up=true;try{up=await push0(false);}catch(e){up=false;}
      if(!up)waiting=true;
      setSyncMsg('Connected - merged: '+SY.describe(rep)+(up?'':'. Not uploaded yet; it will retry with your next save.'),up?'var(--accent)':'var(--orange)');
      refresh();
      return;
    }
    // nothing there. After a move, or with a private code, that means a typo: never start a second cloud by accident
    if(stuck||P.isPrivate(c)){setSyncMsg('No roster is saved under that code. Check it for a typing mistake. Nothing was changed.'+stay,'var(--orange)');return;}
    if(!confirm('Nothing is saved under this code yet. Start a new cloud copy there from this device?')){setSyncMsg('Not connected. Nothing was changed.'+stay,'var(--orange)');return;}
    await P.useCode(u,c);
    jset(SYNCED,1);
    const up=await push0(false);
    setSyncMsg(up?'Connected - pushed':'Connected, but the upload did not go through. It will retry with your next save.',up?'var(--accent)':'var(--orange)');
    if(!up)waiting=true;
  }catch(e){
    if(!(e instanceof Stop))console.warn('[PSYNC]',e);
    setSyncMsg('Not connected: '+(e instanceof Stop?e.message:'something went wrong')+'. Nothing was changed.'+stay,'var(--red)');
  }finally{P.end();}
};
window.saveSyncConfig=P.connect;

/* ---------- a device still on the retired code ---------- */
P.onMoved=function(k){
  P.notice();
  if(P.busy||!jget(PEND,null)||k!==_syncKey())return;
  (async()=>{try{await P.begin();if(await P.adopt()){P.notice();refresh();P.done(_sc);}}catch(e){}finally{P.end();}})();
};
P.notice=function(){
  const on=syncMoved(); let b=$('psync-notice');
  if(!on){if(b)b.remove();return;}
  setSyncMsg(MOVED_MSG,'var(--orange)');
  const dot=$('sync-status-dot');if(dot){dot.textContent='paused';dot.style.color='var(--orange)';}
  if(b)return;
  b=document.createElement('div');b.id='psync-notice';b.setAttribute('role','alert');
  b.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(124px + env(safe-area-inset-bottom,0px));max-width:560px;margin:0 auto;z-index:900;background:#1b1d1a;color:#fff;border:1px solid var(--orange);border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.45;display:flex;gap:12px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.35);';
  b.innerHTML='<div style="flex:1;"><b>Sync is paused on this device.</b><br>Your cloud moved to a new private code. Enter it here. Everything on this device is safe.</div><button class="btn btn-sm btn-primary" style="min-height:44px;">Enter code</button>';
  b.querySelector('button').onclick=()=>{openModal('m-settings');const i=$('sync-code');if(i){i.value='';i.scrollIntoView({block:'center'});i.focus();}};
  document.body.appendChild(b);
};
const pm0=SY.pullMerge, df0=SY.diff;
SY.pullMerge=async function(show){const r=await pm0.apply(this,arguments);if(show&&syncMoved())SY.msg(MOVED_MSG,'bad');return r;};
SY.diff=async function(){const r=await df0.apply(this,arguments);if(syncMoved())SY.msg(MOVED_MSG,'bad');return r;};

/* ---------- re-check retired codes from the device that switched ----------
   The old code is public, so what turns up there is cleared, never merged:
   the device that wrote it still holds its own copy and will merge it when
   the new code is entered there. */
let last=0;
P.recheck=async function(){
  if(P.busy||!syncOn()||syncMoved()||P.checking)return;
  P.checking=true;last=Date.now();
  try{
    const p=jget(PEND,null);
    if(p&&p.neu.u===_su&&p.neu.c===_sc){                  // app was closed in the middle of the last step
      await P.begin();
      try{await P.retire(p.old,p.neu,'');jset(PEND,null);P.remember(p.old);}
      catch(e){if(e.foreign){jset(PEND,null);await P.useCode(p.old.u,p.old.c);localStorage.setItem('fct_sync_moved',_syncKey());P.notice();}throw e;}
      finally{P.end();}
    }
    for(const o of jget(OLDS,[])){
      if(o.u===_su&&o.c===_sc)continue;
      const r=await P.http(o.u,o.c);
      if(isMoved(r)&&!r.athletes)continue;
      await P.http(o.u,o.c,JSON.stringify({moved:true,_ts:Date.now()}));
      if(roster(r)){P.say('A device still running the old version put the roster back under the old code. It has been cleared again. On that device, close the app fully, reopen it, and enter the new code.','bad');try{toast('Old code cleared again');}catch(e){}}
    }
  }catch(e){}finally{P.checking=false;}
};
setInterval(()=>{if(!document.hidden)P.recheck();},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-last>60000)P.recheck();});

/* ---------- Settings panel ---------- */
P.say=function(t,tone){
  const e=$('psync-msg');if(!e)return;
  e.textContent=t||'';e.style.color=tone==='bad'?'var(--orange)':tone==='ok'?'var(--accent)':'var(--text2)';
};
P.buttons=function(on){document.querySelectorAll('#psync button').forEach(b=>b.disabled=!on);};
P.open=function(){
  if(P.busy)return;
  if(!syncOn()){P.say('Connect Cloud Sync first, then switch.','bad');return;}
  if(syncMoved()){P.say(MOVED_MSG,'bad');return;}
  P.say('');
  $('psync-body').innerHTML='<div style="font-size:10px;color:var(--text2);line-height:1.6;margin-top:8px;">This makes a new random code, copies everything to it, checks the copy, then empties the old code. Keep the app open until it says done. First open the app on your other device so it has the latest version.</div>'
    +'<div class="flex" style="flex-wrap:wrap;gap:7px;margin-top:8px;"><button class="btn btn-sm" onclick="exportAll()">1. Save a backup file</button><button class="btn btn-sm btn-primary" onclick="PSYNC.switchCode()">2. Switch now</button><button class="btn btn-sm" onclick="PSYNC.close()">Cancel</button></div>';
};
P.close=function(){$('psync-body').innerHTML='';P.say('');};
P.done=function(code){
  P.say('Done. Everything is under your new private code and the old code is empty.','ok');
  setSyncMsg('Connected with your private code','var(--accent)');
  $('psync-body').innerHTML='<div id="psync-code" style="font-size:15px;letter-spacing:1px;color:var(--text);border:1px solid var(--border);border-radius:var(--r);padding:12px;margin-top:8px;user-select:all;-webkit-user-select:all;word-break:break-word;"></div>'
    +'<div class="flex" style="flex-wrap:wrap;gap:7px;margin-top:8px;"><button class="btn btn-sm btn-primary" onclick="PSYNC.copy()">Copy</button><button class="btn btn-sm" onclick="PSYNC.close()">I saved it</button></div>'
    +'<div style="font-size:10px;color:var(--text2);line-height:1.7;margin-top:8px;">On your other device: 1. Close the app fully and reopen it. 2. Open Settings, Cloud Sync. 3. Put this code in Team Code and tap Connect. 4. Choose OK to merge.<br>Save it in your password manager. Anyone with this code can see the roster.</div>';
  $('psync-code').textContent=code;
};
P.copy=async function(){await copyText($('psync-code').textContent);toast('Copied');};
P.mount=function(){
  const m=$('sync-msg');if(!m||$('psync'))return;
  const d=document.createElement('div');d.id='psync';d.style.cssText='margin-top:10px;';
  d.innerHTML='<button class="btn btn-sm" onclick="PSYNC.open()">Switch to a private code</button><div id="psync-body"></div><div id="psync-msg" style="font-size:10px;margin-top:8px;line-height:1.6;"></div>';
  m.parentElement.appendChild(d);
};
P.mount();
P.notice();
setTimeout(()=>{if(syncOn())jset(SYNCED,1);P.recheck();},6000);
const ds0=window.disableSync;
window.disableSync=function(){if(P.busy)return;if(syncOn())jset(SYNCED,1);const r=ds0.apply(this,arguments);P.notice();return r;};
})();
