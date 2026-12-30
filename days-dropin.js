/* days-dropin.js v1.0 (Dec 28 2026): THE DAY AS AUSTIN SENDS IT.
   He sends a screenshot of the booking page in chat, Claude types it in here and pushes. Names only: no health notes in this public file.
   - A day typed here is copied into S.schedule once, so it syncs to the iPad, iPhone, First Light and the morning brief.
   - Sending a new screenshot updates the copy. A day he edits in the app himself always wins and is never overwritten.
   - PINS: which week and day an athlete is on, when chats show sessions the app never logged. Never moves anyone backwards. */
(function(){
'use strict';
if(window.DAYS)return;
const G5=['Mia','Alexa Van Aken','Liv DiBlasi','Adrianna Loschiavo','Alexa Loschiavo'];
const D=window.DAYS={ver:'1.0',
  list:{
    '2026-12-28':[
      {t:'10:00',who:['Leighton Brady'],note:'60 min. Booked as Ryder + Nolan (shared profile).'},
      {t:'11:00',who:['Chase Powers'],note:'60 min.'},
      {t:'12:00',who:G5,note:'60 min small group. Booked as Mia / Alexa.'},
      {t:'1:00',who:['Leah Larit'],note:'60 min. Week 4 retest: tests first.'},
      {t:'2:00',who:['Scarlet'],note:'60 min small group. No program loaded.'},
      {t:'3:00',who:['Luca S.'],note:'60 min. No program loaded.'}
    ],
    '2026-12-29':[
      {t:'8:00',who:['Michael Roe'],note:'30 min. No program loaded.'},
      {t:'8:30',who:['Weylin'],note:'45 min. No program loaded.'},
      {t:'9:15',who:['Ari Kovlakas'],note:'60 min. No program loaded.'},
      {t:'10:15',who:['Dani Ciuci','Grace Pietre','Kailea Silva'],note:'60 min group. Week 1 Day A, jump tests first.'},
      {t:'11:15',who:['Maeve Best'],note:'60 min. Week 1, tests first.'},
      {t:'12:15',who:['Brendan Barrett'],note:'60 min. No program loaded.'},
      {t:'1:15',who:['Jackson'],note:'60 min. No program loaded.'},
      {t:'2:15',who:['Chloe Smith'],note:'60 min.'},
      {t:'3:15',who:['Ella Weiss'],note:'45 min. Week 2 Day B.'}
    ],
    '2026-12-30':[
      {t:'11:45',who:['Leighton Brady'],note:'60 min. Booked as Ryder + Nolan (shared profile).'},
      {t:'1:45',who:['Liv DiBlasi'],note:'60 min. Week 3 Day A.'},
      {t:'2:45',who:['Luca S.'],note:'45 min. Session 1: COD + decel + strength.'},
      {t:'3:30',who:['Leah Larit'],note:'60 min. Week 4 Day B retest: tests first.'},
      {t:'4:30',who:['Frank Branca','Matthew Branca'],note:'60 min. Session 1: speed baseline.'}
    ]
  },
  pins:{
    '2026-12-28':[['Chase Powers',3,'Day A','chase-off-dec26-v1'],['Leah Larit',4,'Day A','leah-fh-nov26-v1']].concat(G5.map(n=>[n,2,'Day C','grp-nov26-'])),
    '2026-12-29':[['Ella Weiss',2,'Day B','ella-dec26-']],
    '2026-12-30':[['Leighton Brady',2,'Day A','leighton-dec26-b1'],['Liv DiBlasi',3,'Day A','grp-nov26-'],['Leah Larit',4,'Day B','leah-fh-nov26-v1']]
  }};
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}}, set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const keep=()=>{try{save();}catch(e){console.warn('[DAYS] save',e);}};
/* copy the day in; returns true when something changed */
D.publish=function(date){
  const slots=D.list[date];if(!slots)return false;
  if(!S.schedule||typeof S.schedule!=='object')S.schedule={};
  const cur=S.schedule[date];
  if(cur&&cur.src!=='claude')return false;                                    // he typed or edited this day himself
  if(cur&&JSON.stringify(cur.slots)===JSON.stringify(slots))return false;
  const idsOf=l=>(l||[]).reduce((o,x)=>o.concat(DS.resolve(x).filter(y=>y.a).map(y=>y.a.id)),[]),now=idsOf(slots),gone=cur?idsOf(cur.slots).filter(i=>!now.includes(i)):[];
  S.schedule[date]={id:date,date,src:'claude',slots:JSON.parse(JSON.stringify(slots))};
  const p=TD.plan(date)||{},all=(p.ids||[]).slice(),ids=all.filter(i=>!gone.includes(i)),had=all.length+(p.gids||[]).length;   // a name corrected in chat comes off the day
  if(had){let n=all.length-ids.length;slots.forEach(s=>DS.resolve(s).forEach(x=>{if(x.a&&!ids.includes(x.a.id)){ids.push(x.a.id);n++;}}));if(n)TD.setPlan(ids,p.gids||[],date);}
  return true;
};
D.pin=function(date){
  let n=0;
  (D.pins[date]||[]).forEach(([name,week,day,ver])=>{
    const key='days_pin_'+date+'_'+name.replace(/\W/g,'');if(get(key)==='1')return;
    const a=DS.match(name),p=a&&S.programs[a.id];if(!p||!String(p.programVersion||'').startsWith(ver))return;
    const w=(p.weeks_data||[]).find(x=>Number(x.week)===week);if(!w||!(w.days||[]).some(d=>d.day===day))return;
    set(key,'1');
    const di=w.days.findIndex(d=>d.day===day),pin=p.weekFrom;
    const ahead=(p.currentWeek||1)>week||(p.sessionLog||[]).some(e=>e&&e.date&&(Number(e.week)>week||Number(e.week)===week&&w.days.findIndex(d=>d.day===e.day)>=di));
    if(ahead||pin&&pin.date>='2026-12-26')return;                             // the app already knows better
    WS.pin(a.id,week,date,day);n++;
  });
  return n;
};
/* someone on the day whose profile lands after the day was built (a new client, a slow sync) joins it once; if he takes them off, they stay off */
D.late=function(date){
  const cur=S.schedule&&S.schedule[date];if(!cur||cur.src!=='claude')return false;
  const key='days_in_'+date;let seen=[];try{seen=JSON.parse(get(key)||'[]');}catch(e){}
  const p=TD.plan(date)||{},ids=(p.ids||[]).slice(),gids=(p.gids||[]).slice();if(!ids.length&&!gids.length)return false;
  let n=0,k=seen.length;
  cur.slots.forEach(s=>{
    const m=DS.resolve(s).filter(x=>x.a).map(x=>x.a.id);
    m.forEach(i=>{if(seen.includes(i))return;seen.push(i);if(!ids.includes(i)){ids.push(i);n++;}});
    if(m.length>1&&m.length===s.who.length){const g=(S.groups||[]).find(g=>m.every(i=>(g.athIds||[]).includes(i)));if(g&&!seen.includes(g.id)){seen.push(g.id);if(!gids.includes(g.id)){gids.push(g.id);n++;}}}
  });
  if(seen.length!==k)set(key,JSON.stringify(seen));
  if(n)TD.setPlan(ids,gids,date);
  return n>0;
};
function run(){
  if(typeof S!=='object'||!S||!Array.isArray(S.athletes)||!S.athletes.length||!S.programs||!window.DS||!DS.autoPlan||!window.TD||!TD.plan||!TD.setPlan||!window.WS||!WS.pin)return false;
  Object.keys(D.list).forEach(k=>{DS.DAYS[k]=D.list[k];});
  const date=DS.today();if(!D.list[date])return true;
  const a=D.publish(date),b=D.pin(date),c=DS.autoPlan(),d=D.late(date);
  if(a||b||d)keep();
  if((a||b||c||d)&&S.page==='today'&&TD.render)try{TD.render();}catch(e){}
  return true;
}
/* run after the roster is there, and again as cloud data and late programs arrive */
let n=0;const t=setInterval(()=>{try{run();}catch(e){console.warn('[DAYS]',e);}if(++n>30)clearInterval(t);},2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)try{run();}catch(e){}});
D.run=run;
})();
