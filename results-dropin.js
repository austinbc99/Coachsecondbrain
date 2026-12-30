/* results-dropin.js v1.0 (Dec 30 2026): RESULTS AUSTIN SENDS IN CHAT.
   Claude adds a row to LIST and pushes; each row is written to that athlete's log once. Same date + same text is never written twice. */
(function(){
'use strict';
if(window.RESULTS)return;
const R=window.RESULTS={ver:'1.0',LIST:[
  ['Leighton Brady','2026-12-30','OHM Constant Force 30 lb, 10 yd: 124 lb (speed not given); 158 lb @ 8.6 mph; 160 @ 9.0; 164 @ 8.8.'],
  ['Liv DiBlasi','2026-12-30','OHM Constant Force 60 lb (Week 3 Day A): 170 lb @ 5.2 mph; 190 @ 6.0; 190 @ 5.8; 204 @ 5.6; 175 @ 5.5.']
]};
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}}, set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const synced=()=>typeof syncOn==='function'&&syncOn();
let tick=0;
R.run=function(){
  if(typeof S!=='object'||!S||!Array.isArray(S.athletes)||!S.athletes.length||!S.sessions||!window.DS||!DS.match)return;
  tick++;if(tick<(synced()?6:3))return;                                       // the cloud's copy gets to arrive first
  let done=[],n=0;try{done=JSON.parse(get('results_v1')||'[]');}catch(e){}
  R.LIST.forEach(([name,date,notes])=>{
    const key=name+'|'+date+'|'+notes;if(done.includes(key))return;
    const a=DS.match(name);if(!a)return;
    const L=S.sessions[a.id]||(S.sessions[a.id]=[]);
    if(!L.some(s=>s&&s.date===date&&s.notes===notes)){L.push({date,notes,updates:{}});L.sort((x,y)=>String(x.date).localeCompare(String(y.date)));}
    done.push(key);n++;
  });
  if(n){set('results_v1',JSON.stringify(done));try{save();}catch(e){console.warn('[RESULTS] save',e);}}
};
let k=0;const t=setInterval(()=>{try{R.run();}catch(e){console.warn('[RESULTS]',e);}if(++k>32)clearInterval(t);},2000);
})();
