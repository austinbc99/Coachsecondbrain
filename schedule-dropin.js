/* ═══════════════════════════════════════════════════════════════════════
   COACH OS — DAY SCHEDULE  v1.0
   Coach Austin C., ATC · Head Coach, FitClub CT

   LOAD ORDER: after today-dropin.js.

   WHAT IT DOES
   1. DS.DAYS holds a dated schedule: time slots, who is booked, and a
      short prep note per slot.
   2. On that date the Today page shows a SCHEDULE strip above the cards.
      Names that match the roster show in full; names not on the roster
      are marked "not on roster".
   3. Once per device per date, if nobody is picked for that day yet, the
      matched athletes (and any group that holds a booked pair) are put
      into S.dayPlan, so their cards appear. Edit who's in still works.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.DS)return;
const DS=window.DS={ver:'1.0'};

DS.DAYS={
  '2026-11-30':[
    {t:'12:30',who:['Chase Powers'],note:'CMJ + single-leg jump check first. Last retest Aug 3 (31% R-dominant SL asym). Back since Oct 27, no retest since.'},
    {t:'2:45',who:['Ludlowe'],team:true,note:'Monday = squat day. About session 17 of 20. Lock 10y / top speed / 5-10-5 / T-drill retests for the last 2-3 sessions before break.'},
    {t:'3:45',who:['Scarlet','Avery J'],note:''},
    {t:'5:00',who:['Lucy','Jeremy M'],note:''},
    {t:'5:45',who:['Mia','Alexa'],note:'One OHM Constant Force rep at 40 lb vs Nov 18. Mia: stays low in acceleration.'},
    {t:'5:45',who:['Denise'],note:''},
    {t:'6:45',who:['Taryn Czick'],note:'Last front squat 100 x5 @ 4-3-0. If OVR is ready: 3-4 rising singles, log bar speed each = front squat baseline.'}
  ]
};

const h=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const hasS=()=>typeof S!=='undefined'&&S;
const athletes=()=>(hasS()&&Array.isArray(S.athletes))?S.athletes:[];
const groups=()=>(hasS()&&Array.isArray(S.groups))?S.groups:[];
const low=s=>String(s||'').trim().toLowerCase();

/* "Chase Powers" -> first+last; "Avery J" -> first + last initial; "Mia" -> first only.
   Returns the athlete only when exactly one matches. */
DS.match=function(name){
  const parts=low(name).split(/\s+/).filter(Boolean);
  if(!parts.length)return null;
  const [f,l]=[parts[0],parts.slice(1).join(' ')];
  const hits=athletes().filter(a=>low(a.first)===f&&(!l||low(a.last).startsWith(l.replace(/\.$/,''))));
  return hits.length===1?hits[0]:null;
};
DS.today=function(){return window.TD&&TD.localDate?TD.localDate():new Date().toISOString().slice(0,10);};
DS.slots=function(date){return DS.DAYS[date||DS.today()]||null;};

DS.resolve=function(slot){
  return slot.who.map(n=>{
    if(slot.team){const g=groups().find(x=>low(x.name).includes(low(n)));return {name:n,g,team:true};}
    const a=DS.match(n);return {name:a?((a.first||'')+' '+(a.last||'')).trim():n,a};
  });
};

/* fill S.dayPlan once per device per date, only if the day is still empty */
DS.autoPlan=function(){
  const date=DS.today(), slots=DS.slots(date);
  if(!slots||!window.TD||!TD.plan||!TD.setPlan)return false;
  const key='ds_plan_'+date;
  try{if(localStorage.getItem(key)==='1')return false;}catch(e){}
  const cur=TD.plan(date);
  if((cur.ids&&cur.ids.length)||(cur.gids&&cur.gids.length)){try{localStorage.setItem(key,'1');}catch(e){}return false;}
  const ids=[],gids=[];
  slots.forEach(s=>{
    const r=DS.resolve(s);
    r.forEach(x=>{if(x.a)ids.push(x.a.id);if(x.g){gids.push(x.g.id);(x.g.athIds||[]).forEach(id=>ids.push(id));}});
    const m=r.filter(x=>x.a).map(x=>x.a.id);
    if(m.length>1){const g=groups().find(g=>m.every(id=>(g.athIds||[]).includes(id)));if(g)gids.push(g.id);}
  });
  if(!ids.length)return false;   // roster not loaded yet: try again later
  TD.setPlan(ids,gids,date);
  try{localStorage.setItem(key,'1');}catch(e){}
  return true;
};

