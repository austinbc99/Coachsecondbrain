/* testing-dropin.js v1.0 — Testing Days (Dec 1 2026)
   Coach Austin C., ATC · Head Coach, FitClub CT

   Every testing day kept as its own record, read against the athlete's own
   test error, and turned into questions for the coach, not prescriptions.

   1. TIMELINE — testing days are built from what the app already logs:
      dated session updates, metric snapshots and the VALD record. A number
      that repeats unchanged on a later date is the same test carried
      forward (the VALD import keeps old fields under the new test date),
      so it stays on the day it was first measured.
   2. REAL CHANGE OR NOISE — each change is called against test error:
      MDC90 = 1.645 × √2 × typical error. Past it = clear. Past √2 × TE but
      under MDC90 = maybe, retest. Under = no clear change. Typical error is
      the athlete's own when her readiness checks give 5+ clean pairs
      (CMJ, pogo RSI), otherwise a published approximation, and every call
      says which one it used.
   3. COMPARABLE? — per day: jumps VALD/other, drop-jump box height, sprint
      laser/hand. Different method = no call, a question instead.
   4. MEASURED, NOT GUESSED — each quality is measured that day, last
      measured on a date, or never measured. Nothing is estimated.
   5. CONTEXT + HER VIEW — coach context, the athlete's own words, plus what
      the app already knows about the days around the test (wellness, pain,
      sessions in the 48 h before).
   6. NEEDS YOU — a short list on Today: test days with no context, changes
      not reviewed, retests due for athletes in today.
   Storage: S.testDays[athId].days[date] (synced map). Numbers are never
   written; only context, view, method and reviewed flags are.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.TX)return;
const TX=window.TX={ver:'1.0'};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const q=s=>"'"+String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'";
const ath=id=>(S.athletes||[]).find(a=>a&&a.id===id);
const nm=a=>a?((a.first||'')+' '+(a.last||'')).trim():'';
const persist=()=>{try{if(typeof save==='function')save();}catch(e){console.warn('[TX] save',e);}};
const toastMsg=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayISO=()=>{try{if(window.TD&&TD.localDate&&!(window.HX&&HX.ctx))return TD.localDate();}catch(e){}return iso(new Date());};
const dnum=d=>{const [y,m,dd]=String(d).slice(0,10).split('-').map(Number);return Date.UTC(y,m-1,dd)/864e5;};
const daysBetween=(a,b)=>Math.round(dnum(b)-dnum(a));
const shift=(d,n)=>{const [y,m,dd]=d.split('-').map(Number);return iso(new Date(y,m-1,dd+n));};
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const short=d=>{const p=String(d).split('-');return p.length===3?MON[+p[1]-1]+' '+(+p[2]):d;};
TX.short=short;

/* ═══════════════ METRICS ═══════════════════════════════════════════════
   te = typical error as % (published approximations for these tests).
   dom = the quality the test answers. grp = method group for comparability. */
TX.M={
  spd:        {l:'10 yd',          u:'s',  dp:3,lower:1,te:1.8,dom:'speed', grp:'sprint'},
  fly10:      {l:'Fly 10',         u:'s',  dp:3,lower:1,te:1.5,dom:'speed', grp:'sprint'},
  sprint40:   {l:'40 yd',          u:'s',  dp:2,lower:1,te:1.2,dom:'speed', grp:'sprint'},
  cod:        {l:'5-10-5',         u:'s',  dp:3,lower:1,te:2.0,dom:'cod',   grp:'sprint'},
  pro_agility:{l:'Pro agility',    u:'s',  dp:3,lower:1,te:2.0,dom:'cod',   grp:'sprint'},
  cmj:        {l:'CMJ',            u:'',   dp:1,te:3.5,dom:'power', grp:'jump',own:'cmj'},
  vj:         {l:'Vertical',       u:'in', dp:1,te:3.5,dom:'power', grp:'other'},
  bj:         {l:'Broad jump',     u:'in', dp:0,te:2.5,dom:'power', grp:'other'},
  cmj_rsimod: {l:'RSI-mod',        u:'',   dp:2,te:6,  dom:'power', grp:'jump'},
  dj_rsi:     {l:'Drop jump RSI',  u:'',   dp:2,te:6,  dom:'reactive',grp:'jump',box:1},
  rsi:        {l:'RSI',            u:'',   dp:2,te:6,  dom:'reactive',grp:'jump',box:1,alias:'dj_rsi'},
  hop_rsi:    {l:'Hop RSI',        u:'',   dp:2,te:6,  dom:'reactive',grp:'jump',own:'rsi'},
  hop_force:  {l:'Hop force',      u:'N',  dp:0,te:5,  dom:'reactive',grp:'jump'},
  sl_hop_l:   {l:'SL hop L',       u:'',   dp:2,te:7,  dom:'single', grp:'jump'},
  sl_hop_r:   {l:'SL hop R',       u:'',   dp:2,te:7,  dom:'single', grp:'jump'},
  sl_jump_power_l:{l:'SL jump power L',u:'W/kg',dp:1,te:6,dom:'single',grp:'jump'},
  sl_jump_power_r:{l:'SL jump power R',u:'W/kg',dp:1,te:6,dom:'single',grp:'jump'},
  sj_rsimod:  {l:'Squat jump RSI-mod',u:'',dp:2,te:7,dom:'power', grp:'jump'},
  sl_jump_force_l:{l:'SL jump force L',u:'N',dp:0,te:5,dom:'single',grp:'jump'},
  sl_jump_force_r:{l:'SL jump force R',u:'N',dp:0,te:5,dom:'single',grp:'jump'},
  nf:         {l:'Nordic',         u:'N',  dp:0,te:7,  dom:'ham',   grp:'other'},
  trap:       {l:'Trap bar 1RM',   u:'lb', dp:0,te:3,  dom:'force', grp:'other'},
  cmj_pf_bm:  {l:'CMJ peak force', u:'N/kg',dp:1,te:4,  dom:'force', grp:'jump'},
  cmj_pf:     {l:'CMJ peak force', u:'N',  dp:0,te:4,  dom:'force', grp:'jump'},
  ohm_cf20:   {l:'OHM CF 20 lb',   u:'',   dp:0,te:5,  dom:'ohm',   grp:'other'},
  ohm_cf40:   {l:'OHM CF 40 lb',   u:'',   dp:0,te:5,  dom:'ohm',   grp:'other'},
  ohm_cf60:   {l:'OHM CF 60 lb',   u:'',   dp:0,te:5,  dom:'ohm',   grp:'other'},
  ohm_cf80:   {l:'OHM CF 80 lb',   u:'',   dp:0,te:5,  dom:'ohm',   grp:'other'}
};
TX.DOM=[
  ['speed','Speed'],['cod','Change of direction'],['power','Jump / power'],['reactive','Reactive strength'],
  ['single','Single-leg'],['force','Max force'],['ham','Hamstring'],['ohm','OHM sprint force']
];
TX.domLabel=k=>(TX.DOM.find(x=>x[0]===k)||[k,k])[1];
TX.fmt=(v,dp)=>{const n=+v;return isNaN(n)?'—':n.toFixed(dp==null?1:dp);};
TX.unit=k=>{const u=(TX.M[k]||{}).u;return u?' '+u:'';};

