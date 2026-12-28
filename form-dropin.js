/* form-dropin.js v1.0 (Dec 27 2026): FORM CHECK. One page to add videos and photos.
   Pick the athlete and the exercise, and it says whether the form is good or what to change, with the picture marked up.
   - The scan is lift-dropin's body tracking (LIFT). It runs on this device; the clip is not uploaded.
   - What is waiting to be scanned is kept in IndexedDB, so closing the phone does not lose it.
   - Results are records in S.formChecks (one per clip, they sync). Pictures stay on the device that scanned them.
   - Austin's call always beats the scan: it is saved beside it and shown first. */
(function(){
'use strict';
if(window.FC)return;
const FC=window.FC={ver:'1.0',q:[],busy:false,show:12,who:'',open:{}};
const $=id=>document.getElementById(id), esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EX=[['Back squat','squat'],['Front squat','squat',['barMid']],['Goblet squat','squat',['barMid']],['Bodyweight squat','squat',['barMid']],['Split squat','split_squat'],['Rear-foot elevated split squat','split_squat'],['Trap bar deadlift','trap_bar'],['RDL','rdl'],['Push press','push_press'],['Strict press','push_press'],['Push-up','pushup']];
FC.EX=EX;
const V={good:['Good form','#5fe3a6'],close:['Almost there','#f3bd63'],fix:['Needs changes','#ff8d7a'],unsure:['Could not judge','#b9c4be'],none:['Your call','#b9c4be']};
const store=()=>{if(!S.formChecks||typeof S.formChecks!=='object'||Array.isArray(S.formChecks))S.formChecks={};return S.formChecks;};
const persist=()=>{try{save();}catch(e){console.warn('[FC] save',e);}};
const name=a=>a?(typeof an==='function'?an(a):[a.first,a.last].filter(Boolean).join(' ')):'';
const ath=id=>id?(S.athletes||[]).find(a=>a.id===id):null;
const dayOf=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const nice=d=>{const p=String(d).split('-').map(Number);return p.length===3?new Date(p[0],p[1]-1,p[2]).toLocaleDateString(undefined,{month:'short',day:'numeric'}):d;};
const nid=()=>'fc'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
FC.all=who=>Object.keys(store()).map(k=>S.formChecks[k]).filter(c=>c&&c.id&&(!who||c.athId===who)).sort((a,b)=>(b.at||0)-(a.at||0));
FC.verdictOf=c=>c.coach&&c.coach.v||c.verdict;

/* ---------- the device's own drawer: clips waiting, and the marked pictures ---------- */
let dbp=null;
const db=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open('fct_form',1);r.onupgradeneeded=()=>{['q','pic'].forEach(n=>r.result.objectStoreNames.contains(n)||r.result.createObjectStore(n,{keyPath:'id'}));};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);}).catch(e=>{dbp=null;throw e;}));
const tx=async(st,mode,fn)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction(st,mode),r=fn(t.objectStore(st));t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'));});};
const put=(st,v)=>tx(st,'readwrite',o=>o.put(v)), del=(st,id)=>tx(st,'readwrite',o=>o.delete(id)), get=(st,id)=>tx(st,'readonly',o=>o.get(id)), every=st=>tx(st,'readonly',o=>o.getAll());
const pics={};

/* ---------- add clips ---------- */
FC.add=async function(files){const fresh=[];
  const last=FC.q[FC.q.length-1]||JSON.parse(localStorage.getItem('fc_last')||'{}');let bad=0;
  for(const f of [...files]){
    let kind=/^video\//.test(f.type)||/\.(mov|mp4|m4v|webm)$/i.test(f.name)?'video':/^image\//.test(f.type)||/\.(jpe?g|png|heic|webp)$/i.test(f.name)?'photo':'';
    if(!kind&&!f.type&&f.size>4e6)kind='video';
    if(!kind){bad++;continue;}
    const it={id:nid(),file:f,kind,athId:last.athId&&ath(last.athId)?last.athId:'',ex:last.ex||'',other:last.other||'',at:Date.now(),msg:''};
    FC.q.push(it);fresh.push(it);
  }
  if(bad&&typeof toast==='function')toast('Videos and photos only');
  FC.paintQ();const box=$('fc-q');if(fresh.length&&box&&box.scrollIntoView)box.scrollIntoView({behavior:'smooth',block:'nearest'});
  for(const it of fresh)if(FC.q.includes(it))try{await put('q',{id:it.id,file:it.file,kind:it.kind,athId:it.athId,ex:it.ex,other:it.other,at:it.at});if(!FC.q.includes(it))await del('q',it.id);}catch(e){it.loose=true;}   // the clip is on screen first, then copied
};
const keepQ=it=>{try{localStorage.setItem('fc_last',JSON.stringify({athId:it.athId,ex:it.ex,other:it.other}));}catch(e){}if(!it.loose)put('q',{id:it.id,file:it.file,kind:it.kind,athId:it.athId,ex:it.ex,other:it.other,at:it.at}).catch(()=>{it.loose=true;});};
FC.set=function(id,k,v){const it=FC.q.find(x=>x.id===id);if(!it)return;it[k]=v;it.msg='';keepQ(it);if(k!=='other')FC.paintQ();};
FC.height=function(id,v){const it=FC.q.find(x=>x.id===id),a=it&&ath(it.athId),n=parseFloat(v);if(a&&n>=40&&n<=90){a.heightIn=n;persist();}};
FC.drop=function(id){const it=FC.q.find(x=>x.id===id);if(it&&it.url)URL.revokeObjectURL(it.url);FC.q=FC.q.filter(x=>x.id!==id);del('q',id).catch(()=>{});FC.paintQ();};
const ready=it=>it.athId&&(it.ex&&it.ex!=='other'||it.ex==='other'&&it.other.trim());

