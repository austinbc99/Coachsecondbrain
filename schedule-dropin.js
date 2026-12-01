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
    {t:'5:45',who:['Mia','Alexa Van Aken','Liv DiBlasi','Adrianna Loschiavo','Alexa Loschiavo'],note:'Group. One OHM Constant Force rep at 40 lb vs Nov 18. Mia: stays low in acceleration.'},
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


/* Chase Powers — Trap Bar Power block, 4 weeks, 2x/week (v2, Nov 30 2026 after VALD:
   SL jump asym 1.5% so single-leg volume is even; CMJ RSI-mod 0.37 (down 14%) vs SL hop RSI 98th → trap bar + jump contrast) */
DS.chaseProg=function(){
  const X=(pair,name,block,sets,reps,weight,rest)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:'',rpe:'',rest,cue:'',why:'',src:'coach'});
  const W=[
    {week:1,phase:'Base',rpe:'RPE 6',tbs:3,st:3,ohm:'40 lb'},
    {week:2,phase:'Build',rpe:'RPE 7',tbs:4,st:4,ohm:'40 lb'},
    {week:3,phase:'Build',rpe:'RPE 8',tbs:4,st:4,ohm:'60 lb'},
    {week:4,phase:'Retest',rpe:'RPE 6',tbs:3,st:3,ohm:'40 lb'}];
  return {programVersion:'chase-nov26-v2',source:'Trap Bar Power Block (4 wk, 2x/wk)',goal:'Speed and strength; CMJ transfer via trap bar + jump contrast',
    season:'Off-Season',loading:'rpe',weeks:4,primaryGoals:['CMJ RSI-mod back up (0.37 Nov 30)','Trap bar strength','10 yd + 5-10-5 at week 4 retest'],
    weeks_data:W.map(w=>({week:w.week,phase:w.phase,days:[
      {day:'Day A',sessions:[{type:'Acceleration + Trap Bar Power',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1',w.week===4?'VALD: CMJ + SL Jump — Retest':'VALD: CMJ Check','Speed / COD',1,w.week===4?'3 + 3/side':3,'BW','60 s'),
        X('C1','Falling Start 10 yd','Speed / COD',4,1,'BW','60 s'),
        X('C2',w.week===4?'OHM Constant Force Sprint 10 yd — Test':'OHM Constant Force Sprint 10 yd','Speed / COD',w.st,1,w.ohm,'90 s'),
        X('D1','Trap Bar Deadlift','Primary Strength',w.tbs,3,w.rpe,'2 min'),
        X('D2','CMJ','Plyo / Reactive',w.tbs,3,'BW','—'),
        X('E1','RFESS','Primary Strength',3,'6/side','DB','60 s'),
        X('E2','SL Hop → Stick','Plyo / Reactive',3,'3/side','BW','45 s'),
        X('F1','Split Squat Iso Hold, 60° Knee','Accessory',3,'30 s/side','BW','45 s'),
        X('F2','Nordic Hamstring, Band-Assisted','Accessory',3,4,'Assist as needed','60 s'),
        X('G1','Long-Lever Hamstring Bridge Iso','Accessory',2,'30 s','BW','45 s')]}]},
      {day:'Day B',sessions:[{type:'COD + Decel + Trap Bar Jump',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','Decel: 10 yd → 3-Step Stop','Speed / COD',4,1,'BW','60 s'),
        X('B2',w.week===4?'5-10-5 — Test':'505 (L + R turn)','Speed / COD',3,w.week===4?1:'1/side','BW','90 s'),
        X('C1','Fly 10, 20 yd Build-In','Speed / COD',w.st,1,'BW','2 min'),
        X('D1','Lateral Bound → Stick','Plyo / Reactive',3,'3/side','BW','45 s'),
        X('E1','Trap Bar Jump','Primary Strength',4,3,'20–30% TBDL','90 s'),
        X('E2','Barbell Hip Thrust','Primary Strength',3,6,w.rpe,'90 s'),
        X('F1','SL RDL','Primary Strength',3,'6/side','DB','60 s'),
        X('F2','Copenhagen Plank, Short Lever','Accessory',2,'20 s/side','BW','45 s'),
        X('G1','Pallof Press, Half-Kneeling','Accessory',2,'8/side','Band','45 s')]}]}
    ]}))};
};
DS.loadChaseProg=function(){
  if(lsGet('ds_chaseprog_v2')==='1')return 0;
  if(!hasS()||!S.programs||!window.CRX||!CRX.install||!window.TD||!TD.next)return -1;
  const a=DS.match('Chase Powers'); if(!a)return -1;
  const cur=S.programs[a.id];
  if(cur&&cur.programVersion==='chase-nov26-v2'){lsSet('ds_chaseprog_v2','1');return 0;}
  let open=false; try{open=!!(cur&&TD.next(a.id));}catch(e){}
  if(open&&cur.programVersion!=='chase-nov26-v1'){lsSet('ds_chaseprog_v2','1');return 0;}  // a different live program is running: leave it
  const keepLog=(cur&&cur.programVersion==='chase-nov26-v1'&&Array.isArray(cur.sessionLog))?cur.sessionLog.slice():[];
  const keepAct=(cur&&cur.programVersion==='chase-nov26-v1')?cur.actuals:null;
  const st=CRX.install(a,DS.chaseProg());
  const p=S.programs[a.id];
  if(p){p._llHam=DS.today();if(keepLog.length)p.sessionLog=keepLog;if(keepAct)p.actuals=keepAct;}
  lsSet('ds_chaseprog_v2','1');
  return st==='same'?0:1;
};
/* Ella Weiss + Leighton Brady — VALD 1 Dec 2026 + Block 1 (6 wk, 2x/wk, Dec 1 – Jan 10).
   Season targets: late March. Later blocks get built at the week-6 retest. */
