/* dgk-dropin.js v1.0 (Dec 29 2026).
   1. DANI CIUCI + GRACE PIETRE + KAILEA SILVA, group "Dani, Grace & Kailea": soccer, 4 weeks, 2x/week, speed + plyo + ISOs, no lifting.
      One shared session. Every row has the same name for all three, so the group sheet lines up; sets, loads and holds are per athlete.
      Tests: 10 yd + 5-10-5 (Dec 22, SmartSpeed), OHM Constant Force ramp 20 / 40 / 60 lb, VALD jumps for Kailea and Dani only (dates not on
      the screenshots), so week 1 Day A re-baselines the jumps for all three.
   2. LEAH LARIT: VALD report Dec 28 2026. Not in the group. Her program is not touched.
   Runs once per device. A copy built here is marked older than anything logged, so a session logged on another device always wins. */
(function(){
'use strict';
if(window.DGK)return;
const G=window.DGK={ver:'1.0',GID:'ds-grp-dani-grace-kailea',NAME:'Dani, Grace & Kailea'};
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}}, set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const keep=()=>{try{save();}catch(e){console.warn('[DGK] save',e);}};
const synced=()=>typeof syncOn==='function'&&syncOn();
let tick=0;

const X=(pair,name,block,sets,reps,weight,rest,tier)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:'',rpe:'',rest,cue:'',why:'',tier:tier||'',src:'coach'});
const MP='Movement Prep',SP='Speed / COD',PL='Plyo / Reactive',IS='Accessory';
const POST='Post Work: 90/90 Switch 6/side · Couch Stretch 30 s/side · Soleus Wall Stretch 30 s/side';
const PH=['Baseline + Build','Build','Peak','Retest'];

/* per-athlete doses, weeks 1-4 */
const DOSE={
  dani:{ohm:['30 lb','35 lb','30 lb'],pogo:[2,2,2,2],pogoR:[10,10,10,10],hurdle:[2,2,2,2],box:['12 in','18 in','18 in','12 in'],sl:['3 R / 2 L','3 R / 2 L','3 R / 2 L','2 R / 2 L'],slR:'3',iso:['3 R / 2 L','3 R / 2 L','3 R / 2 L','2 R / 2 L'],cut:[2,4,4]},
  grace:{ohm:['25 lb','30 lb','25 lb'],pogo:[3,3,3,2],pogoR:[10,12,15,10],hurdle:[3,3,3,2],box:['12 in','12 in','12 in','12 in'],sl:[2,3,3,2],slR:'3/side',iso:[2,3,3,2],cut:[2,4,4]},
  kailea:{ohm:['35 lb','40 lb','35 lb'],pogo:[3,4,4,2],pogoR:[12,12,15,10],hurdle:[3,4,4,2],box:['12 in','12 in','12 in','12 in'],sl:[2,3,3,2],slR:'3/side',iso:[2,3,3,2],cut:[2,3,3]}};

