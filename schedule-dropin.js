/* ═══════════════════════════════════════════════════════════════════════
   COACH OS — DAILY SCHEDULE · LONG-LENGTH HAMSTRING · GAME-SPEED TEST  v2.0
   Coach Austin C., ATC · Head Coach, FitClub CT

   LOAD ORDER: after today-dropin.js.

   1. SCHEDULE (every day)
      Today page → "Add today's schedule": upload the booking-app screenshot
      (read with the app's Claude key) or paste lines like "12:30 Chase Powers".
      Saved to S.schedule[date] = {id,date,slots:[{t,who:[...],note}]} and
      synced. The strip shows each slot; names not on the roster get an
      "Add" button. Once per device per date, if nobody is picked yet, the
      booked athletes are put into S.dayPlan so their cards appear.
   2. ROSTER: Scarlet, Avery J., Lucy, Jeremy M., Denise and Ludlowe Lax are
      added once (fixed ids, so two devices never make duplicates).
   3. LONG-LENGTH HAMSTRING in every program: each strength day (a day with
      a Primary Strength exercise) that has no RDL / long-length / long-lever
      hamstring exercise gets "Long-Lever Hamstring Bridge Iso 2 x 30 s, BW,
      45 s rest" appended at the end of that session (appending keeps every
      logged actual on its exercise). Days already logged are left alone.
      Each program is processed once (p._llHam), so new programs get it too
      and a removed exercise does not come back.
   4. GAME-SPEED TEST on every Today card: 505 L, 505 R, 10y sprint-to-stop.
      Logged to S.sessions[id] (updates t505L, t505R, decel10) and a.vald.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.DS)return;
const DS=window.DS={ver:'2.1'};

/* built-in day (entered by Claude); a saved S.schedule[date] wins over it */
DS.DAYS={
  '2026-11-30':[
    {t:'12:00',who:['Leah Larit'],note:'VALD today: SL jump power L 30.0 / R 25.1 W/kg (16% L-dominant, R 30th pct). CMJ RSI-mod 0.35 (47th pct).'},
    {t:'12:30',who:['Chase Powers'],note:'CMJ + single-leg jump check first. Last retest Aug 3 (31% R-dominant SL asym). Back since Oct 27, no retest since.'},
    {t:'2:45',who:['Ludlowe Lax'],note:'Monday = squat day. About session 17 of 20. Lock 10y / top speed / 5-10-5 / T-drill retests for the last 2-3 sessions before break.'},
    {t:'3:45',who:['Scarlet','Avery J'],note:''},
    {t:'5:00',who:['Lucy','Jeremy M'],note:''},
    {t:'5:45',who:['Mia','Alexa'],note:'One OHM Constant Force rep at 40 lb vs Nov 18. Mia: stays low in acceleration.'},
    {t:'5:45',who:['Denise'],note:''},
    {t:'6:45',who:['Taryn Czick'],note:'Last front squat 100 x5 @ 4-3-0. If OVR is ready: 3-4 rising singles, log bar speed each = front squat baseline.'}
  ]
};
DS.NEW_ROSTER=[
  {id:'ds-scarlet',first:'Scarlet',last:''},
  {id:'ds-avery-j',first:'Avery',last:'J.'},
  {id:'ds-lucy',first:'Lucy',last:''},
  {id:'ds-jeremy-m',first:'Jeremy',last:'M.'},
  {id:'ds-denise',first:'Denise',last:''},
  {id:'ds-ludlowe-lax',first:'Ludlowe',last:'Lax',sport:'Lacrosse',notes:'Team (Ludlowe girls lacrosse).'}
];
/* added later: own flag so devices that already ran the first roster still get them */
DS.NEW_ROSTER2=[
  {id:'ds-leah-larit',first:'Leah',last:'Larit',age:'18',sport:'Field Hockey',plan:'2026-11-30',
   vald:{test_date:'2026-11-30',sl_jump_power_l:30.0,sl_jump_power_r:25.1,asy:16,asys:'L',cmj_rsimod:0.35},
   base:{date:'2026-11-30',notes:'VALD 30 Nov 2026: SL jump peak power/BM L 30.0 W/kg (65th pct) / R 25.1 W/kg (30th pct), asym 16% L; CMJ RSI-mod 0.35 m/s (47th pct).',
         updates:{sl_jump_power_l:30.0,sl_jump_power_r:25.1,asy:16,cmj_rsimod:0.35}}}
];
DS.LL_EX={name:'Long-Lever Hamstring Bridge Iso',block:'Accessory',sets:'2',reps:'30 s',weight:'BW',tempo:'',rpe:'',rest:'45 s',cue:'',why:'',src:'coach'};
DS.LL_RE=/\brdl\b|romanian|good ?morning|stiff[- ]?leg|long[- ]?(length|lever)[^,]*(hamstring|bridge)|hamstring[^,]*long[- ]?(length|lever)/i;