/* ═══════════════ STORE (context / view / method / reviewed) ═════════════ */
TX.store=function(){if(!S.testDays||typeof S.testDays!=='object'||Array.isArray(S.testDays))S.testDays={};return S.testDays;};
TX.rec=function(athId,date,create){
  const st=TX.store();
  if(!st[athId]){if(!create)return null;st[athId]={id:athId,days:{}};}
  if(!st[athId].days)st[athId].days={};
  if(!st[athId].days[date]){if(!create)return null;st[athId].days[date]={};}
  return st[athId].days[date];
};
TX.setRec=function(athId,date,patch){
  const r=TX.rec(athId,date,true);
  Object.keys(patch).forEach(k=>{const v=patch[k];if(v===''||v==null)delete r[k];else r[k]=v;});
  r.ts=Date.now();persist();
};
TX.installSync=function(){
  try{const SY=window.RX&&RX.sync;if(SY&&Array.isArray(SY.KINDS)&&!SY.KINDS.some(k=>k.k==='testDays'))SY.KINDS.push({k:'testDays',shape:'map'});}catch(e){}
};

/* ═══════════════ 1. TIMELINE ═══════════════════════════════════════════
   One reading per key per date, tagged with where it came from. A value
   identical to the previous reading is the same test carried forward. */
TX.readings=function(a){
  const per={};                                   // key -> {date:{v,src}}
  const put=(k,d,v,src)=>{
    if(!TX.M[k]||!d)return;const n=parseFloat(v);if(isNaN(n))return;
    d=String(d).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return;
    const m=per[k]||(per[k]={});
    if(m[d]&&m[d].src==='session'&&src!=='session')return;   // an explicit dated entry wins
    m[d]={v:n,src};
  };
  (a.metricSnapshots||[]).forEach(s=>{if(s&&s.metrics)Object.keys(s.metrics).forEach(k=>put(k,s.date,s.metrics[k],'snapshot'));});
  (S.sessions&&S.sessions[a.id]||[]).forEach(s=>{if(s&&s.updates)Object.keys(s.updates).forEach(k=>put(k,s.date,s.updates[k],'session'));});
  const v=a.vald||{};
  if(v.test_date)Object.keys(v).forEach(k=>{if(k!=='test_date'&&!(per[k]&&per[k][String(v.test_date).slice(0,10)]))put(k,v.test_date,v[k],'vald');});
  // rsi is the old name for drop jump RSI: fold it into dj_rsi when she has that series
  if(per.rsi&&per.dj_rsi){Object.keys(per.rsi).forEach(d=>{if(!per.dj_rsi[d])per.dj_rsi[d]=per.rsi[d];});delete per.rsi;}
  const out={};
  Object.keys(per).forEach(k=>{
    const days=Object.keys(per[k]).sort();
    const list=[];
    days.forEach(d=>{
      const r=per[k][d],prev=list[list.length-1];
      if(prev&&prev.v===r.v){
        // same number again: carried forward, not a retest, unless both were logged by hand
        if(r.src==='session'&&prev.src==='session')prev.dupes=(prev.dupes||[]).concat(d);
        else if(r.src==='vald')prev.carried=(prev.carried||[]).concat(d);
        return;
      }
      list.push({d,v:r.v,src:r.src});
    });
    if(list.length)out[k]=list;
  });
  return out;
};
TX.days=function(a){
  const R=TX.readings(a),D={};
  Object.keys(R).forEach(k=>R[k].forEach(p=>{(D[p.d]||(D[p.d]={date:p.d,vals:{}})).vals[k]=p;}));
  return Object.keys(D).sort().map(d=>D[d]);
};

/* ═══════════════ 2. TEST ERROR ═════════════════════════════════════════ */
TX.ownTE=function(a,field){
  const log=((S.readiness&&S.readiness[a.id])||[]).filter(e=>e&&e[field]!=null&&!isNaN(+e[field])&&+e[field]>0&&(!e.quad||e.quad==='GREEN')&&!e.pain)
    .slice().sort((x,y)=>String(x.date).localeCompare(String(y.date)));
  const diffs=[];
  for(let i=1;i<log.length;i++){
    const g=daysBetween(log[i-1].date,log[i].date);if(g<1||g>10)continue;
    const m=(+log[i][field]+ +log[i-1][field])/2;diffs.push((+log[i][field]- +log[i-1][field])/m*100);
  }
  if(diffs.length<5)return null;
  const mean=diffs.reduce((s,x)=>s+x,0)/diffs.length;
  const sd=Math.sqrt(diffs.reduce((s,x)=>s+(x-mean)*(x-mean),0)/(diffs.length-1));
  return {te:sd/Math.SQRT2,n:diffs.length};
};
TX.te=function(a,k){
  const M=TX.M[k]||{},pub=M.te||5;
  if(M.own){
    const o=TX.ownTE(a,M.own);
    if(o){const te=Math.max(o.te,pub*0.5);return {te,src:'hers',n:o.n};}
  }
  return {te:pub,src:'published'};
};
/* call one change. a = athlete, k = key, from/to = readings */
TX.call=function(a,k,from,to){
  const M=TX.M[k]||{};
  const T=TX.te(a,k);
  const base=Math.abs(from.v)||1;
  const pct=(to.v-from.v)/base*100;
  const mdc=1.645*Math.SQRT2*T.te, maybe=Math.SQRT2*T.te;
  const better=M.lower?pct<0:pct>0;
  const mag=Math.abs(pct);
  let call='none';
  if(mag>=mdc)call=better?'gain':'drop';
  else if(mag>=maybe)call=better?'maybe-gain':'maybe-drop';
  const band=Math.abs(from.v)*mdc/100;
  return {k,from,to,pct,delta:to.v-from.v,call,band,te:T,better};
};

/* ═══════════════ 3. COMPARABILITY ══════════════════════════════════════ */
TX.SRC={jump:['VALD','Other plates / app','Flight time / mat'],sprint:['Laser gates','Hand timed','Other']};
TX.method=function(a,date,grp){
  const r=TX.rec(a.id,date)||{};const s=r.src||{};
  if(grp==='jump')return s.jump||'';
  if(grp==='sprint')return s.sprint||'';
  return '';
};
TX.comparable=function(a,k,dA,dB){
  const M=TX.M[k]||{};
  if(M.grp==='jump'||M.grp==='sprint'){
    const x=TX.method(a,dA,M.grp),y=TX.method(a,dB,M.grp);
    if(x&&y&&x!==y)return {ok:false,why:x+' on '+short(dA)+', '+y+' on '+short(dB)};
  }
  if(M.box){
    const bx=((TX.rec(a.id,dA)||{}).src||{}).box,by=((TX.rec(a.id,dB)||{}).src||{}).box;
    if(bx&&by&&String(bx)!==String(by))return {ok:false,why:'box '+bx+' cm on '+short(dA)+', '+by+' cm on '+short(dB)};
  }
  return {ok:true};
};

/* ═══════════════ COMPARE TWO DAYS ══════════════════════════════════════ */
TX.compare=function(a,from,to){
  const R=TX.readings(a),rows=[];
  Object.keys(R).forEach(k=>{
    const now=R[k].find(p=>p.d===to);if(!now)return;
    const prior=R[k].filter(p=>p.d<=from&&p.d<to);
    const was=prior[prior.length-1];
    if(!was){rows.push({k,to:now,call:'first'});return;}
    const cmp=TX.comparable(a,k,was.d,to);
    if(!cmp.ok){rows.push({k,from:was,to:now,call:'nocompare',why:cmp.why});return;}
    rows.push(TX.call(a,k,was,now));
  });
  const order=Object.keys(TX.M);
  rows.sort((x,y)=>order.indexOf(x.k)-order.indexOf(y.k));
  return rows;
};

