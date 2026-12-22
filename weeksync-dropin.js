/* ═══════════════════════════════════════════════════════════════════════
   WEEK SYNC v1.1 — Dec 21 2026
   p.currentWeek only ever moved when the old "Done with Week X — Advance"
   button was pressed. Paper sheets / Today log to p.sessionLog, so the
   week shown in the program header, the sheets, Roster and the graphs
   stayed on Week 1. This keeps currentWeek in step with what was logged.

   Latest logged week = L (sessionLog, or actuals/done keyed 'wkN').
   Move on to L+1 when:
     · every day of week L is logged, or
     · flex or weekday-named (Mon/Thu…) program, and the last log in
       week L was in an earlier calendar week (Mon start) than today.
   "Day 1 / Day 2" set-order programs only move on when every day is done.
   Never moves a program backwards; the manual Advance button still works.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.WS)return;
const WS=window.WS={ver:'1.1'};
const hasS=()=>typeof S==='object'&&S&&S.programs&&typeof S.programs==='object';
const persist=()=>{try{if(typeof save==='function')save();}catch(e){console.warn('[WS] save',e);}};
const todayISO=()=>{try{if(window.TD&&TD.localDate)return TD.localDate();}catch(e){}const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
WS.weekKey=function(iso){
  const [y,m,d]=String(iso).slice(0,10).split('-').map(Number);const t=new Date(y,m-1,d);
  t.setDate(t.getDate()-((t.getDay()+6)%7));
  return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
};
const DAYS=['sun','mon','tue','wed','thu','fri','sat'];
const isWeekdayProg=p=>{const d=(p.weeks_data[0]&&p.weeks_data[0].days)||[];return d.length>0&&d.every(x=>DAYS.includes(String(x&&x.day||'').toLowerCase().slice(0,3)));};
const hasKeys=o=>!!(o&&typeof o==='object'&&Object.keys(o).length);

/* week pin: coach says "she's on Week N as of date". Logs for Week N and
   later dated before that day no longer count, so Today serves Week N. */
WS.pinOf=(p,today)=>{const q=p&&p.weekFrom;return q&&q.week&&q.date&&String(today||todayISO())>=q.date?{week:Number(q.week),date:q.date,day:q.day||null}:null;};
WS.liveLog=function(p,today){
  const pin=WS.pinOf(p,today);
  const out=(Array.isArray(p.sessionLog)?p.sessionLog:[]).filter(e=>e&&e.date&&!(pin&&e.date<pin.date&&Number(e.week)>=pin.week));
  // pinned to a day: after that date, the days before it in that week count as passed
  if(pin&&pin.day&&String(today||todayISO())>pin.date){
    const w=p.weeks_data.find(x=>Number(x.week)===pin.week),ds=(w&&w.days)||[],k=ds.findIndex(d=>d.day===pin.day);
    ds.slice(0,Math.max(0,k)).forEach(d=>{if(!out.some(e=>Number(e.week)===pin.week&&e.day===d.day))out.push({date:pin.date,week:w.week,day:d.day,passed:true});});
  }
  return out;
};
WS.pin=function(id,week,date,day){const p=S.programs[id];if(!p)return false;date=date||todayISO();
  const old=p.weekFrom,prev=old&&old.date===date&&old.prev?old.prev:{weekFrom:old||null,currentWeek:p.currentWeek||1};
  p.weekFrom={week:Number(week),date};if(day){p.weekFrom.day=day;p.weekFrom.prev=prev;}p.currentWeek=Number(week);persist();return true;};

/* the week this program should be on today (1-based), or 0 if nothing logged */
WS.target=function(p,today){
  if(!p||!Array.isArray(p.weeks_data)||!p.weeks_data.length)return 0;
  today=today||todayISO();
  const n=p.weeks_data.length;
  const pin=WS.pinOf(p,today);
  const log=WS.liveLog(p,today).filter(e=>e.date<=today);
  const nums=p.weeks_data.map(w=>Number(w.week));
  let L=0;
  log.forEach(e=>{const i=nums.indexOf(Number(e.week));if(i>=0)L=Math.max(L,i+1);});
  nums.forEach((wk,i)=>{if(pin&&Number(wk)>=pin.week)return;if([p.actuals,p.done].some(o=>o&&hasKeys(o['wk'+wk])))L=Math.max(L,i+1);});
  if(pin&&L<pin.week)return Math.min(n,pin.week);
  if(!L)return 0;
  const w=p.weeks_data[L-1], days=w.days||[];
  const wl=log.filter(e=>Number(e.week)===Number(w.week));
  const allDone=days.length>0&&days.every(d=>wl.some(e=>e.day===d.day));
  let next=allDone;
  if(!next&&wl.length&&(p.flex||isWeekdayProg(p))){
    const last=wl.map(e=>e.date).sort().pop();
    if(WS.weekKey(last)<WS.weekKey(today))next=true;
  }
  return Math.min(n,next?L+1:L);
};

WS.sync=function(id,today){
  const p=S.programs[id];if(!p)return false;
  const t=WS.target(p,today), cur=p.currentWeek||1;
  if(t>cur){p.currentWeek=t;return true;}
  return false;
};
WS.syncAll=function(today){
  if(!hasS())return 0;
  let n=0;Object.keys(S.programs).forEach(id=>{try{if(WS.sync(id,today))n++;}catch(e){console.warn('[WS]',id,e);}});
  if(n)persist();
  return n;
};

