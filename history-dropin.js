/* history-dropin.js — look back at any day (Dec 1 2026)
   A date picker on the Today page. Pick a past date to see who trained, the program
   session each athlete did, the notes from that day, and what was adjusted from them.
   "Open sheet" reopens that day's paper sheet (ink + typed text) so notes can be added
   after the fact; Finish logs it to that date and sends the notes to Claude for review.
   "Adjust from notes" sends that day's notes to Claude without reopening the sheet. */
(function(){
if(window.HX)return;
const HX=window.HX={ver:'1.0',date:null,ctx:null};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ath=id=>(S.athletes||[]).find(a=>a.id===id);
const nm=a=>a?((a.first||'')+' '+(a.last||'')).trim():'';
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
HX.today=()=>HX._ld?HX._ld():iso(new Date());
HX.pretty=function(d){const [y,m,dd]=d.split('-').map(Number);return new Date(y,m-1,dd).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});};
HX.shift=function(d,n){const [y,m,dd]=d.split('-').map(Number);return iso(new Date(y,m-1,dd+n));};

/* ---------- what happened on a date ---------- */
HX.day=function(date){
  const A={};                       // athId -> {week,day,notes:[],sheets:Set}
  const get=id=>A[id]||(A[id]={id,week:null,day:null,notes:[],sheets:new Set(),adj:[]});
  Object.keys(S.programs||{}).forEach(id=>{
    const p=S.programs[id];
    (p&&p.sessionLog||[]).forEach(e=>{if(e&&e.date===date&&ath(id)){const x=get(id);x.week=e.week;x.day=e.day;}});
    (p&&p.adjustLog||[]).forEach(e=>{if(e&&e.from===date&&ath(id))get(id).adj.push(e);});
  });
  const sheets=[];
  Object.keys(S.ink||{}).forEach(k=>{
    const r=S.ink[k];if(!r||r.date!==date)return;
    const ids=(r.athIds||[]).filter(ath);if(!ids.length)return;
    sheets.push(r);
    ids.forEach(id=>{const x=get(id);x.sheets.add(k);const ref=(r.refs||[]).find(f=>f&&f.athId===id);if(ref&&x.week==null){x.week=ref.week;x.day=ref.day;}});
  });
  Object.keys(S.sessions||{}).forEach(id=>{
    (S.sessions[id]||[]).forEach(s=>{if(s&&s.date===date&&s.notes&&ath(id)&&!/^Paper sheet W/.test(s.notes))get(id).notes.push(s);});
  });
  const plan=S.dayPlan&&S.dayPlan[date];
  (plan&&plan.ids||[]).forEach(id=>{if(ath(id))get(id);});
  // cards: one per sheet, then athletes without a sheet
  const used=new Set(),cards=[];
  sheets.sort((a,b)=>(a.created||0)-(b.created||0)).forEach(r=>{
    const ids=(r.athIds||[]).filter(id=>A[id]&&!used.has(id));if(!ids.length)return;
    ids.forEach(id=>used.add(id));
    cards.push({key:r.unit||('a:'+ids[0]),sheetId:r.id,title:r.title||'',name:String(r.title||'').split(' · ')[0]||ids.map(id=>ath(id).first).join(' & '),ids,done:!!r.done});
  });
  Object.keys(A).forEach(id=>{if(used.has(id))return;cards.push({key:'a:'+id,sheetId:null,title:'',name:nm(ath(id)),ids:[id],done:false});});
  return {date,A,cards};
};
HX.datesWithSessions=function(limit){
  const set=new Set();
  Object.keys(S.programs||{}).forEach(id=>(S.programs[id]&&S.programs[id].sessionLog||[]).forEach(e=>e&&e.date&&set.add(e.date)));
  Object.keys(S.ink||{}).forEach(k=>{const r=S.ink[k];if(r&&r.date)set.add(r.date);});
  return [...set].filter(d=>d<HX.today()).sort().reverse().slice(0,limit||10);
};
HX.sessionOf=function(id,week,day){
  const p=S.programs&&S.programs[id];if(!p||week==null)return null;
  const w=(p.weeks_data||[]).find(x=>String(x.week)===String(week));const d=w&&(w.days||[]).find(x=>String(x.day)===String(day));
  return d?{p,w,d}:null;
};