/* ═══════════════ MAX FORCE: CMJ + VBT ══════════════════════════════════
   No IMTP in this system. Max force reads from CMJ concentric peak force
   (VALD) and from velocity-based e1RM (load-velocity profiles saved in the
   Lab). VBT is training, not a test day, so it never creates a testing day. */
TX.VBT_TE=6;   // % typical error for a load-velocity e1RM (approx.)
TX.vbt=function(a){
  const by={};
  ((a.vbt&&a.vbt.sessions)||[]).forEach(s=>{
    if(!s||!s.date||!s.profile)return;const e=parseFloat(s.profile.e1rm);if(!(e>0))return;
    const n=String(s.liftName||s.lift||'Lift').trim();
    (by[n]=by[n]||{}).__n=n;
    const d=String(s.date).slice(0,10),prev=by[n][d];
    if(!prev||s.profile.r2>prev.r2)by[n][d]={d,v:e,r2:s.profile.r2!=null?+s.profile.r2:null};
  });
  const lifts=Object.keys(by).map(n=>({n,pts:Object.keys(by[n]).filter(k=>k!=='__n').sort().map(d=>by[n][d])}));
  if(!lifts.length)return null;
  lifts.sort((x,y)=>(y.pts.length-x.pts.length)||String(y.pts[y.pts.length-1].d).localeCompare(String(x.pts[x.pts.length-1].d)));
  return lifts[0];
};
TX.vbtCall=function(a,L){
  if(!L||L.pts.length<2)return null;
  const to=L.pts[L.pts.length-1],from=L.pts[L.pts.length-2];
  const pct=(to.v-from.v)/from.v*100,mdc=1.645*Math.SQRT2*TX.VBT_TE,maybe=Math.SQRT2*TX.VBT_TE,mag=Math.abs(pct);
  const call=mag>=mdc?(pct>0?'gain':'drop'):(mag>=maybe?(pct>0?'maybe-gain':'maybe-drop'):'none');
  return {from,to,pct,call,band:from.v*mdc/100};
};
TX.addValdKeys=function(){
  try{
    const VI=window.RX&&RX.vald;if(!VI||!VI.KEYS)return;
    if(!VI.KEYS.cmj_pf_bm){
      VI.KEYS.cmj_pf_bm='CMJ concentric peak force / BM (N/kg)';
      VI.KEYS.cmj_pf='CMJ concentric peak force (N)';
      if(typeof VI.PROMPT==='string')VI.PROMPT=VI.PROMPT.replace(/Allowed "values" keys: [\s\S]*$/,'Allowed "values" keys: '+Object.entries(VI.KEYS).map(([k,v])=>k+' = '+v).join('; ')+'.');
    }
    const C=RX.cap;if(C&&Array.isArray(C.VALD_KEYS))['cmj_pf_bm','cmj_pf'].forEach(k=>{if(!C.VALD_KEYS.includes(k))C.VALD_KEYS.push(k);});
  }catch(e){console.warn('[TX] vald keys',e);}
};

/* ═══════════════ 4. MEASURED vs NOT ════════════════════════════════════ */
TX.coverage=function(a,date){
  const R=TX.readings(a);
  return TX.DOM.map(([dom,label])=>{
    const keys=Object.keys(TX.M).filter(k=>TX.M[k].dom===dom&&R[k]);
    const on=keys.filter(k=>R[k].some(p=>p.d===date));
    if(on.length)return {dom,label,state:'measured',keys:on};
    const last=keys.map(k=>{const b=R[k].filter(p=>p.d<date);return b.length?b[b.length-1].d:null;}).filter(Boolean).sort().pop();
    let train=null,vbt=null;
    if(dom==='force'){
      try{const L=TX.vbt(a);if(L){const p=L.pts.filter(x=>x.d<=date).pop()||L.pts[L.pts.length-1];vbt={n:L.n,d:p.d,v:p.v,r2:p.r2};}}catch(e){}
      try{
        if(window.CRX&&CRX.strengthSeries){
          const st=CRX.strengthSeries(a);let best=null;
          Object.keys(st.lifts||{}).forEach(n=>{if(!/trap|deadlift|squat/i.test(n))return;const s=st.lifts[n];const p=s[s.length-1];if(p&&(!best||p.d>best.d))best={n,d:p.d,v:p.v};});
          train=best;
        }
      }catch(e){}
    }
    return {dom,label,state:last?'earlier':'never',last,train,vbt};
  });
};

/* ═══════════════ ASYMMETRY ═════════════════════════════════════════════ */
TX.asym=function(a,date){
  const D=TX.days(a).find(x=>x.date===date);
  const out=[];
  const pair=(l,r,lab)=>{
    const L=D&&D.vals[l],Rr=D&&D.vals[r];if(!L||!Rr)return;
    const hi=Math.max(L.v,Rr.v),lo=Math.min(L.v,Rr.v);if(!(hi>0))return;
    const pct=(hi-lo)/hi*100;
    out.push({test:lab,side:L.v>Rr.v?'L':(Rr.v>L.v?'R':''),pct:Math.round(pct),from:'pair'});
  };
  pair('sl_jump_force_l','sl_jump_force_r','SL jump force');
  pair('sl_hop_l','sl_hop_r','SL hop');
  pair('sl_jump_power_l','sl_jump_power_r','SL jump power');
  // text fields from VALD ("12% L") only count on the VALD test date
  const v=a.vald||{};
  if(String(v.test_date||'').slice(0,10)===date){
    const txt=(val,lab)=>{const m=String(val||'').match(/(\d+(?:\.\d+)?)\s*%?\s*([LR])/i);if(m)out.push({test:lab,side:m[2].toUpperCase(),pct:Math.round(+m[1]),from:'vald'});};
    txt(v.hop_force_asym,'Hop force');
    if(v.cmj_asym)txt(v.cmj_asym,'CMJ');
    if(v.sl_jump_asym_pct!=null&&v.sl_jump_asym_side&&!out.some(x=>/^SL jump/.test(x.test)))out.push({test:'SL jump force',side:String(v.sl_jump_asym_side).charAt(0).toUpperCase(),pct:Math.round(+v.sl_jump_asym_pct),from:'vald'});
  }
  return out.filter(x=>x.side&&x.pct>=1);
};

