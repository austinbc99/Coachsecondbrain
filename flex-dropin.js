/* ═══════════════════════════════════════════════════════════════════════
   COACH OS — FLEX FREQUENCY + LIV CASEY BLOCK 1   v1.0  (Dec 21 2026)
   Coach Austin C., ATC · Head Coach, FitClub CT

   FLEX (p.flex = {min:1,max:3}) — for athletes who come 1, 2 or 3 times a week
   with no set pattern. Each program week holds Day A / Day B / Day C:
     · Day A is the complete session: if she comes once, that's the week.
     · Day B is the second visit, Day C the third.
     · The week moves on when every day is done OR a new calendar week (Mon)
       starts after at least one day of it was trained. A missed week
       (nothing logged) does not move the block on.
   Turn it on/off for any program from its Build view ("Frequency" bar), or
   pick Setup → Days/week → "Flex 1–3x" before Generate to build one.
   Fixed programs keep the old next-session logic untouched.

   LIV CASEY — 6-wk flex block from VALD (Dec) + 10 yd 1.893 s / 5-10-5 5.041 s,
   BW 121 lb. Week 1 Day A = Session 1 (Sat Dec 19), logged as done.
   One-time per device (key fx_liv_casey_1221).
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.FX)return;
const FX=window.FX={ver:'1.1'};
const lsGet=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const persist=()=>{try{if(typeof save==='function')save();}catch(e){console.warn('[FX] save',e);}};
const hasS=()=>typeof S==='object'&&S&&Array.isArray(S.athletes)&&S.programs&&typeof S.programs==='object';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayISO=()=>{try{if(window.TD&&TD.localDate)return TD.localDate();}catch(e){}const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};

/* Monday of the date's week, as YYYY-MM-DD */
FX.weekKey=function(iso){
  const [y,m,d]=String(iso).split('-').map(Number);const t=new Date(y,m-1,d);
  const dow=(t.getDay()+6)%7;t.setDate(t.getDate()-dow);
  return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
};
FX.isFlex=p=>!!(p&&p.flex&&Array.isArray(p.weeks_data)&&p.weeks_data.length);

/* next session for a flex program on `date` */
FX.next=function(athId,date,p){
  const log=Array.isArray(p.sessionLog)?p.sessionLog:[];
  const datesOf=(w,d)=>log.filter(x=>x&&String(x.week)===String(w.week)&&x.day===d.day).map(x=>x.date||'');
  const curWk=FX.weekKey(date);
  const start=Math.max(0,Math.min(p.weeks_data.length-1,(p.currentWeek||1)-1));
  const pick=(wi,di)=>{const w=p.weeks_data[wi],d=w.days[di];return {athId,p,wi,di,w,d,done:datesOf(w,d).includes(date),flex:true};};
  for(let wi=start;wi<p.weeks_data.length;wi++){
    const w=p.weeks_data[wi],days=w.days||[];if(!days.length)continue;
    const all=days.map(d=>datesOf(w,d));
    // trained today on this week → that's today's session
    const ti=all.findIndex(ds=>ds.includes(date));
    if(ti>=0)return pick(wi,ti);
    const earlier=all.map(ds=>ds.filter(x=>x<date));
    const anyEarlier=earlier.some(ds=>ds.length);
    const allDone=earlier.every(ds=>ds.length);
    const firstWk=anyEarlier?FX.weekKey(earlier.flat().sort()[0]):null;
    if(allDone)continue;                              // every day trained
    if(anyEarlier&&firstWk<curWk)continue;            // started in an earlier calendar week → week is over
    const di=earlier.findIndex(ds=>!ds.length);
    return pick(wi,di<0?0:di);
  }
  return null;
};

FX.wrapNext=function(){
  if(!window.TD||!TD.next||TD.next._fx)return !!(window.TD&&TD.next&&TD.next._fx);
  const inner=TD.next;
  const w=function(athId,date){
    if(window.HX&&HX.ctx)return inner.apply(this,arguments);   // reopening a past sheet
    const p=S.programs&&S.programs[athId];
    if(FX.isFlex(p)){try{return FX.next(athId,date||(TD.localDate?TD.localDate():todayISO()),p);}catch(e){console.warn('[FX] next',e);}}
    return inner.apply(this,arguments);
  };
  w._fx=true;TD.next=w;return true;
};