const h=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const q=v=>"'"+String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'";
const hasS=()=>typeof S!=='undefined'&&S;
const athletes=()=>(hasS()&&Array.isArray(S.athletes))?S.athletes:[];
const groups=()=>(hasS()&&Array.isArray(S.groups))?S.groups:[];
const low=s=>String(s||'').trim().toLowerCase();
const persist=()=>{try{if(typeof save==='function')save();}catch(e){console.warn('[DS] save',e);}};
const toastMsg=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};
const lsGet=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const fullName=a=>((a.first||'')+' '+(a.last||'')).trim();

/* ---------- names ---------- */
/* "Chase Powers" -> first+last; "Avery J" -> first + last initial; "Mia" -> first only.
   Returns the athlete only when exactly one matches. */
DS.match=function(name){
  const parts=low(name).replace(/[.,]/g,'').split(/\s+/).filter(Boolean);
  if(!parts.length)return null;
  const f=parts[0], l=parts.slice(1).join(' ');
  const hits=athletes().filter(a=>low(a.first)===f&&(!l||low(a.last).replace(/\./g,'').startsWith(l)));
  if(hits.length===1)return hits[0];
  if(!l){const ex=hits.filter(a=>!low(a.last));if(ex.length===1)return ex[0];}
  return null;
};
DS.today=function(){return window.TD&&TD.localDate?TD.localDate():new Date().toISOString().slice(0,10);};
DS.slots=function(date){
  date=date||DS.today();
  const s=hasS()&&S.schedule&&S.schedule[date];
  if(s&&Array.isArray(s.slots))return s.slots;
  return DS.DAYS[date]||null;
};
DS.resolve=function(slot){
  return (slot.who||[]).map(n=>{const a=DS.match(n);return {raw:n,name:a?fullName(a):n,a};});
};

/* ---------- sync kinds ---------- */
DS.installSync=function(){
  const SY=window.RX&&RX.sync;
  if(SY&&Array.isArray(SY.KINDS)&&!SY.KINDS.some(k=>k.k==='schedule'))SY.KINDS.push({k:'schedule',shape:'map'});
};

/* ---------- roster ---------- */
DS.deleted=function(id){try{return JSON.stringify((S.meta&&S.meta.del)||{}).includes(id);}catch(e){return false;}};
DS.seedRoster=function(){
  if(lsGet('ds_roster_v1')==='1')return 0;
  if(!hasS()||!Array.isArray(S.athletes)||!S.athletes.length)return -1;   // roster not loaded yet
  let n=0;
  DS.NEW_ROSTER.forEach(r=>{
    if(S.athletes.some(a=>a.id===r.id)||DS.deleted(r.id))return;
    const nm=low(r.first+' '+r.last).replace(/\./g,'');
    if(S.athletes.some(a=>low(fullName(a)).replace(/\./g,'')===nm))return;
    S.athletes.push({id:r.id,created:DS.today(),first:r.first,last:r.last,sport:r.sport||'',position:'',age:'',status:'Active',notes:r.notes||'',vald:{}});
    n++;
  });
  lsSet('ds_roster_v1','1');
  if(n){persist();try{if(typeof renderAthList==='function')renderAthList();}catch(e){}}
  return n;
};
DS.seedRoster2=function(){
  if(lsGet('ds_roster_v2')==='1')return 0;
  if(!hasS()||!Array.isArray(S.athletes)||!S.athletes.length)return -1;
  let n=0;
  DS.NEW_ROSTER2.forEach(r=>{
    let a=S.athletes.find(x=>x.id===r.id)||DS.match(r.first+' '+r.last);
    if(!a){if(DS.deleted(r.id))return;
      a={id:r.id,created:DS.today(),first:r.first,last:r.last,sport:r.sport||'',position:'',age:r.age||'',status:'Active',notes:'',vald:Object.assign({},r.vald)};
      S.athletes.push(a);n++;}
    else{if(!a.vald)a.vald={};Object.keys(r.vald).forEach(k=>{if(a.vald[k]==null||a.vald[k]==='')a.vald[k]=r.vald[k];});}
    if(!S.sessions[a.id])S.sessions[a.id]=[];
    if(r.base&&!S.sessions[a.id].some(s=>s.date===r.base.date&&/^VALD/.test(s.notes||''))){S.sessions[a.id].push(JSON.parse(JSON.stringify(r.base)));n++;}
    if(r.plan&&r.plan===DS.today()&&window.TD&&TD.plan){const p=TD.plan();if((p.ids||[]).length&&!(p.ids||[]).includes(a.id)){TD.setPlan((p.ids||[]).concat(a.id),p.gids||[]);n++;}}
  });
  lsSet('ds_roster_v2','1');
  if(n){persist();try{if(typeof renderAthList==='function')renderAthList();}catch(e){}}
  return n;
};

