/* ═══════════════════════════════════════════════════════════════════════
   COACH OS — TODAY + PAPER SHEET  v1.0
   Coach Austin C., ATC · Head Coach, FitClub CT

   LOAD ORDER: LAST (after runner-dropin.js).

   WHAT IT DOES
   1. TODAY is the screen the app opens to. Pick who is in (groups and
      athletes), and each one gets a card with their next session. Every
      other part of the app is one tap away at the bottom.
   2. NEXT SESSION = the first day of the program (from the current week
      on) that has no session logged on an earlier date. Finishing a
      sheet logs it, so tomorrow's card moves on by itself.
   3. PAPER SHEET: the session as a strict sheet (blocks A/B/C, lettered
      A1, A2...; sets x reps, load, rest, a writing lane per athlete, notes).
      Write on it with Apple Pencil or a finger. Once the Pencil is used,
      a finger scrolls instead of writing (palm rest is safe).
      The paper is a fixed 860 px design scaled to the screen, so the ink
      lines up the same on iPad and phone.
   4. CHECK-IN and ADJUST on each card use the app's existing readiness
      (5 questions) and game / readiness adjustment engine.

   STORAGE (synced through the device-merge layer):
     S.dayPlan[date] = {ids:[athId], gids:[groupId]}      who is in
     S.ink[sheetId]  = {date, title, athIds, refs, strokes, done}
     strokes are compact: [colorIdx, width, x0,y0,p0, dx,dy,p, ...] with
     x/y in half-pixels of the 860 px paper and pressure 0-9.
   Finishing a sheet adds p.sessionLog {date, week, day, source:'paper'}
   for every athlete on it, plus a line in S.sessions.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.TD)return;
const TD=window.TD={ver:'1.0'};

/* ---------- helpers ---------- */
const h=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const q=v=>"'"+String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'";
TD.localDate=function(d){d=d||new Date();const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
TD.prettyDate=function(){return new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}).toUpperCase().replace(',',' ·');};
const ath=id=>(S.athletes||[]).find(a=>a.id===id)||null;
const fullName=a=>a?((a.first||'')+' '+(a.last||'')).trim():'';
const groups=()=>Array.isArray(S.groups)?S.groups:[];
const toastMsg=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};

/* ---------- sync: new keys travel with the device merge ---------- */
TD.installSync=function(){
  const SY=window.RX&&RX.sync;
  if(SY&&Array.isArray(SY.KINDS)){
    if(!SY.KINDS.some(k=>k.k==='dayPlan'))SY.KINDS.push({k:'dayPlan',shape:'map'});
    if(!SY.KINDS.some(k=>k.k==='ink'))SY.KINDS.push({k:'ink',shape:'map'});
  }
};

/* ---------- who is in ---------- */
TD.plan=function(date){
  date=date||TD.localDate();
  if(!S.dayPlan||typeof S.dayPlan!=='object')S.dayPlan={};
  return S.dayPlan[date]||{id:date,ids:[],gids:[]};
};
TD.setPlan=function(ids,gids,date){
  date=date||TD.localDate();
  if(!S.dayPlan||typeof S.dayPlan!=='object')S.dayPlan={};
  S.dayPlan[date]={id:date,ids:[...new Set(ids)].filter(ath),gids:[...new Set(gids)].filter(g=>groups().some(x=>x.id===g))};
  // keep a rolling 60 days of plans
  const keys=Object.keys(S.dayPlan).sort();
  if(keys.length>60)keys.slice(0,keys.length-60).forEach(k=>{delete S.dayPlan[k];});
  save();
};
/* cards: each picked group (its members who are in), then everyone else */
TD.units=function(plan){
  plan=plan||TD.plan();
  const inIds=new Set(plan.ids||[]);
  const used=new Set();
  const out=[];
  (plan.gids||[]).forEach(gid=>{
    const g=groups().find(x=>x.id===gid); if(!g)return;
    const mem=(g.athIds||[]).filter(id=>inIds.has(id)&&ath(id)&&!used.has(id));
    if(!mem.length)return;
    mem.forEach(id=>used.add(id));
    out.push({key:'g:'+g.id,gid:g.id,name:mem.length===(g.athIds||[]).length?g.name:mem.map(id=>ath(id).first).join(' & '),ids:mem});
  });
  (plan.ids||[]).forEach(id=>{
    if(used.has(id)||!ath(id))return;
    used.add(id);
    out.push({key:'a:'+id,name:fullName(ath(id)),ids:[id]});
  });
  return out;
};

/* ---------- next session ---------- */
const DAYS=['sun','mon','tue','wed','thu','fri','sat'];
TD.isWeekdayDay=d=>DAYS.includes(String(d&&d.day||'').toLowerCase().slice(0,3));
TD.next=function(athId,date){
  date=date||TD.localDate();
  const p=S.programs&&S.programs[athId];
  if(!p||!Array.isArray(p.weeks_data)||!p.weeks_data.length)return null;
  const log=Array.isArray(p.sessionLog)?p.sessionLog:[];
  const loggedOn=(wk,day)=>log.filter(x=>x&&x.week===wk&&x.day===day).map(x=>x.date||'');
  const start=Math.max(0,Math.min(p.weeks_data.length-1,(p.currentWeek||1)-1));
  const pick=(wi,di)=>{
    const w=p.weeks_data[wi], d=w.days[di];
    const dates=loggedOn(w.week,d.day);
    return {athId,p,wi,di,w,d,done:dates.includes(date)};
  };
  // a weekday-named program (Mon/Tue...) trains on the calendar day
  const w0=p.weeks_data[start];
  if((w0.days||[]).length&&(w0.days||[]).every(TD.isWeekdayDay)){
    const want=DAYS[new Date().getDay()];
    for(let wi=start;wi<p.weeks_data.length;wi++){
      const days=p.weeks_data[wi].days||[];
      const di=days.findIndex(d=>String(d.day).toLowerCase().slice(0,3)===want);
      if(di<0)continue;
      const dates=loggedOn(p.weeks_data[wi].week,days[di].day);
      if(dates.includes(date)||!dates.length)return pick(wi,di);
    }
    return null;
  }
  // session-based: first day not logged on an earlier date
  for(let wi=start;wi<p.weeks_data.length;wi++){
    const days=p.weeks_data[wi].days||[];
    for(let di=0;di<days.length;di++){
      const dates=loggedOn(p.weeks_data[wi].week,days[di].day);
      if(dates.some(d=>d<date))continue;
      return pick(wi,di);
    }
  }
  return null;
};
TD.exercises=function(n){
  if(!n)return [];
  const out=[];
  (n.d.sessions||[]).forEach(s=>(s.exercises||[]).forEach((ex,ei)=>{if(ex&&!ex.skip)out.push({ex,s,ei});}));
  return out;
};
TD.sessionTitle=n=>{if(!n)return '';const t=(n.d.sessions||[]).map(s=>s.type).filter(Boolean);return (t.join(' / ')||n.d.day||'').replace(/\s*\(starts [^)]*\)/i,'');};
TD.adjOf=n=>{if(!n)return null;const s=(n.d.sessions||[])[0];return s&&s._gm||null;};
TD.blockOf=function(ex){
  try{if(window.RX&&typeof RX.blockOf==='function')return RX.blockOf(ex);}catch(e){}
  return ex.block||'Accessory';
};
TD.blockShort={'Movement Prep':'Prep','Speed / COD':'Speed','Plyo / Reactive':'Plyo','Primary Strength':'Strength','Accessory':'Accessory','Conditioning':'Conditioning'};
/* block lettering: a new letter each time the block changes, numbered inside it */
TD.letter=function(list){
  let L=-1, last=null, n=0;
  return list.map(it=>{
    const b=TD.blockOf(it.ex);
    if(b!==last){L++;n=0;last=b;}
    n++;
    return Object.assign({},it,{block:b,letter:String.fromCharCode(65+Math.min(L,25)),code:String.fromCharCode(65+Math.min(L,25))+n});
  });
};
TD.blocks=function(list){
  const out=[];
  TD.letter(list).forEach(r=>{
    let b=out[out.length-1];
    if(!b||b.letter!==r.letter){b={letter:r.letter,block:r.block,rows:[]};out.push(b);}
    b.rows.push(r);
  });
  return out;
};

