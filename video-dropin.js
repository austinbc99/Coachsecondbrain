/* video-dropin.js v1.0 (Dec 28 2026): SAVED VIDEOS. The clip itself is kept, on this device, with the athlete and exercise.
   Before this, a scan kept a few still frames and threw the video away. Clips never go to the cloud: they are too big and they show minors.
   Form check hands its clips over after a scan. Film Room and Rep check clips are kept as they are picked. */
(function(){
'use strict';
if(window.VID)return;
const V=window.VID={ver:'1.0',list:[],show:12,who:''};
const $=id=>document.getElementById(id), esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let dbp=null;
const db=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open('fct_video',1);r.onupgradeneeded=()=>{r.result.createObjectStore('meta',{keyPath:'id'});r.result.createObjectStore('file',{keyPath:'id'});};r.onsuccess=()=>{r.result.onclose=()=>{dbp=null;};ok(r.result);};r.onerror=()=>no(r.error);}).catch(e=>{dbp=null;throw e;}));
const tx=async(st,mode,fn)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction(st,mode),r=fn(t);t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'));});};
const mb=n=>n>=1e9?(n/1e9).toFixed(1)+' GB':Math.max(1,Math.round(n/1e6))+' MB';
const nm=id=>{const a=id&&(S.athletes||[]).find(x=>x.id===id);return a?(typeof an==='function'?an(a):[a.first,a.last].filter(Boolean).join(' ')):'';};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const nice=d=>{const p=String(d).split('-').map(Number);return p.length===3?new Date(p[0],p[1]-1,p[2]).toLocaleDateString(undefined,{month:'short',day:'numeric'}):d;};
/* returns '' when the clip is safely in, or a plain reason */
V.save=async function(file,m){
  const id=m.id||'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  try{
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
    const meta={id,athId:m.athId||'',athName:m.athName||nm(m.athId),ex:String(m.ex||'Video').slice(0,60),date:m.date||today(),at:Date.now(),size:file.size,type:file.type||'video/quicktime',name:file.name||'clip.mov'};
    await tx(['meta','file'],'readwrite',t=>{t.objectStore('file').put({id,file});return t.objectStore('meta').put(meta);});
    const back=await tx('file','readonly',t=>t.objectStore('file').get(id));
    if(!back||!back.file||back.file.size!==file.size)throw new Error('short');
    await back.file.slice(0,64).arrayBuffer();                              // it can really be read again
    V.list=V.list.filter(x=>x.id!==id).concat(meta);V.paint();return'';
  }catch(e){
    console.warn('[VID]',e);await V.drop(id).catch(()=>{});
    return /quota/i.test(String(e&&(e.name+e.message)))?'This device is out of room, so the video was not saved. Delete some saved videos.':'The video could not be saved on this device. It is still in your Photos.';
  }
};
V.drop=async id=>{await tx(['meta','file'],'readwrite',t=>{t.objectStore('file').delete(id);return t.objectStore('meta').delete(id);});V.list=V.list.filter(x=>x.id!==id);V.paint();};
V.has=id=>V.list.some(x=>x.id===id);
V.file=async id=>{const r=await tx('file','readonly',t=>t.objectStore('file').get(id));return r&&r.file||null;};