/* ---------- long-length hamstring ---------- */
DS.nextPair=function(sess){
  let max=64;
  (sess.exercises||[]).forEach(ex=>{const m=/^([A-Z])/.exec(String(ex&&ex.pair||''));if(m)max=Math.max(max,m[1].charCodeAt(0));});
  return String.fromCharCode(Math.min(max+1,90))+'1';
};
DS.addLongLength=function(p){
  if(!p||p._llHam||!Array.isArray(p.weeks_data))return 0;
  const logged=new Set((p.sessionLog||[]).map(e=>e.week+'|'+e.day));
  let n=0;
  p.weeks_data.forEach(w=>{
    if(p.done&&p.done['wk'+w.week]===true)return;
    (w.days||[]).forEach(d=>{
      if(logged.has(w.week+'|'+d.day))return;
      const sessions=d.sessions||[];
      const all=[];sessions.forEach(s=>(s.exercises||[]).forEach(ex=>ex&&all.push(ex)));
      const strengthSess=sessions.find(s=>(s.exercises||[]).some(ex=>ex&&ex.block==='Primary Strength'));
      if(!strengthSess)return;
      if(all.some(ex=>DS.LL_RE.test(ex.name||'')))return;
      const ex=Object.assign({},DS.LL_EX,{pair:DS.nextPair(strengthSess)});
      if(!Array.isArray(strengthSess.exercises))strengthSess.exercises=[];
      strengthSess.exercises.push(ex);
      n++;
    });
  });
  p._llHam=DS.today();
  return n;
};
DS.hamAll=function(){
  if(!hasS()||!S.programs||!Object.keys(S.programs).length)return -1;
  let progs=0,days=0;
  Object.keys(S.programs).forEach(id=>{
    const p=S.programs[id]; if(!p||p._llHam)return;
    const n=DS.addLongLength(p); progs++; days+=n;
  });
  if(progs)persist();
  return days;
};