/* ---------- drawing on the picture ---------- */
function mark(cv,m,k){                                            // m is measured at tracking size, k scales it to this picture
  const x=cv.getContext('2d'),P=p=>[p.x*k,p.y*k],w=Math.max(3,cv.width/150);
  const line=(a,b,c)=>{x.strokeStyle='rgba(0,0,0,.45)';x.lineWidth=w+3;x.lineCap='round';x.beginPath();x.moveTo(...P(a));x.lineTo(...P(b));x.stroke();x.strokeStyle=c;x.lineWidth=w;x.stroke();};
  line(m.S,m.E,'#f3bd63');line(m.E,m.W,'#f3bd63');line(m.S,m.Hp,'#5fe3a6');line(m.Hp,m.K,'#8ec5ff');line(m.K,m.A,'#8ec5ff');
  [m.S,m.E,m.W,m.Hp,m.K,m.A].forEach(p=>{x.fillStyle='#fff';x.beginPath();x.arc(...P(p),w*1.25,0,7);x.fill();});
  return cv;
}
const jpg=(cv,q)=>cv.toDataURL('image/jpeg',q||.8);
const AT={elbow:'lock',arm:'lock',barMid:'?',leanBack:'lock',legs:'lock',lockHip:'lock',lockout:'end',rack:'start',dipTorso:'dip',dipDepth:'dip',back:'bottom',kneeBot:'arrive',handLeg:'arrive',hipBack:'arrive'};
function moment(row,seg){const s=seg||{};let k=AT[row&&row.k];if(k==='?')k=s.lock!=null&&s.dip!=null?'lock':'bottom';const i=s[k];return i!=null?i:s.bottom!=null?s.bottom:s.lock!=null?s.lock:s.start||0;}

/* ---------- the verdict ---------- */
FC.judge=function(res,n){                                          // rows -> one plain answer
  const done=res.rows.filter(r=>r.sts.some(s=>s==='target'||s==='borderline'||s==='error')), half=Math.max(1,Math.ceil(n/2));
  if(res.sw>0.17)return{v:'unsure',why:'The camera is not straight from the side, so the angles would be wrong. Refilm from the side.'};
  if(res.conf!=null&&res.conf<0.5)return{v:'unsure',why:'The body was hard to follow. Better light, fitted clothes and the whole body in the shot.'};
  if(!done.length)return{v:'unsure',why:'Nothing here could be measured well enough to score.'};
  const bad=done.filter(r=>r.nErr>=half), some=done.filter(r=>r.nErr||r.nBord);
  return bad.length?{v:'fix'}:some.length?{v:'close'}:{v:'good'};
};
const val=r=>LIFT.fmt(r.worst,r);
const slim=r=>({k:r.k,label:r.label,worst:Number.isFinite(r.worst)?Math.round(r.worst*10)/10:null,unit:r.unit,dec:r.dec,norm:r.norm,overall:r.overall});

async function still(file){                                        // the photo at a workable size, upright
  const u=URL.createObjectURL(file);
  try{const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('This photo format could not be read. Save it as a JPG and try again.'));i.src=u;});
    const k=Math.min(1,900/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;}
  finally{URL.revokeObjectURL(u);}
}
const copy=c=>{const d=document.createElement('canvas');d.width=c.width;d.height=c.height;d.getContext('2d').drawImage(c,0,0);return d;};
async function openVideo(url){const v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.src=url;await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(new Error('This video format could not be read. Try a .mov or .mp4 from the camera.'));setTimeout(ok,8000);});if(!v.videoWidth)throw new Error('This video could not be opened.');return v;}