/* ── hooks: after a sheet is finished, before the program view / Today draw ── */
WS.wrap=function(){
  let ok=true;
  if(window.TD&&typeof TD.finish==='function'){
    if(!TD.finish._ws){const inner=TD.finish;const w=function(){const r=inner.apply(this,arguments);try{if(WS.syncAll()&&TD.render&&S.page==='today')TD.render();}catch(e){}return r;};w._ws=true;TD.finish=w;}
  }else ok=false;
  if(window.TD&&typeof TD.render==='function'){
    if(!TD.render._ws){const inner=TD.render;const w=function(){try{WS.syncAll();}catch(e){}return inner.apply(this,arguments);};w._ws=true;TD.render=w;}
  }else ok=false;
  if(window.TD&&typeof TD.next==='function'){
    if(!TD.next._ws){const inner=TD.next;const w=function(athId,date){
      const p=S.programs&&S.programs[athId];const d=date||todayISO();
      if(!p||!WS.pinOf(p,d)||(window.HX&&HX.ctx))return inner.apply(this,arguments);
      const pin=WS.pinOf(p,d);
      if(pin.day&&d===pin.date){       // picked for today by hand
        const wi=p.weeks_data.findIndex(x=>Number(x.week)===pin.week),di=wi<0?-1:(p.weeks_data[wi].days||[]).findIndex(x=>x.day===pin.day);
        if(di>=0){const w=p.weeks_data[wi],dd=w.days[di];return {athId,p,wi,di,w,d:dd,done:(p.sessionLog||[]).some(e=>e&&e.date===d&&Number(e.week)===pin.week&&e.day===pin.day)};}
      }
      const real=p.sessionLog;p.sessionLog=WS.liveLog(p,d);
      try{return inner.apply(this,arguments);}finally{p.sessionLog=real;}
    };Object.keys(inner).forEach(k=>{w[k]=inner[k];});w._ws=true;TD.next=w;}
  }else ok=false;
  if(typeof window.showProgDetail==='function'){
    if(!window.showProgDetail._ws){const inner=window.showProgDetail;const w=function(athId){try{if(WS.sync(athId))persist();}catch(e){}return inner.apply(this,arguments);};
      w._ws=true;Object.keys(inner).forEach(k=>{if(k!=='_ws')w[k]=inner[k];});window.showProgDetail=w;try{showProgDetail=w;}catch(e){}}
  }else ok=false;
  return ok;
};

/* Dec 21: Austin — Taryn is on Block 1 Week 2 today (Mon = Week 2 Day A) */
WS.taryn=function(){
  const key='ws_taryn_wk2_1221';
  try{if(localStorage.getItem(key)==='1')return 0;}catch(e){}
  if(!hasS()||!Array.isArray(S.athletes))return -1;
  const a=(window.DS&&DS.match&&DS.match('Taryn Czick'))||S.athletes.find(x=>/taryn/i.test((x.first||x.name||''))&&/czick/i.test((x.last||x.name||'')));
  if(!a)return -1;
  const p=S.programs[a.id];if(!p||!Array.isArray(p.weeks_data)||p.weeks_data.length<2)return -1;
  if(!p.weekFrom&&todayISO()<'2026-12-28')WS.pin(a.id,2,'2026-12-21');   // once, across devices
  try{localStorage.setItem(key,'1');}catch(e){}
  return 1;
};

/* Dec 22: Austin — Ella Weiss is on Week 2 today (Week 2 Day A) */
WS.ella=function(){
  const key='ws_ella_wk2_1222';
  try{if(localStorage.getItem(key)==='1')return 0;}catch(e){}
  if(!hasS()||!Array.isArray(S.athletes))return -1;
  const a=S.athletes.find(x=>x.id==='ds-ella-weiss');if(!a)return -1;
  const p=S.programs[a.id];if(!p||!Array.isArray(p.weeks_data)||p.weeks_data.length<2)return -1;
  if(p.programVersion==='ella-dec26-b1'&&!p.weekFrom&&(p.currentWeek||1)<2)WS.pin(a.id,2,'2026-12-22');   // once, across devices
  try{localStorage.setItem(key,'1');}catch(e){}
  return 1;
};

WS.install=function(){
  if(!hasS()||!window.TD)return false;
  WS.wrap();
  let n=0;
  const work=()=>{WS.wrap();let r=-1;try{r=WS.taryn();}catch(e){console.warn('[WS] taryn',e);}let r2=-1;try{r2=WS.ella();}catch(e){console.warn('[WS] ella',e);}const c=WS.syncAll()+(r>0?1:0)+(r2>0?1:0);if(c){try{if(TD.render&&(!S.page||S.page==='today'||S.page==='dash'))TD.render();}catch(e){}}
    if(++n<6||((r<0||r2<0)&&n<20))setTimeout(work,5000);};   // repeat after cloud pull + seeds land
  setTimeout(work,9500);
  console.log('[WS] week sync v'+WS.ver);
  return true;
};
(function boot(n){let ok=false;try{ok=WS.install();}catch(e){console.warn('[WS] install',e);} if(!ok&&n<40)setTimeout(()=>boot(n+1),500);})(0);
})();