/* Leah Larit — Field Hockey Speed, 4 weeks, 2x/week (built Nov 30 2026) */
DS.leahProg=function(){
  const X=(pair,name,block,sets,reps,weight,rest)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:'',rpe:'',rest,cue:'',why:'',src:'coach'});
  const W=[
    {week:1,phase:'Base',ohm:'40 lb',sq:'RPE 6',sl:'3 R / 2 L',dl:'4',st:3},
    {week:2,phase:'Build',ohm:'40 lb',sq:'RPE 7',sl:'3 R / 2 L',dl:'4',st:4},
    {week:3,phase:'Build',ohm:'60 lb',sq:'RPE 8',sl:'3 R / 2 L',dl:'5',st:4},
    {week:4,phase:'Retest',ohm:'40 lb',sq:'RPE 6',sl:'2 R / 2 L',dl:'4',st:3}];
  return {programVersion:'leah-fh-nov26-v1',source:'Field Hockey Speed (4 wk, 2x/wk)',goal:'Field hockey speed — acceleration, COD/decel, right-leg force',
    season:'Off-Season',loading:'rpe',weeks:4,primaryGoals:['Acceleration','COD + deceleration','Right SL jump power up (R < L, 16%)'],
    weeks_data:W.map(w=>({week:w.week,phase:w.phase,days:[
      {day:'Day A',sessions:[{type:'Acceleration + Force',warmup:'',exercises:(w.week===4?[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','VALD: SL Jump + CMJ','Speed / COD',1,'3/side','BW','60 s'),
        X('B2','10 yd Sprint — Test','Speed / COD',3,1,'BW','2 min'),
        X('C1','OHM Constant Force Sprint 10 yd — Test','Speed / COD',2,1,w.ohm,'2 min'),
        X('D1','Trap Bar Deadlift','Primary Strength',3,w.dl,w.sq,'2 min'),
        X('D2','RFESS','Primary Strength',w.sl,6,'DB','60 s'),
        X('E1','Nordic Hamstring, Band-Assisted','Accessory',2,4,'Assist as needed','60 s'),
        X('E2','Long-Lever Hamstring Bridge Iso','Accessory',2,'30 s','BW','45 s')]:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','Falling Start 10 yd','Speed / COD',4,1,'BW','60 s'),
        X('B2','OHM Constant Force Sprint 10 yd','Speed / COD',w.st,1,w.ohm,'90 s'),
        X('C1','SL Hop → Stick','Plyo / Reactive',w.sl,3,'BW','45 s'),
        X('C2','Box Drop → Stick','Plyo / Reactive',3,3,'12"','45 s'),
        X('D1','Trap Bar Deadlift','Primary Strength',4,w.dl,w.sq,'2 min'),
        X('D2','RFESS','Primary Strength',w.sl,6,'DB','60 s'),
        X('E1','Nordic Hamstring, Band-Assisted','Accessory',3,4,'Assist as needed','60 s'),
        X('E2','Long-Lever Hamstring Bridge Iso','Accessory',2,'30 s','BW','45 s'),
        X('F1','Copenhagen Plank, Short Lever','Accessory',2,'20 s/side','BW','45 s')])}]},
      {day:'Day B',sessions:[{type:'COD + Decel + Top Speed',warmup:'',exercises:(w.week===4?[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','505 — Test (L + R turn)','Speed / COD',2,'1/side','BW','2 min'),
        X('B2','10 yd Sprint-to-Stop — Test','Speed / COD',2,1,'BW','90 s'),
        X('C1','Fly 10, 20 yd Build-In','Speed / COD',3,1,'BW','2 min'),
        X('D1','Front Squat','Primary Strength',3,5,w.sq,'2 min'),
        X('D2','SL RDL','Primary Strength',w.sl,6,'DB','60 s')]:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','Decel: 10 yd → 3-Step Stop','Speed / COD',4,1,'BW','60 s'),
        X('B2','505 (L + R turn)','Speed / COD',3,'1/side','BW','90 s'),
        X('C1','Fly 10, 20 yd Build-In','Speed / COD',w.st,1,'BW','2 min'),
        X('D1','Lateral Bound → Stick','Plyo / Reactive',3,'3/side','BW','45 s'),
        X('D2','Pogo','Plyo / Reactive',2,10,'BW','45 s'),
        X('E1','Front Squat','Primary Strength',4,5,w.sq,'2 min'),
        X('E2','SL RDL','Primary Strength',w.sl,6,'DB','60 s'),
        X('F1','Pallof Press, Half-Kneeling','Accessory',2,'8/side','Band','45 s')])}]}
    ]}))};
};
DS.loadLeahProg=function(){
  if(lsGet('ds_leahprog_v1')==='1')return 0;
  if(!hasS()||!S.programs||!window.CRX||!CRX.install)return -1;
  const a=S.athletes.find(x=>x.id==='ds-leah-larit')||DS.match('Leah Larit'); if(!a)return -1;
  if(!a.sport)a.sport='Field Hockey';
  const st=CRX.install(a,DS.leahProg());
  const p=S.programs[a.id]; if(p)p._llHam=DS.today();
  lsSet('ds_leahprog_v1','1');
  return st==='same'?0:1;
};