/* ═══════════════ 5. CONTEXT THE APP ALREADY HAS ════════════════════════ */
TX.autoContext=function(a,date){
  const facts=[];
  const well=(a.wellness||[]).filter(e=>e&&e.date&&daysBetween(e.date,date)>=0&&daysBetween(e.date,date)<=1).sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];
  if(well){
    const bits=[];if(well.score!=null)bits.push('wellness '+well.score+'/100');
    if(well.sleep!=null&&+well.sleep<=2)bits.push('sleep '+well.sleep+'/5');
    if(well.soreness!=null&&+well.soreness<=2)bits.push('soreness '+well.soreness+'/5');
    if(bits.length)facts.push({t:bits.join(', ')+(well.date===date?' on test day':' the day before'),warn:(well.score!=null&&well.score<60)||(well.sleep!=null&&+well.sleep<=2)});
  }
  const pain=[].concat(
    ((S.readiness&&S.readiness[a.id])||[]).filter(e=>e&&e.pain),
    (a.wellness||[]).filter(e=>e&&e.pain)
  ).filter(e=>{const g=daysBetween(e.date,date);return g>=0&&g<=14;});
  if(pain.length){const p=pain.sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];facts.push({t:'Pain logged '+short(p.date)+(p.painArea?': '+p.painArea:''),warn:true});}
  const sess=[];
  const p=S.programs&&S.programs[a.id];
  (p&&p.sessionLog||[]).forEach(e=>{if(e&&e.date){const g=daysBetween(e.date,date);if(g>=1&&g<=2)sess.push(e);}});
  if(sess.length){
    const e=sess.sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];
    const g=daysBetween(e.date,date);
    facts.push({t:'Trained '+(g===1?'the day before':'2 days before')+' (W'+(e.week!=null?e.week:'?')+(e.day?' '+e.day:'')+(e.srpe!=null?', sRPE '+e.srpe:(e.rpe!=null?', RPE '+e.rpe:''))+')',warn:g===1});
  }
  const rdy=((S.readiness&&S.readiness[a.id])||[]).find(e=>e&&e.date===date&&e.quad&&e.quad!=='GREEN');
  if(rdy)facts.push({t:'Readiness check that day: '+rdy.quad,warn:true});
  return facts;
};

/* ═══════════════ FINDINGS — questions, not prescriptions ═══════════════
   Each: {tag, t, pri}. Lower pri shows first. */
TX.findings=function(a,date,from){
  const days=TX.days(a);if(!days.length)return [];
  const out=[],add=(tag,t,pri)=>out.push({tag,t,pri});
  date=date||days[days.length-1].date;
  const prevDay=days.filter(d=>d.date<date).pop();
  from=from||(prevDay&&prevDay.date);
  const rec=TX.rec(a.id,date)||{};
  const facts=TX.autoContext(a,date);
  const factTxt=facts.filter(f=>f.warn).map(f=>f.t).join('; ');
  const lab=k=>(TX.M[k]||{}).l||k;
  const val=(k,v)=>TX.fmt(v,(TX.M[k]||{}).dp)+TX.unit(k);
  const R=TX.readings(a);

  // data checks
  Object.keys(R).forEach(k=>R[k].forEach(p=>{if(p.dupes&&p.dupes.indexOf(date)>=0)add('DATA CHECK',lab(k)+' '+val(k,p.v)+' was logged on '+short(p.d)+' and again on '+short(date)+', same number to the decimal. Same test entered twice, or a real retest?',0);}));
  const carried=Object.keys(R).filter(k=>R[k].some(p=>p.carried&&p.carried.indexOf(date)>=0));
  if(carried.length)add('DATA CHECK',carried.map(lab).join(', ')+(carried.length===1?' sits':' sit')+' on the '+short(date)+' VALD record with the exact number from an earlier day. I\'m reading that as carried over from the old import, not retested. Right?',0);

  if(from){
    const rows=TX.compare(a,from,date);
    rows.filter(r=>r.call==='nocompare').forEach(r=>add('NOT COMPARABLE',lab(r.k)+': '+r.why+'. I won\'t call that a change. Retest the same way?',1));
    rows.filter(r=>r.call==='gain'||r.call==='drop').forEach(r=>{
      const pc=(TX.M[r.k]||{}).lower?'('+Math.abs(Math.round(r.pct))+'% '+(r.pct>0?'slower':'faster')+')':'('+(r.pct>0?'+':'')+Math.round(r.pct)+'%)';
      const err='test error ±'+TX.fmt(r.band,(TX.M[r.k]||{}).dp)+TX.unit(r.k)+(r.te.src==='hers'?', hers':'');
      if(r.call==='gain'){
        let qq='What drove it?';
        if((TX.M[r.k]||{}).box&&!(((TX.rec(a.id,date)||{}).src||{}).box))qq='Same box height both days? If not, this isn\'t comparable.';
        add('CLEAR GAIN',lab(r.k)+' '+val(r.k,r.from.v)+' → '+val(r.k,r.to.v)+' since '+short(r.from.d)+' '+pc+', past '+err+'. '+qq,2);
      }else{
        const ctx=rec.ctx?'Your note: "'+rec.ctx+'". Does that explain it?':(factTxt?'Logged around this test: '+factTxt+'. Enough to explain it, or is this real?':'No context logged for this day. Was she fresh? What did the 48 h before look like?');
        add('CLEAR DROP',lab(r.k)+' '+val(r.k,r.from.v)+' → '+val(r.k,r.to.v)+' since '+short(r.from.d)+' '+pc+', past '+err+'. '+ctx,1);
      }
    });
    rows.filter(r=>r.call==='maybe-gain'||r.call==='maybe-drop').forEach(r=>add('MAYBE',lab(r.k)+' '+(r.pct>0?'+':'')+Math.round(r.pct)+'% since '+short(r.from.d)+'. Bigger than noise, not big enough to call. Hold off until the next test?',4));
    // the block targeted something that didn't clearly move
    const goal=String((a.goals||'')+' '+((S.programs&&S.programs[a.id]&&(S.programs[a.id].goal||S.programs[a.id].phase))||'')).toLowerCase();
    const want=[];
    if(/speed|accel|sprint|fast/.test(goal))want.push('spd','fly10');
    if(/jump|power|explos/.test(goal))want.push('cmj','cmj_rsimod');
    if(/reactive|plyo|elastic|stiff/.test(goal))want.push('dj_rsi','hop_rsi');
    const flat=rows.filter(r=>r.call==='none'&&want.indexOf(r.k)>=0&&daysBetween(r.from.d,date)>=28);
    if(flat.length){const r=flat[0];add('ASK',lab(r.k)+' hasn\'t clearly moved since '+short(r.from.d)+' ('+daysBetween(r.from.d,date)+' days), and it\'s in her goals. Keep the plan another block, or change the stimulus?',3);}
  }

  // asymmetry: a day, or a pattern?
  const asy=TX.asym(a,date).filter(x=>x.pct>=10);
  asy.forEach(x=>{
    const side=x.side==='L'?'left':'right';
    const earlier=days.filter(d=>d.date<date).map(d=>({d:d.date,a:TX.asym(a,d.date).filter(y=>y.test===x.test&&y.pct>=10)[0]})).filter(y=>y.a);
    const same=earlier.filter(y=>y.a.side===x.side),flip=earlier.filter(y=>y.a.side!==x.side);
    const view=String(rec.view||'').toLowerCase();
    const viewHit=view&&new RegExp('\\b'+side+'\\b').test(view)?' She said: "'+rec.view+'". That lines up.':'';
    if(same.length)add('PATTERN','The '+side+' side carried '+x.pct+'% more in '+x.test+', and it did on '+same.map(y=>short(y.d)).join(', ')+' too. That\'s a pattern, not a day. Does film or OnForm show why?'+viewHit,2);
    else if(flip.length)add('ASK',x.test+' favors the '+side+' by '+x.pct+'%. On '+short(flip[flip.length-1].d)+' it was the other side. Probably the day, not the athlete. Did she mention anything?'+viewHit,4);
    else add('ASK','The '+side+' side carried '+x.pct+'% more in '+x.test+'. That describes the day, not a cause. One test can\'t tell you which. Anything you saw?'+viewHit,4);
  });

  // what wasn't measured
  const cov=TX.coverage(a,date);
  // max force from VBT (training, so it reads on the latest testing day only)
  if(date===days[days.length-1].date){
    const L=TX.vbt(a),c=TX.vbtCall(a,L);
    const ln=L?String(L.n).replace(/,.*$/,'').replace(/\s*\(.*\)/,''):'';
    const weak=!!(c&&c.to.r2!=null&&c.to.r2<0.9);
    if(c&&(c.call==='gain'||c.call==='drop')){
      const r2=(c.to.r2!=null&&c.from.r2!=null)?' (R² '+c.from.r2.toFixed(2)+' → '+c.to.r2.toFixed(2)+')':'';
      add(c.call==='gain'?'VBT GAIN':'VBT DROP',ln+' VBT e1RM '+Math.round(c.from.v)+' → '+Math.round(c.to.v)+' lb, '+short(c.from.d)+' → '+short(c.to.d)+' ('+(c.pct>0?'+':'')+Math.round(c.pct)+'%), past ±'+Math.round(c.band)+' lb'+r2+'. '+(weak?'But the new profile is a weak fit, so this could be the profile, not her. Re-profile before moving loads?':(c.call==='gain'?'Real strength, or a cleaner profile? Move her %1RM loads off it?':'Fatigue that day, or real? I\'d hold loads until the next profile.')),3);
    }
    const lp=L&&L.pts[L.pts.length-1];
    if(lp&&lp.r2!=null&&lp.r2<0.9&&!(c&&(c.call==='gain'||c.call==='drop')))add('DATA CHECK',ln+' profile on '+short(lp.d)+' has R² '+lp.r2.toFixed(2)+'. Loads too close together, or a bad rep? I wouldn\'t set loads off it.',1);
  }
  cov.filter(c=>c.state==='earlier'&&['speed','reactive','power'].indexOf(c.dom)>=0).forEach(c=>add('NOT MEASURED',c.label+' wasn\'t tested this day. Last measured '+short(c.last)+'. Planned, or missed?',6));

  // one day only / retest
  if(days.length===1)add('ASK','One testing day is a snapshot, not a trend. When\'s the retest?',6);
  const last=days[days.length-1].date;
  if(date===last){const g=daysBetween(last,todayISO());if(g>=56)add('ASK','Last tested '+Math.round(g/7)+' weeks ago. Is a retest due?',3);}

  // context
  const recent=daysBetween(date,todayISO())<=45;
  if(!rec.ctx&&recent)add('CONTEXT','No context for '+short(date)+'. Sleep, games, the week of training? Without it a drop is just a number.',7);
  if(!rec.view&&recent)add('HER VIEW','What did she notice? How a jump felt can explain a number the plate can\'t.',8);

  return out.sort((x,y)=>x.pri-y.pri);
};