G.dayA=function(who,w){
  const D=DOSE[who],i=w-1,T=w===4,hold=['30 s','30 s','40 s','30 s'][i],side=typeof D.iso[i]==='number'?hold+'/side':hold;
  const prime=who==='kailea'?' (primer: 2 reps @ 25 lb)':'';
  const e=[X('A1','Warm-Up (Rule 1)',MP,1,'8 min','BW','—','PREP'),
           X('A2','SL Calf ISO, Bent Knee',MP,2,'30 s/side','BW → DB','30 s','GPE')];
  if(w===1)e.push(X('A3','VALD: CMJ + Hop Test + SL Jump — Baseline',MP,1,'3 + 1 + 3/side','BW','30 s','CE'));
  if(T)e.push(X('A3','VALD: CMJ + Hop Test + SL Jump — Retest',MP,1,'3 + 1 + 3/side','BW','30 s','CE'));
  if(T)e.push(X('B1','10 yd Sprint — Test (laser)',SP,3,1,'Max','2 min','CE'),
              X('B2','OHM Constant Force Sprint 10 yd — Test',SP,2,'1 each load','20 / 40 lb'+prime,'2 min','CE'));
  else{
    e.push(X('B1',['Falling Start 10 yd','Half-Kneeling Start 10 yd','3-Point Start 10 yd, Race'][i],SP,[3,4,4][i],1,'Max','60 s','SDE'));
    e.push(w===3?X('B2','OHM Sprint 10 yd → Free Sprint 10 yd (contrast)',SP,3,'1 + 1',D.ohm[i]+prime,'2 min','SDE')
                :X('B2','OHM Constant Force Sprint 10 yd',SP,[3,4][i],1,D.ohm[i]+prime,'90 s','SDE'));
    e.push(X('B3','20 yd Sprint, 3-Point Start',SP,[2,3,3][i],1,'Max (laser)','2 min','SDE'));
  }
  e.push(X('C1',['Broad Jump → Stick','Broad Jump, Continuous x3','Alternate-Leg Bound 15 yd','Broad Jump → Stick'][i],PL,T?2:3,[3,1,1,3][i],'BW','60 s','SPE'),
         X('C2','Pogo Hops',PL,D.pogo[i],D.pogoR[i],'BW','45 s','SPE'),
         X('C3','SL Hop → Stick',PL,D.sl[i],D.slR,'BW','45 s','SPE'),
         X('D1','Split Squat ISO, 90°',IS,D.iso[i],side,'BW','30 s','GPE'),
         X('D2','Long-Lever SL Hamstring Bridge ISO',IS,2,['20 s/side','30 s/side','30 s/side','20 s/side'][i],'BW','30 s','GPE'),
         X('D3','Copenhagen Plank ISO, Short Lever',IS,2,['20 s/side','25 s/side','30 s/side','20 s/side'][i],'BW','30 s','GPE'),
         X('E1',POST,'Post Work',1,'4 min','BW','—','PREP'));
  return e;
};
G.dayB=function(who,w){
  const D=DOSE[who],i=w-1,T=w===4,bias=typeof D.sl[i]==='string';
  const e=[X('A1','Warm-Up (Rule 1)',MP,1,'8 min','BW','—','PREP'),
           X('A2','Lateral A-Skip + Crossover Skip',MP,2,'10 yd/side','BW','30 s','PREP')];
  const brake=p=>X(p,'Braking Test: 10 yd → Stop (laser)',SP,2,1,'Max','90 s','CE'), t505=p=>X(p,'505 — Test (L + R turn)',SP,2,'1/side','Max (laser)','2 min','CE');
  if(w===1)e.push(brake('B1'),t505('B2'),X('B3','Shuffle 5 yd → Plant → Sprint 10 yd',SP,D.cut[i],'1/side','Max','60 s','SDE'));
  else if(T)e.push(X('B1','5-10-5 — Test (laser)',SP,2,'1/side','Max','2 min','CE'),t505('B2'),brake('B3'));
  else e.push(X('B1',w===2?'Decel: 10 yd → 3-Step Stop':'Decel: 15 yd → 2-Step Stop',SP,3,1,'Max','60 s','SDE'),
              X('B2',w===2?'Shuffle 5 yd → Plant → Sprint 10 yd':'Reactive Shuffle → Sprint 10 yd (gate light)',SP,D.cut[i],'1/side','Max','60 s',w===2?'SDE':'CE'));
  e.push(X(w===1||T?'B4':'B3',w===1||T?'AssaultRunner Top Speed — Test (mph)':'AssaultRunner: 10 s Build + 10 s Top Speed',SP,[2,3,4,2][i],1,'Max mph','3 min','SDE'),
         X('C1',w===1?'Drop to Stick':'Depth Jump',PL,[3,3,4,2][i],3,D.box[i],['45 s','60 s','90 s','60 s'][i],'SPE'),
         X('C2','Mini-Hurdle Hops',PL,D.hurdle[i],5,'12 in','45 s','SPE'),
         X('C3',w===3?'Lateral Bound → 5 yd Sprint':'Lateral Bound → Stick',PL,D.sl[i],w===3?(bias?'2':'2/side'):D.slR,'BW','45 s','SPE'),
         X('D1','Lateral Lunge ISO',IS,2,['20 s/side','25 s/side','30 s/side','20 s/side'][i],'BW','30 s','GPE'),
         X('D2','SL Calf ISO, Straight Knee',IS,2,['30 s/side','40 s/side','45 s/side','30 s/side'][i],'BW → DB','30 s','GPE'),
         X('E1',POST,'Post Work',1,'4 min','BW','—','PREP'));
  return e;
};
const INFO={
  dani:{goal:'Faster first 10 yd, right-leg pop up to the left, stay low through the plant',
    goals:['10 yd under 1.850 s (Dec 22; VALD shows it 4.3% slower than her last)','SL jump asym under 10% (19% L: L 17.2 / R 14.0 cm)','5-10-5 under 5.159 s','OHM 40 lb faster than 7.9 mph'],
    flags:['10 yd 1.850 s (up 4.3%); 5-10-5 5.159 s','Hop RSI 1.70 (98th, up 24%); drop jump RSI 1.37 (77th, up 27%)','SL jump L 17.2 cm (80th) / R 14.0 (57th, down 22%), asym 19% L','CMJ 30.0 cm (70th); BW 146.6 lb','OHM CF best: 20 lb 129.5 @ 11.5 mph · 40 lb 163 @ 7.9 (31% slower) · 60 lb 199 @ 6.0 (48% slower)'],
    rule:'Right leg 3 R / 2 L on single-leg hops, bounds and split squat ISO until SL jump asym is under 10%.'},
  grace:{goal:'Faster first 10 yd at light loads, hold her lean past step 4, stay low through the plant',
    goals:['10 yd under 1.909 s (Dec 22; VALD shows it 9.1% slower than her last)','5-10-5 under 5.152 s','OHM 20 lb faster than 10.3 mph','VALD jump baseline wk 1, retest wk 4'],
    flags:['10 yd 1.909 s (up 9.1%); 5-10-5 5.152 s','No VALD jumps on file: baseline in week 1','OHM CF best: 20 lb 148 @ 10.3 mph · 40 lb 179 @ 7.8 (24% slower) · 60 lb 197 @ 6.0 (42% slower)','BW 150 lb (summer 2026)'],
    rule:'Lightest OHM load of the three: she is slowest at 20 lb. Single-leg work stays even until her week 1 SL jump.'},
  kailea:{goal:'Shorter, springier ground contacts and a faster first 10 yd',
    goals:['Hop RSI over 0.65 (34th pct, down 22%)','10 yd under 1.839 s (Dec 22; VALD shows it 4.8% slower than her last)','5-10-5 under 4.975 s','OHM 40 lb faster than 8.8 mph'],
    flags:['10 yd 1.839 s (up 4.8%); 5-10-5 4.975 s','Hop RSI 0.65 (34th, down 22%)','SL jump L 14.7 cm (63rd) / R 13.5 (52nd), asym 8.5% L','CMJ 26.4 cm (52nd); BW 147.7 lb','OHM CF best: 20 lb 150 @ 11.5 mph · 40 lb 170 @ 8.8 (23% slower) · 60 lb 225 @ 6.7 (42% slower)'],
    rule:'Two primer reps at 25 lb before her first OHM rep. Most pogo and hurdle volume of the three: end the set when contacts get long.'}};