/* ---------- styles ---------- */
TD.CSS=`
#pg-today{--td-red:#c92e25;--td-redtx:#ef736b;}
#pg-today .td-wrap{max-width:760px;margin:0 auto;padding:4px 0 40px;display:flex;flex-direction:column;gap:18px;}
#pg-today .td-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;}
#pg-today .td-date{font:500 12px var(--mono);letter-spacing:1.5px;color:var(--text2);}
#pg-today h1.td-title{margin:4px 0 0;font:800 36px/1 var(--disp);letter-spacing:-.5px;color:var(--text);}
#pg-today .td-bar{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px;background:var(--bg3);border:1px solid var(--border);border-radius:12px;}
#pg-today .td-bar b{display:block;font:700 17px var(--disp);color:var(--text);}
#pg-today .td-bar span{font:12px var(--mono);color:var(--text2);}
#pg-today .td-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;}
#pg-today .td-card{background:var(--bg3);border:1px solid var(--border);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0;}
#pg-today .td-card.done{opacity:.72;}
#pg-today .td-card.empty{border-style:dashed;}
#pg-today .td-ct{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;}
#pg-today .td-ct h2{margin:0;font:700 21px var(--disp);color:var(--text);}
#pg-today .td-sess{font-size:15px;color:var(--text);margin-top:4px;}
#pg-today .td-meta{font:12px var(--mono);color:var(--text2);margin-top:4px;letter-spacing:.3px;}
#pg-today .td-chip{font:11px var(--mono);letter-spacing:1px;padding:4px 8px;border:1px solid var(--border2);border-radius:6px;color:var(--text2);white-space:nowrap;}
#pg-today .td-chip.ok{color:var(--accent);border-color:var(--accent);}
#pg-today .td-chip.adj{color:var(--orange);border-color:var(--orange);}
#pg-today .td-blocks{display:flex;flex-wrap:wrap;gap:6px;}
#pg-today .td-blk{padding:7px 9px;background:var(--bg4);border-radius:8px;font-size:13px;color:var(--text);}
#pg-today .td-blk i{font:normal 11px var(--mono);color:var(--td-redtx);margin-right:6px;}
#pg-today .td-acts{display:flex;gap:8px;}
#pg-today .td-btn{flex:1;min-height:44px;background:transparent;color:var(--text);border:1px solid var(--border2);border-radius:10px;font:500 14px var(--disp);cursor:pointer;padding:0 8px;}
#pg-today .td-btn.go{flex:1.3;background:var(--td-red);border-color:var(--td-red);color:#fff;font-weight:700;}
#pg-today .td-btn.on{border-color:var(--text2);background:var(--bg4);}
#pg-today .td-panel{border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:10px;}
#pg-today .td-panel h4{margin:0;font:700 14px var(--disp);color:var(--text);}
#pg-today .td-q{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:var(--text2);}
#pg-today .td-seg{display:flex;gap:4px;}
#pg-today .td-seg button{width:36px;height:36px;border-radius:8px;border:1px solid var(--border2);background:transparent;color:var(--text);font:13px var(--mono);cursor:pointer;}
#pg-today .td-seg button.on{background:var(--td-red);border-color:var(--td-red);color:#fff;}
#pg-today .td-in{min-height:44px;box-sizing:border-box;width:100%;background:var(--bg);border:1px solid var(--border2);border-radius:10px;color:var(--text);padding:0 12px;font:14px var(--disp);}
#pg-today select.td-in{appearance:auto;}
#pg-today .td-note{font-size:12px;color:var(--text2);line-height:1.45;}
#pg-today .td-more{display:flex;flex-direction:column;gap:10px;margin-top:6px;}
#pg-today .td-more>span{font:12px var(--mono);letter-spacing:1.5px;color:var(--text2);}
#pg-today .td-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;}
#pg-today .td-grid button{min-height:52px;background:var(--bg3);border:1px solid var(--border);border-radius:10px;color:var(--text);font:13px var(--disp);cursor:pointer;padding:0 6px;}
#pg-today .td-link{background:none;border:0;color:var(--td-redtx);font:600 15px var(--disp);min-height:44px;cursor:pointer;padding:0 4px;}
#pg-today .td-emptyday{padding:28px 18px;text-align:center;background:var(--bg3);border:1px dashed var(--border2);border-radius:14px;display:flex;flex-direction:column;gap:12px;align-items:center;}
#pg-today .td-emptyday p{margin:0;color:var(--text2);font-size:14px;}

#td-pick{position:fixed;inset:0;z-index:10000;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;}
#td-pick .tp-in{max-width:560px;margin:0 auto;padding:24px 16px 120px;display:flex;flex-direction:column;gap:18px;}
#td-pick h1{margin:4px 0 0;font:800 32px/1.05 var(--disp);color:var(--text);}
#td-pick .tp-sec{display:flex;flex-direction:column;gap:8px;}
#td-pick .tp-sec>span{font:12px var(--mono);letter-spacing:1.5px;color:var(--text2);}
#td-pick label{min-height:54px;display:flex;align-items:center;gap:14px;padding:0 16px;background:var(--bg3);border:1px solid var(--border);border-radius:12px;font-size:16px;color:var(--text);cursor:pointer;}
#td-pick label.on{border-color:#c92e25;background:var(--bg4);}
#td-pick label small{margin-left:auto;font:12px var(--mono);color:var(--text2);}
#td-pick input[type=checkbox]{accent-color:#c92e25;width:22px;height:22px;margin:0;flex:none;}
#td-pick .tp-foot{position:fixed;left:0;right:0;bottom:0;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(transparent,var(--bg) 30%);display:flex;justify-content:center;}
#td-pick .tp-foot div{width:100%;max-width:560px;display:flex;gap:8px;}
#td-pick .tp-foot button{min-height:52px;border-radius:12px;font:700 16px var(--disp);cursor:pointer;}
#td-pick .tp-cancel{flex:1;background:var(--bg3);border:1px solid var(--border2);color:var(--text);}
#td-pick .tp-done{flex:2;background:#c92e25;border:1px solid #c92e25;color:#fff;}

#td-paper{position:fixed;inset:0;z-index:10000;background:#2a2b28;display:flex;flex-direction:column;}
#td-paper .pp-tools{flex:none;display:flex;align-items:center;gap:6px;padding:8px 10px calc(8px) 10px;padding-top:calc(8px + env(safe-area-inset-top));background:#121311;border-bottom:1px solid #2b2f2b;overflow-x:auto;}
#td-paper .pp-tools button{flex:none;min-width:44px;height:44px;border-radius:10px;border:1px solid #2b2f2b;background:#1b1d1a;color:#f4f1ec;font:600 14px var(--disp);display:flex;align-items:center;justify-content:center;gap:6px;padding:0 10px;cursor:pointer;}
#td-paper .pp-tools button.on{border-color:#f4f1ec;background:#2b2f2b;}
#td-paper .pp-tools button:disabled{opacity:.35;}
#td-paper .pp-tools .pp-fin{background:#c92e25;border-color:#c92e25;color:#fff;margin-left:auto;position:sticky;right:0;box-shadow:-10px 0 10px #121311;}
@media (max-width:600px){#td-paper .pp-tools .pp-lbl{display:none;}}
#td-paper .pp-tools .pp-sp{flex:1;min-width:6px;}
#td-paper .pp-dot{width:14px;height:14px;border-radius:50%;display:inline-block;}
#td-paper .pp-scroll{flex:1;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:14px 0 60px;}
#td-paper .pp-stage{position:relative;margin:0 auto;}
#td-paper .pp-sheet{position:absolute;left:0;top:0;width:860px;transform-origin:0 0;background:#fbf8f1;color:#1d1f1c;box-shadow:0 2px 18px rgba(0,0,0,.45);font-family:'DM Sans',var(--disp),sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;}
#td-paper canvas{position:absolute;left:0;top:0;touch-action:none;z-index:2;}
#td-paper .ps-in{padding:32px 30px 40px;}
#td-paper .ps-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:2px solid #1d1f1c;padding-bottom:12px;}
#td-paper .ps-head h2{margin:0;font:800 30px/1.05 Syne,var(--disp),sans-serif;color:#1d1f1c;}
#td-paper .ps-head .ps-s{font-size:17px;margin-top:6px;}
#td-paper .ps-head .ps-m{font:12px 'DM Mono',var(--mono),monospace;letter-spacing:.6px;color:#55574f;margin-top:6px;}
#td-paper .ps-date{font:13px 'DM Mono',var(--mono),monospace;color:#55574f;text-align:right;line-height:1.6;}
#td-paper .ps-line{font-size:13px;color:#3b3d37;padding:10px 0 2px;line-height:1.45;}
#td-paper .ps-line b{font-weight:700;color:#1d1f1c;}
#td-paper table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:14px;}
#td-paper th{font:500 10.5px 'DM Mono',var(--mono),monospace;letter-spacing:1px;color:#55574f;text-align:left;padding:6px 6px;border-bottom:1.5px solid #1d1f1c;text-transform:uppercase;}
#td-paper td{border-bottom:1px solid #d9d3c4;padding:6px 6px;vertical-align:top;height:58px;box-sizing:border-box;font-size:13.5px;}
#td-paper td.ps-lane{border-left:1px solid #d9d3c4;position:relative;}
#td-paper td.ps-lane small{font:10.5px 'DM Mono',var(--mono),monospace;color:#8a857a;}
#td-paper td.ps-code{font:600 13px 'DM Mono',var(--mono),monospace;color:#55574f;}
#td-paper td.ps-ex{font-weight:600;line-height:1.3;}
#td-paper td.ps-rx{font:12.5px 'DM Mono',var(--mono),monospace;color:#2d2f2a;line-height:1.35;}
#td-paper tr.ps-blk td{height:auto;padding:14px 6px 6px;border-bottom:1.5px solid #1d1f1c;font:800 14px Syne,var(--disp),sans-serif;letter-spacing:.4px;color:#a3271f;}
#td-paper .ps-foot{display:grid;gap:0;margin-top:22px;border-top:1.5px solid #1d1f1c;}
#td-paper .ps-frow{display:flex;align-items:stretch;border-bottom:1px solid #d9d3c4;min-height:58px;}
#td-paper .ps-frow>span{width:190px;flex:none;padding:8px 6px;font:500 11px 'DM Mono',var(--mono),monospace;letter-spacing:1px;color:#55574f;text-transform:uppercase;}
#td-paper .ps-frow>div{flex:1;border-left:1px solid #d9d3c4;padding:8px 6px;font:11px 'DM Mono',var(--mono),monospace;color:#8a857a;}
#td-paper .ps-notes{margin-top:22px;}
#td-paper .ps-notes span{font:500 11px 'DM Mono',var(--mono),monospace;letter-spacing:1px;color:#55574f;}
#td-paper .ps-notes div{height:300px;background:repeating-linear-gradient(#fbf8f1 0 43px,#d9d3c4 43px 44px);border-top:1.5px solid #1d1f1c;}
#td-paper .ps-sign{margin-top:18px;font:11px 'DM Mono',var(--mono),monospace;color:#8a857a;display:flex;justify-content:space-between;}
`;
TD.mountCSS=function(){
  if(document.getElementById('td-css'))return;
  const st=document.createElement('style');st.id='td-css';st.textContent=TD.CSS;document.head.appendChild(st);
};