FC.scan=async function(it,say){
  const a=ath(it.athId), ex=EX.find(e=>e[0]===it.ex), hIn=a&&+a.heightIn, height=hIn>=40&&hIn<=90?hIn*2.54:null;
  const c={id:it.id,athId:it.athId,athName:name(a),ex:ex?ex[0]:it.other.trim().slice(0,60),lift:ex?ex[1]:'',kind:it.kind,date:dayOf(),at:Date.now(),verdict:'none',why:'',fixes:[],rows:[]}, pic={id:it.id,raw:[]};
  if(it.kind==='photo'){
    say(.1,'Opening the photo');const cv=await still(it.file);pic.raw=[jpg(cv)];
    if(ex){say(.3,'Loading the body model');const fr=await LIFT.detectStill(cv,m=>say(.4,m));
      const R=LIFT.photo(fr,{lift:ex[1],heightCm:height,skip:ex[2]});
      if(R._M)pic.marked=jpg(mark(copy(cv),R._M[0],1));
      if(R.error){c.verdict='unsure';c.why=R.error;}
      else{const j=FC.judge(R,1);c.verdict=j.v;c.why=j.why||'';c.pos=R.position;c.rows=R.rows.map(slim);c.warn=R.warnings;if(j.v!=='unsure')c.fixes=R.rows.filter(r=>r.fix).sort((x,y)=>y.nErr-x.nErr).slice(0,3).map(r=>({head:r.fix[0],body:r.fix[1]}));}
    }
  }else if(ex){
    const tr=await LIFT.track(it.file,(p,m)=>say(p*.92,m)), R=LIFT.analyze(tr.frames,{lift:ex[1],heightCm:height,skip:ex[2]});
    say(.94,'Marking up the picture');
    const v=await openVideo(tr.url);
    try{
      if(R.error){c.verdict='unsure';c.why=R.error;for(const f of [.25,.5,.75])pic.raw.push(jpg(await LIFT.frameAt(v,v.duration*f,640)));}
      else{
        const n=R.reps.length,j=FC.judge({rows:R.rows,sw:R.sw,conf:R.reps.reduce((s,r)=>s+r.conf,0)/n},n);
        c.verdict=j.v;c.why=j.why||'';c.reps=n;c.score=R.avgScore;c.rows=R.rows.filter(r=>r.overall!=='na').map(slim);c.warn=R.warnings;if(j.v!=='unsure')c.fixes=R.next;
        const order=R.rows.filter(r=>r.nErr).sort((x,y)=>y.nErr-x.nErr).concat(R.rows.filter(r=>!r.nErr&&r.nBord)),top=order[0],ri=top?Math.max(0,top.vals.indexOf(top.worst)):0,seg=R._segs[ri];
        const mi=moment(top,seg),m=R._M[mi];c.rep=ri+1;
        const cv=await LIFT.frameAt(v,m.t,720);pic.raw.push(jpg(cv));pic.marked=jpg(mark(copy(cv),m,cv.width/tr.w));
        for(const i of [seg.start,seg.end])pic.raw.push(jpg(await LIFT.frameAt(v,R._M[i].t,640)));
        const {_M,_segs,...keep}=R;keep.model=tr.model;c.full=keep;
      }
    }finally{v.removeAttribute('src');URL.revokeObjectURL(tr.url);}
  }else{
    say(.3,'Saving frames');const u=URL.createObjectURL(it.file),v=await openVideo(u);
    try{for(const f of [.2,.4,.6,.8])pic.raw.push(jpg(await LIFT.frameAt(v,v.duration*f,640)));}finally{v.removeAttribute('src');URL.revokeObjectURL(u);}
  }
  return{c,pic};
};
/* what changed since the last time this athlete did this exercise */
FC.before=c=>FC.all(c.athId).find(x=>x.id!==c.id&&x.ex===c.ex&&(x.at||0)<(c.at||0)&&x.verdict!=='unsure'&&x.verdict!=='none')||null;

FC.go=async function(){
  if(FC.busy)return;const list=FC.q.filter(ready);if(!list.length)return;FC.busy=true;let done=0,wake=null;
  try{wake=await navigator.wakeLock.request('screen');}catch(e){}
  for(const it of list){
    const say=(p,m)=>{it.p=p;it.msg=m||it.msg;const b=$('fcb-'+it.id),t=$('fcm-'+it.id);if(b)b.style.width=Math.round(p*100)+'%';if(t)t.textContent=it.msg;};
    it.on=true;it.err='';it.msg='Starting';FC.paintQ();
    try{
      const {c,pic}=await FC.scan(it,say);
      pics[c.id]=pic;try{await put('pic',pic);}catch(e){}
      store()[c.id]=c;FC.trim();persist();if(it.kind==='video'&&window.VID){say(1,'Saving the video');const no=await VID.save(it.file,{id:c.id,athId:c.athId,athName:c.athName,ex:c.ex,date:c.date});if(no){c.novid=no;persist();}}FC.open[c.id]=1;done++;
      FC.q=FC.q.filter(x=>x.id!==it.id);if(it.url)URL.revokeObjectURL(it.url);await del('q',it.id).catch(()=>{});
      FC.who='';FC.paintList();
    }catch(e){console.warn('[FC]',e);it.on=false;it.err=(e&&e.message||'It did not work')+(navigator.onLine===false||/load|fetch|network/i.test(String(e&&e.message))?' The body model needs a connection the first time.':'');}
    FC.paintQ();
  }
  FC.busy=false;try{wake&&wake.release();}catch(e){}
  FC.paintQ();const l=$('fc-list');if(done&&l&&l.scrollIntoView)l.scrollIntoView({behavior:'smooth',block:'start'});
};
/* old rep-by-rep tables are the heavy part. Verdicts, fixes and numbers are kept for good */
FC.trim=()=>FC.all().filter(c=>c.full).slice(80).forEach(c=>{delete c.full;});

