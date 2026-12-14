/* film-library-dropin.js — FILM LIBRARY (Dec 14 2026)
   Every clip Austin sends in chat is graded by Claude (pose → angles → rubric v1) and committed to
   film/ in this repo: film/index.json, film/<athId>/<clip>.json, key-frame JPGs with skeleton + angles.
   This view shows each athlete's clips, newest first, never capped. Austin's grade is the label:
   he can confirm/override here (saved to S.filmGrades, syncs with the roster) or in chat (committed
   to the repo). "Export dataset" downloads the labelled rows for the speed app, with both merged. */
(function(){
if(window.FL)return;
const FL=window.FL={ver:'1.0',idx:null,err:null,open:{}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MOVES={accel:'Acceleration 0–10',maxv:'Max velocity (fly)',cod:'Change of direction',lift:'Lift rep check'};
const GC={A:'#2e9e5b',B:'#5c9e2e',C:'#c9a227',D:'#d9822b',F:'#d64545'};
const persist=()=>{try{if(typeof save==='function')save();}catch(e){}};
const store=()=>{if(typeof S!=='object')return {};if(!S.filmGrades)S.filmGrades={};return S.filmGrades;};

FL.load=function(force){
  if(FL.idx&&!force)return Promise.resolve(FL.idx);
  return fetch('film/index.json?ts='+Date.now(),{cache:'no-store'})
    .then(r=>r.ok?r.json():{clips:[]}).then(j=>{FL.idx=j;FL.err=null;return j;})
    .catch(e=>{FL.err='Library offline';FL.idx=FL.idx||{clips:[]};return FL.idx;});
};
/* Austin's grade wins: in-app call (newest) over the repo's coach field */
FL.final=function(c){
  const loc=store()[c.id], rep=c.coach;
  if(loc&&(!rep||String(loc.date||'')>=String(rep.date||'')))return Object.assign({src:'app'},loc);
  return rep?Object.assign({src:'repo'},rep):null;
};
FL.setGrade=function(id,g){
  const st=store();
  if(g===null){delete st[id];}
  else{const note=(document.getElementById('fl-note-'+id)||{}).value||'';
    st[id]={grade:g,note,date:(typeof HX==='object'&&HX.today)?HX.today():new Date().toISOString().slice(0,10)};}
  persist(); FL.render();
};
FL.clips=function(athId){
  const cs=(FL.idx&&FL.idx.clips)||[];
  return athId?cs.filter(c=>c.athId===athId):cs;
};

function gradeChip(g,sub){
  if(!g)return '<span style="color:var(--muted,#888);font-size:12px">—</span>';
  return '<span style="display:inline-block;min-width:26px;text-align:center;padding:2px 7px;border-radius:6px;font-weight:700;color:#fff;background:'+(GC[g]||'#666')+'">'+g+'</span>'+(sub?'<span style="font-size:11px;color:var(--muted,#888);margin-left:4px">'+esc(sub)+'</span>':'');
}
function checksTable(a){
  const rows=(a&&a.checks||[]).map(k=>{
    const dot=k.pts==null?'<span style="color:#888">n/a</span>':['','<b style="color:#d64545">●</b>','<b style="color:#c9a227">●</b>','<b style="color:#2e9e5b">●</b>'][k.pts];
    return '<tr><td style="padding:3px 6px">'+dot+'</td><td style="padding:3px 6px">'+esc(k.label)+'</td><td style="padding:3px 6px;white-space:nowrap">'+(k.value==null?'–':esc(k.value)+' '+esc(k.unit))+'</td><td style="padding:3px 6px;color:var(--muted,#888);white-space:nowrap">'+esc(k.target)+'</td></tr>';
  }).join('');
  return '<table style="width:100%;font-size:12px;border-collapse:collapse">'+rows+'</table>';
}
function trend(clips){
  const by={};
  clips.slice().reverse().forEach(c=>{(by[c.move]=by[c.move]||[]).push(c);});
  return Object.keys(by).map(m=>{
    const last=by[m].slice(-8);
    return '<div style="display:flex;align-items:center;gap:6px;margin:3px 0;flex-wrap:wrap"><span style="width:150px;font-size:12px">'+esc(MOVES[m]||m)+'</span>'+
      last.map(c=>{const f=FL.final(c);const g=f?f.grade:(c.auto&&c.auto.grade);return '<span title="'+esc(c.date)+(f?' · your grade':' · draft')+'" style="opacity:'+(f?1:.45)+'">'+gradeChip(g)+'</span>';}).join('')+'</div>';
  }).join('');
}
function clipCard(c){
  const f=FL.final(c), a=c.auto||{}, open=FL.open[c.id];
  const q=c.quality||{};
  const warn=(q.confidence==='low'||(q.tracked_pct!=null&&q.tracked_pct<70))?'<div style="font-size:11px;color:#d9822b">Low-confidence draft (tracked '+q.tracked_pct+'% of frames, '+(a.measured||0)+'/'+(a.total||0)+' checks measured'+(q.fps&&q.fps<50?', '+q.fps+' fps':'')+'). Your eye decides this one.</div>':'';
  const btns='ABCDF'.split('').map(g=>'<button class="btn" style="padding:3px 9px;font-size:12px;'+(f&&f.grade===g?'background:'+GC[g]+' !important;color:#fff !important;border-color:'+GC[g]+' !important;':'')+'" onclick="FL.setGrade(\''+c.id+'\',\''+g+'\')">'+g+'</button>').join('');
  return '<div class="card" style="padding:10px;margin:8px 0">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer" onclick="FL.open[\''+c.id+'\']=!FL.open[\''+c.id+'\'];FL.render()">'+
      '<div><div style="font-weight:600">'+esc(MOVES[c.move]||c.move)+(c.view==='front'?' · front':'')+'</div><div style="font-size:12px;color:var(--muted,#888)">'+esc(c.date)+(c.athName?' · '+esc(c.athName):'')+'</div></div>'+
      '<div style="text-align:right;font-size:12px">Draft '+gradeChip(a.grade,a.score!=null?a.score:'')+'<br>Yours '+(f?gradeChip(f.grade,f.src==='app'?'':''):'<span style="color:#d9822b">to confirm</span>')+'</div>'+
    '</div>'+
    (open?('<div style="margin-top:8px">'+warn+
      '<div style="display:flex;gap:6px;overflow-x:auto;margin:6px 0">'+(c.frames||[]).map(fr=>'<figure style="margin:0;flex:0 0 auto"><img loading="lazy" src="'+esc(fr.src)+'" onclick="FL.zoom(this.src)" style="height:300px;border-radius:8px;display:block;cursor:zoom-in"><figcaption style="font-size:11px;color:var(--muted,#888)">'+esc(fr.label)+' · '+esc(fr.t)+'s</figcaption></figure>').join('')+'</div>'+
      checksTable(a)+
      (c.note?'<div style="font-size:12px;margin-top:6px">'+esc(c.note)+'</div>':'')+
      (f&&f.note?'<div style="font-size:12px;margin-top:6px"><b>Your note:</b> '+esc(f.note)+'</div>':'')+
      '<div style="display:flex;gap:4px;align-items:center;margin-top:8px;flex-wrap:wrap"><span style="font-size:12px;margin-right:4px">Your grade</span>'+btns+
        (store()[c.id]?'<button class="btn" style="padding:3px 9px;font-size:12px" onclick="FL.setGrade(\''+c.id+'\',null)">Undo</button>':'')+'</div>'+
      '<input id="fl-note-'+c.id+'" placeholder="Note (what you saw), saved with your grade" style="width:100%;margin-top:6px;font-size:12px;padding:6px">'+
    '</div>'):'')+
  '</div>';
}
FL.render=function(){
  const el=document.getElementById('film-lib');if(!el)return;
  const sel=document.getElementById('film-ath'); const athId=sel?sel.value:'';
  const clips=FL.clips(athId);
  const pending=clips.filter(c=>!FL.final(c)).length;
  el.innerHTML='<div class="card" style="padding:12px;margin-bottom:12px">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><div style="font-weight:700">FILM LIBRARY</div><div style="font-size:12px;color:var(--muted,#888)">'+
      (FL.err?esc(FL.err):(clips.length+' clip'+(clips.length===1?'':'s')+(athId?'':' · all athletes')+(pending?' · '+pending+' to confirm':'')))+'</div></div>'+
      '<div style="display:flex;gap:6px"><button class="btn" onclick="FL.load(true).then(FL.render)">Refresh</button><button class="btn" onclick="FL.exportData()">Export dataset</button></div></div>'+
    (clips.length?('<div style="margin:8px 0">'+trend(clips)+'</div>'+clips.slice(0,athId?999:12).map(clipCard).join('')):
      '<div style="font-size:13px;margin-top:8px;color:var(--muted,#888)">'+(athId?'No clips for this athlete yet. Send film in chat to grade and save it here.':'No clips yet. Send film in chat to grade and save it here.')+'</div>')+
  '</div>';
};
/* labelled rows for the speed app — repo labels merged with in-app calls */
FL.dataset=function(){
  return ((FL.idx&&FL.idx.clips)||[]).map(c=>{const f=FL.final(c);if(!f)return null;const a=c.auto||{};
    const feat={};(a.checks||[]).forEach(k=>{feat[k.key]=k.value;});
    return {clip:c.id,athId:c.athId,date:c.date,move:c.move,view:c.view,rubric:c.rubric,features:feat,auto_score:a.score,auto_grade:a.grade,label:f.grade,note:f.note||''};
  }).filter(Boolean);
};
FL.exportData=function(){
  const rows=FL.dataset(); if(!rows.length){if(typeof toast==='function')toast('No confirmed clips yet');return;}
  const blob=new Blob([rows.map(r=>JSON.stringify(r)).join('\n')+'\n'],{type:'application/x-ndjson'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='film-dataset-'+new Date().toISOString().slice(0,10)+'.jsonl';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
};
function mount(){
  const pg=document.getElementById('pg-film');if(!pg)return false;
  if(!document.getElementById('film-lib')){
    const d=document.createElement('div');d.id='film-lib';
    const ph=pg.querySelector('.ph'); if(ph&&ph.nextSibling)pg.insertBefore(d,ph.nextSibling); else pg.appendChild(d);
    const sel=document.getElementById('film-ath'); if(sel&&!sel.__fl){sel.__fl=true;sel.addEventListener('change',()=>FL.render());}
  }
  FL.load().then(FL.render);
  return true;
}
FL.mount=mount;
FL.zoom=function(src){const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center';d.innerHTML='<img src="'+esc(src)+'" style="max-height:96vh;max-width:96vw;border-radius:10px">';d.onclick=()=>d.remove();document.body.appendChild(d);};
/* the Lab's athlete picker can set #film-ath without a change event: follow it */
setInterval(function(){try{const pg=document.getElementById('pg-film');if(!pg||!pg.classList.contains('active'))return;const sel=document.getElementById('film-ath');const v=sel?sel.value:'';if(v!==FL._ath){FL._ath=v;FL.render();}}catch(e){}},1000);
function install(){
  if(typeof pageInits==='object'&&pageInits&&!(pageInits.film&&pageInits.film.__fl)){
    const pf=pageInits.film; const w=function(){const r=pf?pf.apply(this,arguments):undefined;try{mount();}catch(e){}return r;}; w.__fl=true; pageInits.film=w;
  }
  return mount();
}
(function boot(n){let ok=false;try{ok=install();}catch(e){console.warn('[FL] install',e);} if(!ok&&n<20)setTimeout(()=>boot(n+1),1500);})(0);
})();