/* ── Frequency bar on the Build view ── */
FX.css=`
#fx-freq{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:10px 12px;border-radius:14px;border:1px solid var(--border,rgba(255,255,255,.16));background:var(--bg2,rgba(255,255,255,.06));}
#fx-freq b{font:600 11px var(--disp,-apple-system,sans-serif);letter-spacing:.1em;text-transform:uppercase;color:var(--text2,#cfd8ea);}
#fx-freq .fx-seg{display:inline-flex;padding:3px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid var(--border,rgba(255,255,255,.16));}
#fx-freq .fx-seg button{min-height:34px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--text2,#cfd8ea);font:600 12.5px var(--disp,-apple-system,sans-serif);cursor:pointer;}
#fx-freq .fx-seg button.on{background:rgba(255,255,255,.92);color:#17233f;}
#fx-freq small{color:var(--text3,#9fb0cf);font:500 12px var(--disp,-apple-system,sans-serif);flex:1 1 220px;}
`;
FX.mountCSS=function(){if(document.getElementById('fx-css'))return;const s=document.createElement('style');s.id='fx-css';s.textContent=FX.css;document.head.appendChild(s);};
FX.barHtml=function(id){
  const p=S.programs[id];if(!p)return '';
  const on=!!p.flex, n=(p.weeks_data&&p.weeks_data[0]&&p.weeks_data[0].days||[]).length;
  const note=on?'Comes 1–3x a week, no set days. Day A = the full session if she only comes once; B and C are the 2nd and 3rd visits. A new week starts each Monday after any day was trained.'
              :n+' set day'+(n===1?'':'s')+' a week, done in order.';
  return '<div id="fx-freq" data-ath="'+esc(id)+'"><b>Frequency</b><div class="fx-seg">'
    +'<button type="button" class="'+(on?'':'on')+'" onclick="FX.setFlex(\''+esc(id)+'\',false)">Set days</button>'
    +'<button type="button" class="'+(on?'on':'')+'" onclick="FX.setFlex(\''+esc(id)+'\',true)">Flex 1–3x</button>'
    +'</div><small>'+esc(note)+'</small></div>';
};
FX.setFlex=function(id,on){
  const p=S.programs&&S.programs[id];if(!p)return;
  if(on){p.flex={min:1,max:3};}else{delete p.flex;}
  persist();
  try{if(typeof toast==='function')toast(on?'Flex frequency on':'Set days on');}catch(e){}
  try{if(typeof showProgDetail==='function')showProgDetail(id);}catch(e){}
  try{if(window.TD&&TD.render&&(S.page==='today'||S.page==='dash'))TD.render();}catch(e){}
};
FX.inject=function(id){
  const host=document.getElementById('prog-detail');if(!host||!id||!S.programs[id])return;
  const old=document.getElementById('fx-freq');if(old)old.remove();
  host.insertAdjacentHTML('afterbegin',FX.barHtml(id));
};
FX.wrapDetail=function(){
  if(typeof window.showProgDetail!=='function')return false;
  if(window.showProgDetail._fx)return true;
  const inner=window.showProgDetail;
  const w=function(athId){const r=inner.apply(this,arguments);try{FX.inject(athId);}catch(e){console.warn('[FX] bar',e);}return r;};
  w._fx=true;window.showProgDetail=w;
  try{showProgDetail=w;}catch(e){}
  return true;
};