G.prog=function(who){
  const I=INFO[who];
  return {programVersion:who+'-dgk-dec26-v1',source:'Speed + Plyo, no lifting: group with '+G.NAME.split(/, | & /).filter(n=>n.toLowerCase()!==who).join(' + ')+' (4 wk, 2x/wk)',
    goal:I.goal,season:'Off-Season',loading:'none',weeks:4,phase:'Baseline > Build > Peak > Retest',group:G.NAME,primaryGoals:I.goals,valdFlags:I.flags,
    rules:[I.rule,'No lifting. Isometric holds only.','Days A + B, 48 h apart. If they come once, do Day A.','OHM loads are set for about a 15% slowdown from her 20 lb speed. If she slows more than 25%, drop 5 lb.',
      'End a sprint or plyo set when times slow or contacts get loud.','60-min cap. Cut order: D2, D1, C1. Never cut B.'],
    weeks_data:[1,2,3,4].map(w=>({week:w,phase:PH[w-1],focus:PH[w-1],days:[
      {day:'Day A',sessions:[{type:w===4?'Speed Retest + Plyo + ISO':'Acceleration + Plyo + ISO',warmup:'',exercises:G.dayA(who,w)}]},
      {day:'Day B',sessions:[{type:w===4?'COD Retest + Top Speed + Plyo':'Decel + COD + Top Speed + Plyo',warmup:'',exercises:G.dayB(who,w)}]}]}))};
};
const SENT='2026-12-28',TEST='2026-12-22';
const ohm=(a,am,b,bm,c,cm)=>({ohm_cf20:a,ohm_cf20_mph:am,ohm_cf40:b,ohm_cf40_mph:bm,ohm_cf60:c,ohm_cf60_mph:cm});
G.WHO={
  dani:{id:'ds-dani-ciuci',first:'Dani',last:'Ciuci',v:{test_date:TEST,spd:1.850,cod:5.159,cmj:30.0,cmj_pct:70,dj_rsi:1.37,rsi:1.37,dj_pct:77,hop_rsi:1.70,hop_rsi_pct:98,sl_jump_l_cm:17.2,sl_jump_r_cm:14.0,sl_jump_asym_pct:19,sl_jump_asym_side:'Left',asy:19,asys:'L',bw:146.6},
    o:ohm(129.5,11.5,163,7.9,199,6.0),
    log:[[TEST,'10 yd 1.850 s (4.3% slower than her last). 5-10-5 5.159 s. VALD SmartSpeed, Dec 22 2026.',{spd:1.850,cod:5.159}],
      [SENT,'OHM Constant Force ramp, sent Dec 28 2026: 20 lb → 132 lb @ 10.6 mph, 129.5 @ 11.5; 40 lb → 163 @ 7.9, 177 @ 7.8; 60 lb → 199 @ 6.0, 211 @ 5.9. Fastest 40 lb rep is 31% slower than 20 lb, 60 lb 48% slower.','o'],
      [SENT,'VALD jumps, sent Dec 28 2026 (test date not on the screenshot): CMJ 30.0 cm (70th, up 2.3%); drop jump RSI 1.37 (77th, up 27%); hop RSI 1.70 (98th, up 24%); SL jump L 17.2 cm (80th, up 17%) / R 14.0 (57th, down 22%), asym 19% L; BW 146.6 lb.',{cmj:30.0,dj_rsi:1.37,hop_rsi:1.70,sl_jump_l_cm:17.2,sl_jump_r_cm:14.0,asy:19,bw:146.6}],
      [TEST,'Film Dec 22 2026 (Claude’s read, by eye): sets up tallest of the three on the 10 yd start but holds her lean through the early steps. On shuffle → sprint she shuffles low, then pops up with feet close together before the turn. Clips 8616, 8619, 8620, 8621.']]},
  grace:{id:'ds-grace-pietre',first:'Grace',last:'Pietre',v:{test_date:TEST,spd:1.909,cod:5.152},
    o:ohm(148,10.3,179,7.8,197,6.0),
    log:[[TEST,'10 yd 1.909 s (9.1% slower than her last). 5-10-5 5.152 s. VALD SmartSpeed, Dec 22 2026.',{spd:1.909,cod:5.152}],
      [SENT,'OHM Constant Force ramp, sent Dec 28 2026: 20 lb → 150 lb @ 10.1 mph, 148 @ 10.3; 40 lb → 161 @ 7.4, 179 @ 7.8; 60 lb → 212 @ 5.7, 197 @ 6.0. Fastest 40 lb rep is 24% slower than 20 lb, 60 lb 42% slower.','o'],
      [TEST,'Film Dec 22 2026 (Claude’s read, by eye): good first push, but her trunk is close to upright by about step 4 or 5. On shuffle → sprint she stands up with feet narrow right before the turn. Clips 8615, 8618, 8620, 8623.']]},
  kailea:{id:'ds-kailea-silva',first:'Kailea',last:'Silva',v:{test_date:TEST,spd:1.839,cod:4.975,cmj:26.4,cmj_pct:52,hop_rsi:0.65,hop_rsi_pct:34,sl_jump_l_cm:14.7,sl_jump_r_cm:13.5,sl_jump_asym_pct:8.5,sl_jump_asym_side:'Left',asy:8.5,asys:'L',bw:147.7},
    o:ohm(150,11.5,170,8.8,225,6.7),
    log:[[TEST,'10 yd 1.839 s (4.8% slower than her last). 5-10-5 4.975 s. VALD SmartSpeed, Dec 22 2026.',{spd:1.839,cod:4.975}],
      [SENT,'OHM Constant Force ramp, sent Dec 28 2026: 20 lb → 150 lb @ 11.5 mph, 151 @ 11.1; 40 lb → 170 @ 8.8, 190 @ 8.7; 60 lb → 217 @ 6.7, 225 @ 6.7. Fastest 40 lb rep is 23% slower than 20 lb, 60 lb 42% slower.','o'],
      [SENT,'VALD jumps, sent Dec 28 2026 (test date not on the screenshot): CMJ 26.4 cm (52nd, up 0.7%); hop RSI 0.65 (34th, down 22%); SL jump L 14.7 cm (63rd, down 1.2%) / R 13.5 (52nd, up 2.5%), asym 8.5% L; BW 147.7 lb.',{cmj:26.4,hop_rsi:0.65,sl_jump_l_cm:14.7,sl_jump_r_cm:13.5,asy:8.5,bw:147.7}],
      [TEST,'Film Dec 22 2026 (Claude’s read, by eye): lowest start of the three, and stays lowest into the plant on shuffle → sprint, leaving with her lean going the right way. Clips 8614, 8617, 8620, 8622.']]}};
