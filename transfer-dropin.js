/* transfer-dropin.js — Bondarchuk transfer layer (Dec 3 2026)
   Coach Austin C., ATC · Head Coach, FitClub CT

   1. TIERS — every exercise carries a Bondarchuk tier:
        CE  competitive exercise   (free sprints, timed tests, game-speed COD)
        SDE specific developmental (resisted/assisted sprints, OHM, drills, COD drills)
        SPE specific preparatory   (plyos, sprint-position isometrics, hamstring work)
        GPE general preparatory    (squat, hinge, press, pull, trunk, conditioning)
        Prep movement prep / warm-up (not counted in the split)
      Auto-sorted from the name and block. Coach overrides live in one exercise
      library (Transfer → Exercise tiers, or tap the chip on a program table) and
      apply to that exercise name everywhere. ex.tier on an exercise wins.
   2. SPLIT — each program week shows its CE/SDE/SPE/GPE split.
   3. TRACKER — per athlete: KPI (default 10 yd), the current complex, every KPI
      retest since it started, and a call: Developing / Peaked / Flat / Below
      baseline / Retest due. Rotate closes the complex with its result and starts
      the next one, so each athlete builds a record of what transferred.
      Retests are logged as normal dated sessions (updates:{kpi}), so Progress
      charts them too.
   4. SYNC — S.transfer is an append-only log per athlete (map of lists), merged
      as a list kind by the sync layer; nothing is edited in place. */