/* ---------- player: slow motion, one frame at a time, back to Photos ---------- */
V.play=async function(id){
  const m=V.list.find(x=>x.id===id),f=m&&await V.file(id).catch(()=>null);if(!f){if(typeof toast==='function')toast('That video is not on this device');return;}
  V.stop();let o=$('vp');if(!o){o=document.createElement('div');o.id='vp';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','Saved video');document.body.appendChild(o);}
  V.url=URL.createObjectURL(f);V.cur={m,f};V.back=document.activeElement;
  o.innerHTML='<div class="vp-h"><span><b>'+esc(m.athName||'No athlete')+'</b><small>'+esc(m.ex)+', '+esc(nice(m.date))+'</small></span><button type="button" id="vp-x">Close</button></div><video id="vp-v" playsinline muted controls src="'+V.url+'"></video><div class="vp-a"><button type="button" data-step="-1">Back a frame</button><button type="button" data-step="1">Next frame</button><button type="button" data-sp="0.25">¼ speed</button><button type="button" data-sp="0.5">½ speed</button><button type="button" data-sp="1" class="on">Full speed</button></div><div class="vp-a"><button type="button" class="go" id="vp-s">Save to Photos or share</button><button type="button" id="vp-d">Delete video</button></div>';
  o.hidden=false;const v=$('vp-v');v.onerror=()=>{if(typeof toast==='function'&&!$('vp').hidden)toast('This video will not play here');};
  o.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.step){v.pause();v.currentTime=Math.max(0,Math.min(v.duration||0,v.currentTime+b.dataset.step/30));}
    else if(b.dataset.sp){v.defaultPlaybackRate=v.playbackRate=+b.dataset.sp;o.querySelectorAll('[data-sp]').forEach(x=>x.classList.toggle('on',x===b));v.play().catch(()=>{});}
    else if(b.id==='vp-x')V.stop();else if(b.id==='vp-s')V.share();else if(b.id==='vp-d'&&confirm('Delete this saved video? The form check stays.')){V.stop();V.drop(id);if(window.FC)FC.paintList();}};
  $('vp-x').focus();
};
V.stop=()=>{const o=$('vp'),v=$('vp-v');if(v){v.onerror=null;v.pause();v.removeAttribute('src');v.load();}if(o){o.hidden=true;o.innerHTML='';}if(V.url){URL.revokeObjectURL(V.url);V.url='';try{V.back&&V.back.focus();}catch(e){}}};
V.share=async function(){
  const{m,f}=V.cur||{};if(!f)return;const ext=(/\.(mov|mp4|m4v|webm)$/i.exec(m.name)||['.mov'])[0].toLowerCase(),name=((m.athName||'Clip')+' '+m.ex+' '+m.date).replace(/[^\p{L}\p{N} ._-]/gu,'')+ext,out=new File([f],name,{type:m.type});
  if(navigator.canShare&&navigator.canShare({files:[out]})){try{await navigator.share({files:[out]});}catch(e){}return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(out);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
};

/* ---------- the list, under the form checks ---------- */
V.paint=function(){
  const el=$('vid-list');if(!el)return;const all=V.list.slice().sort((a,b)=>b.at-a.at),has=[...new Set(all.map(x=>x.athName||'No athlete'))].sort(),L=V.who?all.filter(x=>(x.athName||'No athlete')===V.who):all;
  el.innerHTML='<div class="fc-hd"><h3>Saved videos</h3>'+(has.length>1?'<select aria-label="Show videos for" onchange="VID.who=this.value;VID.paint()"><option value="">Everyone</option>'+has.map(n=>'<option'+(n===V.who?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select>':'')+'</div>'
    +(all.length?L.slice(0,V.show).map(m=>'<button type="button" class="vid-r" data-vid="'+esc(m.id)+'"><span>'+esc(m.athName||'No athlete')+'<small>'+esc(m.ex)+', '+esc(nice(m.date))+', '+mb(m.size)+'</small></span><b>Play</b></button>').join('')+(L.length>V.show?'<button type="button" onclick="VID.show+=20;VID.paint()">Show older</button>':'')+'<p class="fc-soft" style="margin-top:10px">'+all.length+' video'+(all.length>1?'s':'')+', '+mb(all.reduce((s,x)=>s+x.size,0))+'. They stay on this device and do not sync.</p>':'<p class="fc-soft">Every video you check is kept here.</p>');
};
const CSS='#vid-list{margin-top:26px}#fc button.vid-r{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:62px;padding:10px 2px;border:0;border-top:1px solid var(--fl);border-radius:0;text-align:left;font-size:17px}#fc .vid-r small{display:block;font-weight:400;font-size:14px;color:var(--text2)}#fc .vid-r b{font-weight:600;font-size:15px}#vp{position:fixed;inset:0;z-index:100000;background:#0b110e;color:#f4f1ea;font:400 16px/1.4 -apple-system,system-ui,sans-serif;display:flex;flex-direction:column;gap:12px;padding:max(16px,env(safe-area-inset-top)) 16px max(20px,env(safe-area-inset-bottom))}#vp[hidden]{display:none}#vp .vp-h{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:19px}#vp small{display:block;font-size:14px;color:#c5cec9}#vp video{flex:1;min-height:0;width:100%;object-fit:contain;background:#000;border-radius:14px}#vp .vp-a{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#vp button{font:600 15px/1 -apple-system,system-ui,sans-serif;min-height:46px;padding:0 16px;border-radius:999px;border:1px solid #ffffff2e;background:transparent;color:#f4f1ea}#vp button.on,#vp button.go{background:#f4f1ea;color:#14201b}';
function install(){
  const list=$('fc-list');if(!window.FC||!list)return false;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const d=document.createElement('div');d.id='vid-list';list.after(d);d.addEventListener('click',e=>{const b=e.target.closest('[data-vid]');if(b)V.play(b.dataset.vid);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('vp')&&!$('vp').hidden)V.stop();});
  tx('meta','readonly',t=>t.objectStore('meta').getAll()).then(l=>{V.list=l||[];V.paint();if(V.list.length)FC.paintList();},()=>V.paint());V.paint();
  /* the two older tools: keep the clip as it is picked */
  document.addEventListener('change',e=>{const t=e.target,f=t&&t.files&&t.files[0];if(!f||!/^(film-vid-in|lift-file)$/.test(t.id))return;const lift=t.id==='lift-file',a=$('film-ath'),k=lift&&$('lift-type');
    V.save(f,{athId:a&&a.value||'',ex:k?k.options[k.selectedIndex].text:'Film Room'}).then(m=>{if(typeof toast==='function')toast(m||'Video saved');});},true);
  return true;
}
(function boot(n){let ok=false;try{ok=install();}catch(e){console.warn('[VID]',e);}if(!ok&&n<80)setTimeout(()=>boot(n+1),300);})(0);
})();