/* ---------- Today page ---------- */
TD.ui={open:{}};   // card key -> 'ci' | 'adj'
TD.mountPage=function(){
  const pages=document.getElementById('pages'); if(!pages)return null;
  let pg=document.getElementById('pg-today');
  if(!pg){pg=document.createElement('div');pg.className='page';pg.id='pg-today';pages.insertBefore(pg,pages.firstChild);}
  return pg;
};
TD.cardHtml=function(u){
  const ns=u.ids.map(id=>TD.next(id));
  const lead=ns.find(Boolean);
  const k=u.key, open=TD.ui.open[k];
  const isGroup=!!u.gid||u.ids.length>1;
  if(!lead){
    return '<article class="td-card empty"><div class="td-ct"><div><h2>'+h(u.name)+'</h2>'
      +'<div class="td-sess" style="color:var(--text2)">No program loaded</div></div></div>'
      +'<div class="td-acts"><button class="td-btn" onclick="TD.build('+q(u.ids[0])+')">Build a program</button></div></article>';
  }
  const done=ns.filter(Boolean).every(n=>n.done);
  const adj=TD.adjOf(lead);
  const blocks=TD.blocks(TD.exercises(lead));
  const season=(ath(lead.athId)||{}).status||'';
  const meta=['WK '+lead.w.week,lead.w.phase,lead.d.day].filter(Boolean).join(' · ').toUpperCase();
  const missing=u.ids.filter((id,i)=>!ns[i]).map(id=>(ath(id)||{}).first).filter(Boolean);
  let html='<article class="td-card'+(done?' done':'')+'" data-unit="'+h(k)+'">'
    +'<div class="td-ct"><div style="min-width:0"><h2>'+h(u.name)+'</h2>'
    +'<div class="td-sess">'+h(TD.sessionTitle(lead))+'</div>'
    +'<div class="td-meta">'+h(meta)+'</div></div>'
    +(done?'<span class="td-chip ok">DONE</span>':adj&&adj.ctx!=='OFF'?'<span class="td-chip adj">ADJUSTED</span>':isGroup?'<span class="td-chip">GROUP</span>':/in-season/i.test(season)?'<span class="td-chip">IN-SEASON</span>':'')
    +'</div>'
    +(adj&&adj.ctx!=='OFF'&&window.RX&&RX.gm&&RX.gm.CTX[adj.ctx]?'<div class="td-note">'+h(RX.gm.CTX[adj.ctx].label)+'</div>':'')
    +(missing.length?'<div class="td-note">No program for '+h(missing.join(', '))+' yet.</div>':'')
    +'<div class="td-blocks">'+blocks.map(b=>'<span class="td-blk"><i>'+b.letter+'</i>'+h(TD.blockShort[b.block]||b.block)+'</span>').join('')+'</div>'
    +'<div class="td-acts">'
      +'<button class="td-btn'+(open==='ci'?' on':'')+'" onclick="TD.toggle('+q(k)+',\'ci\')">Check-in</button>'
      +'<button class="td-btn'+(open==='adj'?' on':'')+'" onclick="TD.toggle('+q(k)+',\'adj\')">Adjust</button>'
      +'<button class="td-btn go" onclick="TD.openSheet('+q(k)+')">'+(done?'Open sheet':'Start')+'</button>'
    +'</div>';
  if(open==='ci')html+=TD.checkinHtml(u);
  if(open==='adj')html+=TD.adjustHtml(u,lead);
  return html+'</article>';
};
TD.checkinHtml=function(u){
  const SV=window.RX&&RX.bridge&&RX.bridge.sv; if(!SV||!SV.WQ)return '';
  return '<div class="td-panel">'+u.ids.map(id=>{
    const a=ath(id); if(!a)return '';
    const w=SV.wellnessToday(a);
    return '<div data-ci="'+h(id)+'" style="display:flex;flex-direction:column;gap:8px">'
      +'<h4>'+h(a.first)+(w?' <span class="td-chip ok" style="margin-left:6px">'+w.score+'</span>':'')+'</h4>'
      +SV.WQ.map(([qk,lab])=>'<div class="td-q"><span>'+h(lab)+'</span><div class="td-seg" data-q="'+qk+'"'+(w&&w[qk]?' data-val="'+w[qk]+'"':'')+'>'
        +[1,2,3,4,5].map(n=>'<button type="button" class="'+(w&&+w[qk]===n?'on':'')+'" onclick="TD.seg(this)" aria-label="'+h(lab)+' '+n+'">'+n+'</button>').join('')+'</div></div>').join('')
      +'<input class="td-in td-pain" placeholder="Pain? where (leave empty if none)" value="'+h(w&&w.painArea||'')+'">'
      +'</div>';
  }).join('')+'<button class="td-btn go" onclick="TD.saveCheckin('+q(u.key)+')">Save check-in</button></div>';
};
TD.adjustHtml=function(u,lead){
  const GM=window.RX&&RX.gm; if(!GM||!GM.optionsHtml)return '';
  const cur=TD.adjOf(lead);
  return '<div class="td-panel"><h4>Adjust '+h(lead.d.day)+'</h4>'
    +'<select class="td-in" id="td-adj-'+h(u.key.replace(/[^a-z0-9]/gi,''))+'">'+GM.optionsHtml(lead.athId,cur&&cur.ctx)+'</select>'
    +'<div class="td-acts"><button class="td-btn" onclick="TD.applyAdj('+q(u.key)+',true)">Undo adjustment</button>'
    +'<button class="td-btn go" onclick="TD.applyAdj('+q(u.key)+')">Apply</button></div></div>';
};
TD.render=function(){
  TD.mountCSS();
  const pg=TD.mountPage(); if(!pg)return;
  const plan=TD.plan();
  const units=TD.units(plan);
  const nIn=units.reduce((n,u)=>n+u.ids.length,0);
  const withSess=units.map(u=>u.ids.map(id=>TD.next(id)).filter(Boolean)).filter(l=>l.length);
  const doneN=withSess.filter(l=>l.every(n=>n.done)).length;
  let html='<div class="td-wrap">'
    +'<div class="td-head"><div><div class="td-date">'+h(TD.prettyDate())+'</div><h1 class="td-title">Today</h1></div></div>';
  if(!units.length){
    html+='<div class="td-emptyday"><p>Nobody picked for today yet.</p><button class="td-btn go" style="flex:none;padding:0 28px" onclick="TD.openPick()">Who\'s in today?</button></div>';
  }else{
    html+='<div class="td-bar"><div><b>'+nIn+' athlete'+(nIn===1?'':'s')+' in</b><span>'+doneN+' of '+withSess.length+' session'+(withSess.length===1?'':'s')+' logged</span></div>'
      +'<button class="td-link" onclick="TD.openPick()">Edit who\'s in</button></div>'
      +'<section class="td-cards" aria-label="Today\'s sessions">'+units.map(TD.cardHtml).join('')+'</section>';
  }
  html+='<nav class="td-more" aria-label="Everything else"><span>EVERYTHING ELSE</span><div class="td-grid">'+TD.moreHtml()+'</div></nav></div>';
  pg.innerHTML=html;
};
TD.moreHtml=function(){
  const tabs=[...document.querySelectorAll('#nav .tab')].filter(t=>t.dataset.page&&t.dataset.page!=='dash'&&t.dataset.page!=='today');
  const items=[['dash','Dashboard']].concat(tabs.map(t=>[t.dataset.page,(t.textContent||'').replace(/^[^A-Za-z0-9]+/,'').trim()||t.dataset.page]));
  const seen={};
  return items.filter(([p])=>!seen[p]&&(seen[p]=1)).map(([p,l])=>'<button onclick="TD.goPage('+q(p)+')">'+h(l)+'</button>').join('');
};
TD.goPage=function(p){if(p==='dash')TD._allowDash=true;go(p);};
TD.build=function(athId){
  S.selAth=athId;go('programs');
  setTimeout(()=>{const sel=document.getElementById('prog-ath');if(sel){sel.value=athId;sel.dispatchEvent(new Event('change',{bubbles:true}));}},60);
};
TD.toggle=function(k,which){TD.ui.open[k]=TD.ui.open[k]===which?null:which;TD.render();};
TD.seg=function(btn){const seg=btn.parentElement;seg.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===btn));seg.dataset.val=btn.textContent.trim();};
TD.unitByKey=k=>TD.units().find(u=>u.key===k)||null;
TD.saveCheckin=function(k){
  const u=TD.unitByKey(k); const SV=RX.bridge.sv; if(!u)return;
  const card=document.querySelector('#pg-today .td-card[data-unit="'+CSS.escape(k)+'"]'); if(!card)return;
  const saved=[], low=[];
  for(const id of u.ids){
    const box=card.querySelector('[data-ci="'+CSS.escape(id)+'"]'); const a=ath(id); if(!box||!a)continue;
    const e={date:today()}; let miss=0;
    SV.WQ.forEach(([qk])=>{const sg=box.querySelector('.td-seg[data-q="'+qk+'"]');const v=sg&&sg.dataset.val;if(v)e[qk]=+v;else miss++;});
    if(miss===SV.WQ.length)continue;          // this athlete skipped
    if(miss){toastMsg('Answer all five for '+a.first);return;}
    const pain=(box.querySelector('.td-pain')||{}).value||'';
    if(pain.trim()){e.pain=true;e.painArea=pain.trim();}
    e.score=SV.wellnessScore(e);
    if(!a.wellness)a.wellness=[];
    a.wellness=a.wellness.filter(x=>x.date!==e.date).concat([e]).slice(-120);
    saved.push(a.first+' '+e.score);
    if(e.score<60||e.pain)low.push({a,e});
  }
  if(!saved.length){toastMsg('Nothing to save');return;}
  save();
  low.forEach(({a,e})=>{
    const n=TD.next(a.id);
    if(n&&window.RX&&RX.gm&&confirm(a.first+': readiness '+e.score+(e.pain?' with pain ('+e.painArea+')':'')+'. Lighten today (1 set off loaded work, speed and plyo reps cut a third)?'))
      RX.gm.apply(a.id,n.wi,n.di,'LOWREADY');
  });
  TD.ui.open[k]=null;TD.render();toastMsg('Check-in saved: '+saved.join(', '));
};
TD.applyAdj=function(k,revert){
  const u=TD.unitByKey(k); const GM=window.RX&&RX.gm; if(!u||!GM)return;
  const sel=document.getElementById('td-adj-'+k.replace(/[^a-z0-9]/gi,''));
  const ctx=sel?sel.value:null;
  let n=0;
  u.ids.forEach(id=>{const x=TD.next(id);if(!x)return;if(revert)GM.revert(id,x.wi,x.di);else if(ctx&&GM.CTX[ctx])GM.apply(id,x.wi,x.di,ctx);n++;});
  TD.ui.open[k]=null;TD.render();
  toastMsg(revert?'Back to as written':(GM.CTX[ctx]?GM.CTX[ctx].label:'Adjusted')+(n>1?' ('+n+' athletes)':''));
};