/* Chase Powers — Speed + Power return block, 4 weeks, 2x/week (built Nov 30 2026) */
DS.chaseProg=function(){
  const X=(pair,name,block,sets,reps,weight,rest)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:'',rpe:'',rest,cue:'',why:'',src:'coach'});
  const W=[
    {week:1,phase:'Base',rpe:'RPE 6',tb:'3',sl:'3 L / 2 R',st:3,ohm:'40 lb'},
    {week:2,phase:'Build',rpe:'RPE 7',tb:'3',sl:'3 L / 2 R',st:4,ohm:'40 lb'},
    {week:3,phase:'Build',rpe:'RPE 8',tb:'3',sl:'3 L / 2 R',st:4,ohm:'60 lb'},
    {week:4,phase:'Retest',rpe:'RPE 6',tb:'3',sl:'2 L / 2 R',st:3,ohm:'40 lb'}];
  return {programVersion:'chase-nov26-v1',source:'Speed + Power Return Block (4 wk, 2x/wk)',goal:'Speed and strength; CMJ transfer; left SL force',
    season:'Off-Season',loading:'rpe',weeks:4,primaryGoals:['Close CMJ transfer gap','Left SL jump up (31% R-dominant Aug 3)','10 yd + 5-10-5 at week 4 retest'],
    weeks_data:W.map(w=>({week:w.week,phase:w.phase,days:[
      {day:'Day A',sessions:[{type:'Acceleration + Power',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1',w.week===4?'VALD: CMJ + SL Jump — Retest':'VALD: CMJ + SL Jump Check','Speed / COD',1,'3 + 3/side','BW','60 s'),
        X('C1','Falling Start 10 yd','Speed / COD',4,1,'BW','60 s'),
        X('C2',w.week===4?'OHM Constant Force Sprint 10 yd — Test':'OHM Constant Force Sprint 10 yd','Speed / COD',w.st,1,w.ohm,'90 s'),
        X('D1','Trap Bar Deadlift','Primary Strength',w.week===1?3:4,w.tb,w.rpe,'2 min'),
        X('D2','CMJ','Plyo / Reactive',4,3,'BW','—'),
        X('E1','RFESS','Primary Strength',w.sl,6,'DB','60 s'),
        X('E2','SL Hop → Stick','Plyo / Reactive',w.sl,3,'BW','45 s'),
        X('F1','Split Squat Iso Hold, 60° Knee','Accessory',3,'30 s/side','BW','45 s'),
        X('F2','Nordic Hamstring, Band-Assisted','Accessory',3,4,'Assist as needed','60 s'),
        X('G1','Long-Lever Hamstring Bridge Iso','Accessory',2,'30 s','BW','45 s')]}]},
      {day:'Day B',sessions:[{type:'COD + Decel + Top Speed',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','Decel: 10 yd → 3-Step Stop','Speed / COD',4,1,'BW','60 s'),
        X('B2',w.week===4?'5-10-5 — Test':'505 (L + R turn)','Speed / COD',3,w.week===4?1:'1/side','BW','90 s'),
        X('C1','Fly 10, 20 yd Build-In','Speed / COD',w.st,1,'BW','2 min'),
        X('D1','Lateral Bound → Stick','Plyo / Reactive',w.sl,3,'BW','45 s'),
        X('E1','Barbell Hip Thrust','Primary Strength',4,6,w.rpe,'90 s'),
        X('E2','Seated Box Jump','Plyo / Reactive',4,3,'BW','—'),
        X('F1','SL RDL','Primary Strength',w.sl,6,'DB','60 s'),
        X('F2','Copenhagen Plank, Short Lever','Accessory',2,'20 s/side','BW','45 s'),
        X('G1','Pallof Press, Half-Kneeling','Accessory',2,'8/side','Band','45 s')]}]}
    ]}))};
};
DS.loadChaseProg=function(){
  if(lsGet('ds_chaseprog_v1')==='1')return 0;
  if(!hasS()||!S.programs||!window.CRX||!CRX.install||!window.TD||!TD.next)return -1;
  const a=DS.match('Chase Powers'); if(!a)return -1;
  const cur=S.programs[a.id];
  let open=false; try{open=!!(cur&&TD.next(a.id));}catch(e){}
  if(open&&cur.programVersion!=='chase-nov26-v1'){lsSet('ds_chaseprog_v1','1');return 0;}  // a live program is still running: leave it
  const st=CRX.install(a,DS.chaseProg());
  const p=S.programs[a.id]; if(p)p._llHam=DS.today();
  lsSet('ds_chaseprog_v1','1');
  return st==='same'?0:1;
};

/* ---------- day plan ---------- */
DS.autoPlan=function(){
  const date=DS.today(), slots=DS.slots(date);
  if(!slots||!window.TD||!TD.plan||!TD.setPlan)return false;
  const key='ds_plan_'+date;
  if(lsGet(key)==='1')return false;
  const cur=TD.plan(date);
  if((cur.ids&&cur.ids.length)||(cur.gids&&cur.gids.length)){lsSet(key,'1');return false;}
  const ids=[],gids=[];
  slots.forEach(s=>{
    const m=DS.resolve(s).filter(x=>x.a).map(x=>x.a.id);
    m.forEach(id=>ids.push(id));
    if(m.length>1){const g=groups().find(g=>m.every(id=>(g.athIds||[]).includes(id)));if(g)gids.push(g.id);}
  });
  if(!ids.length)return false;
  TD.setPlan(ids,gids,date);
  lsSet(key,'1');
  return true;
};