/* ═══════════════ 6. NEEDS YOU ══════════════════════════════════════════ */
TX.needs=function(){
  const t=todayISO(),list=[];
  const planIds=new Set(((S.dayPlan&&S.dayPlan[t]&&S.dayPlan[t].ids)||[]));
  (S.athletes||[]).forEach(a=>{
    if(!a||!a.id)return;
    let days;try{days=TX.days(a);}catch(e){return;}
    if(!days.length)return;
    const last=days[days.length-1].date,age=daysBetween(last,t);
    const rec=TX.rec(a.id,last)||{};
    const why=[];
    if(age<=60){
      if(!rec.reviewed){
        const f=TX.findings(a,last).filter(x=>/CLEAR|PATTERN|DATA|NOT COMPARABLE/.test(x.tag));
        if(f.length)why.push(f.length+' to review');
      }
      if(!rec.ctx&&age<=21)why.push('add context');
    }else if(planIds.has(a.id)&&age>=56)why.push('retest due ('+Math.round(age/7)+' wk)');
    if(why.length)list.push({id:a.id,name:nm(a),date:last,why,age});
  });
  return list.sort((x,y)=>x.age-y.age);
};

/* ═══════════════ UI ════════════════════════════════════════════════════ */
TX.CSS=`
.tx-ov{position:fixed;inset:0;z-index:9000;background:rgba(4,10,26,.72);display:flex;justify-content:center;align-items:flex-start;overflow:auto;-webkit-overflow-scrolling:touch;padding:max(12px,env(safe-area-inset-top)) 10px 40px}
.tx-sh{width:100%;max-width:760px;background:var(--bg2,#0f1d45);border:1px solid var(--border2,rgba(135,165,240,.26));border-radius:18px;padding:16px;color:var(--text,#fff);font-family:var(--mono,inherit)}
.tx-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.tx-top h2{margin:0;font-size:20px}.tx-sub{color:var(--text2,#a9b7da);font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-top:2px}
.tx-x{min-width:44px;min-height:44px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,.18));background:none;color:inherit;font-size:20px;cursor:pointer}
.tx-h{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--text2,#a9b7da);margin:18px 0 8px;font-weight:600}
.tx-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch}
.tx-chips button{flex:none;min-height:40px;padding:0 12px;border-radius:999px;border:1px solid var(--border,rgba(255,255,255,.16));background:none;color:var(--text2,#a9b7da);font:inherit;font-size:13px;cursor:pointer}
.tx-chips button.on{color:var(--text,#fff);border-color:var(--sky,#63b6f7);background:var(--bdim,rgba(61,139,242,.16))}
.tx-chips button.cmp{border-style:dashed;color:var(--sky,#63b6f7)}
.tx-cmpline{font-size:13px;color:var(--text2,#a9b7da);margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tx-cmpline select{font:inherit;font-size:16px;min-height:40px;border-radius:10px;background:var(--bg3,#15265a);color:var(--text,#fff);border:1px solid var(--border,rgba(255,255,255,.16));padding:0 8px}
.tx-f{display:grid;gap:8px}
.tx-fi{border:1px solid var(--border,rgba(255,255,255,.12));border-radius:12px;padding:10px 12px;font-size:14px;line-height:1.45;background:rgba(255,255,255,.02)}
.tx-fi b{display:block;font-size:10px;letter-spacing:.12em;margin-bottom:3px;color:var(--text2,#a9b7da)}
.tx-fi.t-gain b{color:var(--accent,#4fd18b)}.tx-fi.t-drop b,.tx-fi.t-data b,.tx-fi.t-nocmp b{color:var(--orange,#f2b45a)}.tx-fi.t-pat b{color:var(--red,#ff7b7b)}
.tx-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.tx-t{width:100%;border-collapse:collapse;font-size:14px}
.tx-t th{text-align:left;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--text3,#6f80ad);font-weight:600;padding:6px 6px;border-bottom:1px solid var(--border,rgba(255,255,255,.12))}
.tx-t td{padding:8px 6px;border-bottom:1px solid var(--border,rgba(255,255,255,.06));vertical-align:top}
.tx-t td.n{font-variant-numeric:tabular-nums;white-space:nowrap}
.tx-t small{display:block;color:var(--text3,#6f80ad);font-size:11px}
.tx-c{display:inline-block;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid currentColor;white-space:nowrap}
.tx-c.gain{color:var(--accent,#4fd18b)}.tx-c.drop{color:var(--red,#ff7b7b)}.tx-c.maybe{color:var(--orange,#f2b45a)}.tx-c.none,.tx-c.first{color:var(--text2,#a9b7da)}.tx-c.nocompare{color:var(--orange,#f2b45a);border-style:dashed}
.tx-cov{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px}
.tx-cov div{border:1px solid var(--border,rgba(255,255,255,.12));border-radius:10px;padding:8px 10px;font-size:13px}
.tx-cov div span{display:block;font-size:11px;color:var(--text2,#a9b7da)}
.tx-cov .measured{border-color:rgba(79,209,139,.45)}.tx-cov .measured span{color:var(--accent,#4fd18b)}
.tx-cov .never{border-style:dashed;opacity:.8}
.tx-facts{display:grid;gap:4px;margin:0 0 10px;padding:0;list-style:none;font-size:13px}
.tx-facts li{color:var(--text2,#a9b7da)}.tx-facts li.w{color:var(--orange,#f2b45a)}
.tx-lab{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}
.tx-lab small{font-weight:400;color:var(--text2,#a9b7da)}
.tx-ta{width:100%;box-sizing:border-box;min-height:76px;font:inherit;font-size:16px;line-height:1.4;border-radius:10px;padding:10px;background:var(--bg3,#15265a);color:var(--text,#fff);border:1px solid var(--border,rgba(255,255,255,.16));resize:vertical}
.tx-in{font:inherit;font-size:16px;min-height:42px;border-radius:10px;padding:0 10px;background:var(--bg3,#15265a);color:var(--text,#fff);border:1px solid var(--border,rgba(255,255,255,.16));box-sizing:border-box}
.tx-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.tx-row label{font-size:13px;color:var(--text2,#a9b7da);display:flex;flex-direction:column;gap:4px}
.tx-btn{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--border2,rgba(255,255,255,.24));background:none;color:var(--text,#fff);font:inherit;font-weight:600;cursor:pointer}
.tx-btn.go{background:var(--brand,#3d8bf2);border-color:var(--brand,#3d8bf2);color:#fff}
.tx-btn.mic{min-width:44px;padding:0 12px}
.tx-btn.mic.on{border-color:var(--red,#ff7b7b);color:var(--red,#ff7b7b)}
.tx-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.tx-note{font-size:12px;color:var(--text3,#6f80ad);line-height:1.45;margin-top:8px}
.tx-empty{padding:22px 14px;text-align:center;color:var(--text2,#a9b7da);border:1px dashed var(--border,rgba(255,255,255,.18));border-radius:12px;font-size:14px}
.tx-card .tx-mini{display:grid;gap:6px;margin:6px 0 10px}
.tx-card .tx-mini div{font-size:13px;line-height:1.45;color:var(--text,#fff)}
.tx-card .tx-mini b{font-size:10px;letter-spacing:.1em;color:var(--text2,#a9b7da);margin-right:6px}
.tx-needs{border:1px solid var(--border2,rgba(135,165,240,.26));border-radius:14px;padding:12px 14px;margin:0 0 14px;background:var(--bg2,rgba(255,255,255,.03))}
.tx-needs-h{display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer;min-height:36px}
.tx-needs-h b{font-size:15px}.tx-needs-h span{font-size:12px;color:var(--text2,#a9b7da)}
.tx-needs ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:2px}
.tx-needs li button{width:100%;display:flex;justify-content:space-between;gap:10px;align-items:center;min-height:44px;border:0;border-top:1px solid var(--border,rgba(255,255,255,.08));background:none;color:var(--text,#fff);font:inherit;text-align:left;cursor:pointer;padding:0 2px}
.tx-needs li span{font-size:12px;color:var(--orange,#f2b45a);text-align:right}
`;
TX.css=function(){if(document.getElementById('tx-css'))return;const s=document.createElement('style');s.id='tx-css';s.textContent=TX.CSS;document.head.appendChild(s);};

