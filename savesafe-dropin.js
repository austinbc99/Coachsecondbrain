/* savesafe-dropin.js v1.0 (Dec 27 2026): what you type is kept, whatever the phone or the signal does.
   1. Closing or leaving the app saves at once. The core waits half a second, so a number typed right before that could be lost.
   2. An upload that fails is remembered, across restarts too, and tried again when there is signal. It goes through the
      existing merge, so it never writes over another device.
   3. A small note shows only when something has not reached the cloud, or this device could not save. */
(function(){
'use strict';
if(window.SAVESAFE)return;
const Z=window.SAVESAFE={ver:'1.0'}, LSK='fctsb_'+KS, FLAG='fct_ss_waiting';
const lg=k=>{try{return localStorage.getItem(k);}catch(e){return null;}}, ls=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v);}catch(e){}};
Z.waiting=()=>+(lg(FLAG)||0);
let full=false, tries=0, retryT=null, hideOff=false;
const on=()=>typeof syncOn==='function'&&syncOn();
const shim=()=>String(window._storageMode||'').indexOf('shim')===0;

function paint(){
  let e=document.getElementById('ss-note');
  const w=Z.waiting(), late=w&&Date.now()-w>9000, moved=typeof syncMoved==='function'&&syncMoved();
  const t=full?'This device is out of space and could not save. Go to Settings and export a backup now.'
    :moved?''
    :!on()?(hideOff||!(S.athletes||[]).length?'':'Saved on this device only. Tap to turn on cloud sync.')
    :late||(w&&navigator.onLine===false)?(navigator.onLine===false?'Saved on this device. It uploads when you have signal.':'Saved on this device. Still trying to upload.'):'';
  if(!t){if(e)e.remove();return;}
  if(!e){
    e=document.createElement('button');e.id='ss-note';e.type='button';e.setAttribute('role','status');
    e.style.cssText='position:fixed;left:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:60;max-width:min(340px,calc(100vw - 150px));padding:11px 16px;border-radius:18px;border:0;background:#f3bd63;color:#2a1b04;font:600 13px/1.35 -apple-system,system-ui,sans-serif;text-align:left;box-shadow:0 8px 28px rgba(0,0,0,.35);cursor:pointer';
    e.addEventListener('click',()=>{if(full||on()){if(on())Z.push();}else{hideOff=true;}if((full||!on())&&typeof openModal==='function')openModal('m-settings');paint();});
    document.body.appendChild(e);
  }
  if(e.dataset.t!==t){e.dataset.t=t;e.dataset.at=Date.now();}
  const small=!full&&Date.now()-e.dataset.at>8000, w2=small?(on()?'Not uploaded yet':'Sync is off'):t; if(e.textContent!==w2){e.textContent=w2;e.setAttribute('aria-label',t);e.style.padding=small?'7px 13px':'11px 16px';e.style.fontSize=small?'12px':'13px';}
}
Z.paint=paint;

/* every edit asks for an upload. Remember that until one is confirmed */
const ap0=window.autoPush;
window.autoPush=function(){if(on()&&!Z.waiting())ls(FLAG,String(Date.now()));const r=ap0.apply(this,arguments);setTimeout(paint,50);return r;};
const pp0=window.pushState;
window.pushState=async function(){
  const at=Date.now(), was=lg(LSK), ok=await pp0.apply(this,arguments);
  if(ok===true){tries=0;const again=lg(LSK)!==was;ls(FLAG,again?String(at):null);if(again)soon(1500);}
  else if(on()&&Z.waiting())soon();
  paint();return ok;
};
function soon(ms){clearTimeout(retryT);retryT=setTimeout(Z.push,ms||Math.min(120000,8000*Math.pow(2,Math.min(tries++,4))));}
Z.push=function(){
  if(!on()||!Z.waiting()||navigator.onLine===false||(typeof syncMoved==='function'&&syncMoved()))return paint();
  ap0.call(window);                                   // merge first, then upload
};
/* notice a save that did not take: the core ignores a full device */
const sl0=window._saveLocal;
window._saveLocal=function(){
  const p=sl0.apply(this,arguments);
  Promise.resolve(p).then(()=>{
    if(!shim())return;let v=null;try{v=JSON.parse(lg(LSK)||'null');}catch(e){}
    const n=o=>Object.values(o&&o.sessions||{}).reduce((x,l)=>x+(Array.isArray(l)?l.length:0),0), bad=!v||(v.athletes||[]).length!==(S.athletes||[]).length||n(v)!==n(S);
    if(bad!==full){full=bad;paint();}
  }).catch(()=>{});
  return p;
};
/* leaving: finish the box being typed in, then write before the phone can stop the page */
Z.leave=function(){
  const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&a.type!=='password'){try{a.blur();}catch(e){}}
  const was=lg(LSK);window._saveLocal();
  if(lg(LSK)!==was&&on()){if(!Z.waiting())ls(FLAG,String(Date.now()));if(navigator.onLine!==false)ap0.call(window);}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)Z.leave();else{tries=0;soon(1200);}});
window.addEventListener('pagehide',Z.leave);
window.addEventListener('online',()=>{tries=0;soon(800);});
window.addEventListener('offline',paint);
setInterval(()=>{if(!document.hidden)paint();},5000);
setTimeout(()=>{if(Z.waiting())soon(500);paint();},9000);
})();