/* ---------- schedule input ---------- */
DS.parseText=function(txt){
  const out=[];
  String(txt||'').split(/\n+/).forEach(line=>{
    line=line.trim(); if(!line)return;
    const m=/^(\d{1,2}(?::\d{2})?\s*(?:a|p|am|pm)?)\s*[-–:]?\s*(.+)$/i.exec(line);
    if(!m)return;
    let who=m[2], note='';
    const ni=who.indexOf('|'); if(ni>=0){note=who.slice(ni+1).trim();who=who.slice(0,ni);}
    out.push({t:m[1].replace(/\s+/g,'').replace(/(a|p)m?$/i,''),who:who.split(/\s*(?:\/|&|,|\band\b)\s*/i).map(s=>s.trim()).filter(Boolean),note});
  });
  return out;
};
DS.toText=function(slots){return (slots||[]).map(s=>s.t+' '+(s.who||[]).join(' / ')+(s.note?' | '+s.note:'')).join('\n');};
DS.saveSlots=function(slots,date){
  date=date||DS.today();
  if(!S.schedule||typeof S.schedule!=='object')S.schedule={};
  S.schedule[date]={id:date,date,slots};
  const keys=Object.keys(S.schedule).sort();
  if(keys.length>60)keys.slice(0,keys.length-60).forEach(k=>{delete S.schedule[k];});
  try{localStorage.removeItem('ds_plan_'+date);}catch(e){}
  persist();
};
DS.openEdit=function(){
  DS.closeEdit();
  const cur=DS.slots();
  const ov=document.createElement('div');ov.id='ds-edit';ov.className='ds-ov';
  ov.innerHTML='<div class="ds-box"><h3>Today\'s schedule</h3>'
    +'<label class="ds-btn ds-wide">Upload schedule screenshot<input type="file" accept="image/*" style="display:none" onchange="DS.fromImage(this)"></label>'
    +'<div class="ds-hint" id="ds-msg">Or type one booking per line: <b>12:30 Chase Powers</b> · <b>5:45 Mia / Alexa</b> · add a note after <b>|</b></div>'
    +'<textarea id="ds-txt" class="ds-ta" rows="9" placeholder="12:30 Chase Powers&#10;2:45 Ludlowe Lax&#10;6:45 Taryn Czick | front squat baseline">'+h(DS.toText(cur))+'</textarea>'
    +'<div class="ds-acts"><button class="ds-btn" onclick="DS.closeEdit()">Cancel</button><button class="ds-btn go" onclick="DS.saveEdit()">Save</button></div></div>';
  document.body.appendChild(ov);
};
DS.closeEdit=function(){const o=document.getElementById('ds-edit');if(o)o.remove();};
DS.saveEdit=function(){
  const t=document.getElementById('ds-txt'); if(!t)return;
  const slots=DS.parseText(t.value);
  DS.saveSlots(slots);DS.closeEdit();DS.autoPlan();
  if(window.TD&&TD.render)TD.render();
  toastMsg(slots.length+' bookings saved');
};
DS.col=function(){return lsGet('ds_col')||'';};
DS.fromImage=async function(inp){
  const f=inp.files&&inp.files[0]; if(!f)return;
  const msg=document.getElementById('ds-msg');
  const say=m=>{if(msg)msg.innerHTML=m;};
  if(typeof apiFetch!=='function'){say('Screenshot reading needs the Claude key (Settings). Type the bookings instead.');return;}
  say('Reading screenshot…');
  try{
    const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(f);});
    const prompt='This is a staff booking calendar for one day. Columns are staff members, left to right. '
      +'Return ONLY JSON: {"columns":[{"col":1,"bookings":[{"t":"12:30","who":["Chase Powers"]}]}]}. '
      +'One entry per booking block, start time only (12-hour, no am/pm), names as written; a block with several names separated by "/" or listed together = several names. '
      +'Skip classes with a capacity like "0/25" and blocks with no person name. Do not guess cut-off letters; keep the visible text.';
    const r=await apiFetch({max_tokens:1500,messages:[{role:'user',content:[{type:'image',source:{type:'base64',media_type:f.type||'image/png',data:b64}},{type:'text',text:prompt}]}]});
    const j=await r.json();
    const txt=(j.content||[]).map(c=>c.text||'').join('');
    const data=JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1));
    const cols=(data.columns||[]).filter(c=>(c.bookings||[]).length);
    if(!cols.length){say('No bookings found. Type them instead.');return;}
    DS._cols=cols;
    say('Which column is yours? '+cols.map(c=>'<button class="ds-btn sm" onclick="DS.pickCol('+c.col+')">'+h((c.bookings[0].who||[]).join(' / ')||('Col '+c.col))+' …</button>').join(' '));
    const pref=DS.col(); if(pref&&cols.some(c=>String(c.col)===pref))DS.pickCol(+pref);
  }catch(e){console.warn('[DS] image',e);say('Could not read that screenshot. Type the bookings instead.');}
};
DS.pickCol=function(n){
  const c=(DS._cols||[]).find(x=>x.col===n); if(!c)return;
  lsSet('ds_col',String(n));
  const t=document.getElementById('ds-txt');
  if(t)t.value=DS.toText(c.bookings.map(b=>({t:b.t,who:b.who||[],note:''})));
  const msg=document.getElementById('ds-msg');if(msg)msg.innerHTML='Check the names, then Save.';
};
DS.addAth=function(name){
  const parts=String(name).trim().split(/\s+/);
  const a={id:(typeof uid==='function'?uid():'ds'+Date.now().toString(36)),created:DS.today(),first:parts[0],last:parts.slice(1).join(' '),sport:'',position:'',age:'',status:'Active',notes:'',vald:{}};
  S.athletes.push(a);
  const p=TD.plan();TD.setPlan((p.ids||[]).concat(a.id),p.gids||[]);
  persist();TD.render();toastMsg('Added: '+fullName(a));
};