DS.blockX=(pair,name,block,sets,reps,weight,rest)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:'',rpe:'',rest,cue:'',why:'',src:'coach'});
DS.B1W=[
  {week:1,phase:'Base',rpe:'RPE 6',s:3,sp:4,test:true},
  {week:2,phase:'Build',rpe:'RPE 7',s:4,sp:4},
  {week:3,phase:'Build',rpe:'RPE 8',s:4,sp:5},
  {week:4,phase:'Deload',rpe:'RPE 6',s:3,sp:3},
  {week:5,phase:'Build',rpe:'RPE 8',s:4,sp:5},
  {week:6,phase:'Retest',rpe:'RPE 6',s:3,sp:3,test:true}];
DS.leightonProg=function(){
  const X=DS.blockX;
  return {programVersion:'leighton-dec26-b1',source:'Block 1 — Strength + Speed Base (6 wk, 2x/wk)',goal:'Stronger and faster for late-March season',
    season:'Off-Season',loading:'rpe',weeks:6,primaryGoals:['Lower-body strength (front squat + trap bar)','CMJ RSI-mod back up (0.46, down 27%)','10 yd + 5-10-5 baseline wk 1, retest wk 6'],
    weeks_data:DS.B1W.map(w=>({week:w.week,phase:w.phase,days:[
      {day:'Day A',sessions:[{type:'Acceleration + Lower Strength',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1',w.test?'10 yd Sprint — Test (laser)':'Falling Start 10 yd','Speed / COD',w.test?3:w.sp,1,w.test?'Max':'BW',w.test?'2 min':'60 s'),
        X('B2',w.test?'OHM Constant Force Ramp 10 yd — 20 / 40 / 60 lb':'OHM Constant Force Sprint 10 yd','Speed / COD',w.test?3:w.sp,w.test?'1 each load':1,w.test?'20 / 40 / 60 lb':({"2": "45 lb", "3": "50 lb", "4": "30 lb", "5": "55 lb"})[w.week],w.test?'2 min':'90 s'),
        X('C1','CMJ','Plyo / Reactive',3,3,'BW','45 s'),
        X('C2','Pogo Hops','Plyo / Reactive',3,10,'BW','45 s'),
        X('D1','Front Squat','Primary Strength',w.s,5,w.rpe,'2 min'),
        X('D2','Box Jump','Plyo / Reactive',w.s,3,'BW','—'),
        X('E1','RFESS','Primary Strength',3,'6/side','DB','60 s'),
        X('E2','Chin-Up','Primary Strength',3,5,'BW / band','60 s'),
        X('F1','Nordic Hamstring, Band-Assisted','Accessory',3,4,'Assist as needed','60 s'),
        X('F2','Copenhagen Plank, Short Lever','Accessory',2,'20 s/side','BW','45 s')]}]},
      {day:'Day B',sessions:[{type:'COD + Top Speed + Posterior Chain',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1',w.test?'5-10-5 — Test (laser)':'505 (L + R turn)','Speed / COD',w.test?2:3,w.test?'1/side':'1/side','Max','90 s'),
        X('B2','Decel: 10 yd → 3-Step Stop','Speed / COD',4,1,'BW','60 s'),
        X('C1','Fly 10, 20 yd Build-In','Speed / COD',w.week===1||w.week===4?2:3,1,'95%, laser','2 min'),
        X('D1','Trap Bar Deadlift, High Handles','Primary Strength',w.s,4,w.rpe,'2 min'),
        X('D2','Lateral Bound → Stick','Plyo / Reactive',3,'3/side','BW','45 s'),
        X('E1','SL RDL','Primary Strength',3,'6/side','DB','60 s'),
        X('E2','DB Bench Press','Primary Strength',3,8,'RPE 7','60 s'),
        X('F1','Long-Lever Hamstring Bridge Iso','Accessory',2,'30 s/side','BW','45 s'),
        X('F2','Pallof Press, Half-Kneeling','Accessory',2,'8/side','Band','45 s')]}]}
    ]}))};
};
DS.ellaProg=function(){
  const X=DS.blockX;
  return {programVersion:'ella-dec26-b1',source:'Block 1 — Acceleration + Decel + Power (6 wk, 2x/wk)',goal:'Faster first 10 yd, cleaner decel and cuts for March soccer + lacrosse',
    season:'Off-Season',loading:'rpe',weeks:6,primaryGoals:['10 yd under 2.10 (2.178 Sep 20)','5-10-5 down from 5.429','CMJ RSI-mod up from 0.34 (45th)'],
    weeks_data:DS.B1W.map(w=>({week:w.week,phase:w.phase,days:[
      {day:'Day A',sessions:[{type:'Acceleration + Power',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','Wall Drive March','Speed / COD',2,'5/side','BW','30 s'),
        X('B2',w.test?'10 yd Sprint — Test (laser)':'Falling Start 10 yd','Speed / COD',w.test?3:w.sp,1,w.test?'Max':'BW',w.test?'2 min':'60 s'),
        X('B3',w.test?'OHM Constant Force Ramp 10 yd — 20 / 40 / 60 lb':'OHM Constant Force Sprint 10 yd','Speed / COD',w.test?3:w.sp,w.test?'1 each load':1,w.test?'20 / 40 / 60 lb':({"2": "40 lb", "3": "45 lb", "4": "30 lb", "5": "50 lb"})[w.week],w.test?'2 min':'90 s'),
        X('C1','Pogo Hops','Plyo / Reactive',3,10,'BW','45 s'),
        X('C2','Hurdle Hop → Stick','Plyo / Reactive',3,4,'BW','45 s'),
        X('D1','Front Squat','Primary Strength',w.s,5,w.rpe,'2 min'),
        X('D2','Trap Bar Jump','Plyo / Reactive',w.s,3,'20–30% TBDL','—'),
        X('E1','RFESS','Primary Strength',3,'6/side','DB','60 s'),
        X('E2','Chin-Up','Primary Strength',3,5,'BW / band','60 s'),
        X('F1','Nordic Hamstring, Band-Assisted','Accessory',3,4,'Assist as needed','60 s'),
        X('F2','Copenhagen Plank, Short Lever','Accessory',2,'20 s/side','BW','45 s')]}]},
      {day:'Day B',sessions:[{type:'Decel + COD + Lower Strength',warmup:'',exercises:[
        X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
        X('B1','Snapdown → Stick','Speed / COD',3,4,'BW','30 s'),
        X('B2','Decel: 10 yd → 3-Step Stop','Speed / COD',4,1,'BW','60 s'),
        X('B3',w.test?'5-10-5 — Test (laser)':'505 (L + R turn)','Speed / COD',w.test?2:3,'1/side','Max','90 s'),
        X('C1','Lateral Bound → Stick','Plyo / Reactive',3,'3/side','BW','45 s'),
        X('D1','Trap Bar Deadlift, High Handles','Primary Strength',w.s,4,w.rpe,'2 min'),
        X('D2','Lateral Lunge','Primary Strength',3,'6/side','DB','60 s'),
        X('E1','SL RDL','Primary Strength',3,'6/side','DB','60 s'),
        X('E2','Banded Lateral Walk','Accessory',2,'15/side','Band','30 s'),
        X('F1','Long-Lever Hamstring Bridge Iso','Accessory',2,'30 s/side','BW','45 s'),
        X('F2','Pallof Press, Half-Kneeling','Accessory',2,'8/side','Band','45 s')]}]}
    ]}))};
};
DS.EL_VALD={
  'Ella Weiss':{v:{sl_jump_power_l:28.7,sl_jump_power_r:28.3,asy:1.2,asys:'L',hop_force:4025,cmj_rsimod:0.34,pro_agility:5.429,sprint_10yd:2.178,sprint_10yd_date:'2026-09-20',test_date:'2026-12-01'},
    note:'VALD 1 Dec 2026: SL jump power L 28.7 W/kg (58th, up 29%) / R 28.3 (55th, up 24%), asym 1.2% L; hop test 4025 N (84th, up 6.3%), asym 1.3% L; CMJ RSI-mod 0.34 (45th, up 32%); 5-10-5 5.429 s; 10 yd 2.178 s (from Sep 20 testing, not Dec 1). Soccer + lacrosse, big season March.'},
  'Leighton Brady':{v:{sl_jump_power_l:31.7,sl_jump_power_r:33.8,asy:6.4,asys:'R',cmj_rsimod:0.46,test_date:'2026-12-01'},
    note:'VALD 1 Dec 2026: SL jump power L 31.7 W/kg (76th, up 7%) / R 33.8 (86th, up 25%), asym 6.4% R; CMJ RSI-mod 0.46 (75th, down 27%). Committed; season end of March. No sprint or COD on file: baseline 10 yd + 5-10-5 in week 1.'}};