/* a program copy built here is a stand-in: older than anything really logged, so another device's session wins the merge */
function standIn(kinds){
  const SY=window.RX&&RX.sync;if(!SY||!SY.shadow||!SY.meta)return;const m=SY.meta();
  kinds.forEach(([K,id,r])=>{if(!r)return;(m.ts[K]||(m.ts[K]={}))[id]=1;(SY.shadow[K]||(SY.shadow[K]={}))[id]=SY.hash(r);});
}
const logTo=(id,rows,o)=>{const L=S.sessions[id]||(S.sessions[id]=[]);rows.forEach(([date,notes,u])=>{if(L.some(s=>s&&s.date===date&&s.notes===notes))return;const r={date,notes};if(u)r.updates=Object.assign({},u==='o'?o:u);L.push(r);});L.sort((x,y)=>String(x.date).localeCompare(String(y.date)));};
G.group=function(){
  if(get('dgk_group_1229')==='1')return 0;
  const ids=[],fresh=[];
  Object.keys(G.WHO).forEach(who=>{
    const W=G.WHO[who],I=INFO[who];
    let a=S.athletes.find(x=>x.id===W.id)||DS.match(W.first+' '+W.last)||DS.match(W.first+' ');
    if(a&&a.last&&String(a.last).toLowerCase()!==W.last.toLowerCase())a=null;
    if(!a){a={id:W.id,created:DS.today(),first:W.first,last:W.last,position:'',notes:'',vald:{}};S.athletes.push(a);fresh.push(['athletes',a.id,a]);}
    a.last=W.last;a.sport=a.sport||'Soccer';a.age='19';a.sex=a.sex||'F';a.trainer=a.trainer||'Austin';a.status='Off-Season';a.goals=I.goal+'.';
    a.blockContext='4 wk, 2x/week with '+G.NAME+' from Dec 29 2026: speed + plyo + ISOs with Austin, no lifting.';
    if(who==='kailea'&&!/primer/i.test(a.notes||''))a.notes=((a.notes||'')+'\nSlow first rep: 2 primer reps before the first max effort.').trim();
    a.vald=Object.assign({},a.vald||{},W.v,W.o);
    logTo(a.id,W.log,W.o);
    if(CRX.install(a,G.prog(who))!=='same'){const p=S.programs[a.id];p._llHam=DS.today();p.up1214=true;fresh.push(['programs',a.id,p]);}
    ids.push(a.id);
  });
  if(!Array.isArray(S.groups))S.groups=[];
  const g=S.groups.find(x=>x.id===G.GID||(x.athIds||[]).length===3&&ids.every(i=>x.athIds.includes(i)));
  if(!g)S.groups.push({id:G.GID,name:G.NAME,athIds:ids,notes:'Soccer, 2x/week, 4 weeks. Speed + plyo + ISOs, no lifting. Shared session; loads and plyo volume set per athlete.',created:DS.today()});
  set('dgk_group_1229','1');keep();
  G.fresh=fresh;
  return 1;
};
/* other parts of the app touch new programs for a few seconds after they land, which stamps them as edited now: put them back to stand-in
   until something is really logged */