(function(){
'use strict';
if(window.BTX)return;
const BTX=window.BTX={ver:'1.0'};

const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nk=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
const pad=n=>String(n).padStart(2,'0');
const isoDay=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayISO=()=>{try{if(typeof today==='function')return today();}catch(e){}return isoDay(new Date());};
const mkId=()=>{try{if(typeof uid==='function')return uid();}catch(e){}return Date.now().toString(36)+Math.random().toString(36).slice(2,7);};
const persist=()=>{try{if(typeof save==='function')save();}catch(e){}};
const say=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};
const athById=id=>(S.athletes||[]).find(a=>a&&a.id===id);
const fullName=a=>a?((a.first||'')+' '+(a.last||'')).trim():'';
const dayDiff=(a,b)=>{const x=new Date(a+'T12:00:00'),y=new Date(b+'T12:00:00');return Math.round((y-x)/864e5);};
const shortDate=d=>{const t=new Date(d+'T12:00:00');return isNaN(t)?d:t.toLocaleDateString('en-US',{month:'short',day:'numeric'});};

/* ═══════════════ 1. TIERS ═══════════════════════════════════════════════ */
BTX.TIERS=['CE','SDE','SPE','GPE','PREP'];
BTX.LABEL={CE:'Competitive',SDE:'Specific developmental',SPE:'Specific preparatory',GPE:'General preparatory',PREP:'Prep (not counted)'};
BTX.SHORT={CE:'CE',SDE:'SDE',SPE:'SPE',GPE:'GPE',PREP:'Prep'};
BTX.COLOR={CE:'#ff8a5c',SDE:'#f2c14e',SPE:'#4fd18b',GPE:'#63b6f7',PREP:'#6f80ad'};

// sport-relative: the same exercise can be CE for one sport and GPE for another
BTX.SPORT=[
  [/row|crew/,/\berg\b|rowing|\b2k\b/,'CE'],
  [/track|cross.?country|\bxc\b|running|runner|distance/,/\bmile\b|1600|time trial|\b\d{3,4} ?m\b/,'CE']
];
// order matters: first match wins
BTX.RULES=[
  ['PREP',/\b(warm.?up|movement prep|mobility|activation|cool.?down)\b/,'block'],
  ['PREP',/ankle rock|knee.?to.?wall|open book|wall slide|arm swing|band walk|lateral walk|lateral band|mini.?band|monster walk|world'?s greatest|t-?spine|cat.?cow|leg swing|hip (circle|opener)|90.?90|couch stretch|foam roll|breathing|\bstretch/],
  // lifts and trunk stay general whatever else the name says
  ['GPE',/\bpress\b|chin.?up|pull.?up|pulldown|\brow\b|face pull|pallof|carry|side plank|dead ?bug|^(?!.*(nordic|hamstring)).*\bcurl\b/],
  // jump / force-plate testing is a diagnostic of SPE qualities, not the sport action
  ['SPE',/\bvald\b|force plate|\bcmj\b|\brsi\b|hop test|jump (height|test)|drop jump.*test/],
  ['SPE',/constant speed/],
  ['SDE',/\bohm\b|constant force|1080/],
  // timed / measured / free max-intent running = the competitive action
  ['CE',/retest|\btest\b|\btt\b|time trial|timed|laser|\b505\b|5-0-5|5-10-5|pro.?agility|\bfly(ing)? ?\d|\bflying\b|top speed|max(imal)? velocity|free sprint|game.?speed|small.?sided|scrimmage|\bssg\b|1v1/],
  // modified versions of the competitive action
  ['SDE',/(resisted|assisted) (sprint|run|accel|shuffle|march)|band.?resisted|\bsled\b|\bhill\b|incline (accel|sprint|run|walk)|matrix|assault|runner|treadmill|parachute|overspeed|\btow\b|wicket|wall (drill|march|switch|run|drive)|\ba-?(skip|march|run)\b|\bb-?skip\b|ankling|falling start|\bstarts?\b|decel|plant.?(and|&).?cut|\bcuts?\b|crossover|drop.?step|backpedal|shuffle|closeout|defensive slide|mirror|visual cue|on reaction|fast.?feet|reactive (cod|agility|sprint|cut)|agility|cone|\bcod\b|\brsa\b|repeat(ed)? sprint|shuttle|tempo run/],
  ['CE',/sprint|acceleration|\baccel\b|\b\d+ ?(yd|m) (run|dash)/],
  // same muscles / systems, different movement
  ['SPE',/pogo|\bhops?\b|hopping|bound|\bjumps?\b|jumping|plyo|depth|drop (jump|land|to stick|&|→)|hurdle|skater (pogo|bound|jump|hop)|snap.?down|\bstick\b|landing|med.?ball|\bmb\b|\bthrows?\b|slam|nordic|hamstring|slider|long.?lever|copenhagen|adductor|calf|soleus|tib(ialis)? raise|hip flexor|psoas|knee drive|split squat iso|iso.*(split|bridge|lunge)|reverse hyper/],
  ['GPE',/./]
];
BTX.auto=function(name,block,sport){
  const n=nk(name),b=nk(block),sp=nk(sport);
  if(!n)return 'GPE';
  if(sp)for(const [sre,nre,t] of BTX.SPORT){if(sre.test(sp)&&nre.test(n))return t;}
  for(const [t,re,where] of BTX.RULES){
    if(where==='block'){if(b&&re.test(b))return t;continue;}
    if(re.test(n))return t;
  }
  return 'GPE';
};

/* ---------- state (append-only, synced) ---------- */
BTX.store=function(){if(!S.transfer||typeof S.transfer!=='object'||Array.isArray(S.transfer))S.transfer={};return S.transfer;};
BTX.log=function(key){const st=BTX.store();if(!Array.isArray(st[key]))st[key]=[];return st[key];};
BTX.push=function(key,ev){
  ev=Object.assign({id:mkId(),date:todayISO(),ts:Date.now()},ev);
  BTX.log(key).push(ev);BTX._lib=null;persist();return ev;
};
// exercise library: latest override per exercise name
BTX.lib=function(){
  if(BTX._lib&&BTX._libN===(BTX.log('_lib').length))return BTX._lib;
  const m={};
  BTX.log('_lib').slice().sort((a,b)=>(a.ts||0)-(b.ts||0)).forEach(e=>{if(e&&e.n)m[e.n]=e.tier||'';});
  Object.keys(m).forEach(k=>{if(!m[k])delete m[k];});
  BTX._lib=m;BTX._libN=BTX.log('_lib').length;return m;
};
BTX.setLib=function(name,tier){
  const n=nk(name);if(!n)return;
  if(tier&&!BTX.TIERS.includes(tier))return;
  BTX.push('_lib',{n,name:String(name).trim(),tier:tier||''});
};
BTX.sportOf=id=>{const a=id&&athById(id);return a?(a.sport||''):'';};
BTX.tierOf=function(ex,sport){
  if(!ex)return 'GPE';
  if(ex.tier&&BTX.TIERS.includes(ex.tier))return ex.tier;
  const o=BTX.lib()[nk(ex.name)];if(o)return o;
  return BTX.auto(ex.name,ex.block,sport);
};
BTX.isAuto=function(ex){return !(ex&&((ex.tier&&BTX.TIERS.includes(ex.tier))||BTX.lib()[nk(ex.name)]));};

/* ═══════════════ 2. SPLIT ═══════════════════════════════════════════════ */
BTX.weekExercises=function(w){
  const out=[];
  ((w&&w.days)||[]).forEach(d=>((d&&d.sessions)||[]).forEach(s=>((s&&s.exercises)||[]).forEach(ex=>{if(ex&&ex.name&&!ex.skip)out.push(ex);})));
  return out;
};
BTX.split=function(exs,sport){
  const c={CE:0,SDE:0,SPE:0,GPE:0},list={CE:[],SDE:[],SPE:[],GPE:[]};let n=0;
  (exs||[]).forEach(ex=>{const t=BTX.tierOf(ex,sport);if(t==='PREP')return;c[t]++;n++;if(!list[t].includes(ex.name))list[t].push(ex.name);});
  const pct={};Object.keys(c).forEach(k=>pct[k]=n?Math.round(100*c[k]/n):0);
  return {n,c,pct,list};
};
BTX.curWeekIdx=function(p){const i=p&&p.currentWeek?p.currentWeek-1:0;return Math.max(0,Math.min(i,((p&&p.weeks_data)||[]).length-1));};
BTX.splitBar=function(sp,small){
  if(!sp||!sp.n)return '<div class="btx-bar-empty">No exercises</div>';
  return '<div class="btx-bar'+(small?' sm':'')+'" role="img" aria-label="'+['CE','SDE','SPE','GPE'].map(t=>t+' '+sp.pct[t]+'%').join(', ')+'">'
    +['CE','SDE','SPE','GPE'].filter(t=>sp.c[t]).map(t=>'<i style="flex:'+sp.c[t]+';background:'+BTX.COLOR[t]+'"></i>').join('')+'</div>'
    +'<div class="btx-leg">'+['CE','SDE','SPE','GPE'].map(t=>'<span><b style="background:'+BTX.COLOR[t]+'"></b>'+t+' '+sp.pct[t]+'%</span>').join('')+'</div>';
};

/* ═══════════════ 3. TRACKER ═════════════════════════════════════════════ */
BTX.KPIS=['spd','fly10','cod','pro_agility','sprint40','bj','vj','cmj','dj_rsi','erg2k','mile'];
// KPIs the Progress page doesn't define yet (logged the same way: sessions.updates)
BTX.EXTRA={
  erg2k:{label:'2k erg',unit:'s',lower:true,dp:1,noiseAbs:3,clock:true},
  mile:{label:'Mile',unit:'s',lower:true,dp:0,noiseAbs:5,clock:true}
};
BTX.M=k=>(window.CRX&&CRX.METRICS&&CRX.METRICS[k])||BTX.EXTRA[k]||{label:k,unit:'',dp:2};
BTX.series=function(ath,k){try{if(window.CRX&&CRX.metricSeries)return CRX.metricSeries(ath,k);}catch(e){}return [];};
BTX.noise=function(k,first){const M=BTX.M(k);return M.noise!=null?M.noise:(M.noiseAbs!=null?M.noiseAbs:Math.abs(first||0)*0.03);};
BTX.kpi=function(id){
  const ev=BTX.log(id).filter(e=>e&&e.t==='kpi').sort((a,b)=>(a.ts||0)-(b.ts||0)).pop();
  if(ev&&ev.kpi)return ev.kpi;
  const ath=athById(id);
  const sp=nk(ath&&ath.sport);
  if(/row|crew/.test(sp))return 'erg2k';
  if(/track|cross.?country|\bxc\b|running|distance/.test(sp))return 'mile';
  // default: the speed KPI this athlete actually has data for, else 10 yd
  for(const k of ['spd','fly10','cod','sprint40']){if(ath&&BTX.series(ath,k).length)return k;}
  return 'spd';
};
BTX.setKpi=function(id,k){if(!BTX.KPIS.includes(k))return;BTX.push(id,{t:'kpi',kpi:k});BTX.refresh();};
BTX.progStart=function(p){
  const ds=((p&&p.sessionLog)||[]).map(e=>e&&e.date).filter(Boolean).sort();
  if(ds.length)return ds[0];
  if(p&&typeof p.startDate==='string')return p.startDate.slice(0,10);
  return null;
};
BTX.specific=function(p,sport){
  if(!p||!p.weeks_data||!p.weeks_data.length)return [];
  const w=p.weeks_data[BTX.curWeekIdx(p)];
  const seen={},out=[];
  BTX.weekExercises(w).forEach(ex=>{const t=BTX.tierOf(ex,sport);if((t==='CE'||t==='SDE'||t==='SPE')&&!seen[nk(ex.name)]){seen[nk(ex.name)]=1;out.push({n:ex.name,tier:t});}});
  const o={CE:0,SDE:1,SPE:2};return out.sort((a,b)=>o[a.tier]-o[b.tier]);
};
// the complex in force now: last pinned complex not closed, else the current program
BTX.current=function(id){
  const L=BTX.log(id);
  const closed=new Set(L.filter(e=>e&&e.t==='close').map(e=>e.ref));
  const cx=L.filter(e=>e&&e.t==='cx'&&!closed.has(e.id)).sort((a,b)=>(a.ts||0)-(b.ts||0)).pop();
  const p=S.programs&&S.programs[id];
  if(cx)return Object.assign({pinned:true,changed:!!(p&&p.source&&cx.src&&p.source!==cx.src)},cx);
  if(!p)return null;
  return {pinned:false,start:BTX.progStart(p)||todayISO(),label:p.source||p.phase||'Current program',src:p.source||'',exs:BTX.specific(p,BTX.sportOf(id))};
};
BTX.history=function(id){
  const L=BTX.log(id);const cxs={};L.forEach(e=>{if(e&&e.t==='cx')cxs[e.id]=e;});
  return L.filter(e=>e&&e.t==='close'&&cxs[e.ref]).map(e=>({cx:cxs[e.ref],close:e})).sort((a,b)=>String(b.close.date).localeCompare(String(a.close.date)));
};

/* status of the current complex against the KPI */
BTX.status=function(id){
  const ath=athById(id);if(!ath)return null;
  const k=BTX.kpi(id),M=BTX.M(k),lower=!!M.lower;
  const cx=BTX.current(id);
  const start=cx?cx.start:todayISO();
  const all=BTX.series(ath,k);
  const out={id,ath,k,M,cx,start,all,weeks:Math.max(0,Math.floor(dayDiff(start,todayISO())/7)),tests:0};
  if(!all.length){out.code='nobase';return out;}
  let base=null;all.forEach(x=>{if(x.d<=start)base=x;});
  let after=all.filter(x=>x.d>start);
  if(!base){base=after[0];after=after.slice(1);}
  const noise=BTX.noise(k,base.v);
  const gain=v=>lower?base.v-v:v-base.v;
  out.base=base;out.noise=noise;out.after=after;out.tests=after.length;
  const last=after.length?after[after.length-1]:base;
  out.last=last;out.delta=last.v-base.v;
  out.sinceTest=dayDiff(last.d,todayISO());
  out.due=out.sinceTest>14;
  if(!after.length){out.code='base';return out;}
  let bi=0;after.forEach((x,i)=>{if(gain(x.v)>gain(after[bi].v))bi=i;});
  const best=after[bi],bestGain=gain(best.v),lastGain=gain(last.v),since=after.length-1-bi;
  out.best=best;out.bestGain=bestGain;
  if(bestGain>=noise){
    if(since>=2||(since===1&&bestGain-lastGain>=noise))out.code='peaked';
    else out.code='dev';
  }else if(lastGain<=-noise)out.code='down';
  else if(after.length>=3)out.code='flat';
  else out.code='early';
  return out;
};
BTX.CODE={
  dev:{t:'Developing',c:'up',a:'Keep the complex'},
  peaked:{t:'Peaked',c:'warn',a:'Rotate the complex'},
  flat:{t:'Flat',c:'warn',a:'Not transferring — rotate'},
  down:{t:'Below baseline',c:'bad',a:'Check readiness before rotating'},
  early:{t:'Too early',c:'eq',a:'Within test error — keep retesting'},
  base:{t:'Baseline only',c:'eq',a:'Retest in 1–2 weeks'},
  nobase:{t:'No baseline',c:'eq',a:'Log a baseline test'}
};
BTX.rank=function(st){
  if(!st)return 9;
  const r={peaked:0,flat:1,down:2,nobase:4,base:5,early:6,dev:7}[st.code];
  return (r==null?8:r)-(st.due&&st.code!=='nobase'?0.5:0);
};
BTX.fmt=function(v,M){
  const dp=M&&M.dp!=null?M.dp:2;
  if(M&&M.clock&&Math.abs(v)>=60){const neg=v<0;v=Math.abs(v);const m=Math.floor(v/60),sec=v-m*60;const ss=sec.toFixed(dp);return (neg?'−':'')+m+':'+(parseFloat(ss)<10?'0':'')+ss;}
  return (Math.round(v*Math.pow(10,dp))/Math.pow(10,dp)).toFixed(dp);
};
// "7:32.4" → 452.4 for clock KPIs
BTX.parse=function(val,M){
  const t=String(val==null?'':val).trim();
  const m=t.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
  if(m)return (+m[1])*60+parseFloat(m[2]);
  return parseFloat(t);
};

/* ---------- actions ---------- */
BTX.logTest=function(id,k,val,date){
  const M=BTX.M(k);
  const v=BTX.parse(val,M);if(!(v>0)){say('Enter a number'+(M.clock?' or m:ss':''));return false;}
  const ath=athById(id);if(!ath)return false;
  date=date||todayISO();
  // an unpinned complex with no logged sessions starts "today"; pin it so the
  // start date stops moving and later retests count against this baseline
  try{const cx=BTX.current(id);if(cx&&!cx.pinned)BTX.pin(id);}catch(e){}
  if(!S.sessions||typeof S.sessions!=='object')S.sessions={};
  if(!Array.isArray(S.sessions[id]))S.sessions[id]=[];
  const shown=M.clock?BTX.fmt(v,M):v+(M.unit?' '+M.unit:'');
  S.sessions[id].push({date,notes:(M.label||k)+' retest: '+shown+'.',updates:{[k]:v},src:'transfer'});
  persist();say(fullName(ath)+' · '+(M.label||k)+' '+shown+' logged');
  BTX.refresh();return true;
};
BTX.pin=function(id){
  const cx=BTX.current(id);if(!cx)return null;if(cx.pinned)return cx;
  return BTX.push(id,{t:'cx',start:cx.start,label:cx.label,src:cx.src,exs:cx.exs,kpi:BTX.kpi(id)});
};
BTX.rotate=function(id,label){
  const ath=athById(id);if(!ath)return;
  const st=BTX.status(id);const cx=BTX.pin(id);
  if(cx){
    BTX.push(id,{t:'close',ref:cx.id,result:{kpi:st.k,base:st.base||null,last:st.last||null,best:st.best||null,tests:st.tests,weeks:st.weeks,code:st.code}});
  }
  const p=S.programs&&S.programs[id];
  BTX.push(id,{t:'cx',start:todayISO(),label:label||(p&&p.source)||'New complex',src:(p&&p.source)||'',exs:BTX.specific(p,BTX.sportOf(id)),kpi:st?st.k:BTX.kpi(id)});
  say(fullName(ath)+': complex rotated. Change the program, then retest in 1–2 weeks.');
  BTX.refresh();
};
BTX.askRotate=function(id){
  const ath=athById(id);if(!ath)return;
  const p=S.programs&&S.programs[id];
  let lbl=(p&&p.source)||'New complex';
  try{const r=prompt('Close '+(ath.first||'')+'’s current complex with its result and start a new one. Name the new complex:',lbl);if(r===null)return;lbl=r.trim()||lbl;}catch(e){}
  BTX.rotate(id,lbl);
};
BTX.askTest=function(id){
  const k=BTX.kpi(id),M=BTX.M(k),ath=athById(id);
  let v=null;try{v=prompt((ath?ath.first+' · ':'')+(M.label||k)+(M.clock?' (m:ss)':(M.unit?' ('+M.unit+')':''))+' result:');}catch(e){}
  if(v===null||v===undefined||String(v).trim()==='')return;
  BTX.logTest(id,k,v);
};

/* ═══════════════ 4. UI ══════════════════════════════════════════════════ */
BTX.CSS=`
.btx-chip{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:18px;padding:0 5px;margin-left:4px;border-radius:4px;border:1px solid currentColor;background:transparent;font:700 8.5px/1 var(--disp,system-ui);letter-spacing:.04em;cursor:pointer;vertical-align:middle;opacity:.95}
.btx-chip.auto{border-style:dashed;opacity:.75}
.btx-bar{display:flex;height:10px;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.06);gap:2px}
.btx-bar.sm{height:7px}
.btx-bar i{display:block;min-width:3px}
.btx-leg{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font:600 11px var(--disp,system-ui);color:var(--text2,#a9b7da)}
.btx-leg b{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;vertical-align:0}
.btx-bar-empty{font-size:12px;color:var(--text3,#6f80ad)}
.btx-wk{margin:0 0 12px;padding:10px 12px;border:1px solid var(--border,rgba(135,165,240,.14));border-radius:12px;background:rgba(10,20,52,.35)}
.btx-wk-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:7px;font:700 10.5px var(--disp,system-ui);letter-spacing:.09em;text-transform:uppercase;color:var(--text2,#a9b7da)}
.btx-wk-h a{color:var(--sky,#63b6f7);text-decoration:none;cursor:pointer;letter-spacing:.04em}
#btx-menu{position:fixed;z-index:9999;min-width:210px;padding:6px;border-radius:12px;background:#12224f;border:1px solid rgba(135,165,240,.3);box-shadow:0 18px 40px rgba(0,0,0,.45)}
#btx-menu .h{padding:6px 10px 8px;font:600 11px var(--disp,system-ui);color:var(--text2,#a9b7da)}
#btx-menu button{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:0 10px;border:0;border-radius:8px;background:none;color:#fff;font:600 13px var(--disp,system-ui);text-align:left;cursor:pointer}
#btx-menu button:hover,#btx-menu button.on{background:rgba(255,255,255,.08)}
#btx-menu button b{width:36px;font-size:11px}
#btx-menu button small{margin-left:auto;color:var(--text3,#6f80ad);font-weight:500}
#btx-menu-bg{position:fixed;inset:0;z-index:9998}
.btx-card{grid-column:1/-1}
.btx-row2{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px}
@media(max-width:760px){.btx-row2{grid-template-columns:minmax(0,1fr)}}
.btx-lbl{font:700 10px var(--disp,system-ui);letter-spacing:.1em;text-transform:uppercase;color:var(--text3,#6f80ad);margin:2px 0 6px}
.btx-cx{display:flex;flex-wrap:wrap;gap:6px}
.btx-cx span{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border-radius:999px;background:rgba(255,255,255,.06);font:500 12px var(--disp,system-ui);color:#e6edff}
.btx-cx span b{font-size:9.5px;letter-spacing:.04em}
.btx-tests{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.btx-tests span{padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.05);font:600 12px var(--disp,system-ui);color:#e6edff}
.btx-tests span small{display:block;font-weight:500;font-size:10px;color:var(--text3,#6f80ad)}
.btx-tests span.base{outline:1px dashed rgba(135,165,240,.35)}
.btx-tests span.best{outline:1px solid var(--accent,#4fd18b)}
.btx-st{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;font:700 11.5px var(--disp,system-ui);white-space:nowrap}
.btx-st.up{background:rgba(79,209,139,.14);color:#6ddc9f}
.btx-st.warn{background:rgba(242,180,90,.16);color:#f2c46e}
.btx-st.bad{background:rgba(255,123,123,.15);color:#ff9a9a}
.btx-st.eq{background:rgba(255,255,255,.07);color:var(--text2,#a9b7da)}
.btx-due{font:600 11px var(--disp,system-ui);color:#f2c46e}
.btx-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.btx-acts button,.btx-acts select{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--border2,rgba(135,165,240,.26));background:rgba(255,255,255,.04);color:#fff;font:600 12.5px var(--disp,system-ui);cursor:pointer}
.btx-acts button.go{background:var(--brand,#3d8bf2);border-color:var(--brand,#3d8bf2)}
#btx-card .btx-acts select,.btx-acts select{width:auto !important;min-width:0 !important;max-width:100%;height:40px !important;min-height:40px !important;padding:0 14px !important;border-radius:999px !important;font:600 12.5px var(--disp,system-ui) !important;background:rgba(255,255,255,.04) !important;color-scheme:dark;flex:0 0 auto}
.btx-hist{display:grid;gap:6px}
.btx-hist div{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);font:500 12.5px var(--disp,system-ui);color:#dfe8ff}
.btx-hist small{color:var(--text3,#6f80ad)}
.btx-warn{padding:8px 10px;border-radius:10px;background:rgba(242,180,90,.12);color:#f2c46e;font:500 12.5px var(--disp,system-ui)}
/* roster page */
#btx-host{max-width:1180px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
.btx-tabs{display:flex;gap:6px;flex-wrap:wrap}
.btx-tabs button{min-height:40px;padding:0 16px;border-radius:999px;border:1px solid var(--border,rgba(135,165,240,.14));background:none;color:var(--text2,#a9b7da);font:700 12px var(--disp,system-ui);letter-spacing:.04em;cursor:pointer}
.btx-tabs button.on{background:var(--brand,#3d8bf2);border-color:var(--brand,#3d8bf2);color:#fff}
.btx-sum{display:flex;flex-wrap:wrap;gap:10px}
.btx-sum div{flex:1 1 120px;padding:12px 14px;border-radius:14px;background:var(--glass,rgba(255,255,255,.04));border:1px solid var(--border,rgba(135,165,240,.14))}
.btx-sum b{display:block;font:800 26px/1 var(--disp,system-ui);color:#fff}
.btx-sum small{font:600 10.5px var(--disp,system-ui);letter-spacing:.08em;text-transform:uppercase;color:var(--text2,#a9b7da)}
.btx-list{display:grid;gap:10px}
.btx-ath{display:grid;grid-template-columns:minmax(150px,1.2fr) minmax(120px,1fr) minmax(130px,1fr) minmax(150px,1.1fr) auto;gap:10px 16px;align-items:center;padding:12px 14px;border-radius:14px;background:var(--glass,rgba(255,255,255,.04));border:1px solid var(--border,rgba(135,165,240,.14))}
.btx-ath .nm{font:700 14.5px var(--disp,system-ui);color:#fff;cursor:pointer}
.btx-ath .sub{font:500 11.5px var(--disp,system-ui);color:var(--text2,#a9b7da);margin-top:2px}
.btx-ath .val{font:700 14px var(--disp,system-ui);color:#fff}
.btx-ath .val small{display:block;font:500 11px var(--disp,system-ui);color:var(--text2,#a9b7da)}
.btx-ath .d.good{color:#6ddc9f}.btx-ath .d.bad{color:#ff9a9a}
.btx-ath .acts{display:flex;gap:6px;justify-content:flex-end}
.btx-ath .acts button{min-height:40px;min-width:40px;padding:0 12px;border-radius:999px;border:1px solid var(--border2,rgba(135,165,240,.26));background:none;color:#fff;font:600 12px var(--disp,system-ui);cursor:pointer}
@media(max-width:900px){.btx-ath{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.btx-ath .acts{grid-column:1/-1;justify-content:flex-start}}
.btx-lib-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.btx-lib-tools input{min-height:42px;flex:1 1 220px;padding:0 14px;border-radius:999px;border:1px solid var(--border2,rgba(135,165,240,.26));background:rgba(255,255,255,.04);color:#fff;font:500 14px var(--disp,system-ui)}
.btx-lib{display:grid;gap:6px}
.btx-lr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid var(--border,rgba(135,165,240,.1))}
.btx-lr .n{font:600 13.5px var(--disp,system-ui);color:#fff;min-width:0;overflow-wrap:anywhere}
.btx-lr .n small{display:block;font:500 11px var(--disp,system-ui);color:var(--text3,#6f80ad)}
.btx-seg{display:flex;gap:4px;flex-wrap:wrap}
.btx-seg button{min-height:36px;min-width:44px;padding:0 8px;border-radius:8px;border:1px solid var(--border,rgba(135,165,240,.16));background:none;color:var(--text2,#a9b7da);font:700 11px var(--disp,system-ui);cursor:pointer}
.btx-seg button.on{color:#06101f;border-color:transparent}
.btx-seg button.auto{outline:1px dashed rgba(255,255,255,.35);outline-offset:-3px}
@media(max-width:640px){.btx-lr{grid-template-columns:minmax(0,1fr)}}
.btx-empty{padding:24px 16px;text-align:center;color:var(--text2,#a9b7da);border:1px dashed var(--border,rgba(135,165,240,.2));border-radius:14px}
`;
BTX.css=function(){if(document.getElementById('btx-css'))return;const s=document.createElement('style');s.id='btx-css';s.textContent=BTX.CSS;document.head.appendChild(s);};
const chipHtml=(t,auto)=>'<b style="color:'+BTX.COLOR[t]+'">'+BTX.SHORT[t]+'</b>';
const stHtml=st=>{const C=BTX.CODE[st.code]||BTX.CODE.nobase;return '<span class="btx-st '+C.c+'">'+esc(C.t)+'</span>';};

/* ---------- tier menu (program chips) ---------- */
BTX.closeMenu=function(){['btx-menu','btx-menu-bg'].forEach(i=>{const e=document.getElementById(i);if(e)e.remove();});};
BTX.menu=function(anchor,name,after,auto){
  BTX.closeMenu();BTX.css();
  const cur=BTX.lib()[nk(name)]||'';auto=auto||BTX.auto(name);
  const bg=document.createElement('div');bg.id='btx-menu-bg';bg.onclick=BTX.closeMenu;document.body.appendChild(bg);
  const m=document.createElement('div');m.id='btx-menu';m.setAttribute('role','menu');
  m.innerHTML='<div class="h">'+esc(name)+'</div>';
  const add=(tier,label,sub)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');
    if((tier||'')===cur)b.classList.add('on');
    b.innerHTML=(tier?'<b style="color:'+BTX.COLOR[tier]+'">'+BTX.SHORT[tier]+'</b>':'<b>Auto</b>')+'<span>'+esc(label)+'</span>'+(sub?'<small>'+esc(sub)+'</small>':'');
    b.onclick=()=>{BTX.closeMenu();BTX.setLib(name,tier);if(after)after();};m.appendChild(b);};
  BTX.TIERS.forEach(t=>add(t,BTX.LABEL[t],t===auto&&!cur?'auto':''));
  add('','Use auto','→ '+BTX.SHORT[auto]);
  document.body.appendChild(m);
  const r=anchor.getBoundingClientRect(),W=window.innerWidth,H=window.innerHeight;
  m.style.left=Math.max(8,Math.min(W-m.offsetWidth-8,r.left))+'px';
  m.style.top=((r.bottom+m.offsetHeight+8>H)?Math.max(8,r.top-m.offsetHeight-6):r.bottom+6)+'px';
};

/* ---------- program table decoration ---------- */
BTX.decorate=function(athId,forceWkIdx){
  const p=S.programs&&S.programs[athId];if(!p)return;
  const host=document.querySelector('#prog-detail .prog-week');if(!host)return;
  BTX.css();
  const re=/editEx\('([^']*)',(\d+),(\d+),(\d+),(\d+),'name'/;
  let wi=null;
  host.querySelectorAll('table.tbl tbody tr').forEach(tr=>{
    const inp=tr.querySelector('input[onchange*="\'name\'"]');if(!inp)return;
    const m=(inp.getAttribute('onchange')||'').match(re);if(!m||m[1]!==athId)return;
    const W=+m[2],D=+m[3],Si=+m[4],E=+m[5];wi=W;
    let ex=null;try{ex=p.weeks_data[W].days[D].sessions[Si].exercises[E];}catch(e){}
    if(!ex)return;
    const t=BTX.tierOf(ex,BTX.sportOf(athId)),auto=BTX.isAuto(ex);
    let chip=tr.querySelector('.btx-chip');
    if(!chip){chip=document.createElement('button');chip.type='button';chip.className='btx-chip';inp.insertAdjacentElement('afterend',chip);}
    chip.textContent=BTX.SHORT[t];chip.style.color=BTX.COLOR[t];chip.classList.toggle('auto',auto);
    chip.title=BTX.LABEL[t]+(auto?' (auto) — tap to set':' — tap to change');
    chip.setAttribute('aria-label','Tier '+BTX.LABEL[t]+(auto?', auto':'')+'. Change tier');
    chip.onclick=ev=>{ev.preventDefault();ev.stopPropagation();BTX.menu(chip,ex.name,()=>BTX.decorate(athId,W),BTX.auto(ex.name,ex.block,BTX.sportOf(athId)));};
  });
  if(wi==null)wi=forceWkIdx!==undefined?forceWkIdx:BTX.curWeekIdx(p);
  const w=p.weeks_data&&p.weeks_data[wi];if(!w)return;
  const sp=BTX.split(BTX.weekExercises(w),BTX.sportOf(athId));
  let box=document.getElementById('btx-wk');
  if(!box){box=document.createElement('div');box.id='btx-wk';box.className='btx-wk';host.insertBefore(box,host.firstChild);}
  box.innerHTML='<div class="btx-wk-h"><span>Tier split · Week '+esc(w.week||wi+1)+(w.phase?' · '+esc(w.phase):'')+'</span><a onclick="BTX.openTracker(\''+athId+'\')">Transfer ›</a></div>'+BTX.splitBar(sp);
};