/* ---------- his call, and Claude's eyes when he asks ---------- */
FC.call=function(id,v){const c=store()[id];if(!c)return;const n=($('fcn-'+id)||{}).value;c.coach=c.coach&&c.coach.v===v?{...c.coach,v:''}:{...(c.coach||{}),v,date:dayOf()};if(n!=null)c.coach.note=n.trim();persist();FC.paintList();};
FC.note=function(id,t){const c=store()[id];if(!c)return;c.coach={...(c.coach||{}),note:String(t).trim().slice(0,600),date:dayOf()};persist();};
FC.remove=function(id){if(!confirm(window.VID&&VID.has(id)?'Delete this form check and its video?':'Delete this form check?'))return;if(window.VID&&VID.has(id))VID.drop(id).catch(()=>{});try{if(window.RX&&RX.sync)RX.sync.tombstone('formChecks',id);}catch(e){}delete store()[id];del('pic',id).catch(()=>{});persist();FC.paintList();};
const key=()=>typeof _apiKey!=='undefined'&&_apiKey;
FC.ask=async function(id){
  const c=store()[id],p=pics[id];if(!c||!p||!p.raw.length||!key())return;const b=$('fca-'+id);if(b){b.disabled=true;b.textContent='Claude is looking';}
  try{
    const nums=(c.rows||[]).filter(r=>r.worst!=null).map(r=>r.label+': '+LIFT.fmt(r.worst,r)).join('; ');
    const text='Exercise: '+c.ex+'. These are '+(c.kind==='photo'?'one photo':'frames from one video')+' of a high school athlete training with their coach.'+(nums?' Joint tracking measured: '+nums+'. Trust the pictures over a number that does not fit.':'')+' Say whether the form is good or what to change. Only judge what you can see. If the view does not show it, use "unsure" and say how to film it. At most 3 changes, most important first, plain words a coach would say. Return only JSON: {"verdict":"good|close|fix|unsure","why":"one sentence","fixes":[{"head":"3 to 5 word cue","body":"what you see and what to do"}]}';
    const r=await apiFetch({max_tokens:900,messages:[{role:'user',content:[...p.raw.slice(0,4).map(d=>({type:'image',source:{type:'base64',media_type:'image/jpeg',data:d.split(',')[1]}})),{type:'text',text}]}]}),d=await r.json();
    if(d.error)throw new Error(d.error.message||'Claude did not answer');
    const raw=(d.content||[]).filter(x=>x.type==='text').map(x=>x.text).join(''),j=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1));
    c.ai={v:V[j.verdict]&&j.verdict!=='none'?j.verdict:'unsure',why:String(j.why||'').slice(0,300),fixes:(Array.isArray(j.fixes)?j.fixes:[]).slice(0,3).map(f=>({head:String(f&&f.head||'').slice(0,80),body:String(f&&f.body||'').slice(0,300)})),date:dayOf()};
    if(c.verdict==='none')c.verdict=c.ai.v;persist();
  }catch(e){if(typeof toast==='function')toast(String(e.message||e).slice(0,90));}
  FC.paintList();
};