DS.ellaLeighton=function(){
  const key='ds_ella_leighton_1201';
  if(lsGet(key)==='1')return 0;
  if(!hasS()||!S.programs||!window.CRX||!CRX.install)return -1;
  let changed=0;
  [['Ella Weiss',DS.ellaProg,{sport:'Soccer / Lacrosse',status:'Off-Season',age:'16',sex:'F',goals:'Faster first 10 yd, cleaner decel and cuts for March soccer + lacrosse'}],
   ['Leighton Brady',DS.leightonProg,{sport:'Lacrosse',status:'Off-Season',age:'17',sex:'F',goals:'Stronger and faster for late-March season'}]].forEach(([name,mk,info])=>{
    let a=DS.match(name);
    if(!a){const [f,...l]=name.split(' ');a={id:name==='Leighton Brady'?'ds-leighton-brady':'ds-ella-weiss',created:DS.today(),first:f,last:l.join(' '),position:'',notes:'',vald:{}};Object.assign(a,info);S.athletes.push(a);changed++;}
    else{['status','goals'].forEach(k=>{a[k]=info[k];});if(!a.sport||/^(|lacrosse|soccer)$/i.test(a.sport))a.sport=info.sport;if(!a.age)a.age=info.age;if(!a.sex)a.sex=info.sex;}
    const V=DS.EL_VALD[name];
    if(!a.vald)a.vald={};Object.assign(a.vald,V.v);
    if(!S.sessions[a.id])S.sessions[a.id]=[];
    if(!S.sessions[a.id].some(s=>s.date==='2026-12-01'&&/^VALD 1 Dec/.test(s.notes||'')))S.sessions[a.id].push({date:'2026-12-01',notes:V.note});
    const st=CRX.install(a,mk());if(st!=='same')changed++;
  });
  // both are in today
  try{
    if(DS.today()==='2026-12-01'&&window.TD&&TD.plan&&TD.setPlan){
      const ids=['Ella Weiss','Leighton Brady'].map(n=>DS.match(n)).filter(Boolean).map(a=>a.id);
      const cur=TD.plan('2026-12-01');const pi=(cur.ids||[]).slice(),pg=(cur.gids||[]).slice();
      let n=0;ids.forEach(id=>{if(!pi.includes(id)){pi.push(id);n++;}});
      if(n){TD.setPlan(pi,pg,'2026-12-01');changed++;}
    }
  }catch(e){console.warn('[DS] el plan',e);}
  lsSet(key,'1');
  return changed?1:0;
};
/* Dec 1: OHM history for Ella + Leighton, and Ella's front squat start load */
DS.EL_OHM={
  'Ella Weiss':{log:[{label:'earlier test',lv:{4:[146.4,148,164],6:[121,128,127],8:[95,93,97]}},{label:'Oct 10',lv:{4:[145,153,171],6:[131,134,137]}},{label:'later session (with front squat 4×6 @ 65, RPE 7/6/7)',lv:{4:[167,184,185]}}],
    note:'OHM Constant Speed (lb): earlier test L4 146/148/164, L6 121/128/127, L8 95/93/97; Oct 10 L4 145/153/171, L6 131/134/137; later session L4 167/184/185 (best 185). Front squat 4×6 @ 65 lb, RPE 7/6/7.'},
  'Leighton Brady':{log:[{label:'earlier test',lv:{4:[192]}}],note:'OHM Constant Speed (lb): L4 192. No L6/L8 yet.'}};