/* ---------- Progress page card ---------- */
BTX.cardHtml=function(id){
  const st=BTX.status(id);if(!st)return '';
  const M=st.M,C=BTX.CODE[st.code]||BTX.CODE.nobase;
  const p=S.programs&&S.programs[id];
  const sp=p&&p.weeks_data&&p.weeks_data.length?BTX.split(BTX.weekExercises(p.weeks_data[BTX.curWeekIdx(p)]),BTX.sportOf(id)):null;
  const cx=st.cx;
  let tests='';
  if(st.base){
    const pts=[st.base].concat(st.after||[]);
    tests='<div class="btx-tests">'+pts.map((x,i)=>'<span class="'+(i===0?'base':'')+(st.best&&x===st.best&&st.code!=='down'?' best':'')+'">'+BTX.fmt(x.v,M)+(M.unit&&!M.clock?' '+esc(M.unit):'')+'<small>'+(i===0?'Baseline · ':'')+shortDate(x.d)+'</small></span>').join('')+'</div>';
  }
  const change=st.base&&st.tests?(()=>{const better=(M.lower?-st.delta:st.delta)>0;const real=Math.abs(st.delta)>=st.noise;return '<div class="crx-strip"><i class="'+(real?(better?'up':'dn'):'eq')+'">'+(real?(better?'↗':'↘'):'→')+'</i><span>'+esc(M.label)+' '+(st.delta>0?'+':'−')+BTX.fmt(Math.abs(st.delta),M)+(M.unit?' '+M.unit:'')+' vs baseline over '+st.tests+' retest'+(st.tests===1?'':'s')+(real?'':' — within test error (±'+BTX.fmt(st.noise,M)+')')+'.</span></div>';})():'';
  const hist=BTX.history(id).slice(0,4).map(h=>{const r=h.close.result||{};const Mx=BTX.M(r.kpi);let ch='';
    if(r.base&&r.best){const d=r.best.v-r.base.v;ch=BTX.fmt(r.base.v,Mx)+' → best '+BTX.fmt(r.best.v,Mx)+' '+(Mx.unit||'');}
    return '<div><span>'+esc(h.cx.label||'Complex')+' <small>· '+(r.weeks!=null?r.weeks+' wk':'')+'</small></span><small>'+esc(ch||((BTX.CODE[r.code]||{}).t||''))+'</small></div>';}).join('');
  return '<div class="crx-card btx-card" id="btx-card"><div class="crx-ch"><span class="crx-ct">Transfer · Bondarchuk</span><span class="crx-src">'+esc(cx?(cx.pinned?'Complex since '+shortDate(cx.start):'Program since '+shortDate(cx.start)):'No program')+'</span></div>'
    +'<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+stHtml(st)+'<span style="font:500 12.5px var(--disp);color:#dfe8ff">'+esc(C.a)+'</span>'+(st.due&&st.code!=='nobase'?'<span class="btx-due">Retest due · last '+st.sinceTest+' d ago</span>':'')+'</div>'
    +(cx&&cx.changed?'<div class="btx-warn">The program changed since this complex started. Rotate to start tracking the new one.</div>':'')
    +'<div class="btx-row2"><div>'
      +'<div class="btx-lbl">KPI · '+esc(M.label)+(M.lower?' (lower is better)':'')+'</div>'
      +(st.base?tests:'<div class="btx-bar-empty">No '+esc(M.label)+' test yet.</div>')
      +change
      +'<div class="btx-acts"><button type="button" class="go" onclick="BTX.askTest(\''+id+'\')">Log '+esc(M.label)+'</button>'
      +'<select aria-label="KPI" onchange="BTX.setKpi(\''+id+'\',this.value)">'+BTX.KPIS.map(k=>'<option value="'+k+'"'+(k===st.k?' selected':'')+'>KPI: '+esc(BTX.M(k).label||k)+'</option>').join('')+'</select>'
      +(cx?'<button type="button" onclick="BTX.askRotate(\''+id+'\')">Rotate complex</button>':'')+'</div>'
    +'</div><div>'
      +'<div class="btx-lbl">Complex · '+esc(cx?cx.label:'—')+(cx?' · wk '+(st.weeks+1):'')+'</div>'
      +(cx&&cx.exs&&cx.exs.length?'<div class="btx-cx">'+cx.exs.slice(0,8).map(e=>'<span>'+chipHtml(e.tier)+esc(e.n)+'</span>').join('')+'</div>':'<div class="btx-bar-empty">No CE / SDE / SPE work in this week.</div>')
      +(sp?'<div class="btx-lbl" style="margin-top:12px">Tier split · this week</div>'+BTX.splitBar(sp):'')
      +(hist?'<div class="btx-lbl" style="margin-top:12px">Past complexes</div><div class="btx-hist">'+hist+'</div>':'')
    +'</div></div></div>';
};
BTX.mountCard=function(){
  if(!window.CRX||S.page!=='progress')return;
  const grid=document.querySelector('#crx-host .crx-grid');if(!grid)return;
  BTX.css();
  const old=document.getElementById('btx-card');if(old)old.remove();
  const id=CRX.state&&CRX.state.ath;if(!id)return;
  const box=document.createElement('div');box.innerHTML=BTX.cardHtml(id);
  if(box.firstChild)grid.appendChild(box.firstChild);
};

