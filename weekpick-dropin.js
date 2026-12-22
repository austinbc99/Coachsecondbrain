/* weekpick-dropin.js v1 — change the week from Adjust (Dec 22 2026)
   LOAD ORDER: after weeksync-dropin.js.
   Today card → Adjust: each athlete's last numbers, then tap a week and day.
   The session is previewed (with last session's dose beside it) before it is
   used. Saving sets the week pin (p.weekFrom {week,day,date}) in weeksync, so
   nothing logged is deleted and the program carries on from the picked day.
   A group moves together on one shared week and day. */
(function(){
'use strict';
if(window.WP)return;
const WP=window.WP={ver:'1.0',sel:{}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const q=s=>esc(JSON.stringify(s));
const ath=id=>(S.athletes||[]).find(a=>a.id===id);
const prog=id=>{const p=S.programs&&S.programs[id];return p&&Array.isArray(p.weeks_data)&&p.weeks_data.some(w=>(w.days||[]).length)?p:null;};
const pretty=d=>{const [y,m,dd]=String(d).slice(0,10).split('-').map(Number);return new Date(y,m-1,dd).toLocaleDateString('en-US',{month:'short',day:'numeric'});};
const say=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};
const dose=e=>[[e.sets,e.reps].filter(x=>x!=null&&x!=='').join(' × '),e.weight].filter(Boolean).join(' · ');

/* ---------- last numbers ---------- */
WP.sheetLines=function(id,rec){       // typed boxes on a sheet that was never finished
  const refs=rec.refs||[],i=refs.findIndex(r=>r&&r.athId===id),t=rec.text||{};if(i<0)return [];
  const names={};
  const r=refs[0],p=prog(r.athId);
  if(p){const w=p.weeks_data.find(x=>String(x.week)===String(r.week)),d=w&&(w.days||[]).find(x=>x.day===r.day);
    if(d)TD.letter(TD.exercises({d})).forEach(x=>{names[x.code]=x.ex.name;});}
  return Object.keys(t).map(k=>k.split('|')).filter(a=>a[0]==='r'&&Number(a[2])===i)
    .sort((a,b)=>a[1].localeCompare(b[1],undefined,{numeric:true}))
    .map(a=>a[1]+(names[a[1]]?' '+names[a[1]]:'')+': '+t[a.join('|')]);
};
WP.numbers=function(id){
  const today=TD.localDate(),out=[],seen={};
  ((S.sessions||{})[id]||[]).forEach(s=>{
    const n=String(s&&s.notes||'');if(!s||!s.date||s.date>today||s.adjust||!n)return;
    if(/^(Paper sheet W|Adjusted from|Resisted sprint block set|Baseline from|VALD import|Moved to )/i.test(n))return;
    let lines;
    if(/^Typed on sheet/.test(n)){
      if(s.sheet)seen[s.sheet]=1;
      lines=n.replace(/^Typed on sheet \(.*?\):\s*(?=[A-Z]\d|Session RPE|Minutes|Notes)/,'').split(/;\s+(?=[A-Z]\d+ |Session RPE|Minutes|Notes:)/).filter(l=>/\d/.test(l.replace(/^[^:]*:/,'')));
    }else lines=/\d/.test(n)?[n]:[];
    if(lines.length)out.push({date:s.date,rank:s.typed?0:/OHM|OVR|\blb\b|mph/i.test(n)&&!/^VALD/.test(n)?1:2,lines});
  });
  Object.values(S.ink||{}).forEach(r=>{
    if(!r||r.done||seen[r.id]||!r.date||r.date>today)return;
    const lines=WP.sheetLines(id,r).filter(l=>/\d/.test(l.replace(/^[^:]*:/,'')));
    if(lines.length)out.push({date:r.date,rank:0,lines,open:true});
  });
  return out.sort((a,b)=>a.date===b.date?a.rank-b.rank:(a.date<b.date?1:-1)).slice(0,3);
};
WP.lastDay=function(id){              // last session logged before today
  const p=prog(id);if(!p)return null;const today=TD.localDate();
  const l=(p.sessionLog||[]).filter(e=>e&&e.date&&e.date<today).sort((a,b)=>a.date<b.date?-1:1).pop();if(!l)return null;
  const w=p.weeks_data.find(x=>String(x.week)===String(l.week)),d=w&&(w.days||[]).find(x=>x.day===l.day);
  return d?{date:l.date,w,d}:null;
};

/* ---------- panel ---------- */
WP.lead=u=>{const id=u.ids.find(x=>TD.next(x))||u.ids.find(prog);if(!id)return null;const n=TD.next(id);
  if(n)return n;const p=prog(id),wi=Math.max(0,Math.min(p.weeks_data.length-1,(p.currentWeek||1)-1));return {athId:id,p,wi,di:0,w:p.weeks_data[wi],d:p.weeks_data[wi].days[0],none:true};};
WP.html=function(u){
  const n=WP.lead(u);if(!n)return '';
  const W=n.p.weeks_data,k=u.key;
  let s=WP.sel[k];if(!s||s.id!==n.athId||!W[s.wi]||!(W[s.wi].days||[])[s.di])s=WP.sel[k]={id:n.athId,wi:n.wi,di:n.di};
  const w=W[s.wi],d=w.days[s.di],same=!n.none&&s.wi===n.wi&&s.di===n.di;
  const nums=u.ids.map(id=>{const a=ath(id);if(!a)return '';const L=WP.numbers(id),ld=WP.lastDay(id);
    return '<div class="wp-ath"><b>'+esc((a.first+' '+(a.last||'')).trim())+'</b><span>'+(ld?'Last logged: Week '+esc(ld.w.week)+' '+esc(ld.d.day)+', '+pretty(ld.date):'No session logged yet')+'</span>'
      +(L.length?L.map(e=>'<div class="wp-e"><i>'+pretty(e.date)+(e.open?' · sheet not finished':'')+'</i>'+e.lines.map(x=>'<div>'+esc(x.length>300?x.slice(0,297)+'…':x)+'</div>').join('')+'</div>').join(''):'<div class="wp-e">No numbers saved.</div>')+'</div>';}).join('');
  const ld=WP.lastDay(n.athId),was={};
  if(ld)TD.exercises({d:ld.d}).forEach(x=>{was[x.ex.name]=dose(x.ex);});
  const rows=TD.letter(TD.exercises({d})).filter(x=>x.block!=='Movement Prep'&&!/^Post Work/i.test(x.ex.name||'')).map(x=>{const now=dose(x.ex),b=was[x.ex.name];
    return '<div class="wp-r"><i>'+x.code+'</i><div>'+esc(x.ex.name)+(b&&b!==now?'<small>last time '+esc(b)+'</small>':'')+'</div><span>'+esc(now)+'</span></div>';}).join('');
  const undo=u.ids.some(id=>{const p=prog(id);return p&&p.weekFrom&&p.weekFrom.prev&&p.weekFrom.date===TD.localDate();});
  return '<div class="td-panel wp" data-wp="'+esc(k)+'"><h4>Last numbers</h4>'+nums
    +'<h4>Week</h4><div class="wp-seg">'+W.map((x,i)=>'<button type="button" class="'+(i===s.wi?'on':'')+'" aria-pressed="'+(i===s.wi)+'" aria-label="Week '+esc(x.week)+'" onclick="WP.pick('+q(k)+','+i+',null)">'+esc(x.week)+'</button>').join('')+'</div>'
    +(w.days.length>1?'<div class="wp-seg day">'+w.days.map((x,i)=>'<button type="button" class="'+(i===s.di?'on':'')+'" aria-pressed="'+(i===s.di)+'" onclick="WP.pick('+q(k)+',null,'+i+')">'+esc(x.day)+'</button>').join('')+'</div>':'')
    +'<div class="wp-sum"><b>'+esc(['Week '+w.week,w.phase].filter(Boolean).join(' · '))+'</b><span>'+esc(TD.sessionTitle({d}))+'</span></div>'
    +'<div class="wp-list">'+rows+'</div>'
    +'<div class="td-acts">'+(undo?'<button class="td-btn" onclick="WP.undo('+q(k)+')">Undo week change</button>':'')
    +'<button class="td-btn go" '+(same?'disabled ':'')+'onclick="WP.apply('+q(k)+')">'+(same?'On today':'Use Week '+esc(w.week)+(w.days.length>1?' '+esc(d.day):''))+'</button></div></div>';
};
WP.redraw=function(k){                // redraw only this panel, so the page does not jump
  const el=document.querySelector('#pg-today [data-wp="'+CSS.escape(k)+'"]'),u=TD.unitByKey(k);
  if(el&&u)el.outerHTML=WP.html(u);else TD.render();
};
WP.pick=function(k,wi,di){
  const s=WP.sel[k];if(!s)return;const p=prog(s.id);if(!p)return;
  if(wi!=null){s.wi=wi;s.di=Math.min(s.di,(p.weeks_data[wi].days||[]).length-1);if(s.di<0)s.di=0;}
  if(di!=null)s.di=di;
  WP.redraw(k);
};
WP.apply=function(k){
  const u=TD.unitByKey(k),s=WP.sel[k];if(!u||!s)return;
  const lp=prog(s.id);if(!lp)return;const w=lp.weeks_data[s.wi],d=w.days[s.di],date=TD.localDate();
  const moved=[],skip=[];
  u.ids.forEach(id=>{
    const p=prog(id),a=ath(id);if(!a)return;
    const pw=p&&p.weeks_data.find(x=>String(x.week)===String(w.week)),pd=pw&&(pw.days||[]).find(x=>x.day===d.day);
    if(!pd){skip.push(a.first);return;}
    const n=TD.next(id);if(n&&n.w===pw&&n.d===pd){moved.push(a.first);return;}
    const from=n?'Week '+n.w.week+' '+n.d.day:'no session';
    WS.pin(id,pw.week,date,pd.day);
    if(!Array.isArray(p.adjustLog))p.adjustLog=[];
    p.adjustLog.push({date,from:date,summary:'Moved to Week '+pw.week+' '+pd.day+' (was '+from+').',changes:[],weekpick:true});
    moved.push(a.first);
  });
  try{if(typeof save==='function')save();}catch(e){}
  delete WP.sel[k];TD.ui.open[k]=null;TD.render();
  say((moved.length?moved.join(', ')+': Week '+w.week+' '+d.day:'Nothing changed')+(skip.length?'. Not in program: '+skip.join(', '):''));
};
WP.undo=function(k){
  const u=TD.unitByKey(k);if(!u)return;const date=TD.localDate();let n=0;
  u.ids.forEach(id=>{const p=prog(id);if(!p||!p.weekFrom||!p.weekFrom.prev||p.weekFrom.date!==date)return;
    const b=p.weekFrom.prev;
    if(b.weekFrom)p.weekFrom=b.weekFrom;else delete p.weekFrom;
    p.currentWeek=b.currentWeek||1;n++;
    if(Array.isArray(p.adjustLog))for(let i=p.adjustLog.length-1;i>=0;i--)if(p.adjustLog[i].weekpick&&p.adjustLog[i].date===date){p.adjustLog.splice(i,1);break;}
  });
  try{if(typeof save==='function')save();}catch(e){}
  delete WP.sel[k];TD.render();if(n)say('Week change undone');
};

WP.CSS=`
#pg-today .wp-ath{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--text)}
#pg-today .wp-ath>b{font-size:14px}
#pg-today .wp-ath>span,#pg-today .wp-e i{font:normal 12px var(--mono);color:var(--text2)}
#pg-today .wp-e{padding:6px 0 0;line-height:1.45;overflow-wrap:anywhere}
#pg-today .wp-seg{display:flex;flex-wrap:wrap;gap:6px}
#pg-today .wp-seg button{min-width:44px;height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--border2);background:transparent;color:var(--text);font:600 14px var(--disp);cursor:pointer}
#pg-today .wp-seg button.on{background:var(--td-red);border-color:var(--td-red);color:#fff}
#pg-today .wp-sum{display:flex;flex-direction:column;gap:2px;color:var(--text);font-size:14px}
#pg-today .wp-sum span{font-size:13px;color:var(--text2)}
#pg-today .wp-r{display:grid;grid-template-columns:28px minmax(0,1fr) minmax(0,42%);gap:8px;padding:7px 0;border-top:1px solid var(--border);font-size:13px;color:var(--text);line-height:1.35}
#pg-today .wp-r i{font:normal 12px var(--mono);color:var(--text2)}
#pg-today .wp-r span{text-align:right}
#pg-today .wp-r small{display:block;font-size:12px;color:var(--text2)}
#pg-today .td-btn:disabled{opacity:.5;cursor:default}
`;
WP.install=function(){
  if(typeof S!=='object'||!window.TD||!TD.cardHtml||!TD.adjustHtml||!window.WS||!WS.pin||!window.DS)return false;
  if(WP._on)return true;WP._on=true;
  const st=document.createElement('style');st.id='wp-css';st.textContent=WP.CSS;document.head.appendChild(st);
  const adj=TD.adjustHtml;
  TD.adjustHtml=function(u,lead){let a='';try{a=WP.html(u);}catch(e){console.warn('[WP]',e);}return a+adj.apply(this,arguments);};
  const card=TD.cardHtml;
  TD.cardHtml=function(u){             // program loaded but nothing due today (weekday programs, finished blocks)
    if(u.ids.every(id=>!TD.next(id))&&u.ids.some(prog)){
      const on=TD.ui.open[u.key]==='adj';
      return '<article class="td-card empty" data-unit="'+esc(u.key)+'"><div class="td-ct"><div><h2>'+esc(u.name)+'</h2><div class="td-sess" style="color:var(--text2)">Nothing due today</div></div></div>'
        +'<div class="td-acts"><button class="td-btn'+(on?' on':'')+'" onclick="TD.toggle('+q(u.key)+',\'adj\')">Pick a week</button></div>'+(on?WP.html(u):'')+'</article>';
    }
    return card.apply(this,arguments);
  };
  const tog=TD.toggle;
  TD.toggle=function(k){delete WP.sel[k];return tog.apply(this,arguments);};
  try{if(S.page==='today')TD.render();}catch(e){}
  console.log('[WP] week picker v'+WP.ver);
  return true;
};
(function boot(n){let ok=false;try{ok=WP.install();}catch(e){console.warn('[WP] install',e);}if(!ok&&n<60)setTimeout(()=>boot(n+1),500);})(0);
})();