DS.ellaLeighton2=function(){
  const key='ds_ella_leighton_ohm_1201';
  if(lsGet(key)==='1')return 0;
  if(!hasS()||lsGet('ds_ella_leighton_1201')!=='1')return -1;
  let n=0;
  Object.keys(DS.EL_OHM).forEach(name=>{
    const a=DS.match(name);if(!a)return;
    const o=DS.EL_OHM[name];
    a.ohmLbs=o.log;
    if(!S.sessions[a.id])S.sessions[a.id]=[];
    if(!S.sessions[a.id].some(s=>/^OHM Constant Speed \(lb\)/.test(s.notes||'')))S.sessions[a.id].push({date:'2026-12-01',notes:o.note});
    n++;
  });
  // Ella's front squat: 4×6 @ 65 lb was RPE 6–7, so RPE 6 for 5 starts near 70
  const e=DS.match('Ella Weiss'),p=e&&S.programs[e.id];
  if(p&&p.programVersion==='ella-dec26-b1'){
    const set={1:'70 lb',2:'75 lb',3:'80 lb',4:'70 lb',5:'85 lb',6:'75 lb'};
    (p.weeks_data||[]).forEach(w=>(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>(s.exercises||[]).forEach(x=>{
      if(x.name==='Front Squat'&&set[w.week]&&!/^\d+\s*lb/.test(x.weight||''))x.weight=set[w.week]+' ('+(x.weight||'').replace(/\s*\(.*\)$/,'')+')';}))));
    n++;
  }
  lsSet(key,'1');
  return n?1:0;
};
/* Dec 1: every OHM Constant Force row gets a specific pound load (no "Accel level" / "% BW").
   Patches the installed programs in place so logged work is kept. */
DS.CF_LB={
  'taryn-b1-v1':{1:'35 lb',2:'40 lb',3:'40 lb',4:'30 lb',5:'45 lb',6:'40 lb'},
  'chloe-b1-v1':{1:'40 lb',2:'40 lb',3:'45 lb',4:'45 lb'},
  'ella-dec26-b1':{1:'20 / 40 / 60 lb',2:'40 lb',3:'45 lb',4:'30 lb',5:'50 lb',6:'20 / 40 / 60 lb'},
  'leighton-dec26-b1':{1:'20 / 40 / 60 lb',2:'45 lb',3:'50 lb',4:'30 lb',5:'55 lb',6:'20 / 40 / 60 lb'}};
DS.cfSpecific=function(){
  const key='ds_cf_lb_1201';
  if(lsGet(key)==='1')return 0;
  if(!hasS()||!S.programs)return -1;
  let n=0;
  Object.keys(S.programs).forEach(id=>{
    const p=S.programs[id],map=p&&DS.CF_LB[p.programVersion];if(!map)return;
    (p.weeks_data||[]).forEach(w=>(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>(s.exercises||[]).forEach(e=>{
      if(!/Constant Force/.test(e.name||'')||/\d+\s*lb/.test(String(e.weight||''))||!map[w.week])return;
      e.weight=map[w.week];
      if(/ramp|20 \/ 40/.test(map[w.week])||/— Test/.test(e.name)){
        if(/\//.test(map[w.week])){e.name='OHM Constant Force Ramp 10 yd — 20 / 40 / 60 lb';e.sets='3';e.reps='1 each load';e.rest='2 min';}
      }
      n++;
    }))));
  });
  lsSet(key,'1');
  return n?1:0;
};
/* Dec 1: adjustments from Ella's and Leighton's Day A sheet notes (done in chat, API out of credits),
   plus Ella's OVR front squat set and her velocity stop on every front squat row. */
