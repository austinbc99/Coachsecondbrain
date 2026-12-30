/* firstin-dropin.js v1.0 (Dec 30 2026): PEOPLE ON THE SCHEDULE WITH NO PROFILE YET.
   Adds Luca S., Frank Branca and Matthew Branca with one session each for Dec 30, so they can be run and logged. One-session programs:
   the real block gets built from what these sessions show. A profile or program already on the device is never replaced.
   Runs once per device. Copies built here are marked older than anything logged, so a logged session always wins. */
(function(){
'use strict';
if(window.FIRSTIN)return;
const G=window.FIRSTIN={ver:'1.0'};
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}}, set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const keep=()=>{try{save();}catch(e){console.warn('[FIRSTIN] save',e);}};
const synced=()=>typeof syncOn==='function'&&syncOn();
let tick=0;
const X=(pair,name,block,sets,reps,weight,rest,tier,tempo)=>({pair,name,block,sets:String(sets),reps:String(reps),weight:String(weight),tempo:tempo||'',rpe:'',rest,cue:'',why:'',tier:tier||'',src:'coach'});
const MP='Movement Prep',SP='Speed / COD',PL='Plyo / Reactive',ST='Strength',IS='Accessory';
const POST='Post Work: 90/90 Switch 6/side · Couch Stretch 30 s/side · Soleus Wall Stretch 30 s/side';
const LUCA=[
  X('A1','Warm-Up (Rule 1)',MP,1,'6 min','BW','—','PREP'),
  X('B1','5-10-5 — Test (laser)',SP,2,'1/side','Max','90 s','CE'),
  X('B2','Decel: 10 yd → 3-Step Stop',SP,3,1,'BW','60 s','SDE'),
  X('B3','OHM Constant Force Sprint 10 yd',SP,3,1,'40 lb','90 s','SDE'),
  X('C1','Lateral Bound → Stick',PL,3,'3/side','BW','45 s','SPE'),
  X('C2','Med Ball Rotational Throw',PL,3,'3/side','6 lb','45 s','SPE'),
  X('D1','Goblet Squat',ST,3,6,'DB, RPE 6','60 s','GPE','3/1/X'),
  X('D2','Single-Arm DB Row',ST,3,'8/side','RPE 6','45 s','GPE','2/0/1'),
  X('E1','Long-Lever Hamstring Bridge Iso',IS,2,'25 s','BW','30 s','GPE'),
  X('E2','Copenhagen Plank, Short Lever',IS,2,'15 s/side','BW','30 s','GPE'),
  X('F1',POST,'Post Work',1,'3 min','BW','—','PREP')];
const BRANCA=[
  X('A1','Warm-Up (Rule 1)',MP,1,'8 min','BW','—','PREP'),
  X('A2','Pogo Hops',MP,2,12,'BW','30 s','SPE'),
  X('B1','10 yd Sprint — Test (laser)',SP,3,1,'Max','2 min','CE'),
  X('B2','5-10-5 — Test (laser)',SP,2,'1/side','Max','90 s','CE'),
  X('C1','OHM Constant Force Ramp 10 yd — 20 / 40 / 60 lb',SP,3,'1 each load','20 / 40 / 60 lb','90 s','CE'),
  X('C2','Med Ball Rotational Throw',PL,3,'3/side','8 lb','45 s','SPE'),
  X('D1','Decel: 10 yd → 3-Step Stop',SP,3,1,'BW','60 s','SDE'),
  X('D2','Mirror Shuffle, Brother vs Brother',SP,4,'6 s','Max','60 s','CE'),
  X('E1','AssaultRunner Top Speed — Test (mph)',SP,2,'10 s build + 10 s','Max mph','2 min','SDE'),
  X('F1','Copenhagen Plank ISO, Short Lever',IS,2,'20 s/side','BW','30 s','GPE'),
  X('F2','Long-Lever Hamstring Bridge Iso',IS,2,'30 s','BW','30 s','GPE'),
  X('G1',POST,'Post Work',1,'4 min','BW','—','PREP')];
/* C1 ramp is one rep at each load, three reps in all */
BRANCA[4].sets='1';
const prog=(ver,source,goal,goals,type,ex,rules)=>({programVersion:ver,source,goal,season:'Off-Season',loading:'rpe',weeks:1,primaryGoals:goals,rules,
  weeks_data:[{week:1,phase:'Baseline',days:[{day:'Day A',sessions:[{type,warmup:'',exercises:ex}]}]}]});