/* ---------- picker ---------- */
TD.openPick=function(){
  TD.mountCSS();
  const plan=TD.plan();
  const sel=new Set(plan.ids||[]), gsel=new Set(plan.gids||[]);
  let ov=document.getElementById('td-pick');
  if(!ov){ov=document.createElement('div');ov.id='td-pick';document.body.appendChild(ov);}
  const aths=(S.athletes||[]).slice().sort((x,y)=>fullName(x).localeCompare(fullName(y)));
  const gl=groups().filter(g=>(g.athIds||[]).some(ath));
  ov.innerHTML='<div class="tp-in"><div><div style="font:500 12px var(--mono);letter-spacing:1.5px;color:var(--text2)">'+h(TD.prettyDate())+'</div><h1>Who\'s in today?</h1></div>'
    +(gl.length?'<div class="tp-sec"><span>GROUPS</span>'+gl.map(g=>{
      const on=gsel.has(g.id);
      return '<label class="'+(on?'on':'')+'"><input type="checkbox" data-g="'+h(g.id)+'"'+(on?' checked':'')+' onchange="TD.pickG(this)">'+h(g.name)+'<small>'+(g.athIds||[]).filter(ath).length+'</small></label>';
    }).join('')+'</div>':'')
    +'<div class="tp-sec"><span>ATHLETES</span>'+aths.map(a=>{
      const on=sel.has(a.id);
      const n=TD.next(a.id);
      return '<label class="'+(on?'on':'')+'"><input type="checkbox" data-a="'+h(a.id)+'"'+(on?' checked':'')+' onchange="TD.pickA(this)">'+h(fullName(a))+'<small>'+(n?h(n.d.day):'no program')+'</small></label>';
    }).join('')+'</div></div>'
    +'<div class="tp-foot"><div><button class="tp-cancel" onclick="TD.closePick()">Cancel</button><button class="tp-done" id="tp-done" onclick="TD.donePick()"></button></div></div>';
  ov.hidden=false;
  TD.pickCount();
};
TD.pickA=function(cb){cb.closest('label').classList.toggle('on',cb.checked);
  // un-ticking a member un-ticks a group that is no longer whole
  if(!cb.checked)document.querySelectorAll('#td-pick input[data-g]').forEach(gc=>{const g=groups().find(x=>x.id===gc.dataset.g);if(g&&(g.athIds||[]).includes(cb.dataset.a)&&gc.checked){const anyOther=(g.athIds||[]).some(id=>id!==cb.dataset.a&&(document.querySelector('#td-pick input[data-a="'+CSS.escape(id)+'"]')||{}).checked);if(!anyOther){gc.checked=false;gc.closest('label').classList.remove('on');}}});
  TD.pickCount();};