/* ═══════════════ LIV CASEY — BLOCK 1 (6 wk, flex 1–3x) ═══════════════ */
FX.livProg=function(){
  const X=(pair,name,block,sets,reps,weight,rest,tier,tempo)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:tempo||'',rpe:'',rest,cue:'',why:'',tier:tier||'',src:'coach'});
  const LB='3 L / 2 R';
  const POST='Post Work: 90/90 Switch 6/side · Couch Stretch 30 s/side · Soleus Wall Stretch 30 s/side';
  const W=[
    {week:1,phase:'Intro (Session 1)',rpe:'RPE 7',k:0},
    {week:2,phase:'Build',rpe:'RPE 7',k:1},
    {week:3,phase:'Build',rpe:'RPE 8',k:2},
    {week:4,phase:'Strength',rpe:'RPE 8',k:3},
    {week:5,phase:'Power',rpe:'RPE 8',k:4},
    {week:6,phase:'Retest',rpe:'RPE 6',k:5,test:true}];

  // Week 1 Day A = Session 1 as coached Sat Dec 19
  const session1=()=>[
    X('A1','Skips, Carioca, Lateral Shuffle, A-March → A-Skip','Movement Prep',1,'15 yd each','BW','—','PREP'),
    X('A2','Pogo → SL Pogo','Movement Prep',1,'10 / 8 each','Low amplitude','30 s','PREP'),
    X('A3','Build-Up Sprint 15 yd','Movement Prep',3,1,'70 / 80 / 90%','Walk back','PREP'),
    X('B1','Sprint 10 yd → Stick in 2 Steps','Speed / COD',3,1,'Max','60 s','SDE'),
    X('B2','45° Plant and Cut → 5 yd Drive','Speed / COD','4/side',1,'Max','60 s','CE'),
    X('B3','Crossover Step → 5 yd Sprint','Speed / COD','3/side',1,'Max','60 s','SDE'),
    X('B4','OHM Constant Force Sprint 10 yd','Speed / COD',5,1,'Find working level','90 s','SDE'),
    X('C1','Seated Box Jump','Plyo / Reactive',3,3,'Max intent','60 s','SPE'),
    X('C2','Pause SL Box Jump','Plyo / Reactive',LB,3,'Max intent','45 s','SPE'),
    X('D1','Trap Bar Deadlift','Primary Strength',3,5,'RPE 7','2 min','GPE'),
    X('D2','RFESS, 3 s Pause','Primary Strength',LB,6,'DB · RPE 7','60 s','GPE','3/3/X'),
    X('D3','Nordic Hamstring Curl, Band-Assisted','Accessory',2,4,'Band','60 s','GPE','3/0/0'),
    X('E1','Copenhagen Plank, Short Lever','Accessory',2,'20 s/side','BW','30 s','SPE'),
    X('E2','Half-Kneeling Pallof Press','Accessory',2,'8/side','Band','30 s','GPE')];

  // ── Day A: the full session (the one to run if she only comes once) ──
  const dayA=w=>{
    const k=w.k,r=w.rpe;
    if(k===0)return session1();
    if(w.test)return [
      X('A1','Warm-Up (Rule 1)','Movement Prep',1,'10 min','BW','—','PREP'),
      X('A2','VALD: CMJ + SL Jump + Hop Test + Drop Jump — Retest','Movement Prep',1,'3 + 3/side + 1 + 3','BW','30 s','CE'),
      X('B1','10 yd Sprint — Test (laser)','Speed / COD',3,1,'Max','2 min','CE'),
      X('B2','OHM Constant Force Ramp 10 yd — 20 / 40 / 60 lb','Speed / COD',3,'1 each load','20 / 40 / 60 lb','2 min','CE'),
      X('B3','5-10-5 — Test (L + R start)','Speed / COD',2,'1/side','Max (laser)','2 min','CE'),
      X('C1','Seated Box Jump','Plyo / Reactive',2,3,'Max intent','60 s','SPE'),
      X('D1','Trap Bar Deadlift','Primary Strength',3,3,'RPE 6','2 min','GPE','2/0/X'),
      X('D2','RFESS','Primary Strength','2 L / 2 R',5,'DB · RPE 6','60 s','GPE','3/0/X'),
      X('E1','Nordic Hamstring Curl, Band-Assisted','Accessory',2,3,'Band','60 s','GPE','3/0/0'),
      X('F1',POST,'Post Work',1,'4 min','BW','—','PREP')];
    const i=k-1; // 0..3 for weeks 2-5
    const ex=[
      X('A1','Warm-Up (Rule 1)','Movement Prep',1,'10 min','BW','—','PREP'),
      X('A2','Pogo → SL Pogo','Movement Prep',1,'10 / 8 each','Low amplitude','30 s','PREP'),
      X('B1',['45° Plant and Cut → 5 yd Drive','45° Plant and Cut → 10 yd Drive','Shuffle 3 yd → Plant → 10 yd Drive','Reactive Cut off Coach Point → 10 yd Drive'][i],'Speed / COD','4 L / 3 R',1,'Max','60 s',i===3?'CE':'SDE'),
      i===0?X('B2','OHM Constant Force Ramp 10 yd — 20 / 40 / 60 lb','Speed / COD',3,'1 each load','20 / 40 / 60 lb','2 min','CE')
           :X('B2',i===3?'OHM Sprint 10 yd → Free Sprint 10 yd (contrast)':'OHM Constant Force Sprint 10 yd','Speed / COD',[0,4,5,4][i],i===3?'1 + 1':1,'Working load (wk 2 ramp)','90 s','SDE'),
      X('C1',['Seated Box Jump','Seated Box Jump','Trap Bar Jump, 2 s Pause','Trap Bar Jump'][i],'Plyo / Reactive',[3,4,4,4][i],3,['Max intent','Max intent','Bar only','Bar + 20 lb'][i],'60 s','SPE'),
      X('C2',i===3?'SL Box Jump':'Pause SL Box Jump','Plyo / Reactive',LB,3,'Max intent','45 s','SPE'),
      X('D1','Forward Med Ball Scoop Toss','Throw / Power',3,3,'6 lb','45 s','SPE'),
      X('E1','Trap Bar Deadlift','Primary Strength',[3,4,4,4][i],[5,5,4,3][i],r,'2 min','GPE','2/0/X'),
      X('E2',i<2?'RFESS, 3 s Pause':'RFESS','Primary Strength',LB,[6,6,5,5][i],'DB · '+r,'60 s','GPE',i<2?'3/3/X':'3/0/X'),
      X('F1','Nordic Hamstring Curl, Band-Assisted','Accessory',3,[4,4,5,5][i],'Band','60 s','GPE','3/0/0'),
      X('F2',i<2?'Copenhagen Plank, Short Lever':'Copenhagen Plank, Long Lever','Accessory',2,['25 s/side','30 s/side','20 s/side','25 s/side'][i],'BW','30 s','SPE'),
      X('G1',POST,'Post Work',1,'4 min','BW','—','PREP')];
    return ex;
  };

  // ── Day B: 2nd visit — acceleration + squat + upper ──
  const dayB=w=>{
    const k=w.k,r=w.rpe;
    if(w.test)return [
      X('A1','Warm-Up (Rule 1)','Movement Prep',1,'10 min','BW','—','PREP'),
      X('B1','Falling Start 10 yd','Speed / COD',3,1,'Max (laser)','75 s','SDE'),
      X('C1','Squat Jump, 2 s Pause','Plyo / Reactive',2,3,'BW','60 s','SPE'),
      X('D1','Front Squat','Primary Strength',3,3,'BB · RPE 6','2 min','GPE','3/0/X'),
      X('D2','Chin-Up','Primary Strength',2,'4–5','BW / Band','75 s','GPE','2/0/1'),
      X('E1',POST,'Post Work',1,'4 min','BW','—','PREP')];
    const i=Math.max(0,k-1);   // week 1 Day B = week 2 version at RPE 6
    const rr=k===0?'RPE 6':r;
    return [
      X('A1','Warm-Up (Rule 1)','Movement Prep',1,'10 min','BW','—','PREP'),
      X('A2','A-Skip → B-Skip','Movement Prep',2,'10 yd','BW','—','PREP'),
      X('B1',['Falling Start 10 yd','Half-Kneeling Start 10 yd','3-Point Start 10 yd','3-Point Start 15 yd'][i],'Speed / COD',[4,5,5,4][i],1,'Max (laser)','75 s','SDE'),
      X('B2',['Sprint 10 yd → Stop → 5 yd Drive Back','Sprint 10 yd → Stop → 5 yd Drive Back','Sprint 15 yd → Stop → Backpedal 3 yd → 5 yd Drive','Sprint 15 yd → Stop → Backpedal 3 yd → 5 yd Drive'][i],'Speed / COD',[3,3,4,4][i],1,'Max','60 s','SDE'),
      X('C1',i<2?'Squat Jump, 2 s Pause':'DB Squat Jump, 2 s Pause','Plyo / Reactive',[3,4,4,4][i],3,i<2?'BW':'2 × 10 lb','60 s','SPE'),
      X('C2','Lateral Bound → Stick (push off L)','Plyo / Reactive',LB,3,'BW','45 s','SPE'),
      X('D1','Rotational Med Ball Scoop Toss','Throw / Power',3,'3/side','6 lb','45 s','SPE'),
      X('E1',i===0?'Goblet Squat':'Front Squat','Primary Strength',[3,4,4,4][i],[8,6,5,4][i],(i===0?'DB · ':'BB · ')+rr,'2 min','GPE',i===0?'3/0/1':'3/0/X'),
      X('E2','Chin-Up','Primary Strength',3,['5–6','5–6','4–5','4–5'][i],'BW / Band','75 s','GPE','2/0/1'),
      X('F1','SL RDL','Primary Strength',LB,[8,6,6,5][i],'DB · '+rr,'60 s','GPE','3/1/0'),
      X('F2','Half-Kneeling DB Shoulder Press','Accessory',3,[8,8,6,6][i]+'/side','DB · '+rr,'45 s','GPE','2/0/1'),
      X('G1','Half-Kneeling Pallof Press','Accessory',2,'8/side','Band','30 s','GPE'),
      X('H1',POST,'Post Work',1,'4 min','BW','—','PREP')];
  };

  // ── Day C: 3rd visit — lighter: crossover speed, throws, upper + single-leg ──
  const dayC=w=>{
    const k=w.k,r=w.rpe;
    if(w.test)return [
      X('A1','Warm-Up (Rule 1)','Movement Prep',1,'10 min','BW','—','PREP'),
      X('B1','Build-Up Sprint 20 yd','Speed / COD',3,1,'80 / 90 / 95%','Walk back','SDE'),
      X('C1','DB Step-Up','Primary Strength','2 L / 2 R',6,'DB · RPE 6','45 s','GPE','2/0/1'),
      X('C2','Push-Up','Accessory',2,8,'BW','45 s','GPE','2/0/1'),
      X('D1',POST,'Post Work',1,'4 min','BW','—','PREP')];
    const i=Math.max(0,k-1);
    const rr=k===0?'RPE 6':r==='RPE 8'?'RPE 7':r;   // Day C runs a notch easier
    return [
      X('A1','Warm-Up (Rule 1)','Movement Prep',1,'10 min','BW','—','PREP'),
      X('A2','Lateral A-Skip + Crossover Skip','Movement Prep',2,'10 yd/side','BW','—','PREP'),
      X('B1',i<2?'Crossover Step → 5 yd Sprint':'Crossover Step → 10 yd Sprint','Speed / COD','3/side',1,'Max','60 s','SDE'),
      X('B2','Build-Up Sprint 20 yd','Speed / COD',3,1,'80 / 90 / 95%','Walk back','SDE'),
      X('C1','Med Ball Overhead Back Throw','Throw / Power',3,3,'6 lb','45 s','SPE'),
      X('D1','DB Step-Up','Primary Strength',LB,[8,6,6,5][i],'DB · '+rr,'45 s','GPE','2/0/1'),
      X('D2','Push-Up','Accessory',3,['8','10','8–10','10–12'][i],i>=2?'BW / +Plate':'BW','45 s','GPE','2/0/1'),
      X('E1','1-Arm DB Row','Accessory',3,'8/side','DB · '+rr,'45 s','GPE','2/0/1'),
      X('E2','Long-Lever SL Hamstring Bridge ISO','Accessory',2,'30 s/side','BW','30 s','GPE'),
      X('F1','Dead Bug','Accessory',2,'6/side','BW','30 s','GPE'),
      X('F2','Suitcase Carry','Accessory',2,'20 yd/side','KB · moderate','30 s','GPE'),
      X('G1',POST,'Post Work',1,'4 min','BW','—','PREP')];
  };

  return {programVersion:'livc-dec26-b1',source:'Block 1 — Strength + Re-Acceleration (6 wk, flex 1–3x/wk)',
    goal:'Concentric force out of the cut: CMJ RSI-mod and single-leg jump power up, left leg first',
    season:'Off-Season',loading:'rpe',weeks:6,phase:'Intro > Build > Strength > Power > Retest',
    flex:{min:1,max:3},
    primaryGoals:['CMJ RSI-mod up from 0.25 m/s (15th pct)','SL jump power L 24.0 → toward R 26.0 W/kg, both up (23rd / 37th pct)','10 yd under 1.893 s and 5-10-5 under 5.041 s at the wk 6 retest','OHM 20 / 40 / 60 lb ramp wk 2, retest wk 6'],
    valdFlags:['CMJ RSI-mod 0.25 m/s (15th pct)','SL jump peak power/BM L 24.0 W/kg (23rd) / R 26.0 (37th), asym 7.9% R','Hop test peak force 3580 N (64th pct), asym 16% L','SL hop RSI L 1.39 / R 1.28 (97th / 94th), asym 7.8% L','Drop jump RSI 1.22 m/s (70th pct)','10 yd 1.893 s · 5-10-5 5.041 s','BW 121 lb'],
    rules:['Flex 1–3x a week. Day A every week first. Day B on a 2nd visit, Day C on a 3rd. A new week starts each Monday.',
      'Left leg first. Single-leg strength and jumps 3 L / 2 R; cuts 4 L / 3 R (plant off the left).',
      'Reactive work (pogos) stays at maintenance. Jumps are pause or concentric only.',
      'OHM ramp week 2 sets the working load for weeks 3–5.',
      'Week 6: tests first, right after the warm-up, then the reduced session.',
      '75-min cap, push for 60. Cut order: G1, D1, F2, one set E2. Never cut B1, C1 or E1.'],
    weeks_data:W.map(w=>({week:w.week,phase:w.phase,focus:w.phase,days:[
      {day:'Day A',sessions:[{type:w.k===0?'Session 1: Decel + Re-Accel + Strength':w.test?'Retest + Reduced Strength':'Re-Accel + Concentric Power + Strength',warmup:'',exercises:dayA(w)}]},
      {day:'Day B',sessions:[{type:w.test?'Light Speed + Strength':'Acceleration + Squat + Upper',warmup:'',exercises:dayB(w)}]},
      {day:'Day C',sessions:[{type:w.test?'Flush':'Crossover Speed + Single-Leg + Upper',warmup:'',exercises:dayC(w)}]}]}))};
};
FX.LIV_VALD={test_date:'2026-12-21',cmj_rsimod:0.25,cmj_rsimod_pct:15,sl_jump_power_l:24.0,sl_jump_power_r:26.0,sl_jump_power_l_pct:23,sl_jump_power_r_pct:37,
  asy:7.9,asys:'R',hop_force:3580,hop_force_pct:64,hop_force_asym:16,sl_hop_rsi_l:1.39,sl_hop_rsi_r:1.28,dj_rsi:1.22,dj_rsi_pct:70,
  ten_yd:1.893,spd10:1.893,pro_agility:5.041,bw:121};
