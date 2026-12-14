/* ═══════════════ DUKE SHEET — program print in the college summer-sheet layout ═══════════════
   One landscape page per training day, up to 4 weeks side by side (a 6-week block prints
   weeks 1–4 on page one and 5–6 on page two). Warm-up strip on top, blocks down the page,
   per week: Sets · Reps · Load · Wt (blank, written in at the session). RPE chart at the
   bottom. Plain: no branding, no cues or why-text on the sheet.
   Overrides PB.printProgram; DUKE.html() is pure so it can be tested outside the app. */
(function(){
const DUKE=window.DUKE={ver:'1.3'};
const esc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const key=n=>String(n||'').toLowerCase().replace(/\s+/g,' ').trim();
const PER_PAGE=4;
const BAND={'Speed / COD':'Speed / COD','Plyo / Reactive':'Plyo / Reactive','Throw / Power':'Throw / Power',
  'Primary Strength':'Strength','Accessory':'Accessory','Conditioning':'Conditioning'};
const RPE=[['10','Max effort, nothing left'],['9','1 rep left'],['8','2 reps left'],['7','3 reps left, fast'],
  ['6','4+ reps left'],['5','Easy, warm-up weight']];

function chunks(arr,n){const o=[];for(let i=0;i<arr.length;i+=n)o.push(arr.slice(i,i+n));return o;}

/* rows for one training day across a set of weeks: one row per distinct exercise, in session
   order. An exercise that only some weeks have (a retest swap) folds into the row it replaces
   when that row is missing in those weeks and shares its letter; the swap's name is noted
   under the row ("Wk 4: 10 yd Sprint — Test"). Otherwise a missing week prints a dash. */
function dayRows(weeks,di,si){
  const rows=[],warm=[],seen={};
  weeks.forEach((w,wi)=>{
    const d=(w.days||[])[di]; const s=d&&(d.sessions||[])[si]; if(!s)return;
    (s.exercises||[]).forEach(ex=>{
      const k=key(ex.name);
      if((ex.block||'')==='Movement Prep'){
        let x=warm.find(x=>key(x.ex.name)===k);
        if(!x){x={ex,wk:[]};warm.push(x);} x.wk.push(w.week);return;}
      if(!seen[k]){seen[k]={ex,block:ex.block||'',pair:ex.pair||'',cells:new Array(weeks.length).fill(null),swaps:[]};rows.push(seen[k]);}
      seen[k].cells[wi]=ex;
    });
  });
  const has=(r,i)=>!!r.cells[i];
  for(let i=rows.length-1;i>=0;i--){
    const o=rows[i];
    const host=rows.find(r=>r!==o&&r.pair===o.pair&&r.block===o.block&&o.cells.every((c,wi)=>!c||!has(r,wi)));
    if(!host||rows.indexOf(host)>i)continue;
    o.cells.forEach((c,wi)=>{if(c){host.cells[wi]=c;host.swaps.push('Wk '+weeks[wi].week+': '+c.name);}});
    rows.splice(i,1);
  }
  const order=r=>(r.pair||'Z9');
  rows.sort((a,b)=>order(a).localeCompare(order(b),undefined,{numeric:true}));
  return {rows,warm,all:weeks.length};
}

function sessTitle(weeks,di,si){
  const t=[];weeks.forEach(w=>{const s=((w.days||[])[di]||{}).sessions;const x=s&&s[si];if(x&&x.type&&!t.includes(x.type))t.push(x.type);});
  return t[0]||'';
}

function page(p,name,weeks,di,si,pageNo,pages){
  let day=((weeks[0].days||[])[di]||{}).day||'';
  if(!day||/^session$/i.test(day))day='Day '+(di+1);
  const {rows,warm,all}=dayRows(weeks,di,si);
  const hasTempo=rows.some(r=>r.cells.some(c=>c&&c.tempo));
  const cols=hasTempo?5:4;
  const wkHead=weeks.map(w=>'<th class="wk" colspan="'+cols+'">Week '+esc(w.week)+(w.phase?'<span>'+esc(w.phase)+'</span>':'')+'</th>').join('');
  const subHead=weeks.map(()=>'<th class="c">Sets</th><th class="c">Reps</th><th class="c">Load</th>'+(hasTempo?'<th class="c">Tempo</th>':'')+'<th class="c wt">Wt</th>').join('');
  let prevBand=null;
  const body=rows.map(r=>{
    const band=BAND[r.block]||r.block||'';
    let hdr='';
    if(band!==prevBand){hdr='<tr class="band"><td colspan="'+(3+weeks.length*cols)+'">'+esc(band)+'</td></tr>';prevBand=band;}
    const rest=(r.cells.find(c=>c&&c.rest&&c.rest!=='—')||{}).rest||'';
    return hdr+'<tr><td class="ord">'+esc(r.pair)+'</td><td class="exn">'+esc(r.ex.name)+(r.swaps.length?'<div class="swap">'+r.swaps.map(esc).join('<br>')+'</div>':'')+'</td><td class="rest">'+esc(rest)+'</td>'
      +r.cells.map(c=>c
        ?'<td class="c">'+esc(c.sets)+'</td><td class="c">'+esc(c.reps)+'</td><td class="c ld">'+esc(c.weight)+'</td>'
          +(hasTempo?'<td class="c">'+esc(c.tempo)+'</td>':'')+'<td class="c wt"></td>'
        :'<td class="c off" colspan="'+cols+'">—</td>').join('')+'</tr>';
  }).join('');
  const warmLine=warm.map(x=>{const w=x.ex;return (x.wk.length<all?'<i>Wk '+x.wk.join(', ')+':</i> ':'')+esc(w.name)
    +(w.reps&&w.reps!=='—'?' '+esc(w.sets&&w.sets!=='1'?w.sets+' × ':'')+esc(w.reps):'');}).join(' &nbsp;·&nbsp; ');
  return '<section class="page">'
    +'<header><div><h1>'+esc(name)+'</h1><div class="src">'+esc(p.source||p.goal||'Program')+'</div></div>'
    +'<div class="day"><b>'+esc(day)+'</b>'+esc(sessTitle(weeks,di,si))+(pages>1?'<i>Page '+pageNo+' of '+pages+'</i>':'')+'</div></header>'
    +(warmLine?'<div class="warm"><b>Warm-up / movement prep</b>'+warmLine+'</div>':'')
    +'<table><thead><tr><th class="ord" rowspan="2"></th><th class="exh" rowspan="2">Exercise</th><th class="rest" rowspan="2">Rest</th>'+wkHead+'</tr>'
    +'<tr>'+subHead+'</tr></thead><tbody>'
    +'<tr class="chk"><td class="ord"></td><td class="exn">Check-in</td><td class="rest"></td>'+weeks.map(()=>'<td colspan="'+cols+'">Sleep ____ h &nbsp; BW ____ lb</td>').join('')+'</tr>'
    +body+'</tbody></table>'
    +'<footer><div class="rpe"><b>RPE</b>'+RPE.map(x=>'<span><em>'+x[0]+'</em>'+x[1]+'</span>').join('')
    +'<span class="tip">Last set of each lift at RPE 7–8</span></div>'
    +((p.rules||[]).length?'<div class="rules"><b>Rules</b>'+p.rules.map(esc).join('<br>')+'</div>':'')
    +'</footer></section>';
}

DUKE.css=function(){return ''
  +'@page{size:letter landscape;margin:9mm;}'
  +'*{box-sizing:border-box;} html,body{background:#fff;color:#111;margin:0;}'
  +'body{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;font-size:9px;}'
  +'.page{page-break-after:always;padding:2px;} .page:last-child{page-break-after:auto;}'
  +'header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.5px solid #111;padding-bottom:5px;}'
  +'h1{font-size:17px;margin:0;text-transform:uppercase;letter-spacing:.5px;}'
  +'.src{font-size:9px;text-transform:uppercase;letter-spacing:1.2px;color:#444;margin-top:2px;}'
  +'.day{text-align:right;font-size:10px;text-transform:uppercase;letter-spacing:1px;}'
  +'.day b{display:block;font-size:15px;letter-spacing:1.5px;} .day i{display:block;font-style:normal;color:#666;font-size:8px;}'
  +'.warm i{font-style:normal;font-weight:700;} .warm{border:1.5px solid #111;border-top:none;padding:4px 6px;font-size:8.5px;line-height:1.5;}'
  +'.warm b{display:inline-block;background:#111;color:#fff;padding:1px 6px;margin-right:8px;font-size:7.5px;letter-spacing:1.2px;text-transform:uppercase;}'
  +'table{width:100%;border-collapse:collapse;margin-top:6px;table-layout:fixed;}'
  +'th,td{border:1px solid #111;padding:1.5px 3px;vertical-align:middle;}'
  +'thead th{background:#111;color:#fff;font-size:7.5px;letter-spacing:1px;text-transform:uppercase;font-weight:700;}'
  +'th.wk{font-size:9px;} th.wk span{display:block;font-size:7px;letter-spacing:1.2px;opacity:.8;font-weight:400;}'
  +'thead tr:nth-child(2) th{background:#d9d9d9;color:#111;}'
  +'th.ord,td.ord{width:24px;text-align:center;font-weight:700;} th.exh{width:21%;text-align:left;} th.rest,td.rest{width:38px;text-align:center;}'
  +'td.exn{font-weight:700;font-size:8.3px;line-height:1.2;} .swap{font-weight:400;font-style:italic;font-size:7px;color:#333;} td.rest{font-size:7.5px;}'
  +'td.c{text-align:center;font-size:8px;} td.ld{font-size:7.5px;} td.wt{width:30px;background:#fff;}'
  +'thead th.wt{background:#bdbdbd;} td.off{color:#999;background:#f2f2f2;}'
  +'tr.band td{background:#e6e6e6;font-weight:700;font-size:7px;letter-spacing:1.6px;text-transform:uppercase;padding:1px 6px;}'
  +'tbody tr{height:16px;} tr.chk td{font-size:7.5px;color:#333;text-align:center;} tr.chk td.exn{text-align:left;}'
  +'footer{display:flex;gap:10px;margin-top:5px;font-size:7.5px;}'
  +'.rpe{flex:1.2;border:1.5px solid #111;padding:4px 6px;display:flex;flex-wrap:wrap;gap:3px 12px;align-items:center;}'
  +'.rpe b,.rules b{display:block;width:100%;font-size:7.5px;letter-spacing:1.4px;text-transform:uppercase;}'
  +'.rpe em{font-style:normal;font-weight:700;margin-right:3px;} .rpe .tip{width:100%;font-weight:700;}'
  +'.rules{flex:1.4;border:1.5px solid #111;padding:3px 6px;line-height:1.35;font-size:7px;}'
  +'@media screen{body{background:#888;padding:12px;} .page{background:#fff;width:11in;min-height:8.5in;margin:0 auto 12px;padding:9mm;}}';
};

DUKE.html=function(p,name){
  const wd=p.weeks_data||[];
  if(!wd.length)return '';
  // a week that shares under 30% of its exercises with the next one (an assessment or test
  // week built differently) gets its own sheet instead of being tangled into the block's grid
  const names=w=>new Set([].concat(...(w.days||[]).map(d=>[].concat(...(d.sessions||[]).map(s=>(s.exercises||[])
    .filter(e=>!/^(Movement Prep|Post Work|Throw \/ Power)$/.test(e.block||'')&&e.src!=='upgrade').map(e=>key(e.name)))))));
  const segs=[[wd[0]]];
  for(let i=1;i<wd.length;i++){
    const a=names(wd[i-1]),b=names(wd[i]);let n=0;a.forEach(x=>{if(b.has(x))n++;});
    const ov=Math.min(a.size,b.size)?n/Math.min(a.size,b.size):1;
    const asses=w=>/assess/i.test(w.phase||'');
    if(ov<0.3||asses(wd[i])||asses(wd[i-1]))segs.push([wd[i]]);else segs[segs.length-1].push(wd[i]);
  }
  const groups=[].concat(...segs.map(s=>chunks(s,PER_PAGE)));
  const out=[];
  const nDays=Math.max(...wd.map(w=>(w.days||[]).length));
  for(let di=0;di<nDays;di++){
    const nS=Math.max(...wd.map(w=>(((w.days||[])[di]||{}).sessions||[]).length));
    for(let si=0;si<nS;si++)groups.forEach((g,gi)=>out.push(page(p,name,g,di,si,gi+1,groups.length)));
  }
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light">'
    +'<title>'+esc(name)+' — Program</title><style>'+DUKE.css()+'</style></head><body>'+out.join('')+'</body></html>';
};

if(window.PB){
  PB.printProgram=function(athId){
    const p=S.programs[athId];if(!p)return;
    const ath=S.athletes.find(a=>a.id===athId);
    const name=ath?(typeof an==='function'?an(ath):((ath.first||'')+' '+(ath.last||''))):(p.athName||'Program');
    const win=window.open('','_blank');
    if(!win){toast('Popup blocked — allow popups to print');return;}
    win.document.write(DUKE.html(p,name));
    win.document.close();
    setTimeout(()=>{try{win.print();}catch(e){}},350);
  };
}
console.log('%cCoach OS Duke sheet v'+DUKE.ver+' loaded','font-weight:bold');
})();