DS.ADJ1201={
  'Ella Weiss':{ver:'ella-dec26-b1',
    ovr:'OVR front squat set 1: 65 lb × 5 — best rep 0.69 m/s, set avg 0.62, slowest 0.55 (rep 4), ~20% velocity loss; peak 1.17 m/s, 23.3 in, 403 W.',
    summary:'Carried today\'s swaps into W2 Day A (Bear Cat Jump 30 lb, pistol squats, hamstring sliders with 3 s hold), dropped the Day A long-lever bridge iso, and added the 0.55 m/s velocity stop to every front squat.',
    ch:[
      {w:2,d:'Day A',n:'Trap Bar Jump',set:{name:'Bear Cat Jump',weight:'30 lb'},why:'Bear cat jump w 30 lb used for D2 today'},
      {w:2,d:'Day A',n:'RFESS',set:{name:'Pistol Squat',reps:'5/side',weight:'BW'},why:'Pistol squats used for E1 today'},
      {w:2,d:'Day A',n:'Nordic Hamstring, Band-Assisted',set:{name:'Hamstring Slider, 3 s Hold',reps:'6',weight:'BW'},why:'Sliders w 3 s hold 3×6 used for F1 today'},
      {w:2,d:'Day A',n:'Long-Lever Hamstring Bridge Iso',remove:true,why:'No need (Day B keeps its long-lever bridge iso)'},
      {w:'all',n:'Front Squat',stop:true,why:'OVR 65 × 5 lost ~20% by rep 4; end the set below 0.55 m/s'}]},
  'Leighton Brady':{ver:'leighton-dec26-b1',
    summary:'10 yd was run without the laser, so W1 Day B now opens with the 10 yd laser test. Carried today\'s swaps into W2 Day A: belt squat (three 45s) for front squat and 32 in hurdle → box jump.',
    ch:[
      {w:1,d:'Day B',insertBefore:'5-10-5 — Test (laser)',ex:{name:'10 yd Sprint — Test (laser)',block:'Speed / COD',sets:'3',reps:'1',weight:'Max',tempo:'',rpe:'',rest:'2 min',cue:''},why:'Day A 10 yd was run without the laser; no 10 yd baseline yet'},
      {w:2,d:'Day A',n:'Front Squat',set:{name:'Belt Squat',weight:'135 lb (RPE 7)'},why:'Belt squat with three 45s used for D1 today'},
      {w:2,d:'Day A',n:'Box Jump',set:{name:'Hurdle → Box Jump (32 in)'},why:'32 in hurdle to box jump used for D2 today'}]}};