TX.ui={id:null,date:null,from:null};
TX.callHtml=function(r){
  const map={gain:['gain','Clear gain'],drop:['drop','Clear drop'],'maybe-gain':['maybe','Maybe, retest'],'maybe-drop':['maybe','Maybe, retest'],none:['none','No clear change'],first:['first','First reading'],nocompare:['nocompare','Not comparable']};
  const m=map[r.call]||['none',r.call];
  return '<span class="tx-c '+m[0]+'">'+m[1]+'</span>';
};
TX.tagClass=t=>({'CLEAR GAIN':'t-gain','VBT GAIN':'t-gain','CLEAR DROP':'t-drop','VBT DROP':'t-drop','DATA CHECK':'t-data','NOT COMPARABLE':'t-nocmp','PATTERN':'t-pat'})[t]||'';

TX.open=function(athId,date){
  const a=ath(athId);if(!a)return;
  TX.css();
  const days=TX.days(a);
  TX.ui.id=athId;
  TX.ui.date=date&&days.some(d=>d.date===date)?date:(days.length?days[days.length-1].date:null);
  const prev=days.filter(d=>d.date<TX.ui.date).pop();
  TX.ui.from=prev?prev.date:null;
  let ov=document.getElementById('tx-ov');
  if(!ov){ov=document.createElement('div');ov.id='tx-ov';ov.className='tx-ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Testing days');
    ov.addEventListener('click',e=>{if(e.target===ov)TX.close();});document.body.appendChild(ov);}
  TX.render();
};
TX.close=function(){TX.stopMic();const ov=document.getElementById('tx-ov');if(ov)ov.remove();TX.refreshAll();};
TX.pick=function(d){
  const a=ath(TX.ui.id);if(!a)return;TX.saveDraft();
  TX.ui.date=d;const prev=TX.days(a).filter(x=>x.date<d).pop();TX.ui.from=prev?prev.date:null;TX.render();
};
TX.pickFrom=function(d){TX.saveDraft();TX.ui.from=d||null;TX.render();};