TD.pickG=function(cb){
  cb.closest('label').classList.toggle('on',cb.checked);
  const g=groups().find(x=>x.id===cb.dataset.g);
  (g&&g.athIds||[]).forEach(id=>{const a=document.querySelector('#td-pick input[data-a="'+CSS.escape(id)+'"]');if(a){a.checked=cb.checked;a.closest('label').classList.toggle('on',cb.checked);}});
  TD.pickCount();
};
TD.pickCount=function(){const n=document.querySelectorAll('#td-pick input[data-a]:checked').length;const b=document.getElementById('tp-done');if(b)b.textContent=n?'Done · '+n+' in':'Done';};
TD.closePick=function(){const ov=document.getElementById('td-pick');if(ov)ov.remove();};
TD.donePick=function(){
  const ids=[...document.querySelectorAll('#td-pick input[data-a]:checked')].map(x=>x.dataset.a);
  const gids=[...document.querySelectorAll('#td-pick input[data-g]:checked')].map(x=>x.dataset.g);
  TD.setPlan(ids,gids);TD.closePick();
  if(S.page!=='today')go('today');else TD.render();
};

/* ---------- paper sheet ---------- */
TD.W=860;
TD.COLORS=['#1b1d1a','#c3261c','#1f5fae'];
TD.sheetId=function(u,lead){return TD.localDate()+'|'+u.key+'|'+lead.w.week+'|'+lead.d.day;};
TD.sheetHtml=function(u,ns){
  const lead=ns.find(Boolean);
  const mem=u.ids.map((id,i)=>({a:ath(id),n:ns[i]})).filter(m=>m.a);
  const rows=TD.blocks(TD.exercises(lead));
  // writing lanes share what is left of 800 px after the fixed columns
  const laneW=Math.max(70,Math.floor((800-34-218-96-96-54-110)/Math.max(1,mem.length)));
  const s0=(lead.d.sessions||[])[0]||{};
  const adj=TD.adjOf(lead);
  const exFor=(m,r)=>{   // the same row in this athlete's own session, matched by name
    if(!m.n)return null;
    const list=TD.exercises(m.n);
    const same=list.find(x=>x.s.type===r.s.type&&x.ei===r.ei&&x.ex.name===r.ex.name)||list.find(x=>x.ex.name===r.ex.name);
    return same?same.ex:null;
  };
  const rx=ex=>({sr:[ex.sets,ex.reps].filter(x=>x!=null&&String(x).trim()!=='').join(' × '),ld:[ex.weight,ex.rpe&&!/rpe/i.test(String(ex.weight||''))?'RPE '+ex.rpe:'',ex.tempo&&!/^x$/i.test(ex.tempo)?ex.tempo:''].filter(Boolean).join(' · '),rest:ex.rest||''});
  let body='';
  rows.forEach(b=>{
    body+='<tr class="ps-blk"><td colspan="'+(6+mem.length)+'">'+b.letter+' · '+h(b.block.toUpperCase())+'</td></tr>';
    b.rows.forEach(r=>{
      const R=rx(r.ex);
      body+='<tr><td class="ps-code">'+r.code+'</td><td class="ps-ex">'+h(r.ex.name)+'</td><td class="ps-rx">'+h(R.sr)+'</td><td class="ps-rx">'+h(R.ld)+'</td><td class="ps-rx">'+h(R.rest)+'</td>'
        +mem.map((m,mi)=>{
          if(mi===0||!m.n)return '<td class="ps-lane"></td>';
          const ex=exFor(m,r);
          if(!ex)return '<td class="ps-lane"><small>not in her session</small></td>';
          const X=rx(ex);
          const diff=X.sr!==R.sr||X.ld!==R.ld;
          return '<td class="ps-lane">'+(diff?'<small>'+h([X.sr,X.ld].filter(Boolean).join(' · '))+'</small>':'')+'</td>';
        }).join('')
        +'<td class="ps-lane"></td></tr>';
    });
  });
  const cols='<col style="width:34px"><col style="width:218px"><col style="width:96px"><col style="width:96px"><col style="width:54px">'+mem.map(()=>'<col style="width:'+laneW+'px">').join('')+'<col>';
  return '<div class="ps-in">'
    +'<div class="ps-head"><div><h2>'+h(u.name)+'</h2><div class="ps-s">'+h(TD.sessionTitle(lead))+'</div>'
    +'<div class="ps-m">'+h(['WEEK '+lead.w.week,lead.w.phase,lead.d.day].filter(Boolean).join(' · ').toUpperCase())+'</div></div>'
    +'<div class="ps-date">'+h(new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}))+'<br>FitClub CT</div></div>'
    +(s0.warmup?'<div class="ps-line"><b>Warm-up</b> &nbsp;'+h(s0.warmup)+'</div>':'')
    +(adj&&adj.ctx!=='OFF'&&window.RX&&RX.gm&&RX.gm.CTX[adj.ctx]?'<div class="ps-line"><b>Adjusted</b> &nbsp;'+h(RX.gm.CTX[adj.ctx].label)+'</div>':'')
    +'<table><colgroup>'+cols+'</colgroup><thead><tr><th></th><th>Exercise</th><th>Sets × Reps</th><th>Load</th><th>Rest</th>'
    +mem.map(m=>'<th>'+h(m.a.first)+'</th>').join('')+'<th>Notes</th></tr></thead><tbody>'+body+'</tbody></table>'
    +'<div class="ps-foot">'
      +'<div class="ps-frow"><span>Session RPE</span>'+mem.map(m=>'<div>'+h(m.a.first)+'</div>').join('')+'</div>'
      +'<div class="ps-frow"><span>Minutes</span>'+mem.map(m=>'<div>'+h(m.a.first)+'</div>').join('')+'</div>'
    +'</div>'
    +'<div class="ps-notes"><span>NOTES</span><div></div></div>'
    +'<div class="ps-sign"><span>Coach Austin C., ATC · Head Coach, FitClub CT</span><span>'+h(TD.localDate())+'</span></div>'
    +'</div>';
};