DS.adj1201=function(){
  const key='ds_adj_notes_1201';
  if(lsGet(key)==='1')return 0;
  if(!hasS()||!S.programs)return -1;
  const date='2026-12-01';let n=0;
  for(const name of Object.keys(DS.ADJ1201)){
    const cfg=DS.ADJ1201[name],a=DS.match(name);if(!a)return -1;
    const p=S.programs[a.id];if(!p||p.programVersion!==cfg.ver)continue;
    const W=p.weeks_data||[],lines=[];
    const dayOf=(w,d)=>{const wk=W.find(x=>String(x.week)===String(w));return wk&&(wk.days||[]).find(x=>x.day===d);};
    const exs=d=>(d&&d.sessions&&d.sessions[0]&&d.sessions[0].exercises)||null;
    cfg.ch.forEach(c=>{
      if(c.w==='all'){
        W.forEach(wk=>(wk.days||[]).forEach(d=>(exs(d)||[]).forEach(e=>{
          if(e.name!==c.n||/0\.55 m\/s/.test(e.weight||''))return;
          const prev={weight:e.weight};e.weight=(e.weight||'')+' · stop set < 0.55 m/s';
          e.adj={date,reason:c.why,prev,from:date};lines.push('W'+wk.week+' '+d.day+' '+(e.pair||'')+' '+e.name+': velocity stop < 0.55 m/s');n++;}))); return;}
      const d=dayOf(c.w,c.d),L=exs(d);if(!L)return;
      if(c.insertBefore){
        if(L.some(e=>e.name===c.ex.name))return;
        const i=L.findIndex(e=>e.name===c.insertBefore);if(i<0)return;
        const blk=L[i].pair?L[i].pair[0]:'B';
        L.splice(i,0,Object.assign({pair:blk+'1'},c.ex,{adj:{date,reason:c.why,prev:{added:true},from:date}}));
        let k=1;L.forEach(e=>{if(e.pair&&e.pair[0]===blk)e.pair=blk+(k++);});
        lines.push('W'+c.w+' '+c.d+': added '+c.ex.name+' '+c.ex.sets+'×'+c.ex.reps);n++;return;}
      const i=L.findIndex(e=>e.name===c.n);if(i<0)return;
      if(c.remove){const e=L.splice(i,1)[0];
        if(!Array.isArray(p.removedEx))p.removedEx=[];p.removedEx.push({week:c.w,day:c.d,ex:e,date,reason:c.why});
        lines.push('W'+c.w+' '+c.d+' '+(e.pair||'')+' '+e.name+': removed');n++;return;}
      const e=L[i],prev={};
      Object.keys(c.set).forEach(f=>{prev[f]=e[f]==null?'':e[f];e[f]=c.set[f];});
      e.adj={date,reason:c.why,prev,from:date};
      lines.push('W'+c.w+' '+c.d+' '+(e.pair||'')+' '+Object.keys(prev).map(f=>f+' '+(prev[f]||'—')+'→'+e[f]).join(', '));n++;
    });
    if(!Array.isArray(p.adjustLog))p.adjustLog=[];
    p.adjustLog.push({date,from:date,summary:cfg.summary,changes:lines});
    if(!S.sessions[a.id])S.sessions[a.id]=[];
    if(cfg.ovr&&!S.sessions[a.id].some(s=>/^OVR front squat set 1/.test(s.notes||'')))S.sessions[a.id].push({date,notes:cfg.ovr});
    if(lines.length)S.sessions[a.id].push({date,notes:'Adjusted from '+date+' notes: '+lines.join('; '),adjust:true});
    const box=S.adjInbox&&typeof S.adjInbox==='object'?S.adjInbox:{};
    Object.keys(box).forEach(k=>{const it=box[k];if(it&&it.athId===a.id&&it.date===date&&it.status!=='applied'){it.status='applied';it.applied=Date.now();it.err='';it.plan={summary:cfg.summary,questions:[],changes:[],flags:[]};it.appliedLines=lines;}});
  }
  lsSet(key,'1');
  try{if(window.AJ&&AJ.refresh)AJ.refresh();}catch(e){}
  return n?1:0;
};
/* Dec 1 (b): Ella did not run a 10 yd test today, so W1 Day B gets the 10 yd laser test. */
DS.adj1201b=function(){
  const key='ds_adj_ella10_1201';
  if(lsGet(key)==='1')return 0;
  if(!hasS()||!S.programs)return -1;
  const a=DS.match('Ella Weiss');if(!a)return -1;
  const p=S.programs[a.id];if(!p||p.programVersion!=='ella-dec26-b1'){lsSet(key,'1');return 0;}
  const wk=(p.weeks_data||[]).find(w=>String(w.week)==='1'),d=wk&&(wk.days||[]).find(x=>x.day==='Day B');
  const L=d&&d.sessions&&d.sessions[0]&&d.sessions[0].exercises;if(!L)return 0;
  const date='2026-12-01',why='No 10 yd test run on Day A; need her 10 yd baseline';
  if(!L.some(e=>e.name==='10 yd Sprint — Test (laser)')){
    const i=L.findIndex(e=>e.name==='Decel: 10 yd → 3-Step Stop');if(i<0)return 0;
    L.splice(i,0,{pair:'B1',name:'10 yd Sprint — Test (laser)',block:'Speed / COD',sets:'3',reps:'1',weight:'Max',tempo:'',rpe:'',rest:'2 min',cue:'',adj:{date,reason:why,prev:{added:true},from:date}});
    let k=1;L.forEach(e=>{if(e.pair&&e.pair[0]==='B')e.pair='B'+(k++);});
    if(!Array.isArray(p.adjustLog))p.adjustLog=[];
    p.adjustLog.push({date,from:date,summary:'Added the 10 yd laser test to W1 Day B (not run on Day A).',changes:['W1 Day B: added 10 yd Sprint — Test (laser) 3×1']});
    if(!S.sessions[a.id])S.sessions[a.id]=[];
    S.sessions[a.id].push({date,notes:'Adjusted from 2026-12-01 notes: W1 Day B: added 10 yd Sprint — Test (laser) 3×1 (no 10 yd test on Day A)',adjust:true});
  }
  lsSet(key,'1');
  return 1;
};
/* Dec 1 (c): Ella's 10 yd 2.178 is from her Sep 20 VALD day, not Dec 1. */
DS.ella10date=function(){
  const key='ds_ella10_date_1201';
  if(lsGet(key)==='1')return 0;
  if(!hasS())return -1;
  const a=DS.match('Ella Weiss');if(!a)return -1;
  if(a.vald&&a.vald.sprint_10yd==2.178)a.vald.sprint_10yd_date='2026-09-20';
  (S.sessions[a.id]||[]).forEach(s=>{if(s&&/^VALD 1 Dec 2026/.test(s.notes||''))s.notes=s.notes.replace('10 yd 2.178 s','10 yd 2.178 s (from Sep 20 testing, not Dec 1)');});
  const p=S.programs&&S.programs[a.id];
  if(p&&Array.isArray(p.primaryGoals))p.primaryGoals=p.primaryGoals.map(g=>g.replace('(2.178 Dec 1)','(2.178 Sep 20)'));
  lsSet(key,'1');
  return 1;
};
/* Chase VALD 30 Nov 2026 */
DS.chaseVald=function(){
  if(lsGet('ds_chasevald_1130')==='1')return 0;
  if(!hasS())return -1;
  const a=DS.match('Chase Powers'); if(!a)return -1;
  const u={sl_jump_power_l:34.1,sl_jump_power_r:33.6,asy:1.5,hop_force:4326,cmj_rsimod:0.37,sl_dj_power_r:88.0,sl_hop_l:1.41,sl_hop_r:1.39,cod:4.701};
  if(!a.vald)a.vald={};
  Object.assign(a.vald,u,{asys:'L',sl_jump_asym_pct:1.5,sl_jump_asym_side:'Left',hop_force_asym:'9.1% R',test_date:'2026-11-30'});
  if(!S.sessions[a.id])S.sessions[a.id]=[];
  if(!S.sessions[a.id].some(s=>s.date==='2026-11-30'&&/^VALD 30 Nov/.test(s.notes||'')))
    S.sessions[a.id].push({date:'2026-11-30',notes:'VALD 30 Nov 2026: SL jump power L 34.1 W/kg (88th, down 7.4%) / R 33.6 (86th, down 2.6%), asym 1.5% L (was 31% R Aug 3); hop test 4326 N (91st, down 3.8%), asym 9.1% R; CMJ RSI-mod 0.37 (55th, down 14%); SL drop jump power R 88.0 W/kg (92nd); SL hop RSI L 1.41 / R 1.39 (98th both); SL land and hold R 88 N; 5-10-5 4.701 s (4.3% faster).',updates:u});
  lsSet('ds_chasevald_1130','1');
  return 1;
};