DS.CSS=`
.ds-wrap{margin:4px 0 18px;border:1px solid var(--border,rgba(255,255,255,.12));border-radius:14px;overflow:hidden}
.ds-hd{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;font:600 11px var(--mono,monospace);letter-spacing:1.5px;color:var(--text2,#9aa3b2);cursor:pointer}
.ds-row{display:grid;grid-template-columns:58px 1fr;gap:10px;padding:10px 14px;border-top:1px solid var(--border,rgba(255,255,255,.08))}
.ds-t{font:600 13px var(--mono,monospace);color:var(--text,#e8ecf2)}
.ds-who{font-weight:600;color:var(--text,#e8ecf2);font-size:15px}
.ds-off{color:var(--text2,#9aa3b2);font-weight:500;font-size:12px;margin-left:4px}
.ds-note{color:var(--text2,#9aa3b2);font-size:13px;line-height:1.4;margin-top:3px}
`;
DS.open=true;
try{DS.open=localStorage.getItem('ds_open')!=='0';}catch(e){}
DS.toggle=function(){DS.open=!DS.open;try{localStorage.setItem('ds_open',DS.open?'1':'0');}catch(e){}DS.paint();};

DS.html=function(){
  const slots=DS.slots(); if(!slots)return '';
  let out='<section class="ds-wrap" id="ds-sched" aria-label="Schedule"><div class="ds-hd" onclick="DS.toggle()"><span>SCHEDULE · '+slots.length+' SLOTS</span><span>'+(DS.open?'HIDE':'SHOW')+'</span></div>';
  if(DS.open)out+=slots.map(s=>{
    const who=DS.resolve(s).map(x=>h(x.name)+((x.team&&!x.g)?'<span class="ds-off">team</span>':(!x.team&&!x.a)?'<span class="ds-off">not on roster</span>':'')).join(' / ');
    return '<div class="ds-row"><div class="ds-t">'+h(s.t)+'</div><div><div class="ds-who">'+who+'</div>'+(s.note?'<div class="ds-note">'+h(s.note)+'</div>':'')+'</div></div>';
  }).join('');
  return out+'</section>';
};
DS.paint=function(){
  const pg=document.getElementById('pg-today'); if(!pg)return;
  const old=document.getElementById('ds-sched'); if(old)old.remove();
  const html=DS.html(); if(!html)return;
  const head=pg.querySelector('.td-head');
  if(head)head.insertAdjacentHTML('afterend',html);
};

DS.install=function(){
  if(!window.TD||!TD.render||!document.getElementById('pages'))return false;
  if(!document.getElementById('ds-css')){const st=document.createElement('style');st.id='ds-css';st.textContent=DS.CSS;document.head.appendChild(st);}
  const _r=TD.render;
  TD.render=function(){const r=_r.apply(this,arguments);try{DS.paint();}catch(e){console.warn('[DS]',e);}return r;};
  if(typeof pageInits==='object'&&pageInits)pageInits.today=TD.render;
  // roster may arrive from cloud sync after boot: retry the plan fill for a minute
  let n=0;const tryPlan=()=>{let did=false;try{did=DS.autoPlan();}catch(e){console.warn('[DS]',e);}
    if(did){if(!S.page||S.page==='today'||S.page==='dash')TD.render();}else if(++n<20)setTimeout(tryPlan,3000);};
  tryPlan();
  if(document.getElementById('pg-today'))DS.paint();
  console.log('%c[DS] Day schedule v'+DS.ver,'color:#e13b31');
  return true;
};
const boot=()=>{if(!DS.install())setTimeout(boot,400);};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,900));else setTimeout(boot,900);
})();