/* ---------- game-speed test ---------- */
DS.testHtml=function(u){
  return '<div class="td-panel ds-test"><h4>Game-speed test</h4>'+u.ids.map(id=>{
    const a=athletes().find(x=>x.id===id); if(!a)return '';
    const v=a.vald||{};
    const inp=(k,ph)=>'<input class="td-in" inputmode="decimal" data-k="'+k+'" placeholder="'+ph+'" value="">';
    return '<div data-gs="'+h(id)+'"><div class="ds-gs-name">'+h(a.first)
      +((v.t505L||v.t505R||v.decel10)?'<span class="ds-off">last: 505 L '+(v.t505L||'–')+' / R '+(v.t505R||'–')+' · stop '+(v.decel10||'–')+'</span>':'')+'</div>'
      +'<div class="ds-gs-row">'+inp('t505L','505 L (s)')+inp('t505R','505 R (s)')+inp('decel10','10y stop (s)')+'</div></div>';
  }).join('')+'<button class="td-btn go" onclick="DS.saveTest('+q(u.key)+')">Save test</button></div>';
};
DS.saveTest=function(k){
  const box=document.querySelector('[data-unit="'+k.replace(/"/g,'\\"')+'"] .ds-test'); if(!box)return;
  const date=DS.today(); let n=0; const lines=[];
  box.querySelectorAll('[data-gs]').forEach(row=>{
    const id=row.dataset.gs, a=athletes().find(x=>x.id===id); if(!a)return;
    const u={};
    row.querySelectorAll('input[data-k]').forEach(i=>{const v=parseFloat(i.value);if(!isNaN(v)&&v>0)u[i.dataset.k]=v;});
    if(!Object.keys(u).length)return;
    if(!a.vald)a.vald={};
    Object.assign(a.vald,u);
    let note='Game-speed test: '+['t505L','t505R','decel10'].filter(x=>u[x]!=null).map(x=>({t505L:'505 L',t505R:'505 R',decel10:'10y stop'})[x]+' '+u[x]+' s').join(', ');
    if(u.t505L&&u.t505R){const asym=Math.abs(u.t505L-u.t505R)/Math.min(u.t505L,u.t505R)*100;u.asy505=Math.round(asym*10)/10;note+=' · 505 asym '+u.asy505+'% ('+(u.t505L>u.t505R?'L':'R')+' slower)';}
    if(!S.sessions[id])S.sessions[id]=[];
    S.sessions[id].push({date,notes:note,updates:u});
    lines.push(a.first);n++;
  });
  if(!n){toastMsg('Enter at least one time');return;}
  persist();DS.open_test[k]=false;TD.render();toastMsg('Test saved: '+lines.join(', '));
};
DS.open_test={};
DS.toggleTest=function(k){DS.open_test[k]=!DS.open_test[k];TD.render();};

/* ---------- UI ---------- */
DS.CSS=`
.ds-wrap{margin:4px 0 18px;border:1px solid var(--border,rgba(255,255,255,.12));border-radius:14px;overflow:hidden}
.ds-hd{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;font:600 11px var(--mono,monospace);letter-spacing:1.5px;color:var(--text2,#9aa3b2)}
.ds-hd button{background:none;border:0;color:inherit;font:inherit;letter-spacing:inherit;cursor:pointer;padding:4px 0}
.ds-row{display:grid;grid-template-columns:58px 1fr;gap:10px;padding:10px 14px;border-top:1px solid var(--border,rgba(255,255,255,.08))}
.ds-t{font:600 13px var(--mono,monospace);color:var(--text,#e8ecf2)}
.ds-who{font-weight:600;color:var(--text,#e8ecf2);font-size:15px}
.ds-off{color:var(--text2,#9aa3b2);font-weight:500;font-size:12px;margin-left:6px}
.ds-add{margin-left:6px;font-size:11px;padding:2px 8px;border-radius:8px;border:1px solid var(--border,rgba(255,255,255,.2));background:none;color:var(--accent,#5aa2ff);cursor:pointer}
.ds-note{color:var(--text2,#9aa3b2);font-size:13px;line-height:1.4;margin-top:3px}
.ds-none{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;margin:4px 0 18px;border:1px dashed var(--border,rgba(255,255,255,.18));border-radius:14px;color:var(--text2,#9aa3b2);font-size:14px}
.ds-ov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;overflow:auto}
.ds-box{width:100%;max-width:520px;background:var(--bg2,#0f1b33);border:1px solid var(--border,rgba(255,255,255,.15));border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px;color:var(--text,#e8ecf2)}
.ds-box h3{margin:0;font-size:18px}
.ds-hint{font-size:13px;color:var(--text2,#9aa3b2);line-height:1.5}
.ds-ta{width:100%;box-sizing:border-box;background:rgba(255,255,255,.05);color:inherit;border:1px solid var(--border,rgba(255,255,255,.15));border-radius:10px;padding:10px;font:14px/1.5 var(--mono,monospace)}
.ds-acts{display:flex;gap:10px;justify-content:flex-end}
.ds-btn{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 16px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,.2));background:none;color:inherit;font-weight:600;cursor:pointer}
.ds-btn.go{background:var(--accent,#3b82f6);border-color:transparent;color:#fff}
.ds-btn.sm{min-height:30px;padding:0 10px;font-size:12px;margin:4px 4px 0 0}
.ds-wide{width:100%;box-sizing:border-box}
.ds-gs-name{font-weight:600;margin:6px 0}
.ds-gs-row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
`;
DS.open=lsGet('ds_open')!=='0';
DS.toggle=function(){DS.open=!DS.open;lsSet('ds_open',DS.open?'1':'0');DS.paint();};

DS.html=function(){
  const slots=DS.slots();
  if(!slots||!slots.length)return '<div class="ds-none" id="ds-sched"><span>No schedule for today</span><button class="td-btn go" style="flex:none;padding:0 16px" onclick="DS.openEdit()">Add today\'s schedule</button></div>';
  let out='<section class="ds-wrap" id="ds-sched" aria-label="Schedule"><div class="ds-hd"><button onclick="DS.toggle()">SCHEDULE · '+slots.length+' BOOKINGS · '+(DS.open?'HIDE':'SHOW')+'</button><button onclick="DS.openEdit()">EDIT</button></div>';
  if(DS.open)out+=slots.map(s=>{
    const who=DS.resolve(s).map(x=>h(x.name)+(x.a?'':'<button class="ds-add" onclick="DS.addAth('+q(x.raw)+')">Add</button>')).join(' / ');
    return '<div class="ds-row"><div class="ds-t">'+h(s.t)+'</div><div><div class="ds-who">'+who+'</div>'+(s.note?'<div class="ds-note">'+h(s.note)+'</div>':'')+'</div></div>';
  }).join('');
  return out+'</section>';
};
DS.paint=function(){
  const pg=document.getElementById('pg-today'); if(!pg)return;
  const old=document.getElementById('ds-sched'); if(old)old.remove();
  const head=pg.querySelector('.td-head');
  if(head)head.insertAdjacentHTML('afterend',DS.html());
};

DS.install=function(){
  if(!window.TD||!TD.render||!TD.cardHtml||!document.getElementById('pages'))return false;
  DS.installSync();
  if(!document.getElementById('ds-css')){const st=document.createElement('style');st.id='ds-css';st.textContent=DS.CSS;document.head.appendChild(st);}
  const _card=TD.cardHtml;
  TD.cardHtml=function(u){
    let html=_card.apply(this,arguments);
    try{
      const btn='<div class="td-acts"><button class="td-btn'+(DS.open_test[u.key]?' on':'')+'" onclick="DS.toggleTest('+q(u.key)+')">Game-speed test</button></div>'
        +(DS.open_test[u.key]?DS.testHtml(u):'');
      html=html.replace(/<\/article>$/,btn+'</article>');
    }catch(e){console.warn('[DS] card',e);}
    return html;
  };
  const _r=TD.render;
  TD.render=function(){const r=_r.apply(this,arguments);try{DS.paint();}catch(e){console.warn('[DS]',e);}return r;};
  if(typeof pageInits==='object'&&pageInits)pageInits.today=TD.render;
  // the roster and programs can arrive from cloud sync after boot: keep trying for a minute
  let n=0;
  const work=()=>{
    let again=false, changed=false;
    try{const r=DS.seedRoster();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] roster',e);}
    try{const r=DS.seedRoster2();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] roster2',e);}
    try{const r=DS.loadLeahProg();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] leah prog',e);}
    try{const r=DS.loadChaseProg();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] chase prog',e);}
    try{const d=DS.hamAll();if(d<0)again=true;else if(d>0){changed=true;console.log('[DS] long-length hamstring added to '+d+' days');}}catch(e){console.warn('[DS] ham',e);}
    try{if(DS.autoPlan())changed=true;else if(DS.slots()&&lsGet('ds_plan_'+DS.today())!=='1')again=true;}catch(e){console.warn('[DS] plan',e);}
    if(changed&&(!S.page||S.page==='today'||S.page==='dash'))TD.render();
    if(again&&++n<20)setTimeout(work,3000);
  };
  setTimeout(work,8000);   // after the device-merge pull and the program seed (6.5 s)
  if(document.getElementById('pg-today'))DS.paint();
  console.log('%c[DS] Schedule + long-length hamstring + game-speed test v'+DS.ver,'color:#e13b31');
  return true;
};
const boot=()=>{if(!DS.install())setTimeout(boot,400);};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,900));else setTimeout(boot,900);
})();