/* ---------- day plan ---------- */
/* Nov 30: the whole group is in at 5:45. Today's who's-in plan was set before the group fix,
   so add all five (and the group) to it, and fix a saved copy of today's schedule if there is one. */
DS.GRP5=['Mia','Alexa Van Aken','Liv DiBlasi','Adrianna Loschiavo','Alexa Loschiavo'];
DS.groupToday=function(){
  const date='2026-11-30',key='ds_grp5_'+date;
  if(DS.today()!==date||lsGet(key)==='1')return 0;
  if(!hasS()||!window.TD||!TD.plan||!TD.setPlan)return -1;
  const as=DS.GRP5.map(n=>DS.match(n));
  if(as.some(a=>!a))return -1;                       // group fix not applied yet: try again
  const ids=as.map(a=>a.id);
  const g=groups().find(x=>ids.every(id=>(x.athIds||[]).includes(id)));
  let n=0;
  const sv=S.schedule&&S.schedule[date];
  if(sv&&Array.isArray(sv.slots)){
    const sl=sv.slots.find(x=>/^5:45/.test(x.t||'')&&(x.who||[]).some(w=>/^(mia|alexa)\b/i.test(w)));
    if(sl){sl.who=DS.GRP5.slice();n++;}else{sv.slots.push({t:'5:45',who:DS.GRP5.slice(),note:'Group.'});n++;}
  }
  const cur=TD.plan(date)||{};
  const pi=(cur.ids||[]).slice(),pg=(cur.gids||[]).slice();
  ids.forEach(id=>{if(!pi.includes(id)){pi.push(id);n++;}});
  if(g&&!pg.includes(g.id)){pg.push(g.id);n++;}
  if(n){TD.setPlan(pi,pg,date);persist();}
  lsSet(key,'1');
  return n;
};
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


/* ---------- paper sheet: type as well as write ---------- */
/* "Type" in the sheet toolbar switches the Pencil layer off so the sheet's
   cells, the RPE/minutes boxes and NOTES take typed text (Apple Pencil
   Scribble also turns handwriting into text in these boxes). Ink stays
   visible. Text is saved on the sheet record (S.ink[id].text) and, on
   Finish, written into each athlete's session notes. Boxes sit on top of
   the cells (absolute), so the paper layout and existing ink never move. */