/* ---------- screens ---------- */
const CSS=`#fc{--fl:rgba(255,255,255,.14);font:400 15px/1.45 var(--gl-disp,-apple-system),system-ui,sans-serif;margin-bottom:18px}
#fc *{letter-spacing:normal;box-sizing:border-box}#fc h3{font-weight:600;font-size:19px;line-height:1.25;margin:0;color:var(--text)}#fc p{margin:0}
#fc .fc-soft{color:var(--text2);font-size:14px}#fc .fc-add{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:170px;padding:22px;border:1.5px dashed var(--fl);border-radius:20px;text-align:center}
#fc .fc-add.over{border-color:#5fe3a6}#fc .fc-add b{font-weight:600;font-size:21px;color:var(--text)}#fc .fc-add:focus-within{outline:2px solid #5fe3a6;outline-offset:2px}
html body #fc label.fc-w{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:999px;border:1px solid var(--fl);font:600 16px/1 var(--gl-disp,-apple-system),system-ui,sans-serif!important;color:var(--text)!important;cursor:pointer;position:relative}html body #fc label.fc-w.go{background:#f4f1ea;color:#14201b!important}html body #fc label.fc-w:focus-within{outline:2px solid #5fe3a6;outline-offset:2px}#fc .fc-ways{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:12px 0 4px}#fc .fc-add b.fc-pl{font-size:inherit}#fc .fc-in{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
#fc .fc-row{display:grid;grid-template-columns:84px 1fr;gap:14px;padding:16px 0;border-top:1px solid var(--fl)}#fc .fc-th{width:84px;height:104px;border-radius:14px;object-fit:cover;background:#0004;display:block}
#fc .fc-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}#fc label.fc-l{display:block;font-size:13px;color:var(--text2)}
#fc select,#fc input[type=text],#fc input[type=number],#fc textarea{width:100%;min-height:46px;margin-top:4px;padding:9px 12px;font:inherit;font-size:16px;border-radius:12px}
#fc button{font:inherit;font-weight:600;min-height:44px;padding:9px 18px;border-radius:999px;border:1px solid var(--fl);background:transparent;color:var(--text);cursor:pointer}#fc button.fc-go{background:#f4f1ea;color:#14201b;border-color:#f4f1ea}#fc button:disabled{opacity:.45;cursor:default}#fc button.on{background:#f4f1ea;color:#14201b}
#fc button.fc-x{border:0;padding:9px 4px;color:var(--text2);font-weight:400;font-size:14px}#fc .fc-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
#fc .fc-bar{height:4px;border-radius:4px;background:var(--fl);margin-top:12px;overflow:hidden}#fc .fc-bar i{display:block;height:100%;width:0;background:#5fe3a6;transition:width .2s}
#fc .fc-err{color:#ff8d7a;font-size:14px;margin-top:8px}#fc-list{scroll-margin-top:90px}#fc .fc-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:22px 0 10px}#fc .fc-hd select{width:auto;max-width:60%;margin:0}
#fc .fc-c{border:1px solid var(--fl);border-radius:22px;padding:18px;margin-bottom:12px;background:rgba(255,255,255,.045)}#fc .fc-top{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;border:0;border-radius:0;padding:0;min-height:44px;text-align:left}
#fc .fc-v{flex:none;display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:15px}#fc .fc-v i{width:11px;height:11px;border-radius:50%;background:currentColor}#fc .fc-v[data-v=fix] i{border-radius:2px}#fc .fc-v[data-v=close] i{border-radius:50% 50% 2px 2px}#fc .fc-v:is([data-v=unsure],[data-v=none]) i{background:none;border:2px solid currentColor}
#fc .fc-body{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:22px;margin-top:14px}#fc .fc-pic{width:100%;max-height:440px;object-fit:contain;border-radius:16px;background:#0005;display:block}
#fc ol{list-style:none;margin:10px 0 0;padding:0;counter-reset:f}#fc ol li{padding:12px 0;border-top:1px solid var(--fl);font-size:16px}#fc ol li b{display:block;font-weight:600;font-size:18px;margin-bottom:2px}
#fc table{width:100%;border-collapse:collapse;font-size:15px;margin-top:8px}#fc td{padding:9px 8px 9px 0;border-top:1px solid var(--fl);vertical-align:top;font-size:15px;color:var(--text)}#fc td:nth-child(2){font-weight:600;white-space:nowrap}#fc details{margin-top:14px}#fc summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600}
#fc .fc-call{margin-top:16px;padding-top:14px;border-top:1px solid var(--fl)}#fc .fc-ai{margin-top:14px;padding:14px;border-radius:16px;background:rgba(255,255,255,.05)}
@media (max-width:700px){#fc .fc-body{grid-template-columns:1fr}#fc .fc-pic{max-height:380px}#fc .fc-row{grid-template-columns:64px 1fr}#fc .fc-th{width:64px;height:84px}#fc .fc-add{min-height:140px}}
html body #fc label{font:400 14px/1.4 var(--gl-disp,-apple-system),system-ui,sans-serif!important;letter-spacing:0!important;text-transform:none!important}#fc .fc-add>b{font-size:22px}#fc summary::before{content:'';width:8px;height:8px;border-right:2px solid;border-bottom:2px solid;transform:rotate(-45deg);margin-right:12px;flex:none}#fc details[open] summary::before{transform:rotate(45deg)}@media (max-width:899px){html #nav .tab[data-page=form]{display:none!important}}`;
const vTag=v=>'<span class="fc-v" data-v="'+v+'" style="color:'+V[v][1]+'"><i></i>'+V[v][0]+'</span>';
const opts=(sel)=>'<option value="">Pick athlete</option>'+(S.athletes||[]).slice().sort((a,b)=>name(a).localeCompare(name(b))).map(a=>'<option value="'+esc(a.id)+'"'+(a.id===sel?' selected':'')+'>'+esc(name(a))+'</option>').join('');
FC.paintQ=function(){
  const el=$('fc-q');if(!el)return;const n=FC.q.filter(ready).length;
  el.innerHTML=FC.q.map(it=>{
    if(!it.url)try{it.url=URL.createObjectURL(it.file);}catch(e){it.url='';}
    const th=it.kind==='photo'?'<img class="fc-th" alt="" src="'+it.url+'">':'<video class="fc-th" muted playsinline preload="metadata" src="'+it.url+'#t=0.5"></video>',i="'"+it.id+"'",a=ath(it.athId);
    return'<div class="fc-row">'+th+'<div>'+(it.on?'<h3>'+esc(name(a))+', '+esc(it.ex==='other'?it.other:it.ex)+'</h3><div class="fc-bar"><i id="fcb-'+it.id+'" style="width:'+Math.round((it.p||0)*100)+'%"></i></div><p class="fc-soft" id="fcm-'+it.id+'" role="status" style="margin-top:6px">'+esc(it.msg)+'</p>'
      :'<div class="fc-f"><label class="fc-l">Athlete<select onchange="FC.set('+i+',\'athId\',this.value)">'+opts(it.athId)+'</select></label><label class="fc-l">Exercise<select onchange="FC.set('+i+',\'ex\',this.value)"><option value="">Pick exercise</option>'+EX.map(e=>'<option'+(e[0]===it.ex?' selected':'')+'>'+e[0]+'</option>').join('')+'<option value="other"'+(it.ex==='other'?' selected':'')+'>Something else</option></select></label>'
      +(it.ex==='other'?'<label class="fc-l">What is it?<input type="text" maxlength="60" value="'+esc(it.other)+'" oninput="FC.set('+i+',\'other\',this.value);FC.goBtn()"></label>':'')
      +(a&&!(a.heightIn>0)?'<label class="fc-l">Height in inches (optional)<input type="number" inputmode="decimal" min="40" max="90" onchange="FC.height('+i+',this.value)"></label>':'')+'</div>'
      +(it.ex==='other'?'<p class="fc-soft" style="margin-top:8px">The scan has no rules for this one. It saves the frames for your call'+(key()?', and Claude can look at them.':'.')+'</p>':'')
      +(it.err?'<p class="fc-err">'+esc(it.err)+'</p>':'')+'<button type="button" class="fc-x" onclick="FC.drop('+i+')">Remove</button>')+'</div></div>';}).join('')
    +(FC.q.length?'<div class="fc-acts" style="margin-top:4px"><button type="button" class="fc-go" id="fc-go" onclick="FC.go()">Check form</button><span class="fc-soft" id="fc-left"></span></div>':'');
  FC.goBtn();
};
FC.goBtn=()=>{const b=$('fc-go'),n=FC.q.filter(ready).length;if(!b)return;b.disabled=FC.busy||!n;b.textContent=FC.busy?'Checking':n>1?'Check '+n+' clips':'Check form';const l=$('fc-left'),m=FC.q.length-n;if(l)l.textContent=FC.busy?'Keep this open until it is done.':m?(m===FC.q.length?'Pick the athlete and exercise first.':m+' still need an athlete or exercise.'):'';};
function card(c){
  const v=FC.verdictOf(c),i="'"+c.id+"'",op=FC.open[c.id],p=pics[c.id],mine=c.coach&&c.coach.v,b=c.kind&&FC.before(c);
  let h='<article class="fc-c"><button type="button" class="fc-top" aria-expanded="'+!!op+'" onclick="FC.tog('+i+')"><span><h3>'+esc(c.athName||'No athlete')+'</h3><span class="fc-soft">'+esc(c.ex)+', '+esc(nice(c.date))+'</span></span>'+vTag(V[v]?v:'none')+'</button>';
  if(!op)return h+'</article>';
  const src=p&&(p.marked||p.raw[0]);
  h+='<div class="fc-body"><div>'+(src?'<img class="fc-pic" alt="'+esc(c.ex)+' with the joints marked" src="'+src+'">':'<p class="fc-soft">'+(p===undefined?'Loading the picture':'The picture is on the device that scanned it.')+'</p>')+(window.VID&&VID.has(c.id)?'<button type="button" style="width:100%;margin-top:10px" onclick="VID.play('+i+')">Play the video</button>':c.novid?'<p class="fc-soft" style="margin-top:8px">'+esc(c.novid)+'</p>':'')+(c.rep&&c.reps>1&&src?'<p class="fc-soft" style="margin-top:6px">Rep '+c.rep+' of '+c.reps+'</p>':c.pos?'<p class="fc-soft" style="margin-top:6px">Position: '+esc(c.pos)+'</p>':'')+'</div><div>';
  if(mine&&c.verdict!=='none'&&mine!==c.verdict)h+='<p class="fc-soft">Your call. The scan said: '+V[c.verdict][0].toLowerCase()+'.</p>';
  if(c.why&&!(c.ai&&c.verdict==='none'))h+='<p>'+esc(c.why)+'</p>';
  if(c.fixes.length)h+='<h3>'+(c.verdict==='fix'?'What to change':'Tighten up')+'</h3><ol>'+c.fixes.map(f=>'<li><b>'+esc(f.head)+'</b>'+esc(f.body)+'</li>').join('')+'</ol>';
  else if(c.verdict==='good')h+='<h3>Nothing to change.</h3><p class="fc-soft">'+(c.kind==='photo'?'One photo shows one moment. A video checks every rep.':'Every check was on target'+(c.reps?' over '+c.reps+' rep'+(c.reps>1?'s':''):'')+'.')+'</p>';
  if(b){const had=(b.fixes||[]).map(f=>f.head),now=c.fixes.map(f=>f.head),gone=had.filter(x=>!now.includes(x)),still_=had.filter(x=>now.includes(x));if(c.verdict!=='unsure'&&c.verdict!=='none'&&b.kind===c.kind&&(gone.length||still_.length))h+='<p class="fc-soft" style="margin-top:12px">Since '+esc(nice(b.date))+': '+[gone.length?'cleaned up “'+gone.map(esc).join('” and “')+'”':'',still_.length?'still working on “'+still_.map(esc).join('” and “')+'”':''].filter(Boolean).join(', ')+'</p>';}
  (c.verdict==='unsure'?[]:c.warn||[]).forEach(w=>{h+='<p class="fc-soft" style="margin-top:8px">'+esc(w)+'</p>';});
  if(c.ai)h+='<div class="fc-ai"><h3>Claude: '+V[c.ai.v][0].toLowerCase()+'</h3><p>'+esc(c.ai.why)+'</p>'+(c.ai.fixes.length?'<ol>'+c.ai.fixes.map(f=>'<li><b>'+esc(f.head)+'</b>'+esc(f.body)+'</li>').join('')+'</ol>':'')+'</div>';
  const W={target:'On target',borderline:'Close',error:'Fix',info:'Measured',variant:'Measured'};
  if(c.rows.length)h+='<details><summary>The numbers</summary><table>'+c.rows.filter(r=>r.worst!=null).map(r=>'<tr><td>'+esc(r.label)+'</td><td>'+esc(LIFT.fmt(r.worst,r))+'</td><td>'+(W[r.overall]||'')+(r.norm?'<br><span class="fc-soft">'+esc(r.norm)+'</span>':'')+'</td></tr>').join('')+'</table>'+(c.full?'<button type="button" class="fc-x" onclick="FC.full('+i+')">Every rep</button><div id="fcf-'+c.id+'"></div>':'')+'</details>';
  h+='<div class="fc-call"><p class="fc-soft">Your eye decides. What do you see?</p><div class="fc-acts" style="margin-top:8px">'+['good','close','fix'].map(x=>'<button type="button" class="'+(mine===x?'on':'')+'" aria-pressed="'+(mine===x)+'" onclick="FC.call('+i+',\''+x+'\')">'+V[x][0]+'</button>').join('')+'</div>'
    +'<label class="fc-l" style="margin-top:12px">Note<textarea id="fcn-'+c.id+'" rows="2" maxlength="600" onchange="FC.note('+i+',this.value)">'+esc(c.coach&&c.coach.note||'')+'</textarea></label>'
    +'<div class="fc-acts">'+(key()&&p&&p.raw.length?'<button type="button" id="fca-'+c.id+'" onclick="FC.ask('+i+')">'+(c.ai?'Ask Claude again':'Ask Claude to look')+'</button><span class="fc-soft">Sends the frames to Claude.</span>':'')+'<button type="button" class="fc-x" onclick="FC.remove('+i+')">Delete</button></div></div>';
  return h+'</div></div></article>';
}
FC.full=id=>{const c=store()[id],e=$('fcf-'+id);if(!c||!e||!c.full)return;e.innerHTML=e.innerHTML?'':LIFT.render({id:'',athId:'',athName:c.athName,ts:nice(c.date),result:{lift:c.full}});};
FC.tog=id=>{FC.open[id]=!FC.open[id];FC.paintList();};
FC.paintList=function(){
  const el=$('fc-list');if(!el)return;const has=[...new Set(FC.all().map(c=>c.athId))],L=FC.all(FC.who);
  el.innerHTML=has.length?'<div class="fc-hd"><h3>Form checks</h3>'+(has.length>1?'<select aria-label="Show" onchange="FC.who=this.value;FC.paintList()"><option value="">Everyone</option>'+has.map(id=>{const x=FC.all(id)[0];return'<option value="'+esc(id)+'"'+(FC.who===id?' selected':'')+'>'+esc(x.athName||'No athlete')+'</option>';}).join('')+'</select>':'')+'</div>'+L.slice(0,FC.show).map(card).join('')+(L.length>FC.show?'<button type="button" onclick="FC.show+=20;FC.paintList()">Show older</button>':''):'';
  L.slice(0,FC.show).forEach(c=>{if(FC.open[c.id]&&pics[c.id]===undefined&&!FC['l'+c.id]){FC['l'+c.id]=1;get('pic',c.id).then(p=>{pics[c.id]=p||null;FC.paintList();},()=>{pics[c.id]=null;FC.paintList();});}});
};
function mount(){
  const box=$('pages');if(!box)return false;if($('fc'))return true;
  if(!$('fc-css')){const st=document.createElement('style');st.id='fc-css';st.textContent=CSS;document.head.appendChild(st);}
  const pg=document.createElement('div');pg.className='page';pg.id='pg-form';
  pg.innerHTML='<div class="ph"><div><div class="ph-title">Form check</div></div></div><div id="fc" class="card"><div class="fc-add" id="fc-add"><b>Add videos or photos</b><span class="fc-soft">Pick the athlete and exercise, and it tells you if the form is good or what to change.<br>Film straight from the side, hip height, whole body in the shot. First 30 seconds count.</span><div class="fc-ways"><label class="fc-w go"><span>Videos from Photos</span><input class="fc-in" id="fc-in" type="file" accept="video/*" multiple></label><label class="fc-w"><span>Record now</span><input class="fc-in" id="fc-rec" type="file" accept="video/*" capture="environment"></label><label class="fc-w"><span>Pictures</span><input class="fc-in" id="fc-img" type="file" accept="image/*" multiple></label></div><span class="fc-soft">If your iPad shows a menu, tap <b class="fc-pl">Photo Library</b>.</span></div><div id="fc-q"></div><div id="fc-list"></div></div>';
  box.appendChild(pg);
  ['fc-in','fc-rec','fc-img'].forEach(k=>$(k).addEventListener('change',e=>{const f=[...e.target.files];FC.add(f);e.target.value='';}));
  const z=$('fc-add');['dragover','dragenter'].forEach(n=>z.addEventListener(n,e=>{e.preventDefault();z.classList.add('over');}));['dragleave','drop'].forEach(n=>z.addEventListener(n,()=>z.classList.remove('over')));z.addEventListener('drop',e=>{e.preventDefault();FC.add(e.dataTransfer.files);});
  every('q').then(l=>{(l||[]).sort((a,b)=>a.at-b.at).forEach(x=>{if(!FC.q.some(q=>q.id===x.id)&&!store()[x.id])FC.q.push({...x,msg:''});});FC.paintQ();},()=>{});
  FC.paintQ();FC.paintList();return true;
}
/* a tab on the iPad rail; on the phone it is the first thing under More */
function nav(){
  const n=$('nav');if(!n)return;
  if(!n.querySelector('.tab[data-page="form"]')){const t=document.createElement('div');t.className='tab';t.dataset.page='form';t.textContent='Form';t.onclick=()=>go('form');const m=n.querySelector('.tab[data-page="more"]');n.insertBefore(t,m);}
  if(window.CRX&&CRX.openMenu&&!CRX.openMenu.__fc){const prev=CRX.openMenu,f=function(){const r=prev.apply(this,arguments),h=document.querySelector('#crx-menu .crx-mh');if(h){const b=document.createElement('button');b.type='button';b.innerHTML='<span>Form check</span><small>Videos + photos</small>';b.onclick=()=>{CRX.closeMenu();go('form');};h.after(b);}return r;};f.__fc=true;CRX.openMenu=f;}
}
function install(){
  if(typeof S!=='object'||!window.LIFT||!LIFT.photo||typeof pageInits!=='object')return false;
  const SY=window.RX&&RX.sync;if(!SY||!Array.isArray(SY.KINDS))return false;
  if(!SY.KINDS.some(k=>k.k==='formChecks')){SY.KINDS.push({k:'formChecks',shape:'map'});const sh=SY.shadow.formChecks||(SY.shadow.formChecks={});Object.keys(store()).forEach(id=>{sh[id]=SY.hash(S.formChecks[id]);});}   // already saved ones are known, not newly changed
  if(!mount())return false;
  pageInits.form=()=>{FC.paintQ();FC.paintList();};
  nav();let k=0;const again=setInterval(()=>{nav();if(++k>20)clearInterval(again);},700);
  /* the app opens on the last page used, which can be this one, before it exists: show it now, never a blank screen */
  if(S.page==='form'&&!$('pg-form').classList.contains('active')||!document.querySelector('#pages .page.active'))try{go(document.getElementById('pg-'+S.page)?S.page:'today');}catch(e){}
  /* First Light opens this page with ?open=form. Hold it there while the app finishes starting, unless he taps away */
  if(/[?&]open=form\b/.test(location.search)){let mineNow=true,n=0;const off=()=>{mineNow=false;};document.addEventListener('pointerdown',off,{once:true,capture:true});const who=new URLSearchParams(location.search).get('who');if(who&&ath(who))try{localStorage.setItem('fc_last',JSON.stringify({athId:who}));}catch(e){}try{history.replaceState(null,'',location.pathname+location.hash);}catch(e){}
    (function hold(){if(!mineNow)return;if(S.page!=='form'||!$('pg-form').classList.contains('active'))try{go('form');}catch(e){}if(++n<16)setTimeout(hold,500);})();}
  return true;
}
(function boot(n){let ok=false;try{ok=install();}catch(e){console.warn('[FC] install',e);}if(!ok&&n<60)setTimeout(()=>boot(n+1),300);})(0);
})();