G.settle=function(){
  if(!G.fresh||!G.fresh.length)return;
  const now=G.fresh.filter(([K,id])=>{if(K==='athletes')return true;const p=S.programs[id];return p&&!(p.sessionLog||[]).length&&!Object.keys(p.actuals||{}).length&&!Object.keys(p.done||{}).length;})
    .map(([K,id])=>[K,id,K==='athletes'?S.athletes.find(a=>a.id===id):S.programs[id]]);
  standIn(now);
};
G.LEAH={test_date:'2026-12-28',spd:1.849,sl_hop_l:1.04,sl_hop_r:0.95,sl_hop_asym:8.3,sl_hop_l_pct:74,sl_hop_r_pct:62,sl_jump_power_l:30.5,sl_jump_power_r:28.1,asy:7.9,asys:'L',hop_force:2498,hop_force_pct:13,hop_force_asym:'22% R',cmj_rsimod:0.39,cmj_rsimod_pct:59,bw:108.5};
G.leah=function(){
  if(get('dgk_leah_1228')==='1')return 0;
  const a=S.athletes.find(x=>x.id==='ds-leah-larit')||DS.match('Leah Larit');if(!a)return 0;
  if(!a.vald)a.vald={};
  if(!a.vald.test_date||a.vald.test_date<=G.LEAH.test_date)Object.assign(a.vald,G.LEAH);
  const u=Object.assign({},G.LEAH);delete u.test_date;
  logTo(a.id,[['2026-12-28','VALD report 28 Dec 2026: 10 yd 1.849 s; SL jump peak power/BM L 30.5 W/kg (69th, up 1.9%) / R 28.1 (52nd, up 12%), asym 7.9% L (was 16%); CMJ RSI-mod 0.39 m/s (59th, up 11%); SL hop RSI L 1.04 (74th) / R 0.95 (62nd), asym 8.3% L; hop test 2498 N (13th), asym 22% R; BW 108.5 lb.',u]]);
  set('dgk_leah_1228','1');keep();return 1;
};
G.run=function(){
  if(typeof S!=='object'||!S||!Array.isArray(S.athletes)||!S.athletes.length||!S.programs||!S.sessions||!window.DS||!DS.match||!window.CRX||!CRX.install)return;
  tick++;if(tick<(synced()?6:2))return;                                       // the cloud's copy gets to arrive first
  let n=0;['group','leah'].forEach(f=>{try{n+=G[f]()||0;}catch(e){console.warn('[DGK]',f,e);}});
  G.settle();
  if(n){try{if(typeof renderAthList==='function')renderAthList();}catch(e){}if(S.page==='today'&&window.TD&&TD.render)try{TD.render();}catch(e){}}
};
let k=0;const t=setInterval(()=>{try{G.run();}catch(e){console.warn('[DGK]',e);}if(++k>32)clearInterval(t);},2000);
})();