DS.TYPE_CSS=`
#td-paper td.ps-lane,#td-paper .ps-frow>div,#td-paper .ps-notes>div{position:relative}
#td-paper .ds-ti{position:absolute!important;inset:2px;width:calc(100% - 4px)!important;height:calc(100% - 4px)!important;min-height:0!important;margin:0!important;box-sizing:border-box;border:0!important;box-shadow:none!important;-webkit-appearance:none;appearance:none;background:transparent!important;color:#1f5fae!important;-webkit-text-fill-color:#1f5fae;font:600 15px/1.3 'DM Mono',var(--mono),monospace!important;padding:4px 6px!important;outline:none!important;resize:none;z-index:1;border-radius:4px!important;caret-color:#1f5fae}
#td-paper .ps-frow .ds-ti{padding-top:18px!important}
#td-paper .ps-notes .ds-ti{line-height:44px!important;padding:0 6px!important;font-size:16px!important}
#td-paper.ds-typing .ds-ti{background:rgba(31,95,174,.06)!important}
#td-paper.ds-typing .ds-ti:focus{background:rgba(31,95,174,.15)!important}
#td-paper.ds-typing canvas{pointer-events:none}
`;
DS.typeKeyOf=function(el){return el.dataset.dk;};
DS.decorateSheet=function(){
  const ov=document.getElementById('td-paper'); if(!ov||!TD.ink||!TD.ink.rec)return;
  const rec=TD.ink.rec; if(!rec.text||typeof rec.text!=='object')rec.text={};
  const mk=(host,key,multi)=>{
    if(!host||host.querySelector('.ds-ti'))return;
    const el=document.createElement(multi?'textarea':'input');
    el.className='ds-ti';el.dataset.dk=key;el.value=rec.text[key]||'';
    if(!multi){el.type='text';el.setAttribute('enterkeyhint','next');}
    el.setAttribute('aria-label',key);el.tabIndex=ov.classList.contains('ds-typing')?0:-1;
    el.addEventListener('input',()=>{const v=el.value;if(v)rec.text[key]=v;else delete rec.text[key];TD.ink.dirty=true;TD.queueSave();});
    host.appendChild(el);
  };
  ov.querySelectorAll('.ps-in tbody tr').forEach(tr=>{
    if(tr.classList.contains('ps-blk'))return;
    const code=(tr.querySelector('.ps-code')||{}).textContent||'';
    tr.querySelectorAll('td.ps-lane').forEach((td,i)=>mk(td,'r|'+code+'|'+i));
  });
  ov.querySelectorAll('.ps-foot .ps-frow').forEach((fr,ri)=>fr.querySelectorAll(':scope>div').forEach((d,i)=>mk(d,'f|'+ri+'|'+i)));
  mk(ov.querySelector('.ps-notes>div'),'notes',true);
  const bar=ov.querySelector('.pp-tools');
  if(bar&&!bar.querySelector('[data-act="type"]')){
    const b=document.createElement('button');b.dataset.act='type';b.textContent='Type';b.setAttribute('aria-pressed','false');
    b.onclick=()=>DS.setTyping(!ov.classList.contains('ds-typing'));
    const fin=bar.querySelector('.pp-fin');bar.insertBefore(b,fin||null);
  }
  DS.setTyping(lsGet('ds_typing')==='1',true);
};
DS.setTyping=function(on,quiet){
  const ov=document.getElementById('td-paper'); if(!ov)return;
  ov.classList.toggle('ds-typing',!!on);
  ov.querySelectorAll('.ds-ti').forEach(el=>el.tabIndex=on?0:-1);
  const b=ov.querySelector('[data-act="type"]');
  if(b){b.classList.toggle('on',!!on);b.setAttribute('aria-pressed',on?'true':'false');b.textContent=on?'Type ✓':'Type';}
  if(on){ov.querySelectorAll('.pp-tools [data-tool]').forEach(x=>x.classList.remove('on'));}
  else{try{document.activeElement&&document.activeElement.blur&&document.activeElement.blur();}catch(e){}}
  lsSet('ds_typing',on?'1':'0');
  if(!quiet&&on){const first=ov.querySelector('.ds-ti');if(first&&!ov.querySelector('.ds-ti:focus'))try{first.focus({preventScroll:true});}catch(e){}}
};
/* typed text → one session note per athlete on Finish */
DS.typedNotes=function(){
  const ov=document.getElementById('td-paper'), u=TD.ink&&TD.ink.unit, rec=TD.ink&&TD.ink.rec;
  if(!ov||!u||!rec||!rec.text)return {};
  const mem=u.ids.filter(id=>athletes().some(a=>a.id===id));
  const nLanes=mem.length;   // lanes 0..n-1 = athletes, lane n = Notes column
  const out={}; mem.forEach(id=>out[id]=[]);
  const shared=[];
  ov.querySelectorAll('.ps-in tbody tr').forEach(tr=>{
    if(tr.classList.contains('ps-blk'))return;
    const code=(tr.querySelector('.ps-code')||{}).textContent||'';
    const name=(tr.querySelector('.ps-ex')||{}).textContent||'';
    const note=rec.text['r|'+code+'|'+nLanes];
    mem.forEach((id,i)=>{const v=rec.text['r|'+code+'|'+i];if(v||note)out[id].push(code+' '+name+': '+(v||'')+(note?(v?' ':'')+'('+note+')':''));});
  });
  ['Session RPE','Minutes'].forEach((lab,ri)=>mem.forEach((id,i)=>{const v=rec.text['f|'+ri+'|'+i];if(v)out[id].push(lab+' '+v);}));
  if(rec.text.notes)shared.push('Notes: '+rec.text.notes.replace(/\s*\n\s*/g,' / '));
  Object.keys(out).forEach(id=>{out[id]=out[id].concat(shared);});
  return out;
};
DS.installTyping=function(){
  if(TD._dsTyping)return; TD._dsTyping=true;
  if(!document.getElementById('ds-type-css')){const st=document.createElement('style');st.id='ds-type-css';st.textContent=DS.TYPE_CSS;document.head.appendChild(st);}
  const _open=TD.openSheet;
  TD.openSheet=function(){const r=_open.apply(this,arguments);try{DS.decorateSheet();}catch(e){console.warn('[DS] type',e);}return r;};
  const _tool=TD.tool;
  TD.tool=function(){if(document.querySelector('#td-paper.ds-typing'))DS.setTyping(false,true);return _tool.apply(this,arguments);};
  const _fin=TD.finish;
  TD.finish=function(){
    try{
      const notes=DS.typedNotes(), date=DS.today(), title=(TD.ink.rec&&TD.ink.rec.title)||'Paper sheet';
      Object.keys(notes).forEach(id=>{
        if(!notes[id].length)return;
        if(!S.sessions[id])S.sessions[id]=[];
        const txt='Typed on sheet ('+title+'): '+notes[id].join('; ');
        const ex=S.sessions[id].find(s=>s.date===date&&s.sheet===TD.ink.id&&s.typed);
        if(ex)ex.notes=txt;else S.sessions[id].push({date,notes:txt,sheet:TD.ink.id,typed:true});
      });
    }catch(e){console.warn('[DS] typed notes',e);}
    return _fin.apply(this,arguments);
  };
};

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
  try{DS.installTyping();}catch(e){console.warn('[DS] typing',e);}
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
    try{const r=DS.chaseVald();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] chase vald',e);}
    try{const r=DS.ellaLeighton();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] ella leighton',e);}
    try{const r=DS.ellaLeighton2();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] ella leighton ohm',e);}
    try{const r=DS.cfSpecific();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] cf lb',e);}
    try{const r=DS.adj1201();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] adj 1201',e);}
    try{const r=DS.adj1201b();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] adj 1201b',e);}
    try{const r=DS.ella10date();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] ella 10 date',e);}
    try{const d=DS.hamAll();if(d<0)again=true;else if(d>0){changed=true;console.log('[DS] long-length hamstring added to '+d+' days');}}catch(e){console.warn('[DS] ham',e);}
    try{const r=DS.groupToday();if(r<0)again=true;else if(r>0)changed=true;}catch(e){console.warn('[DS] group today',e);}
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