FX.findLiv=function(){
  const low=s=>String(s||'').toLowerCase().trim();
  return S.athletes.find(a=>a.id==='fx-liv-casey')||S.athletes.find(a=>low(a.first)==='liv'&&low(a.last)==='casey');
};
FX.liv=function(){
  const key='fx_liv_casey_1221';
  if(lsGet(key)==='1')return 0;
  if(!hasS()||!window.CRX||!CRX.install||!S.athletes.length)return -1;
  let a=FX.findLiv();
  const info={sport:'',status:'Off-Season',age:'17',sex:'F',
    goals:'Concentric force out of the cut: CMJ RSI-mod (15th pct) and SL jump power up, left leg first. Flex 1–3x/week.'};
  if(!a){
    if(window.DS&&DS.deleted&&DS.deleted('fx-liv-casey')){lsSet(key,'1');return 0;}
    a={id:'fx-liv-casey',created:todayISO(),first:'Liv',last:'Casey',position:'',dob:'2009-12-18',
      notes:'Flex 1–3x/week. Not Liv Talbott or Liv DiBlasi.',vald:{}};
    Object.assign(a,info);S.athletes.push(a);
  }else{
    Object.keys(info).forEach(k=>{if(k==='goals'||!a[k])a[k]=info[k];});
    if(!a.dob)a.dob='2009-12-18';
  }
  if(!a.vald)a.vald={};
  if(!a.vald.test_date||a.vald.test_date<=FX.LIV_VALD.test_date)Object.assign(a.vald,FX.LIV_VALD);
  if(!S.sessions||typeof S.sessions!=='object')S.sessions={};
  if(!Array.isArray(S.sessions[a.id]))S.sessions[a.id]=[];
  if(!S.sessions[a.id].some(s=>/^VALD \+ speed tests/.test(s.notes||'')))
    S.sessions[a.id].push({date:'2026-12-21',
      notes:'VALD + speed tests (report 21 Dec 2026): 10 yd 1.893 s; 5-10-5 5.041 s; CMJ RSI-mod 0.25 m/s (15th pct); SL jump peak power/BM L 24.0 W/kg (23rd) / R 26.0 W/kg (37th), asym 7.9% R; hop test peak force 3580 N (64th), asym 16% L; SL hop RSI L 1.39 / R 1.28 (97th / 94th), asym 7.8% L; drop jump RSI 1.22 m/s (70th); BW 121 lb.',
      updates:{ten_yd:1.893,spd10:1.893,pro_agility:5.041,cmj_rsimod:0.25,sl_jump_power_l:24.0,sl_jump_power_r:26.0,asy:7.9,hop_force:3580,dj_rsi:1.22,bw:121}});
  CRX.install(a,FX.livProg());
  const p=S.programs[a.id];
  if(p){
    p._llHam=todayISO();p.up1214=true;p.flex={min:1,max:3};
    if(!Array.isArray(p.sessionLog))p.sessionLog=[];
    if(!p.sessionLog.some(e=>e&&e.date==='2026-12-19'&&String(e.week)==='1'&&e.day==='Day A'))
      p.sessionLog.push({date:'2026-12-19',week:1,day:'Day A',source:'coach'});
  }
  lsSet(key,'1');persist();
  try{if(typeof renderAthList==='function')renderAthList();}catch(e){}
  return 1;
};