TX.render=function(){
  const ov=document.getElementById('tx-ov');if(!ov)return;
  const a=ath(TX.ui.id);if(!a){TX.close();return;}
  const days=TX.days(a),date=TX.ui.date,from=TX.ui.from;
  let h='<div class="tx-sh"><div class="tx-top"><div><div class="tx-sub">Testing days · '+days.length+'</div><h2>'+esc(nm(a))+'</h2></div><button class="tx-x" aria-label="Close" onclick="TX.close()">×</button></div>';
  if(!days.length){
    h+='<div class="tx-empty" style="margin-top:14px">No test numbers for '+esc(a.first||'her')+' yet. Import a VALD file or log a test and the day shows up here.</div></div>';
    ov.innerHTML=h;return;
  }
  h+='<div class="tx-h">Day</div><div class="tx-chips" role="group" aria-label="Testing days">'
    +days.slice().reverse().map(d=>'<button type="button" class="'+(d.date===date?'on':(d.date===from?'cmp':''))+'" onclick="TX.pick(\''+d.date+'\')">'+esc(short(d.date)+" '"+d.date.slice(2,4))+'</button>').join('')+'</div>';
  const earlier=days.filter(d=>d.date<date);
  if(earlier.length)h+='<div class="tx-cmpline">Compared with <select aria-label="Compare with" onchange="TX.pickFrom(this.value)">'+earlier.slice().reverse().map(d=>'<option value="'+d.date+'"'+(d.date===from?' selected':'')+'>'+esc(short(d.date)+' '+d.date.slice(0,4))+'</option>').join('')+'</select></div>';

  // findings
  const F=TX.findings(a,date,from);
  h+='<div class="tx-h">Questions for you</div>';
  h+=F.length?'<div class="tx-f">'+F.map(f=>'<div class="tx-fi '+TX.tagClass(f.tag)+'"><b>'+esc(f.tag)+'</b>'+esc(f.t)+'</div>').join('')+'</div>':'<div class="tx-empty">Nothing to argue about on this day.</div>';

  // numbers
  const rows=from?TX.compare(a,from,date):TX.compare(a,'0000-00-00',date);
  h+='<div class="tx-h">Numbers'+(from?' · '+esc(short(from))+' → '+esc(short(date)):'')+'</div>';
  h+='<div class="tx-scroll"><table class="tx-t"><thead><tr><th>Test</th><th>Then</th><th>Now</th><th>Call</th></tr></thead><tbody>'
    +rows.map(r=>{
      const M=TX.M[r.k]||{};
      const then=r.from?TX.fmt(r.from.v,M.dp)+(r.from.d!==from?'<small>'+esc(short(r.from.d))+'</small>':''):'—';
      const ch=r.from&&r.delta!=null?'<small>'+(r.delta>0?'+':'')+TX.fmt(r.delta,M.dp)+' ('+(r.pct>0?'+':'')+Math.round(r.pct)+'%)</small>':'';
      const err=r.band!=null?'<small>error ±'+TX.fmt(r.band,M.dp)+(r.te.src==='hers'?', hers ('+r.te.n+' checks)':', published')+'</small>':(r.why?'<small>'+esc(r.why)+'</small>':'');
      return '<tr><td>'+esc(M.l||r.k)+(M.u?'<small>'+esc(M.u)+'</small>':'')+'</td><td class="n">'+then+'</td><td class="n"><b>'+TX.fmt(r.to.v,M.dp)+'</b>'+ch+'</td><td>'+TX.callHtml(r)+err+'</td></tr>';
    }).join('')+'</tbody></table></div>';
  h+='<div class="tx-note">Clear = past the 90% smallest detectable change (1.65 × √2 × typical error). Maybe = past normal day-to-day noise but under that line. Published error is an approximation; her own replaces it once she has 5+ clean readiness checks.</div>';

  // coverage
  const cov=TX.coverage(a,date);
  h+='<div class="tx-h">What this day measured</div><div class="tx-cov">'+cov.map(c=>{
    const ln=n=>String(n).replace(/,.*$/,'').replace(/\s*\(.*\)/,'');
    const s=c.dom==='force'&&c.state!=='measured'?(c.vbt?'VBT · '+ln(c.vbt.n)+' ~'+Math.round(c.vbt.v)+' lb ('+short(c.vbt.d)+')':(c.train?'Training · '+ln(c.train.n)+' ~'+Math.round(c.train.v)+' lb e1RM ('+short(c.train.d)+')':(c.last?'CMJ force last '+short(c.last):'No CMJ force or VBT yet'))):(c.state==='measured'?'Measured':(c.state==='earlier'?'Not tested · last '+short(c.last):'Never measured'));
    return '<div class="'+(c.dom==='force'&&c.state!=='measured'?(c.vbt||c.train?'measured':c.state):c.state)+'">'+esc(c.label)+'<span>'+esc(s)+'</span></div>';
  }).join('')+'</div>';

  // this day
  const rec=TX.rec(a.id,date)||{},src=rec.src||{};
  const facts=TX.autoContext(a,date);
  const opt=(list,v)=>'<option value="">Not set</option>'+list.map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('');
  const mic=TX.hasMic()?'<button type="button" class="tx-btn mic" aria-label="Dictate" data-mic="FIELD" onclick="TX.mic(\'FIELD\',this)">🎙</button>':'';
  h+='<div class="tx-h">'+esc(short(date))+' · context</div>'
    +(facts.length?'<ul class="tx-facts">'+facts.map(f=>'<li class="'+(f.warn?'w':'')+'">'+esc(f.t)+'</li>').join('')+'</ul>':'')
    +'<label class="tx-lab" for="tx-ctx">Your context <small>travel, sleep, games, the week of training, anything off about a trial</small></label>'
    +'<div class="tx-row" style="align-items:flex-start;flex-wrap:nowrap"><textarea id="tx-ctx" class="tx-ta" placeholder="Speak or type. The keyboard mic works too.">'+esc(rec.ctx||'')+'</textarea>'+mic.replace(/FIELD/g,'tx-ctx')+'</div>'
    +'<label class="tx-lab" for="tx-view">Her view <small>how it felt, in her words</small></label>'
    +'<div class="tx-row" style="align-items:flex-start;flex-wrap:nowrap"><textarea id="tx-view" class="tx-ta" placeholder="e.g. Landing felt heavy on the left">'+esc(rec.view||'')+'</textarea>'+mic.replace(/FIELD/g,'tx-view')+'</div>'
    +'<div class="tx-row" style="margin-top:6px"><label>After which test<input id="tx-after" class="tx-in" style="width:180px" value="'+esc(rec.viewAfter||'')+'" placeholder="CMJ trial 2"></label></div>'
    +'<div class="tx-h">How it was tested</div>'
    +'<div class="tx-row"><label>Jumps<select id="tx-jump" class="tx-in">'+opt(TX.SRC.jump,src.jump)+'</select></label>'
    +'<label>Drop jump box (cm)<input id="tx-box" class="tx-in" style="width:110px" inputmode="numeric" value="'+esc(src.box||'')+'"></label>'
    +'<label>Sprints<select id="tx-sprint" class="tx-in">'+opt(TX.SRC.sprint,src.sprint)+'</select></label></div>'
    +'<div class="tx-note">Set these when they differ between days. Different method or box height = no change call, just a flag.</div>'
    +'<div class="tx-acts"><button class="tx-btn go" onclick="TX.saveDay()">Save</button>'
    +(rec.reviewed?'<button class="tx-btn" onclick="TX.review(false)">Reviewed ✓ · undo</button>':'<button class="tx-btn" onclick="TX.review(true)">Mark reviewed</button>')
    +'</div></div>';
  ov.innerHTML=h;
};
TX.draft=function(){
  const g=id=>{const el=document.getElementById(id);return el?String(el.value||'').trim():null;};
  const ctx=g('tx-ctx');if(ctx==null)return null;
  const box=g('tx-box').replace(/[^\d.]/g,'');
  const src={};const j=g('tx-jump'),s=g('tx-sprint');if(j)src.jump=j;if(s)src.sprint=s;if(box)src.box=box;
  return {ctx,view:g('tx-view'),viewAfter:g('tx-after'),src:Object.keys(src).length?src:null};
};
TX.saveDraft=function(){
  const d=TX.draft();if(!d||!TX.ui.id||!TX.ui.date)return false;
  const r=TX.rec(TX.ui.id,TX.ui.date)||{};
  const same=(r.ctx||'')===d.ctx&&(r.view||'')===d.view&&(r.viewAfter||'')===d.viewAfter&&JSON.stringify(r.src||null)===JSON.stringify(d.src);
  if(same)return false;
  TX.setRec(TX.ui.id,TX.ui.date,d);return true;
};
TX.saveDay=function(){TX.stopMic();TX.saveDraft();toastMsg('Saved');TX.render();TX.refreshAll();};
TX.review=function(on){TX.saveDraft();TX.setRec(TX.ui.id,TX.ui.date,{reviewed:on?todayISO():''});TX.render();TX.refreshAll();};