/* ---------- Transfer page ---------- */
BTX.view='tracker';BTX.q='';
BTX.rosterIds=function(){return (S.athletes||[]).filter(a=>a&&a.id&&a.first&&S.programs&&S.programs[a.id]).map(a=>a.id);};
BTX.libNames=function(){
  const m={};
  Object.keys(S.programs||{}).forEach(id=>{const p=S.programs[id];if(!p||!athById(id))return;
    (p.weeks_data||[]).forEach(w=>BTX.weekExercises(w).forEach(ex=>{const k=nk(ex.name);if(!k)return;
      if(!m[k])m[k]={k,name:String(ex.name).trim(),n:0,ath:new Set(),block:ex.block||'',sport:BTX.sportOf(id)};
      m[k].n++;m[k].ath.add(id);}));});
  // library overrides for exercises no longer in a program still show
  BTX.log('_lib').forEach(e=>{if(e&&e.n&&!m[e.n])m[e.n]={k:e.n,name:e.name||e.n,n:0,ath:new Set(),block:''};});
  return Object.values(m).sort((a,b)=>a.name.localeCompare(b.name));
};
BTX.render=function(){
  const host=document.getElementById('btx-host');if(!host)return;BTX.css();
  const tabs='<div class="btx-tabs" role="tablist">'+[['tracker','Tracker'],['lib','Exercise tiers']].map(([k,l])=>'<button type="button" role="tab" aria-selected="'+(BTX.view===k)+'" class="'+(BTX.view===k?'on':'')+'" onclick="BTX.view=\''+k+'\';BTX.render()">'+l+'</button>').join('')+'</div>';
  host.innerHTML=tabs+(BTX.view==='lib'?BTX.libHtml():BTX.trackerHtml());
  if(BTX.view==='lib'){const i=document.getElementById('btx-q');if(i&&BTX._focus){i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(e){}}}
};
BTX.trackerHtml=function(){
  const ids=BTX.rosterIds();
  if(!ids.length)return '<div class="btx-empty">No athletes with a program yet. Build a program and they show up here.</div>';
  const rows=ids.map(id=>BTX.status(id)).filter(Boolean).sort((a,b)=>BTX.rank(a)-BTX.rank(b)||fullName(a.ath).localeCompare(fullName(b.ath)));
  const cnt=c=>rows.filter(r=>c(r)).length;
  const sum='<div class="btx-sum">'
    +'<div><b>'+cnt(r=>r.code==='peaked'||r.code==='flat')+'</b><small>Rotate</small></div>'
    +'<div><b>'+cnt(r=>r.code==='dev')+'</b><small>Developing</small></div>'
    +'<div><b>'+cnt(r=>r.code!=='nobase'&&r.due)+'</b><small>Retest due</small></div>'
    +'<div><b>'+cnt(r=>r.code==='nobase')+'</b><small>No baseline</small></div></div>';
  const list='<div class="btx-list">'+rows.map(st=>{
    const M=st.M,a=st.ath,cx=st.cx,C=BTX.CODE[st.code]||BTX.CODE.nobase;
    const p=S.programs[a.id];
    const sp=p&&p.weeks_data&&p.weeks_data.length?BTX.split(BTX.weekExercises(p.weeks_data[BTX.curWeekIdx(p)]),a.sport):null;
    let val='<div class="val">—<small>'+esc(M.label)+' · no test</small></div>';
    if(st.base){
      const real=st.tests&&Math.abs(st.delta)>=st.noise,better=(M.lower?-st.delta:st.delta)>0;
      val='<div class="val">'+BTX.fmt(st.base.v,M)+(st.tests?' → '+BTX.fmt(st.last.v,M):'')+' <span style="font-weight:500;font-size:11px;color:var(--text2)">'+esc(M.unit||'')+'</span>'
        +(st.tests?' <span class="d '+(real?(better?'good':'bad'):'')+'">'+(st.delta>0?'+':'−')+BTX.fmt(Math.abs(st.delta),M)+'</span>':'')
        +'<small>'+esc(M.label)+' · '+st.tests+' retest'+(st.tests===1?'':'s')+' · last '+shortDate(st.last.d)+'</small></div>';
    }
    return '<div class="btx-ath">'
      +'<div><div class="nm" role="button" tabindex="0" onclick="BTX.openTracker(\''+a.id+'\')">'+esc(fullName(a))+'</div><div class="sub">'+esc(cx?cx.label:'')+(cx?' · wk '+(st.weeks+1):'')+'</div></div>'
      +val
      +'<div>'+stHtml(st)+'<div class="sub" style="margin-top:5px">'+esc(C.a)+(st.due&&st.code!=='nobase'?' · <span class="btx-due">retest due</span>':'')+'</div></div>'
      +'<div>'+(sp?BTX.splitBar(sp,true):'')+'</div>'
      +'<div class="acts"><button type="button" onclick="BTX.askTest(\''+a.id+'\')" aria-label="Log '+esc(M.label)+' for '+esc(a.first)+'">+ '+esc(M.label)+'</button>'
      +((st.code==='peaked'||st.code==='flat')?'<button type="button" onclick="BTX.askRotate(\''+a.id+'\')">Rotate</button>':'')+'</div>'
      +'</div>';
  }).join('')+'</div>';
  return sum+list;
};
BTX.libHtml=function(){
  const all=BTX.libNames(),lib=BTX.lib(),q=nk(BTX.q);
  const f=BTX.libFilter||'all';
  const shown=all.filter(x=>(!q||x.k.includes(q))&&(f==='all'||(f==='auto'?!lib[x.k]:BTX.tierOf({name:x.name,block:x.block},x.sport)===f)));
  const counts={};BTX.TIERS.forEach(t=>counts[t]=0);all.forEach(x=>counts[BTX.tierOf({name:x.name,block:x.block},x.sport)]++);
  const fl=[['all','All '+all.length],['auto','Auto-sorted '+all.filter(x=>!lib[x.k]).length]].concat(BTX.TIERS.map(t=>[t,BTX.SHORT[t]+' '+counts[t]]));
  return '<div class="btx-lib-tools"><input id="btx-q" type="search" placeholder="Search exercises" value="'+esc(BTX.q)+'" oninput="BTX.q=this.value;BTX._focus=1;BTX.render()" aria-label="Search exercises"></div>'
    +'<div class="btx-tabs">'+fl.map(([k,l])=>'<button type="button" class="'+(f===k?'on':'')+'" onclick="BTX.libFilter=\''+k+'\';BTX._focus=0;BTX.render()">'+esc(l)+'</button>').join('')+'</div>'
    +(shown.length?'<div class="btx-lib">'+shown.map(x=>{
      const cur=lib[x.k]||'',auto=BTX.auto(x.name,x.block,x.sport),eff=cur||auto;
      return '<div class="btx-lr"><div class="n">'+esc(x.name)+'<small>'+(x.n?x.ath.size+' athlete'+(x.ath.size===1?'':'s'):'not in a program')+(cur?'':' · auto')+'</small></div>'
        +'<div class="btx-seg" role="group" aria-label="Tier for '+esc(x.name)+'">'+BTX.TIERS.map(t=>'<button type="button" class="'+(eff===t?'on'+(cur?'':' auto'):'')+'" style="'+(eff===t?'background:'+BTX.COLOR[t]:'')+'" aria-pressed="'+(eff===t)+'" onclick="BTX.libSet('+JSON.stringify(x.name).replace(/"/g,'&quot;')+',\''+(cur===t?'':t)+'\')">'+BTX.SHORT[t]+'</button>').join('')+'</div></div>';
    }).join('')+'</div>':'<div class="btx-empty">No exercises match.</div>');
};
BTX.libSet=function(name,tier){BTX.setLib(name,tier);BTX._focus=0;BTX.render();};
BTX.openTracker=function(id){
  try{if(window.CRX&&CRX.state){CRX.state.ath=id;try{localStorage.setItem('crx_state',JSON.stringify(CRX.state));}catch(e){}}S.selAth=id;}catch(e){}
  if(typeof go==='function')go('progress');
  setTimeout(()=>{const c=document.getElementById('btx-card');if(c&&c.scrollIntoView)c.scrollIntoView({block:'start',behavior:'smooth'});},150);
};
BTX.refresh=function(){
  try{BTX.closeMenu();}catch(e){}
  try{if(S.page==='transfer')BTX.render();}catch(e){console.warn('[BTX] render',e);}
  try{if(S.page==='progress'&&window.CRX&&CRX.render)CRX.render();}catch(e){console.warn('[BTX] progress',e);}
  try{const d=document.getElementById('prog-detail');if(S.page==='programs'&&d&&d.querySelector('.prog-week')){const id=(document.getElementById('prog-ath')||{}).value;if(id)BTX.decorate(id);}}catch(e){}
};
BTX.mountPage=function(){
  const nav=document.getElementById('nav'),pages=document.getElementById('pages');
  if(!nav||!pages||typeof go!=='function')return false;
  if(!document.getElementById('pg-transfer')){
    const pg=document.createElement('div');pg.className='page';pg.id='pg-transfer';
    pg.innerHTML='<div class="ph"><div><div class="ph-title">Transfer</div><div class="ph-sub">Bondarchuk · KPI per complex · CE / SDE / SPE / GPE</div></div></div><div id="btx-host"></div>';
    pages.appendChild(pg);
  }
  if(!nav.querySelector('.tab[data-page="transfer"]')){
    const t=document.createElement('div');t.className='tab';t.dataset.page='transfer';t.setAttribute('onclick',"go('transfer')");
    t.innerHTML='<span class="ti">⇄</span>Transfer';
    const after=nav.querySelector('.tab[data-page="progress"]');
    const more=nav.querySelector('.tab[data-page="more"]');
    if(after&&after.nextSibling)nav.insertBefore(t,after.nextSibling);else if(more)nav.insertBefore(t,more);else nav.appendChild(t);
    if(S.page==='transfer')t.classList.add('active');
  }
  if(typeof pageInits==='object')pageInits.transfer=BTX.render;
  return true;
};

/* ═══════════════ 5. SYNC + HOOKS ════════════════════════════════════════ */
BTX.hookSync=function(){
  const SY=window.RX&&RX.sync;
  if(SY&&Array.isArray(SY.KINDS)){
    if(!SY.KINDS.some(k=>k.k==='transfer'))SY.KINDS.push({k:'transfer',shape:'map',list:true});
    return;
  }
  if(typeof window.applyRemote==='function'&&!window.applyRemote.__btx){
    const _ar=window.applyRemote;
    const f=function(r){
      const sk=_ar.apply(this,arguments);
      try{if(r&&typeof r==='object'&&r.transfer&&typeof r.transfer==='object'){
        const st=BTX.store();
        Object.keys(r.transfer).forEach(k=>{
          const seen=new Set((st[k]||[]).map(e=>e&&e.id));
          (r.transfer[k]||[]).forEach(e=>{if(e&&e.id&&!seen.has(e.id)){(st[k]=st[k]||[]).push(e);seen.add(e.id);}});
        });
        BTX._lib=null;
      }}catch(e){}
      return sk;
    };
    f.__btx=true;window.applyRemote=f;
  }
};
BTX.hooks=function(){
  if(typeof window.showProgDetail==='function'&&!window.showProgDetail.__btx){
    const prev=window.showProgDetail;
    const f=function(athId,forceWkIdx){
      const r=prev.apply(this,arguments);
      try{BTX.decorate(athId,forceWkIdx);}catch(e){console.warn('[BTX] decorate',e);}
      return r;
    };
    f.__btx=true;f.__crx=prev.__crx;f.__crxs=prev.__crxs;window.showProgDetail=f;
  }
  if(window.CRX&&typeof CRX.render==='function'&&!CRX.render.__btx){
    const prevR=CRX.render;
    const g=function(){const r=prevR.apply(this,arguments);try{BTX.mountCard();}catch(e){console.warn('[BTX] card',e);}return r;};
    g.__btx=true;CRX.render=g;
    if(typeof pageInits==='object'&&pageInits.progress===prevR)pageInits.progress=g;
  }
};
BTX.install=function(){
  if(typeof S!=='object'||!document.getElementById('nav'))return false;
  if(BTX._done)return true;
  if(!BTX.mountPage())return false;
  BTX._done=true;
  // the shell rebuilds #nav on boot; put the tab back whenever that happens
  try{new MutationObserver(()=>{const nav=document.getElementById('nav');if(nav&&!nav.querySelector('.tab[data-page="transfer"]'))BTX.mountPage();}).observe(document.getElementById('nav'),{childList:true});}catch(e){}
  BTX.css();BTX.store();BTX.hookSync();BTX.hooks();
  // re-wrap if a later module replaces these
  setTimeout(BTX.hooks,1500);
  try{if(S.page==='transfer')BTX.render();if(S.page==='progress'&&window.CRX)CRX.render();}catch(e){}
  console.log('%c[BTX] Transfer v'+BTX.ver,'color:#f2c14e');
  return true;
};
(function boot(n){if(BTX.install())return;if(n<40)setTimeout(()=>boot(n+1),500);})(0);
})();