G.WHO=[
  {id:'fi-luca-s',first:'Luca',last:'S.',goal:'Baseline for change of direction and braking',
   log:[['2026-12-28','Top speed Dec 28: 19.6, 19.9, 20.2 mph (best 20.2). OHM Constant Force: 20 lb → 84.4 @ 11.9 mph, 120 @ 11.6, 116 @ 11.9; 40 lb → 180 @ 9.7, 170 @ 9.6, 184 @ 9.7; 60 lb → 205 @ 6.4, 194 @ 6.6, 181 @ 6.5.',{}]],
   p:prog('luca-first-1230','Session 1 — COD + Decel + Strength (45 min)','Baseline for change of direction and braking',['5-10-5 baseline','OHM 40 lb: beat 184 lb @ 9.7 mph'],'COD + Decel + Strength',LUCA,['45-min slot. Cut order: E2, D2, C2.'])},
  {id:'fi-frank-branca',first:'Frank',last:'Branca',sport:'Lacrosse',goal:'Speed baseline',log:[],
   p:prog('branca-first-1230','Session 1 — Speed Baseline (60 min)','Speed baseline, no lifting',['10 yd, 5-10-5, OHM ramp and top speed baselines'],'Speed Baseline',BRANCA,['Cut order: F1, C2, D1.'])},
  {id:'fi-matthew-branca',first:'Matthew',last:'Branca',goal:'Speed baseline',log:[],
   p:prog('branca-first-1230','Session 1 — Speed Baseline (60 min)','Speed baseline, no lifting',['10 yd, 5-10-5, OHM ramp and top speed baselines'],'Speed Baseline',BRANCA,['Cut order: F1, C2, D1.'])}];
const logTo=(id,rows,o)=>{const L=S.sessions[id]||(S.sessions[id]=[]);rows.forEach(([date,notes,u])=>{if(L.some(s=>s&&s.date===date&&s.notes===notes))return;const r={date,notes};if(u)r.updates=Object.assign({},u==='o'?o:u);L.push(r);});L.sort((x,y)=>String(x.date).localeCompare(String(y.date)));};
function standIn(kinds){
  const SY=window.RX&&RX.sync;if(!SY||!SY.shadow||!SY.meta)return;const m=SY.meta();
  kinds.forEach(([K,id,r])=>{if(!r)return;(m.ts[K]||(m.ts[K]={}))[id]=1;(SY.shadow[K]||(SY.shadow[K]={}))[id]=SY.hash(r);});
}
G.add=function(){
  if(get('firstin_1230')==='1')return 0;
  const fresh=[],ids={};
  G.WHO.forEach(W=>{
    let a=S.athletes.find(x=>x.id===W.id)||DS.match(W.first+' '+W.last)||S.athletes.find(x=>String(x.first||'').trim().toLowerCase()===W.first.toLowerCase()&&!String(x.last||'').trim());
    if(!a){a={id:W.id,created:DS.today(),first:W.first,last:W.last,sport:W.sport||'',position:'',age:'',status:'Off-Season',notes:'',goals:W.goal+'.',trainer:'Austin',vald:{}};S.athletes.push(a);fresh.push(['athletes',a.id,a]);}
    ids[W.first]=a.id;if(!S.sessions[a.id])S.sessions[a.id]=[];
    if(W.log.length)logTo(a.id,W.log,{});
    const had=S.programs[a.id];
    if(!had||!(had.weeks_data||[]).length){CRX.install(a,W.p);const p=S.programs[a.id];p._llHam=DS.today();p.up1214=true;fresh.push(['programs',a.id,p]);}
  });
  if(!Array.isArray(S.groups))S.groups=[];
  const b=[ids.Frank,ids.Matthew];
  if(!S.groups.some(g=>b.every(i=>(g.athIds||[]).includes(i))))S.groups.push({id:'fi-grp-branca',name:'Frank & Matthew',athIds:b,notes:'Train together. Shared session.',created:DS.today()});
  set('firstin_1230','1');keep();G.fresh=fresh;return 1;
};
G.settle=function(){
  if(!G.fresh||!G.fresh.length)return;
  const now=G.fresh.filter(([K,id])=>{if(K==='athletes')return true;const p=S.programs[id];return p&&!(p.sessionLog||[]).length&&!Object.keys(p.actuals||{}).length&&!Object.keys(p.done||{}).length;})
    .map(([K,id])=>[K,id,K==='athletes'?S.athletes.find(a=>a.id===id):S.programs[id]]).filter(x=>x[2]);
  standIn(now);
};
G.run=function(){
  if(typeof S!=='object'||!S||!Array.isArray(S.athletes)||!S.athletes.length||!S.programs||!S.sessions||!window.DS||!DS.match||!window.CRX||!CRX.install)return;
  tick++;if(tick<(synced()?6:2))return;
  const n=G.add();G.settle();
  if(n){try{if(typeof renderAthList==='function')renderAthList();}catch(e){}if(window.DAYS&&DAYS.run)try{DAYS.run();}catch(e){}if(S.page==='today'&&window.TD&&TD.render)try{TD.render();}catch(e){}}
};
let k=0;const t=setInterval(()=>{try{G.run();}catch(e){console.warn('[FIRSTIN]',e);}if(++k>32)clearInterval(t);},2000);
})();