/* dictation where the browser has it; the keyboard mic covers the rest */
TX.hasMic=()=>!!(window.SpeechRecognition||window.webkitSpeechRecognition);
TX.mic=function(field,btn){
  if(TX._rec){TX.stopMic();return;}
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return;
  const ta=document.getElementById(field);if(!ta)return;
  try{
    const r=new SR();r.lang='en-US';r.continuous=true;r.interimResults=false;
    const base=ta.value?ta.value.replace(/\s*$/,' '):'';let said='';
    r.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)said+=e.results[i][0].transcript;ta.value=(base+said).trim();};
    r.onend=()=>{TX._rec=null;if(btn)btn.classList.remove('on');};
    r.onerror=()=>{TX._rec=null;if(btn)btn.classList.remove('on');};
    r.start();TX._rec=r;if(btn)btn.classList.add('on');
  }catch(e){TX._rec=null;toastMsg('Mic not available here. Use the keyboard mic.');}
};
TX.stopMic=function(){try{if(TX._rec)TX._rec.stop();}catch(e){}TX._rec=null;};

/* ---------- athlete profile card ---------- */
TX.cardHtml=function(a){
  const days=TX.days(a);
  let body;
  if(!days.length)body='<div class="tx-note" style="margin:0 0 10px">No testing days yet.</div>';
  else{
    const last=days[days.length-1].date,rec=TX.rec(a.id,last)||{};
    const F=TX.findings(a,last).slice(0,3);
    body='<div class="tx-note" style="margin:0 0 6px">'+days.length+' day'+(days.length===1?'':'s')+' · last '+esc(short(last)+' '+last.slice(0,4))+(rec.reviewed?' · reviewed':'')+'</div>'
      +(F.length?'<div class="tx-mini">'+F.map(f=>'<div><b>'+esc(f.tag)+'</b>'+esc(f.t)+'</div>').join('')+'</div>':'');
  }
  return '<div class="card-title" style="justify-content:space-between;"><span>Testing days</span><button class="btn btn-sm" onclick="TX.open(\''+a.id+'\')">Open</button></div>'+body;
};
TX.mountCard=function(){
  const d=document.getElementById('ath-detail');if(!d)return;
  const id=S.selAth||(window.CRX&&CRX._lastAth);const a=ath(id);if(!a)return;
  TX.css();
  let c=document.getElementById('tx-card');
  if(!c){c=document.createElement('div');c.className='card tx-card';c.id='tx-card';}
  c.innerHTML=TX.cardHtml(a);c.dataset.ath=a.id;
  const anchor=document.getElementById('crx-tiles-card')||[...d.children].find(x=>/^—?\s*METRICS/.test(((x.querySelector('.card-title')||x).innerText||'').trim().toUpperCase()))||d.children[0];
  if(anchor&&anchor!==c&&c.previousElementSibling!==anchor)anchor.after(c);
  else if(!c.parentNode)d.appendChild(c);
  c.classList.remove('crx-x-ath');
};
TX.wrapProfile=function(){
  if(typeof window.showAthDetail!=='function'||window.showAthDetail.__tx)return false;
  const prev=window.showAthDetail;
  const f=function(){const r=prev.apply(this,arguments);try{TX.mountCard();}catch(e){console.warn('[TX] card',e);}return r;};
  Object.keys(prev).forEach(k=>{f[k]=prev[k];});
  f.__tx=true;window.showAthDetail=f;
  try{showAthDetail=f;}catch(e){}
  return true;
};
/* simple view folds unknown cards: keep this one out, fix the count */
TX.wrapSimplify=function(){
  if(!window.CRX||typeof CRX.simplify!=='function'||CRX.simplify.__tx)return false;
  const prev=CRX.simplify;
  const f=function(){
    const r=prev.apply(this,arguments);
    try{
      const c=document.getElementById('tx-card');
      if(c&&c.classList.contains('crx-x-ath')){
        c.classList.remove('crx-x-ath');
        const d=document.getElementById('ath-detail'),b=d&&d.querySelector(':scope > .crx-more-btn');
        if(b){b.dataset.n=d.querySelectorAll(':scope > .crx-x-ath').length;CRX.labelMore(b);}
      }
    }catch(e){}
    return r;
  };
  f.__tx=true;CRX.simplify=f;return true;
};

/* ---------- Today: needs you ---------- */
TX.needsOpen=false;
TX.paintNeeds=function(){
  try{
    const pg=document.getElementById('pg-today');if(!pg)return;
    if(window.HX&&HX.date){const old=pg.querySelector('.tx-needs');if(old)old.remove();return;}
    let box=pg.querySelector('.tx-needs');
    const list=TX.needs();
    if(!list.length){if(box)box.remove();return;}
    TX.css();
    const html='<div class="tx-needs-h" role="button" tabindex="0" aria-expanded="'+TX.needsOpen+'" onclick="TX.needsOpen=!TX.needsOpen;TX.paintNeeds()"><div><b>Testing · '+list.length+' need'+(list.length===1?'s':'')+' you</b><br><span>'+esc(list.slice(0,4).map(x=>x.name.split(' ')[0]).join(', ')+(list.length>4?' +'+(list.length-4):''))+'</span></div><span aria-hidden="true">'+(TX.needsOpen?'▴':'▾')+'</span></div>'
      +(TX.needsOpen?'<ul>'+list.map(x=>'<li><button type="button" onclick="TX.open(\''+x.id+'\',\''+x.date+'\')"><b>'+esc(x.name)+'</b><span>'+esc(short(x.date)+' · '+x.why.join(' · '))+'</span></button></li>').join('')+'</ul>':'');
    if(!box){
      box=document.createElement('div');box.className='tx-needs';
      const wrap=pg.querySelector('.td-wrap')||pg;
      const after=wrap.querySelector('.aj-bar')||wrap.querySelector('.td-head');
      if(after&&after.parentNode===wrap)after.after(box);else wrap.insertBefore(box,wrap.firstChild);
    }
    box.innerHTML=html;
  }catch(e){console.warn('[TX] needs',e);}
};
TX.refreshAll=function(){
  try{if(S.page==='today')TX.paintNeeds();}catch(e){}
  try{const c=document.getElementById('tx-card');if(c){const a=ath(c.dataset.ath);if(a)c.innerHTML=TX.cardHtml(a);}}catch(e){}
};

/* ═══════════════ BOOT ══════════════════════════════════════════════════ */
TX.install=function(){
  if(typeof S!=='object'||!S||!Array.isArray(S.athletes))return false;
  TX.installSync();TX.addValdKeys();TX.css();
  TX.wrapProfile();TX.wrapSimplify();
  if(window.TD&&TD.render&&!TD.render.__tx){
    const _r=TD.render;
    const f=function(){const r=_r.apply(this,arguments);TX.paintNeeds();return r;};
    f.__tx=true;TD.render=f;
  }
  try{if(S.page==='today')TX.paintNeeds();}catch(e){}
  try{if(document.getElementById('ath-detail')&&S.selAth&&S.page==='athletes')TX.mountCard();}catch(e){}
  console.log('%c[TX] Testing days v'+TX.ver,'color:#63b6f7');
  return !!(window.TD&&TD.render&&TD.render.__tx);
};
(function boot(n){
  let ok=false;try{ok=TX.install();}catch(e){console.warn('[TX] install',e);}
  if(!ok&&n<40)setTimeout(()=>boot(n+1),500);
  // late layers (CRX boots at 700 ms / load) — wrap them when they appear
  if(n===0)window.addEventListener('load',()=>setTimeout(()=>{try{TX.wrapProfile();TX.wrapSimplify();}catch(e){}},2500));
})(0);
})();