/* ═══════════════ BUILDER: "Flex 1–3x" in Setup → Days/week ═══════════════ */
FX.FLEX_PROMPT='\n\nFREQUENCY: FLEX 1–3x/week (no set days). Build EXACTLY 3 days named "Day A", "Day B", "Day C":\n'
  +'- Day A = the complete session (speed/COD, plyo, main lower lift, hamstring + adductor work). If the athlete only comes once that week, Day A alone must cover the week.\n'
  +'- Day B = the 2nd visit: a different speed emphasis and a different main lower lift + upper body. Never repeat Day A.\n'
  +'- Day C = the 3rd visit, the lightest: low-fatigue speed, throws, single-leg + upper + trunk. Must be safe the day after Day A or B.';
FX.wantsFlex=ath=>!!(ath&&((FX._pending&&FX._pending===ath.id)||(S.programs[ath.id]&&S.programs[ath.id].flex)));
FX.addOption=function(){
  const sel=document.getElementById('prog-days');if(!sel)return false;
  if(!sel.querySelector('option[value="flex"]')){const o=document.createElement('option');o.value='flex';o.textContent='Flex 1–3x';sel.appendChild(o);}
  return true;
};
FX.wrapBuilder=function(){
  let ok=true;
  if(typeof window.buildWeekPrompt==='function'&&!window.buildWeekPrompt._fx){
    const inner=window.buildWeekPrompt;
    const w=function(wk,totalWeeks,ath){let b=inner.apply(this,arguments);try{if(FX.wantsFlex(ath))b+=FX.FLEX_PROMPT;}catch(e){}return b;};
    w._fx=true;window.buildWeekPrompt=w;
  }
  if(typeof window.buildRetestWeekPrompt==='function'&&!window.buildRetestWeekPrompt._fx){
    const inner=window.buildRetestWeekPrompt;
    const w=function(wk,ath){let b=inner.apply(this,arguments);try{if(FX.wantsFlex(ath))b+=FX.FLEX_PROMPT+'\n- Retest week: tests go on Day A, right after the warm-up.';}catch(e){}return b;};
    w._fx=true;window.buildRetestWeekPrompt=w;
  }
  if(typeof window.genProgram==='function'&&!window.genProgram._fx){
    const inner=window.genProgram;
    const w=async function(resumeAthId){
      const sel=document.getElementById('prog-days');
      const athId=resumeAthId||(document.getElementById('prog-ath')&&document.getElementById('prog-ath').value);
      const prev=athId&&S.programs[athId];
      const flex=resumeAthId?!!(prev&&(prev.flex||(prev._genState&&prev._genState.opts&&prev._genState.opts.flex))):!!(sel&&sel.value==='flex');
      if(flex)FX._pending=athId;                      // week 1's prompt is built before the first await
      let pr;try{pr=inner.apply(this,arguments);}catch(e){FX._pending=null;throw e;}
      const mark=()=>{const p=athId&&S.programs[athId];if(!p)return;p.flex={min:1,max:3};
        if(p._genState&&p._genState.opts){p._genState.opts.flex=true;p._genState.opts.days=3;}};
      if(flex)mark();
      let r;try{r=await pr;}finally{if(FX._pending===athId)FX._pending=null;}
      if(flex){
        mark();
        const p=S.programs[athId];
        const logged=w=>(p.sessionLog||[]).some(e=>e&&String(e.week)===String(w.week))||[p.actuals,p.done].some(o=>o&&o['wk'+w.week]&&Object.keys(o['wk'+w.week]).length);
        (p&&p.weeks_data||[]).forEach(w=>{if(logged(w))return;
          if(Array.isArray(w.days)&&w.days.length>3)w.days=w.days.slice(0,3);
          (w.days||[]).forEach((d,i)=>{d.day='Day '+'ABC'[i];});});
        if(p&&Array.isArray(p.rules)&&!p.rules.some(x=>/^Flex 1–3x/.test(x)))p.rules.unshift('Flex 1–3x a week. Day A every week first. Day B on a 2nd visit, Day C on a 3rd. A new week starts each Monday.');
        else if(p&&!Array.isArray(p.rules))p.rules=['Flex 1–3x a week. Day A every week first. Day B on a 2nd visit, Day C on a 3rd. A new week starts each Monday.'];
        persist();
        try{if(typeof showProgDetail==='function'&&document.getElementById('prog-detail'))showProgDetail(athId);}catch(e){}
      }
      return r;
    };
    w._fx=true;window.genProgram=w;
  }else if(typeof window.genProgram!=='function')ok=false;
  return ok;
};

/* ── boot ── */
FX.install=function(){
  if(!hasS()||!window.TD||!TD.next)return false;
  FX.mountCSS();
  FX.wrapNext();FX.wrapDetail();FX.addOption();FX.wrapBuilder();
  let n=0;
  const work=()=>{
    let r=-1;try{r=FX.liv();}catch(e){console.warn('[FX] liv',e);}
    FX.wrapNext();FX.wrapDetail();FX.addOption();FX.wrapBuilder();
    if(r>0){try{if(window.TD&&TD.render&&(!S.page||S.page==='today'||S.page==='dash'))TD.render();}catch(e){}}
    if(r<0&&++n<20)setTimeout(work,3000);
  };
  setTimeout(work,9000);   // after cloud pull + the CRX / DS seeds
  console.log('[FX] flex frequency v'+FX.ver);
  return true;
};
(function boot(n){let ok=false;try{ok=FX.install();}catch(e){console.warn('[FX] install',e);} if(!ok&&n<40)setTimeout(()=>boot(n+1),500);})(0);
})();