/* ---------- UI ---------- */
HX.CSS=`
.hx-nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.hx-nav button,.hx-nav label{min-height:44px;min-width:44px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,.18));background:none;color:var(--text,#e8ecf2);font:inherit;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0 10px}
.hx-nav input[type=date]{font:inherit;font-size:16px;background:none;border:0;color:inherit;min-height:42px;color-scheme:dark}
.hx-nav .hx-today{color:var(--accent,#5aa2ff);border-color:var(--accent,#5aa2ff)}
.hx-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 16px}
.hx-chips button{min-height:36px;padding:0 10px;border-radius:999px;border:1px solid var(--border,rgba(255,255,255,.15));background:none;color:var(--text2,#9aa3b2);font:inherit;font-size:13px;cursor:pointer}
.hx-chips button.on{color:var(--accent,#5aa2ff);border-color:var(--accent,#5aa2ff)}
.hx-card{border:1px solid var(--border,rgba(255,255,255,.12));border-radius:14px;padding:14px;margin:0 0 12px;background:var(--bg2,rgba(255,255,255,.02))}
.hx-card h2{margin:0;font-size:18px}
.hx-meta{color:var(--text2,#9aa3b2);font-size:12px;letter-spacing:.06em;text-transform:uppercase;margin:2px 0 8px}
.hx-ex{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:2px 8px;font-size:14px;padding:4px 0;border-top:1px solid var(--border,rgba(255,255,255,.06))}
.hx-ex b{color:var(--accent,#5aa2ff)}.hx-ex span:last-child{color:var(--text2,#9aa3b2);white-space:nowrap}
.hx-ex .hx-adj{grid-column:2/-1;color:#4cc38a;font-size:12px}
.hx-notes{margin:10px 0 0;display:grid;gap:6px}
.hx-note{font-size:14px;line-height:1.45;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.04)}
.hx-note b{display:block;font-size:12px;color:var(--text2,#9aa3b2);font-weight:600;margin-bottom:2px}
.hx-none{color:var(--text2,#9aa3b2);font-size:14px}
.hx-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.hx-acts button{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,.2));background:none;color:var(--text,#e8ecf2);font:inherit;font-weight:600;cursor:pointer}
.hx-acts button.go{background:var(--accent,#5aa2ff);border-color:var(--accent,#5aa2ff);color:#06101f}
#pg-today.hx-past .ds-wrap,#pg-today.hx-past .ds-none{display:none!important}
.hx-empty{padding:28px 16px;text-align:center;color:var(--text2,#9aa3b2);border:1px dashed var(--border,rgba(255,255,255,.18));border-radius:14px}
`;
HX.css=function(){if(document.getElementById('hx-css'))return;const s=document.createElement('style');s.id='hx-css';s.textContent=HX.CSS;document.head.appendChild(s);};
HX.navHtml=function(date){
  const t=HX.today();
  return '<div class="hx-nav" role="group" aria-label="Pick a day">'
    +'<button type="button" aria-label="Previous day" onclick="HX.go(HX.shift('+JSON.stringify(date).replace(/"/g,'&quot;')+',-1))">‹</button>'
    +'<label aria-label="Pick a date"><input id="hx-date" type="date" max="'+t+'" value="'+date+'" onchange="HX.go(this.value)"></label>'
    +(date<t?'<button type="button" aria-label="Next day" onclick="HX.go(HX.shift('+JSON.stringify(date).replace(/"/g,'&quot;')+',1))">›</button><button type="button" class="hx-today" onclick="HX.go(null)">Today</button>':'')
    +'</div>';
};
HX.go=function(d){
  const t=HX.today();
  HX.date=(!d||d>=t)?null:d;
  if(window.TD&&TD.render)TD.render();
  try{window.scrollTo(0,0);}catch(e){}
};
HX.inject=function(){
  const pg=document.getElementById('pg-today');if(!pg)return;
  const head=pg.querySelector('.td-head');if(!head||head.querySelector('.hx-nav'))return;
  HX.css();
  const box=document.createElement('div');box.innerHTML=HX.navHtml(HX.today());
  head.style.display='flex';head.style.justifyContent='space-between';head.style.alignItems='flex-end';head.style.gap='10px';head.style.flexWrap='wrap';
  head.appendChild(box.firstChild);
};
HX.renderDay=function(date){
  const pg=document.getElementById('pg-today');if(!pg)return;HX.css();
  const D=HX.day(date);
  const chips=HX.datesWithSessions(10);
  let html='<div class="td-wrap"><div class="td-head" style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap"><div><div class="td-date">LOOKING BACK</div><h1 class="td-title">'+esc(HX.pretty(date))+'</h1></div>'+HX.navHtml(date)+'</div>'
    +(chips.length?'<div class="hx-chips" aria-label="Recent training days">'+chips.map(d=>'<button type="button" class="'+(d===date?'on':'')+'" onclick="HX.go(\''+d+'\')">'+esc(HX.pretty(d).replace(/,.*$/,'').slice(0,3)+' '+d.slice(5).replace('-','/'))+'</button>').join('')+'</div>':'');
  if(!D.cards.length){
    html+='<div class="hx-empty">No sessions logged on '+esc(HX.pretty(date))+'.</div>';
  }else{
    html+=D.cards.map((c,ci)=>{
      const lead=c.ids.map(id=>D.A[id]).find(x=>x&&x.week!=null);
      const ses=lead?HX.sessionOf(lead.id,lead.week,lead.day):null;
      const meta=lead?['WK '+lead.week,ses&&ses.w.phase,lead.day].filter(Boolean).join(' · '):'No session logged';
      const exs=ses?(ses.d.sessions||[]).flatMap(s=>s.exercises||[]).filter(e=>e&&!e.skip):[];
      const exHtml=exs.map(e=>'<div class="hx-ex"><b>'+esc(e.pair||'')+'</b><span>'+esc(e.name)+'</span><span>'+esc([e.sets&&e.reps?e.sets+' × '+e.reps:(e.sets||''),e.weight].filter(Boolean).join(' · '))+'</span></div>').join('');
      const notes=c.ids.map(id=>{
        const x=D.A[id];if(!x)return '';
        const ns=x.notes.filter(s=>!s.adjust).map(s=>'<div class="hx-note"><b>'+esc(ath(id).first)+'</b>'+esc(String(s.notes).replace(/^Typed on sheet \([^)]*\):\s*/,''))+'</div>').join('');
        const ad=x.adj.map(e=>'<div class="hx-note"><b>'+esc(ath(id).first)+' · adjusted '+esc(e.date)+'</b>'+esc((e.changes||[]).join('; ')||e.summary||'Reviewed, no changes')+'</div>').join('');
        // typed text on the sheet that never got a Finish
        let raw='';if(!ns&&c.sheetId&&S.ink[c.sheetId]&&S.ink[c.sheetId].text&&S.ink[c.sheetId].text.notes)raw='<div class="hx-note"><b>Sheet notes</b>'+esc(S.ink[c.sheetId].text.notes)+'</div>';
        return ns+raw+ad;
      }).join('');
      const per=c.ids.map(id=>'<button type="button" onclick="HX.adjust(\''+id+'\',\''+date+'\')">Adjust from '+esc(ath(id).first)+'’s notes</button>').join('');
      return '<article class="hx-card"><h2>'+esc(c.name)+'</h2><div class="hx-meta">'+esc(meta)+(c.done?' · finished':'')+'</div>'
        +(ses?'<div class="hx-meta" style="text-transform:none;letter-spacing:0">'+esc((ses.d.sessions||[]).map(s=>s.type).filter(Boolean).join(' / ').replace(/\s*\(starts [^)]*\)/i,''))+'</div>':'')
        +exHtml
        +'<div class="hx-notes">'+(notes||'<div class="hx-none">No notes saved for this session.</div>')+'</div>'
        +'<div class="hx-acts">'+(lead?'<button type="button" class="go" onclick="HX.open('+ci+')">Open sheet</button>':'')+per+'</div>'
        +'</article>';
    }).join('');
  }
  html+='</div>';
  pg.innerHTML=html;pg.classList.add('hx-past');
  HX._cards=D;
  try{if(window.AJ&&AJ.paintBar)AJ.paintBar();}catch(e){}
};
HX.adjust=function(id,date){
  if(!window.AJ||!AJ.run){return;}
  const notes=AJ.notesOn(id,date);
  if(!notes){try{toast('No notes saved for '+nm(ath(id))+' on '+HX.pretty(date)+'. Open the sheet to add some.');}catch(e){}return;}
  const x=HX._cards&&HX._cards.A[id];
  AJ.run([{id,notes,date,week:x&&x.week,day:x&&x.day}]);
};

/* reopen a past sheet: TD's sheet code runs as if it were that day */
HX.open=function(ci){
  const D=HX._cards;if(!D)return;const c=D.cards[ci];if(!c)return;
  const refs={};c.ids.forEach(id=>{const x=D.A[id];if(x&&x.week!=null)refs[id]={week:x.week,day:x.day};});
  HX.ctx={date:D.date,refs,unit:{key:c.key,name:c.name,ids:c.ids.slice(),gid:c.key.indexOf('g:')===0?c.key.slice(2):undefined}};
  try{TD.openSheet(c.key);}catch(e){HX.ctx=null;console.warn('[HX] open',e);}
};
HX.install=function(){
  if(typeof S!=='object'||!window.TD||!TD.render||!TD.openSheet||!TD.localDate||!TD.next)return false;
  if(HX._done)return true;HX._done=true;
  HX.css();
  const _ld=TD.localDate;HX._ld=()=>_ld();
  TD.localDate=function(d){if(!d&&HX.ctx)return HX.ctx.date;return _ld.apply(this,arguments);};
  const _next=TD.next;
  TD.next=function(athId,date){
    if(HX.ctx){
      const r=HX.ctx.refs[athId],p=S.programs&&S.programs[athId];if(!r||!p)return null;
      const wi=(p.weeks_data||[]).findIndex(w=>String(w.week)===String(r.week));if(wi<0)return null;
      const di=(p.weeks_data[wi].days||[]).findIndex(d=>String(d.day)===String(r.day));if(di<0)return null;
      return {athId,p,wi,di,w:p.weeks_data[wi],d:p.weeks_data[wi].days[di],done:true};
    }
    return _next.apply(this,arguments);
  };
  const _ubk=TD.unitByKey;
  TD.unitByKey=function(k){if(HX.ctx&&HX.ctx.unit.key===k)return HX.ctx.unit;return _ubk.apply(this,arguments);};
  const _close=TD.closeSheet;
  TD.closeSheet=function(){
    const was=HX.ctx;
    if(was){ // save the sheet under its own date, then leave that day
      try{clearTimeout(TD._sq);if(TD.ink&&TD.ink.dirty)TD.saveInk();}catch(e){}
      HX.ctx=null;
    }
    return _close.apply(this,arguments);
  };
  const _render=TD.render;
  TD.render=function(){
    if(HX.date&&!HX.ctx){
      if(HX.date>=HX.today())HX.date=null;
      else{try{TD.mountCSS&&TD.mountCSS();}catch(e){}HX.renderDay(HX.date);return;}
    }
    try{const pg=document.getElementById('pg-today');if(pg)pg.classList.remove('hx-past');}catch(e){}
    const r=_render.apply(this,arguments);
    HX.inject();
    try{if(window.AJ&&AJ.paintBar)AJ.paintBar();}catch(e){}
    return r;
  };
  try{if(S.page==='today')TD.render();}catch(e){}
  console.log('%c[HX] Look back v'+HX.ver,'color:#5aa2ff');
  return true;
};
(function boot(n){if(HX.install())return;if(n<40)setTimeout(()=>boot(n+1),500);})(0);
})();
