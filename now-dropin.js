/* now-dropin.js v1.0 (Dec 28 2026).
   1. CHASE EVERYWHERE. Chase was only in the cloud copy, so a device with sync off had an empty slot for her. This adds her under the
      same id as the cloud, lets the normal loaders put her program and tests in, and fills the blanks in her record. A cloud copy always wins.
   2. LIV CASEY + MIA FERRANTI, Dec 28: the joint session is each one's Week 3 Day A, line for line, and both are on today's list. */
(function(){
'use strict';
if(window.NOWD)return;
const N=window.NOWD={ver:'1.0'}, CH='mpukxxgf558x6', DAY='2026-12-28';
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}}, set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const keep=()=>{try{save();}catch(e){console.warn('[NOWD] save',e);}};
const synced=()=>typeof syncOn==='function'&&syncOn();
let tick=0;
N.chase=function(){
  let a=DS.match('Chase Powers'),n=0;
  if(!a){
    if(DS.deleted&&DS.deleted(CH)||synced()&&tick<12)return 0;               // give the cloud time to bring her
    ['ds_chase_1218','ds_chase_wk2_1221','ds_chase_ohm_1221','ds_chaseprog_v2','ds_chasevald_1130'].forEach(k=>{try{localStorage.removeItem(k);}catch(e){}});
    a={id:CH,created:DS.today(),first:'Chase',last:'Powers',age:'16',sex:'F',trainer:'Austin',status:'Off-Season',position:'',sport:'',notes:'',vald:{}};
    S.athletes.push(a);set('now_chase_seed','1');DS.autoPlan();n++;
  }
  if(get('ds_chase_ohm_1221')!=='1'&&a.id===CH&&get('now_chase_seed')==='1'){DS.autoPlan();}
  {
    const put=(o,k,v)=>{if(o[k]==null||o[k]===''){o[k]=v;n++;}};
    if(!a.vald)a.vald={};
    put(a,'sport','Lacrosse / Soccer');put(a,'position','Attack / Mid');put(a,'sex','F');
    put(a.vald,'top_speed_mph',19.7);put(a.vald,'bj',87);put(a.vald,'trap',225);
    put(a,'profileNotes','Benchmarks: top speed 19.7 mph, broad jump 7\'3", OHM pull 303 lb, trap bar 225 lb (Aug 2026).');
    if(DS.today()===DAY&&tick>6&&get('now_chase_wk')!=='1'){const p=S.programs[a.id];if(p&&p.programVersion==='chase-off-dec26-v1'&&!p.weekFrom&&Number(p.currentWeek||1)<3&&synced()){WS.pin(a.id,3,DAY,'Day A');n++;}if(synced())set('now_chase_wk','1');}
    if(get('now_chase_full')!=='1'){const L=S.sessions[a.id]||(S.sessions[a.id]=[]), log=(date,re,notes,updates)=>{if(!L.some(s=>s&&s.date===date&&re.test(s.notes||''))){L.push(updates?{date,notes,updates}:{date,notes});n++;}};
    log('2026-03-04',/trap bar/i,'Trap bar deadlift 210 lb @ RPE 8.',{trap:210});
    log('2026-08-03',/^VALD/,'VALD 3 Aug 2026: CMJ 10.8 in (61st pct, down 11%); SL jump asym 31% R; SL hop RSI 98th pct both legs, asym 1.3%; hop test 4355 N (92nd); 5-10-5 4.701 s; 10 yd 2.033 s.',{cmj:27.4,hop_force:4355,cod:4.701,spd:2.033});
    log('2026-10-27',/trap bar/i,'First session back. Trap bar deadlift 190 lb x 5 @ RPE 8.');
    L.sort((x,y)=>String(x.date).localeCompare(String(y.date)));
    set('now_chase_full','1');}
  }
  return n;
};
/* a copy built on this device is a stand-in: mark it older than anything real, so the cloud's version wins when sync comes on */
N.settle=function(){
  if(get('now_chase_seed')!=='1'||get('ds_chase_ohm_1221')!=='1')return;
  const SY=window.RX&&RX.sync;if(!SY||!S.meta||!SY.shadow)return;
  const ts=S.meta.ts||(S.meta.ts={});
  ['athletes','programs','sessions'].forEach(K=>{const r=K==='athletes'?S.athletes.find(a=>a.id===CH):(S[K]||{})[CH];if(!r)return;(ts[K]||(ts[K]={}))[CH]=1;(SY.shadow[K]||(SY.shadow[K]={}))[CH]=SY.hash(r);});
  set('now_chase_seed','done');
};
const X=(pair,name,block,sets,reps,weight,rest)=>({pair,name,block,sets:String(sets),reps:String(reps),weight,tempo:'',rpe:'',rest,cue:'',why:'',tier:'',src:'coach'});
const POST='Post Work: 90/90 Switch 6/side · Couch Stretch 30 s/side · Soleus Wall Stretch 30 s/side';
N.joint=liv=>[
  X('A1','Warm-Up (Rule 1)','Movement Prep',1,'8 min','BW','—'),
  X('A2','Pogo → SL Pogo','Movement Prep',1,'10 / 8 each','BW','30 s'),
  X('B1','Falling Start 10 yd, Race','Speed / COD',4,1,'Max','60 s'),
  X('B2','45° Plant and Cut → 10 yd Drive','Speed / COD',liv?'4 L / 3 R':'3/side',1,'Max','60 s'),
  X('B3','OHM Constant Force Sprint 10 yd','Speed / COD',3,1,liv?'Working load (Dec 21 ramp)':'40 lb','90 s'),
  liv?X('C1','Seated Box Jump','Plyo / Reactive',3,3,'Max intent','60 s'):X('C1','Mini-Hurdle Hops','Plyo / Reactive',3,5,'12 in','60 s'),
  liv?X('C2','Pause SL Box Jump','Plyo / Reactive','3 L / 2 R',3,'Max intent','45 s'):X('C2','Depth Jump','Plyo / Reactive',3,3,'12 in','60 s'),
  liv?X('D1','Trap Bar Deadlift','Primary Strength',4,5,'RPE 8','2 min'):X('D1','Trap Bar Jump','Primary Strength',4,3,'65 lb','90 s'),
  liv?X('D2','RFESS, 3 s Pause','Primary Strength','3 L / 2 R',6,'DB · RPE 8','60 s'):X('D2','Front Squat','Primary Strength',4,4,'RPE 8','2 min'),
  X('E1','Nordic Hamstring Curl, Band-Assisted','Accessory',2,liv?4:5,'Band','45 s'),
  X('E2','Copenhagen Plank, Short Lever','Accessory',1,liv?'30 s/side':'25 s/side','BW','30 s'),
  X('F1','Sled Push 15 yd, Partner Relay','Conditioning',6,1,'Heavy, log times','Partner’s turn'),
  X('G1',POST,'Post Work',1,'4 min','BW','—')];
