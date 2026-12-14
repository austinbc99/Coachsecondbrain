/* ═══════════════ PAPER SHEET — Duke layout, still editable (Dec 14 2026) ═══════════════
   Redraws the iPad session sheet (Today → Start) in the college summer-sheet style:
   weeks across (the 4-week window holding this week; today's week highlighted), block bands,
   warm-up strip, Sleep / BW check-in row, RPE chart. No branding.
   Editing works exactly as before: the ink canvas sits over the sheet, and the writing lanes
   keep the same cells (td.ps-lane, one per athlete + a Notes lane), row codes (td.ps-code),
   footer rows (.ps-frow) and notes box (.ps-notes) that the Type layer and Finish read.
   Groups of 3+ show this week only so their lanes stay wide enough to write in. */
(function(){
const PD=window.PD={ver:'1.0'};
const h=v=>String(v==null?'':v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const key=n=>String(n||'').toLowerCase().replace(/\s+/g,' ').trim();
const BAND={'Speed / COD':'Speed / COD','Plyo / Reactive':'Plyo / Reactive','Throw / Power':'Throw / Power',
  'Primary Strength':'Strength','Accessory':'Accessory','Conditioning':'Conditioning','Post Work':'Post Work'};
const RPE=[['10','Max'],['9','1 left'],['8','2 left'],['7','3 left'],['6','4+ left'],['5','Easy']];

PD.CSS=`
#td-paper .pd .ps-head h2{font:800 28px/1.05 'Helvetica Neue',Helvetica,Arial,sans-serif;text-transform:uppercase;letter-spacing:.4px;}
#td-paper .pd .ps-head{border-bottom:2.5px solid #111;}
#td-paper .pd .pd-day{text-align:right;font:600 11px 'Helvetica Neue',Helvetica,Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#333;}
#td-paper .pd .pd-day b{display:block;font-size:20px;letter-spacing:1.5px;color:#111;}
#td-paper .pd .pd-warm{border:1.5px solid #111;border-top:none;padding:6px 8px;font-size:12px;line-height:1.5;}
#td-paper .pd .pd-warm b{display:inline-block;background:#111;color:#fff;padding:1px 7px;margin-right:8px;font-size:10px;letter-spacing:1.2px;text-transform:uppercase;}
#td-paper .pd table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:10px;}
#td-paper .pd th,#td-paper .pd td{border:1px solid #111;padding:3px 4px;vertical-align:middle;}
#td-paper .pd thead th{background:#111;color:#fff;font:700 10px 'Helvetica Neue',Helvetica,Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;text-align:center;}
#td-paper .pd thead th span{display:block;font-weight:400;font-size:8.5px;opacity:.8;}
#td-paper .pd thead th.cur{background:#a3271f;}
#td-paper .pd thead th.ln{background:#3a3a3a;}
#td-paper .pd thead th.ex{text-align:left;}
#td-paper .pd tbody tr{height:48px;}
#td-paper .pd tbody tr.ps-blk{height:24px;}
#td-paper .pd tr.ps-blk td{height:auto;padding:3px 7px;background:#e6e3dc;border-bottom:1px solid #111;font:700 10px 'Helvetica Neue',Helvetica,Arial,sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:#111;}
#td-paper .pd td.ps-code{font:700 13px 'Helvetica Neue',Helvetica,Arial,sans-serif;color:#111;text-align:center;}
#td-paper .pd td.ps-ex{font:700 13px/1.25 'Helvetica Neue',Helvetica,Arial,sans-serif;}
#td-paper .pd td.pd-rest{font:11px 'DM Mono',var(--mono),monospace;text-align:center;color:#333;}
#td-paper .pd td.pd-wk{font:11px/1.3 'DM Mono',var(--mono),monospace;text-align:center;color:#555;}
#td-paper .pd td.pd-wk b{display:block;font-size:12px;color:#222;font-weight:600;}
#td-paper .pd td.pd-wk i{font-style:normal;display:block;font-size:10px;}
#td-paper .pd td.pd-wk.cur{background:#fbeeea;color:#111;}
#td-paper .pd td.pd-wk.cur b{font-size:13.5px;color:#111;}
#td-paper .pd td.pd-wk.off{color:#aaa;background:#f1efe9;}
#td-paper .pd td.ps-lane{border-left:1.5px solid #111;background:#fff;}
#td-paper .pd tr.pd-chk{height:40px;}
#td-paper .pd tr.pd-chk td.ps-ex{font-weight:600;color:#555;}
#td-paper .pd tr.pd-chk small{display:block;font:10px 'DM Mono',var(--mono),monospace;color:#999;}
#td-paper .pd .pd-rpe{margin-top:16px;border:1.5px solid #111;padding:6px 8px;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;}
#td-paper .pd .pd-rpe b{width:100%;font-size:10px;letter-spacing:1.4px;text-transform:uppercase;}
#td-paper .pd .pd-rpe em{font-style:normal;font-weight:800;margin-right:4px;}
#td-paper .pd .ps-sign{display:none;}
`;

function weekWindow(p,wi){
  // same 4-week window the printed sheet uses (a phase change or assessment week starts a new one)
  const wd=p.weeks_data||[];
  const names=w=>new Set([].concat(...(w.days||[]).map(d=>[].concat(...(d.sessions||[]).map(s=>(s.exercises||[])
    .filter(e=>!/^(Movement Prep|Post Work|Throw \/ Power)$/.test(e.block||'')&&e.src!=='upgrade').map(e=>key(e.name)))))));
  const segs=[[0]];
  for(let i=1;i<wd.length;i++){
    const a=names(wd[i-1]),b=names(wd[i]);let n=0;a.forEach(x=>{if(b.has(x))n++;});
    const ov=Math.min(a.size,b.size)?n/Math.min(a.size,b.size):1;
    const as=w=>/assess/i.test(w.phase||'');
    if(ov<0.3||as(wd[i])||as(wd[i-1]))segs.push([i]);else segs[segs.length-1].push(i);
  }
  for(const s of segs)for(let c=0;c<s.length;c+=4){const g=s.slice(c,c+4);if(g.includes(wi))return g;}
  return [wi];
}

function cell(ex){
  if(!ex)return null;
  const sr=[ex.sets,ex.reps].filter(x=>x!=null&&String(x).trim()!=='').join(' × ');
  const ld=[ex.weight,ex.rpe&&!/rpe/i.test(String(ex.weight||''))?'RPE '+ex.rpe:''].filter(Boolean).join(' · ');
  return '<b>'+h(sr)+'</b>'+(ld?h(ld):'')+(ex.tempo&&!/^x$/i.test(ex.tempo)?'<i>'+h(ex.tempo)+'</i>':'');
}

PD.sheetHtml=function(u,ns){
  const lead=ns.find(Boolean);
  const mem=u.ids.map((id,i)=>({a:(typeof ath==='function'?ath(id):S.athletes.find(x=>x.id===id)),n:ns[i]})).filter(m=>m.a);
  const p=lead.p, wd=p.weeks_data||[];
  const wins=mem.length>2?[lead.wi]:weekWindow(p,lead.wi);
  const all=TD.exercises(lead);
  const warm=all.filter(r=>(r.ex.block||'')==='Movement Prep');
  const rows=TD.letter(all.filter(r=>(r.ex.block||'')!=='Movement Prep'));
  const exIn=(wi,name)=>{
    const d=(wd[wi]&&wd[wi].days||[])[lead.di];if(!d)return null;
    for(const s of (d.sessions||[]))for(const e of (s.exercises||[]))if(e&&!e.skip&&key(e.name)===key(name))return e;
    return null;
  };
  const exFor=(m,r)=>{
    if(!m.n)return null;
    const list=TD.exercises(m.n);
    const same=list.find(x=>x.s.type===r.s.type&&x.ei===r.ei&&x.ex.name===r.ex.name)||list.find(x=>x.ex.name===r.ex.name);
    return same?same.ex:null;
  };
  // widths: code 30 · exercise · rest 46 · weeks · lanes (athletes) · notes
  const nW=wins.length, many=nW>1;
  const wkW=many?78:120, laneW=mem.length>2?Math.max(54,Math.floor((800-30-200-46-wkW-110)/mem.length)):(many?96:150), notesW=many?96:130;
  const cols='<col style="width:30px"><col><col style="width:46px">'+wins.map(()=>'<col style="width:'+wkW+'px">').join('')
    +mem.map(()=>'<col style="width:'+laneW+'px">').join('')+'<col style="width:'+notesW+'px">';
  const span=3+nW+mem.length+1;
  const head='<tr><th></th><th class="ex">Exercise</th><th>Rest</th>'
    +wins.map(wi=>'<th class="'+(wi===lead.wi?'cur':'')+'">Week '+h(wd[wi].week)+(wd[wi].phase?'<span>'+h(wd[wi].phase)+'</span>':'')+'</th>').join('')
    +mem.map(m=>'<th class="ln">'+h(m.a.first)+'<span>Wt / reps</span></th>').join('')+'<th class="ln">Notes</th></tr>';
  let body='<tr class="pd-chk"><td class="ps-code"></td><td class="ps-ex">Check-in<small>Sleep h · BW lb</small></td><td class="pd-rest"></td>'
    +wins.map(()=>'<td class="pd-wk off"></td>').join('')+mem.map(()=>'<td class="ps-lane"></td>').join('')+'<td class="ps-lane"></td></tr>';
  let prev=null;
  rows.forEach(r=>{
    const band=BAND[r.block]||r.block;
    if(band!==prev){body+='<tr class="ps-blk"><td colspan="'+span+'">'+h(band)+'</td></tr>';prev=band;}
    const code=r.ex.pair&&/^[A-Z]\d+$/.test(r.ex.pair)?r.ex.pair:r.code;
    body+='<tr><td class="ps-code">'+h(code)+'</td><td class="ps-ex">'+h(r.ex.name)+'</td><td class="pd-rest">'+h(r.ex.rest&&r.ex.rest!=='—'?r.ex.rest:'')+'</td>'
      +wins.map(wi=>{
        const e=wi===lead.wi?r.ex:exIn(wi,r.ex.name);const c=cell(e);
        return '<td class="pd-wk'+(wi===lead.wi?' cur':'')+(c?'':' off')+'">'+(c||'—')+'</td>';
      }).join('')
      +mem.map((m,mi)=>{
        if(mi===0||!m.n)return '<td class="ps-lane"></td>';
        const ex=exFor(m,r);if(!ex)return '<td class="ps-lane"><small>not in her session</small></td>';
        const a=cell(ex),b=cell(r.ex);
        return '<td class="ps-lane">'+(a!==b?'<small>'+h([[ex.sets,ex.reps].filter(Boolean).join(' × '),ex.weight].filter(Boolean).join(' · '))+'</small>':'')+'</td>';
      }).join('')
      +'<td class="ps-lane"></td></tr>';
  });
  const s0=(lead.d.sessions||[])[0]||{};
  const adj=TD.adjOf(lead);
  const warmLine=[s0.warmup].concat(warm.map(r=>r.ex.name+(r.ex.reps&&r.ex.reps!=='—'?' '+((r.ex.sets&&r.ex.sets!=='1')?r.ex.sets+' × ':'')+r.ex.reps:''))).filter(Boolean).map(h).join(' &nbsp;·&nbsp; ');
  const day=/^session$/i.test(lead.d.day||'')?'Day '+(lead.di+1):lead.d.day;
  return '<div class="ps-in pd">'
    +'<div class="ps-head"><div><h2>'+h(u.name)+'</h2><div class="ps-s">'+h(TD.sessionTitle(lead))+'</div>'
    +'<div class="ps-m">'+h(['WEEK '+lead.w.week,lead.w.phase].filter(Boolean).join(' · ').toUpperCase())+'</div></div>'
    +'<div class="pd-day"><b>'+h(day)+'</b>'+h(new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}))+'</div></div>'
    +(warmLine?'<div class="pd-warm"><b>Warm-up / movement prep</b>'+warmLine+'</div>':'')
    +(adj&&adj.ctx!=='OFF'&&window.RX&&RX.gm&&RX.gm.CTX[adj.ctx]?'<div class="ps-line"><b>Adjusted</b> &nbsp;'+h(RX.gm.CTX[adj.ctx].label)+'</div>':'')
    +'<table><colgroup>'+cols+'</colgroup><thead>'+head+'</thead><tbody>'+body+'</tbody></table>'
    +'<div class="pd-rpe"><b>RPE · last set of each lift at 7–8</b>'+RPE.map(x=>'<span><em>'+x[0]+'</em>'+x[1]+'</span>').join('')+'</div>'
    +'<div class="ps-foot">'
      +'<div class="ps-frow"><span>Session RPE</span>'+mem.map(m=>'<div>'+h(m.a.first)+'</div>').join('')+'</div>'
      +'<div class="ps-frow"><span>Minutes</span>'+mem.map(m=>'<div>'+h(m.a.first)+'</div>').join('')+'</div>'
    +'</div>'
    +'<div class="ps-notes"><span>NOTES</span><div></div></div>'
    +'</div>';
};

PD.install=function(){
  if(!window.TD||typeof TD.sheetHtml!=='function'||typeof TD.exercises!=='function'||typeof TD.letter!=='function')return false;
  if(PD._done)return true;PD._done=true;
  PD._old=TD.sheetHtml;
  TD.sheetHtml=function(u,ns){
    try{const lead=(ns||[]).find(Boolean);if(lead&&lead.p&&Array.isArray(lead.p.weeks_data))return PD.sheetHtml(u,ns);}
    catch(e){console.warn('[PD] sheet',e);}
    return PD._old.apply(this,arguments);
  };
  if(!document.getElementById('pd-css')){const st=document.createElement('style');st.id='pd-css';st.textContent=PD.CSS;document.head.appendChild(st);}
  console.log('%c[PD] Paper sheet, Duke layout v'+PD.ver,'font-weight:bold');
  return true;
};
(function boot(n){if(!PD.install()&&n<60)setTimeout(()=>boot(n+1),500);})(0);
})();