/* ink engine */
const INK={strokes:[],hist:[],redo:[],erBatch:null,tool:'pen',color:0,width:2.2,cur:null,penSeen:false,scale:1,ctx:null,canvas:null,id:null,rec:null,dirty:false,scrollTouch:null};
TD.ink=INK;
TD.encode=function(st){
  const o=[st.c,Math.round(st.w*10)];let px=0,py=0;
  st.pts.forEach(([x,y,p])=>{const X=Math.round(x*2),Y=Math.round(y*2);o.push(X-px,Y-py,Math.max(0,Math.min(9,Math.round(p*9))));px=X;py=Y;});
  return o;
};
TD.decode=function(a){
  if(!Array.isArray(a)||a.length<2)return null;
  const st={c:a[0]|0,w:(a[1]||22)/10,pts:[]};let x=0,y=0;
  for(let i=2;i+2<a.length;i+=3){x+=a[i];y+=a[i+1];st.pts.push([x/2,y/2,(a[i+2]||0)/9]);}
  return st;
};
TD.drawStroke=function(ctx,st){
  const P=st.pts; if(!P.length)return;
  ctx.strokeStyle=ctx.fillStyle=TD.COLORS[st.c]||TD.COLORS[0];
  ctx.lineCap='round';ctx.lineJoin='round';
  const wAt=p=>st.w*(0.55+0.9*(p==null?0.5:p));
  if(P.length===1){ctx.beginPath();ctx.arc(P[0][0],P[0][1],wAt(P[0][2])/2,0,Math.PI*2);ctx.fill();return;}
  for(let i=1;i<P.length;i++){
    const a=P[i-1],b=P[i];
    const m0=i>1?[(P[i-2][0]+a[0])/2,(P[i-2][1]+a[1])/2]:a;
    const m1=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    ctx.lineWidth=wAt((a[2]+b[2])/2);
    ctx.beginPath();ctx.moveTo(m0[0],m0[1]);ctx.quadraticCurveTo(a[0],a[1],m1[0],m1[1]);
    if(i===P.length-1)ctx.lineTo(b[0],b[1]);
    ctx.stroke();
  }
};
TD.redraw=function(){
  const c=INK.canvas,ctx=INK.ctx; if(!c||!ctx)return;
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height);
  ctx.setTransform(INK.k,0,0,INK.k,0,0);
  INK.strokes.forEach(st=>TD.drawStroke(ctx,st));
  if(INK.cur&&INK.tool==='pen')TD.drawStroke(ctx,INK.cur);
  TD.paintTools();
};
TD.layout=function(){
  const ov=document.getElementById('td-paper'); if(!ov)return;
  const scroll=ov.querySelector('.pp-scroll'), stage=ov.querySelector('.pp-stage'), sheet=ov.querySelector('.pp-sheet'), c=INK.canvas;
  const avail=Math.max(280,scroll.clientWidth-16);
  const sc=Math.min(1.25,avail/TD.W);
  INK.scale=sc;
  const H=Math.max(sheet.scrollHeight,sheet.offsetHeight);
  INK.H=H;
  sheet.style.transform='scale('+sc+')';
  stage.style.width=Math.round(TD.W*sc)+'px';
  stage.style.height=Math.round(H*sc)+'px';
  // backing store: crisp at this zoom, capped to stay under iOS canvas limits
  let k=Math.min(3,(window.devicePixelRatio||1)*sc);
  while(TD.W*k*H*k>15e6&&k>0.5)k-=0.1;
  INK.k=k;
  c.width=Math.round(TD.W*k);c.height=Math.round(H*k);
  c.style.width=TD.W+'px';c.style.height=H+'px';
  TD.redraw();
};
TD.pt=function(e){
  const r=INK.canvas.getBoundingClientRect();
  return [(e.clientX-r.left)/INK.scale,(e.clientY-r.top)/INK.scale,e.pointerType==='pen'?(e.pressure||0.5):0.5];
};
TD.eraseAt=function(x,y){
  const R=12;const gone=[];
  INK.strokes=INK.strokes.filter(st=>{
    const near=st.pts.some(([px,py])=>Math.abs(px-x)<R&&Math.abs(py-y)<R&&((px-x)*(px-x)+(py-y)*(py-y))<R*R);
    if(near)gone.push(st);
    return !near;
  });
  if(gone.length){(INK.erBatch=INK.erBatch||[]).push(...gone);INK.dirty=true;TD.redraw();}
};
TD.bindInk=function(){
  const c=INK.canvas, scroll=document.querySelector('#td-paper .pp-scroll');
  const active=new Map();
  c.addEventListener('pointerdown',e=>{
    if(e.pointerType==='pen')INK.penSeen=true;
    active.set(e.pointerId,e.pointerType);
    // once the Pencil has been used, fingers scroll (and a resting palm does nothing)
    if(e.pointerType==='touch'&&(INK.penSeen||active.size>1)){
      if(INK.cur&&INK.cur.touch){INK.cur=null;TD.redraw();}
      INK.scrollTouch={id:e.pointerId,y:e.clientY,top:scroll.scrollTop};
      e.preventDefault();return;
    }
    if(e.button>0&&e.pointerType==='mouse')return;
    e.preventDefault();
    try{c.setPointerCapture(e.pointerId);}catch(_){}
    const p=TD.pt(e);
    if(INK.tool==='eraser'){INK.erasing=e.pointerId;TD.eraseAt(p[0],p[1]);return;}
    INK.cur={c:INK.color,w:INK.width,pts:[p],pid:e.pointerId,touch:e.pointerType==='touch'};
    TD.redraw();
  },{passive:false});
  c.addEventListener('pointermove',e=>{
    if(INK.scrollTouch&&INK.scrollTouch.id===e.pointerId){scroll.scrollTop=INK.scrollTouch.top-(e.clientY-INK.scrollTouch.y);e.preventDefault();return;}
    if(INK.erasing===e.pointerId){const p=TD.pt(e);TD.eraseAt(p[0],p[1]);e.preventDefault();return;}
    if(!INK.cur||INK.cur.pid!==e.pointerId)return;
    e.preventDefault();
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    const P=INK.cur.pts;
    (evs.length?evs:[e]).forEach(ev=>{
      const p=TD.pt(ev), l=P[P.length-1];
      if(Math.abs(p[0]-l[0])+Math.abs(p[1]-l[1])<0.9)return;
      P.push(p);
    });
    // draw only the newest segment while the stroke is live
    const ctx=INK.ctx;ctx.setTransform(INK.k,0,0,INK.k,0,0);
    TD.drawStroke(ctx,{c:INK.cur.c,w:INK.cur.w,pts:P.slice(-3)});
  },{passive:false});
  const end=e=>{
    active.delete(e.pointerId);
    if(INK.scrollTouch&&INK.scrollTouch.id===e.pointerId){INK.scrollTouch=null;return;}
    if(INK.erasing===e.pointerId){INK.erasing=null;if(INK.erBatch&&INK.erBatch.length){INK.hist.push({erase:INK.erBatch});INK.redo=[];}INK.erBatch=null;TD.redraw();TD.queueSave();return;}
    if(!INK.cur||INK.cur.pid!==e.pointerId)return;
    if(e.type==='pointercancel'){INK.cur=null;TD.redraw();return;}
    const st={c:INK.cur.c,w:INK.cur.w,pts:INK.cur.pts};
    INK.cur=null;
    INK.strokes.push(st);INK.hist.push({add:st});INK.redo=[];INK.dirty=true;
    TD.redraw();TD.queueSave();
  };
  c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);
  c.addEventListener('contextmenu',e=>e.preventDefault());
};
TD.queueSave=function(){clearTimeout(TD._sq);TD._sq=setTimeout(TD.saveInk,700);};
TD.saveInk=function(){
  if(!INK.id||!INK.rec)return;
  if(!S.ink||typeof S.ink!=='object')S.ink={};
  const rec=INK.rec;
  rec.strokes=INK.strokes.map(TD.encode);
  rec.updated=Date.now();
  S.ink[INK.id]=rec;
  INK.dirty=false;
  save();
  const kb=Math.round(JSON.stringify(rec).length/1024);
  if(kb>400&&!TD._warned){TD._warned=true;toastMsg('This sheet is getting large ('+kb+' KB)');}
};
TD.tool=function(t,color){
  if(t==='pen'){INK.tool='pen';if(color!=null)INK.color=color;}
  else INK.tool='eraser';
  TD.paintTools();
};
TD.undo=function(){
  const a=INK.hist.pop(); if(!a)return;
  if(a.add)INK.strokes=INK.strokes.filter(x=>x!==a.add);
  else if(a.erase)INK.strokes=INK.strokes.concat(a.erase);
  INK.redo.push(a);INK.dirty=true;TD.redraw();TD.queueSave();
};
TD.redo=function(){
  const a=INK.redo.pop(); if(!a)return;
  if(a.add)INK.strokes.push(a.add);
  else if(a.erase){const set=new Set(a.erase);INK.strokes=INK.strokes.filter(x=>!set.has(x));}
  INK.hist.push(a);INK.dirty=true;TD.redraw();TD.queueSave();
};
TD.clearInk=function(){
  if(!INK.strokes.length)return;
  if(!confirm('Clear all writing on this sheet?'))return;
  INK.hist.push({erase:INK.strokes.slice()});INK.strokes=[];INK.redo=[];INK.dirty=true;TD.redraw();TD.queueSave();
};
TD.paintTools=function(){
  const ov=document.getElementById('td-paper'); if(!ov)return;
  ov.querySelectorAll('[data-tool]').forEach(b=>{
    const t=b.dataset.tool;
    b.classList.toggle('on',t==='eraser'?INK.tool==='eraser':(INK.tool==='pen'&&+t===INK.color));
  });
  const u=ov.querySelector('[data-act="undo"]'),r=ov.querySelector('[data-act="redo"]');
  if(u)u.disabled=!INK.hist.length;
  if(r)r.disabled=!INK.redo.length;
};
TD.openSheet=function(k){
  const u=TD.unitByKey(k); if(!u)return;
  const ns=u.ids.map(id=>TD.next(id)); const lead=ns.find(Boolean);
  if(!lead){toastMsg('No program loaded');return;}
  TD.mountCSS();
  const id=TD.sheetId(u,lead);
  const prev=S.ink&&S.ink[id];
  INK.id=id;
  INK.rec=prev?Object.assign({},prev):{id,date:TD.localDate(),title:u.name+' · '+TD.sessionTitle(lead),unit:u.key,athIds:u.ids.slice(),
    refs:u.ids.map((aid,i)=>ns[i]?{athId:aid,week:ns[i].w.week,day:ns[i].d.day}:null).filter(Boolean),strokes:[],done:false,created:Date.now()};
  INK.strokes=((prev&&prev.strokes)||[]).map(TD.decode).filter(Boolean);
  INK.hist=[];INK.redo=[];INK.cur=null;INK.unit=u;INK.ns=ns;
  let ov=document.getElementById('td-paper');
  if(!ov){ov=document.createElement('div');ov.id='td-paper';document.body.appendChild(ov);}
  const ico={
    back:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    eraser:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20H9L4 15a2 2 0 0 1 0-3l8-8a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8"/><path d="M7 9l8 8"/></svg>',
    undo:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
    redo:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></svg>'
  };
  const done=ns.filter(Boolean).every(n=>n.done);
  ov.innerHTML='<div class="pp-tools" role="toolbar" aria-label="Sheet tools">'
    +'<button onclick="TD.closeSheet()" aria-label="Back to Today">'+ico.back+'<span class="pp-lbl">Today</span></button>'
    +'<span class="pp-sp"></span>'
    +TD.COLORS.map((col,i)=>'<button data-tool="'+i+'" onclick="TD.tool(\'pen\','+i+')" aria-label="Pen '+['black','red','blue'][i]+'"><span class="pp-dot" style="background:'+col+';box-shadow:0 0 0 2px #f4f1ec33"></span></button>').join('')
    +'<button data-tool="eraser" onclick="TD.tool(\'eraser\')" aria-label="Eraser">'+ico.eraser+'</button>'
    +'<button data-act="undo" onclick="TD.undo()" aria-label="Undo">'+ico.undo+'</button>'
    +'<button data-act="redo" onclick="TD.redo()" aria-label="Redo">'+ico.redo+'</button>'
    +'<button onclick="TD.clearInk()">Clear</button>'
    +'<button class="pp-fin" onclick="TD.finish()">'+(done?'Saved':'Finish')+'</button>'
    +'</div>'
    +'<div class="pp-scroll"><div class="pp-stage"><div class="pp-sheet">'+TD.sheetHtml(u,ns)+'<canvas aria-label="Writing layer"></canvas></div></div></div>';
  ov.hidden=false;document.body.classList.add('sv-lock');
  INK.canvas=ov.querySelector('canvas');INK.ctx=INK.canvas.getContext('2d');
  INK.tool='pen';
  TD.bindInk();
  TD.layout();
  // web fonts can change the sheet height after first paint
  try{if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(INK.canvas&&document.getElementById('td-paper'))TD.layout();});}catch(e){}
  if(!TD._rz){TD._rz=true;window.addEventListener('resize',()=>{if(document.getElementById('td-paper'))TD.layout();});}
};
TD.closeSheet=function(){
  clearTimeout(TD._sq);if(INK.dirty)TD.saveInk();
  const ov=document.getElementById('td-paper');if(ov)ov.remove();
  document.body.classList.remove('sv-lock');
  INK.canvas=null;INK.ctx=null;
  if(S.page==='today')TD.render();
};
TD.finish=function(){
  const u=INK.unit, ns=INK.ns||[]; if(!u)return;
  clearTimeout(TD._sq);
  const date=TD.localDate();
  let n=0;
  u.ids.forEach((id,i)=>{
    const x=ns[i]; if(!x)return;
    const p=S.programs[id]; if(!p)return;
    if(!Array.isArray(p.sessionLog))p.sessionLog=[];
    const has=p.sessionLog.some(e=>e.date===date&&e.week===x.w.week&&e.day===x.d.day);
    if(!has){
      p.sessionLog.push({date,week:x.w.week,day:x.d.day,source:'paper',sheet:INK.id});
      if(!S.sessions[id])S.sessions[id]=[];
      S.sessions[id].push({date,notes:'Paper sheet W'+x.w.week+' '+x.d.day+': '+TD.sessionTitle(x)});
    }
    n++;
  });
  if(INK.rec)INK.rec.done=true;
  TD.saveInk();
  toastMsg('Session saved'+(n>1?' for '+n+' athletes':''));
  TD.closeSheet();
};

/* ---------- wiring ---------- */
TD.install=function(){
  const nav=document.getElementById('nav'), pages=document.getElementById('pages');
  if(!nav||!pages||typeof go!=='function')return false;
  TD.installSync();
  TD.mountCSS();TD.mountPage();
  if(typeof pageInits==='object')pageInits.today=TD.render;
  // the TODAY tab (data-page="dash") opens this page; the old dashboard is under Everything else
  const _go=window.go;
  window.go=function(p){
    if(p==='dash'&&!TD._allowDash)p='today';
    TD._allowDash=false;
    const r=_go.call(this,p);
    if(p==='today'){
      document.querySelectorAll('#nav .tab').forEach(t=>t.classList.toggle('active',t.dataset.page==='dash'));
    }
    return r;
  };
  const start=S.page;
  if(!start||start==='dash'||start==='today')go('today');
  console.log('%c[TD] Today + paper sheet v'+TD.ver,'color:#e13b31');
  return true;
};
const boot=()=>{if(!TD.install())setTimeout(boot,300);};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,600));else setTimeout(boot,600);
})();