N.pair=[['Liv Casey','livc-dec26-b1',true],['Mia Ferranti','miaf-dec26-b1',false]];
N.load=function(){
  let n=0;
  N.pair.forEach(([name,ver,liv])=>{
    const key='now_joint_'+(liv?'livc':'miaf');if(get(key)==='1')return;
    const a=DS.match(name),p=a&&S.programs[a.id];if(!p||p.programVersion!==ver)return;
    const w=(p.weeks_data||[]).find(x=>Number(x.week)===3),d=w&&(w.days||[]).find(x=>x.day==='Day A');if(!d)return;
    set(key,'1');
    if(d.joint!==DAY&&!(p.sessionLog||[]).some(e=>e&&Number(e.week)===3&&e.day==='Day A')){d.sessions=[{type:'Joint Session: Speed + Strength + Sled Relay',warmup:'',exercises:N.joint(liv)}];d.joint=DAY;}
    if(DS.today()===DAY)WS.pin(a.id,3,DAY,'Day A');
    n++;
  });
  return n;
};
/* everyone booked today plus these two, once. Only ever adds, and taking someone off by hand sticks */
N.today=function(){
  if(DS.today()!==DAY||tick<9||get('now_today')==='1')return 0;                // late programs and the cloud need a moment
  const p=TD.plan(DAY)||{},ids=(p.ids||[]).slice(),gids=(p.gids||[]).slice(),was=ids.length+gids.length;
  const pair=['Liv Casey','Mia Ferranti'].map(n=>DS.match(n)).filter(Boolean).map(a=>a.id);if(pair.length<2)return 0;
  const sch=S.schedule&&S.schedule[DAY],slots=sch&&sch.slots||DS.DAYS&&DS.DAYS[DAY]||[],booked=[];
  slots.forEach(x=>{const l=DS.resolve(x).filter(y=>y.a).map(y=>y.a.id);l.forEach(i=>booked.push(i));
    const g=l.length>1&&(S.groups||[]).find(g=>g&&(g.athIds||[]).length===l.length&&l.every(i=>g.athIds.includes(i)));if(g&&!gids.includes(g.id))gids.push(g.id);});
  const out=[...new Set(pair.concat(ids,booked))];set('now_today','1');
  if(out.length+gids.length===was)return 0;
  TD.setPlan(out,gids,DAY);return 1;
};
N.run=function(){
  if(typeof S!=='object'||!S||!Array.isArray(S.athletes)||!S.athletes.length||!S.programs||!S.sessions||!window.DS||!DS.autoPlan||!DS.match||!window.TD||!TD.setPlan||!window.WS||!WS.pin||!window.CRX||!CRX.install)return;
  tick++;let n=0;
  ['chase','load','today'].forEach(f=>{try{n+=N[f]()||0;}catch(e){console.warn('[NOWD]',f,e);}});
  if(n){if(window.DAYS&&DAYS.pin)try{DAYS.pin(DAY);}catch(e){}keep();if(S.page==='today'&&TD.render)try{TD.render();}catch(e){}}
  if(tick>6)try{N.settle();}catch(e){}
};
let k=0;const t=setInterval(()=>{try{N.run();}catch(e){console.warn('[NOWD]',e);}if(++k>32)clearInterval(t);},2000);
})();
