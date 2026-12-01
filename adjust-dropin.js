/* adjust-dropin.js v2 — Adjust from notes (Dec 1 2026)
   Finish on the session sheet → each athlete's notes go to Claude with the session
   just done and the rest of this week + next week. Claude proposes changes and asks
   short questions when something is unclear. Everything lands in an inbox
   (S.adjInbox, synced) so Austin can review right after the session or that night:
   answer the questions, then Apply or Skip. Nothing changes until he taps Apply.
   Today's banner shows how many are waiting. Athlete pages and past days (history
   view) can start a review from saved notes too. */
(function(){
if(window.AJ)return;
const AJ=window.AJ={ver:'2.0'};
const hasS=()=>typeof S==='object'&&S;
const ath=id=>(S.athletes||[]).find(a=>a.id===id);
const nm=a=>a?((a.first||'')+' '+(a.last||'')).trim():'';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const persist=()=>{try{if(typeof save==='function')save();}catch(e){console.warn('[AJ] save',e);}};
const toastMsg=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};
const today=()=>(window.TD&&TD.localDate)?TD.localDate():new Date().toISOString().slice(0,10);
const FIELDS=['sets','reps','weight','rest','cue'];
const pretty=d=>{try{const [y,m,dd]=d.split('-').map(Number);return new Date(y,m-1,dd).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});}catch(e){return d;}};

/* ---------- inbox ---------- */
AJ.box=function(){if(!S.adjInbox||typeof S.adjInbox!=='object'||Array.isArray(S.adjInbox))S.adjInbox={};return S.adjInbox;};
AJ.pending=function(){const b=AJ.box();return Object.keys(b).map(k=>b[k]).filter(x=>x&&(x.status==='review'||x.status==='reading'||x.status==='error')).sort((a,b)=>(a.created||0)-(b.created||0));};
AJ.newId=()=>'aj'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
AJ.installSync=function(){
  const SY=window.RX&&RX.sync;
  if(SY&&Array.isArray(SY.KINDS)&&!SY.KINDS.some(k=>k.k==='adjInbox'))SY.KINDS.push({k:'adjInbox',shape:'map'});
};

/* ---------- program position ---------- */
AJ.dayIndex=function(p,week,day){
  const wi=(p.weeks_data||[]).findIndex(w=>String(w.week)===String(week));
  if(wi<0)return null;
  const di=(p.weeks_data[wi].days||[]).findIndex(d=>String(d.day)===String(day));
  return di<0?null:{wi,di};
};
AJ.posOn=function(id,date){
  const p=S.programs&&S.programs[id];if(!p||!Array.isArray(p.weeks_data))return null;
  const log=(p.sessionLog||[]).filter(e=>e&&(!date||e.date<=date)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const l=date?(log.filter(e=>e.date===date).pop()||log.pop()):log.pop();
  if(l){const ix=AJ.dayIndex(p,l.week,l.day);if(ix)return Object.assign({week:l.week,day:l.day},ix);}
  const w=p.weeks_data[0],d=w&&w.days&&w.days[0];
  return d?{week:w.week,day:d.day,wi:0,di:0}:null;
};
AJ.slice=function(p,pos){
  const out=[];const W=p.weeks_data||[];
  for(let wi=pos.wi;wi<W.length&&wi<=pos.wi+1;wi++){
    (W[wi].days||[]).forEach((d,di)=>{
      if(wi===pos.wi&&di<pos.di)return;
      const ex=[];
      (d.sessions||[]).forEach((se,si)=>(se.exercises||[]).forEach((e,ei)=>{
        ex.push({key:wi+'|'+di+'|'+si+'|'+ei,code:e.pair||e.block||'',name:e.name,sets:e.sets,reps:e.reps,weight:e.weight,rest:e.rest,cue:e.cue||''});
      }));
      out.push({week:W[wi].week,day:d.day,done:wi===pos.wi&&di===pos.di,exercises:ex});
    });
  }
  return out;
};
AJ.exAt=function(p,key){
  const [wi,di,si,ei]=String(key).split('|').map(Number);
  try{return p.weeks_data[wi].days[di].sessions[si].exercises[ei]||null;}catch(e){return null;}
};
AJ.where=function(p,key){const [wi,di]=String(key).split('|').map(Number);const w=p.weeks_data[wi],d=w&&w.days[di];return 'W'+(w?w.week:'?')+' '+(d?d.day:'');};

/* ---------- Claude ---------- */
AJ.prompt=function(a,it,sessions){
  const qa=(it.answers||[]).filter(x=>x&&x.a).map(x=>'Q: '+x.q+'\nA: '+x.a).join('\n');
  return 'You are the programming assistant for Coach Austin C., ATC (FitClub CT, youth speed and strength). '
  +'He finished a session and wrote notes. Read the notes against what was prescribed in the session marked "done": true and decide what should change in the upcoming sessions listed (rest of this week and next week).\n\n'
  +'Rules: change only what the notes or logged numbers justify (pain or soreness → reduce, regress or swap that movement; load moved easily or RPE well under target → progress the next exposure by a sensible step; too heavy, missed reps or RPE over target → hold or reduce; missed exercise → carry or drop). Keep his structure and lettering. Keep loads in his units and style ("105 lb", "RPE 7", "BW"). Never invent numbers he did not log.\n'
  +'If something that matters is unclear (where the pain is, whether a load was easy or hard, which side), ask up to 3 short, specific questions he can answer in a few words, and only make the changes you are already sure about. If his answers below settle a question, do not ask it again. If nothing should change, return an empty changes list.\n\n'
  +'Athlete: '+nm(a)+(a.sport?' · '+a.sport:'')+(a.status?' · '+a.status:'')+(a.goals?' · goals: '+a.goals:'')+(a.notes?'\nCoach notes on file: '+String(a.notes).slice(0,600):'')+'\n'
  +'Session date: '+it.date+'\n\n'
  +'NOTES FROM THE SESSION:\n'+it.notes+'\n\n'
  +(qa?'COACH\'S ANSWERS TO YOUR EARLIER QUESTIONS:\n'+qa+'\n\n':'')
  +'SESSIONS (JSON; "done": true is the session just finished; each exercise has a key):\n'+JSON.stringify(sessions)+'\n\n'
  +'Reply with JSON only, in exactly this shape:\n'
  +'{"summary":"one or two plain sentences: what the notes say and what you changed","questions":["short question"],"changes":[{"key":"<exercise key>","sets":"","reps":"","weight":"","rest":"","cue":"","reason":"short reason"}],"flags":["anything to check in person"]}\n'
  +'In each change include only the fields that change. Only use keys from the list, and never change the session marked done.';
};
AJ.ask=async function(a,it,sessions){
  if(typeof apiFetch!=='function')throw new Error('no_api');
  if(typeof _apiKey!=='undefined'&&!_apiKey)throw new Error('no_key');
  const r=await apiFetch({max_tokens:3000,messages:[{role:'user',content:AJ.prompt(a,it,sessions)}]});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){throw new Error((j&&j.error&&j.error.message)||('HTTP '+r.status));}
  const txt=((j.content||[]).find(c=>c.type==='text')||{}).text||'';
  const m=txt.match(/\{[\s\S]*\}/);if(!m)throw new Error('Claude did not return a plan');
  const plan=JSON.parse(m[0]);
  plan.summary=String(plan.summary||'');
  plan.changes=(Array.isArray(plan.changes)?plan.changes:[]).filter(c=>c&&typeof c.key==='string');
  plan.flags=Array.isArray(plan.flags)?plan.flags.filter(Boolean).map(String):[];
  plan.questions=Array.isArray(plan.questions)?plan.questions.filter(Boolean).map(String).slice(0,3):[];
  return plan;
};
AJ.errText=function(e){
  const m=String(e&&e.message||e);
  if(m==='no_key'||/x-api-key|authentication/i.test(m))return 'Add your Claude API key in Settings (key button), then tap Try again.';
  if(/credit balance/i.test(m))return 'Your Claude API account is out of credits. Add credits at console.anthropic.com, then tap Try again.';
  if(/Failed to fetch|NetworkError|Load failed/i.test(m))return 'No connection. Your notes are saved; tap Try again when you’re back online.';
  return 'Couldn’t read the notes: '+m;
};

/* queue one athlete's notes; returns the inbox item */
AJ.queue=function(o){
  const box=AJ.box();
  // one open item per athlete per date: refresh it instead of stacking
  let it=Object.keys(box).map(k=>box[k]).find(x=>x&&x.athId===o.id&&x.date===o.date&&x.status!=='applied'&&x.status!=='skipped');
  if(!it){it={id:AJ.newId(),athId:o.id,date:o.date,created:Date.now()};box[it.id]=it;}
  Object.assign(it,{notes:o.notes,week:o.week!=null?o.week:it.week,day:o.day!=null?o.day:it.day,status:'reading',plan:null,err:'',answers:it.answers||[]});
  return it;
};
AJ.process=async function(it){
  const a=ath(it.athId),p=S.programs&&S.programs[it.athId];
  if(!a||!p){it.status='error';it.err='No program loaded for this athlete.';return it;}
  let pos=it.week!=null?AJ.dayIndex(p,it.week,it.day):null;
  pos=pos?Object.assign({week:it.week,day:it.day},pos):AJ.posOn(it.athId,it.date);
  if(!pos){it.status='error';it.err='Couldn’t find where she is in the program.';return it;}
  it.week=pos.week;it.day=pos.day;
  const sessions=AJ.slice(p,pos);
  it.status='reading';AJ.refresh();
  try{
    const plan=await AJ.ask(a,it,sessions);
    const valid=new Set(sessions.filter(s=>!s.done).flatMap(s=>s.exercises.map(e=>e.key)));
    plan.changes=plan.changes.filter(c=>valid.has(c.key)&&FIELDS.some(f=>c[f]!=null&&String(c[f])!==''));
    it.plan=plan;it.status='review';it.err='';
  }catch(e){it.status='error';it.err=AJ.errText(e);}
  persist();AJ.refresh();
  return it;
};
AJ.run=async function(list,opts){
  list=(list||[]).filter(x=>x&&x.notes);
  if(!list.length)return [];
  const items=list.map(o=>AJ.queue(Object.assign({date:today()},o)));
  persist();
  if(!(opts&&opts.quiet))AJ.open();
  AJ.refresh();
  for(const it of items)await AJ.process(it);
  if(opts&&opts.quiet){const n=items.filter(x=>x.status==='review').length;if(n)toastMsg('Claude read your notes. '+n+' to review on Today.');}
  return items;
};
// old v1 entry point (athlete page etc.)
AJ.forAthlete=function(id,date){
  const notes=AJ.notesOn(id,date);
  if(!notes){toastMsg('No session notes'+(date?' on '+pretty(date):'')+' for '+nm(ath(id)));return;}
  const d=date||AJ.lastNoteDate(id);
  AJ.run([{id,notes,date:d}]);
};
AJ.lastNoteDate=function(id){const ss=(S.sessions&&S.sessions[id]||[]).filter(s=>s&&s.notes&&!s.adjust);return ss.map(s=>s.date).sort().pop()||today();};
AJ.notesOn=function(id,date){
  date=date||AJ.lastNoteDate(id);
  const ss=(S.sessions&&S.sessions[id]||[]).filter(s=>s&&s.notes&&!s.adjust&&s.date===date);
  // sheet text typed that day (also before Finish)
  const extra=[];
  try{Object.keys(S.ink||{}).forEach(k=>{const r=S.ink[k];if(!r||r.date!==date||!(r.athIds||[]).includes(id)||!r.text)return;if(r.text.notes&&!ss.some(s=>String(s.notes).includes(r.text.notes.split('\n')[0])))extra.push('Notes: '+r.text.notes.replace(/\s*\n\s*/g,' / '));});}catch(e){}
  const all=ss.map(s=>s.notes).concat(extra);
  return all.length?all.join('\n'):null;
};

/* ---------- apply ---------- */
AJ.apply=function(id){
  const it=AJ.box()[id];if(!it||!it.plan||it.status==='applied')return;
  const p=S.programs[it.athId];if(!p)return;
  const date=today();let n=0;const lines=[];
  it.plan.changes.forEach(c=>{
    const e=AJ.exAt(p,c.key);if(!e)return;
    const prev={};let changed=false;
    FIELDS.forEach(f=>{if(c[f]!=null&&String(c[f])!==''&&String(c[f])!==String(e[f]==null?'':e[f])){prev[f]=e[f]==null?'':e[f];e[f]=String(c[f]);changed=true;}});
    if(changed){e.adj={date,reason:String(c.reason||''),prev,from:it.date};n++;lines.push(AJ.where(p,c.key)+' '+(e.pair||'')+' '+e.name+': '+Object.keys(prev).map(f=>f+' '+(prev[f]||'—')+'→'+e[f]).join(', '));}
  });
  if(!Array.isArray(p.adjustLog))p.adjustLog=[];
  p.adjustLog.push({date,from:it.date,summary:it.plan.summary,changes:lines});
  if(n){if(!S.sessions[it.athId])S.sessions[it.athId]=[];S.sessions[it.athId].push({date,notes:'Adjusted from '+pretty(it.date)+' notes: '+lines.join('; '),adjust:true});}
  it.status='applied';it.applied=Date.now();it.appliedLines=lines;
  persist();AJ.refresh();
  toastMsg(n?n+' change'+(n===1?'':'s')+' applied to '+nm(ath(it.athId)):'Marked reviewed');
};
AJ.skip=function(id){const it=AJ.box()[id];if(!it)return;it.status='skipped';persist();AJ.refresh();};
AJ.answer=function(id){
  const it=AJ.box()[id];if(!it||!it.plan)return;
  const ins=[...document.querySelectorAll('#aj-ov [data-qa="'+id+'"]')];
  const ans=ins.map(i=>({q:i.dataset.q,a:i.value.trim()})).filter(x=>x.a);
  if(!ans.length){toastMsg('Type an answer first');return;}
  it.answers=(it.answers||[]).concat(ans);
  AJ.process(it);
};
AJ.retry=function(id){const it=AJ.box()[id];if(it)AJ.process(it);};

/* ---------- review sheet ---------- */
AJ.CSS=`
#aj-ov{position:fixed;inset:0;z-index:9999;background:rgba(4,8,16,.6);display:flex;align-items:flex-end;justify-content:center;padding-top:env(safe-area-inset-top,0px)}
#aj-ov .aj-card{background:var(--bg2,#121826);color:var(--text,#e8ecf2);width:100%;max-width:880px;max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px max(16px,env(safe-area-inset-left,0px)) calc(16px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(0,0,0,.4)}
@media(min-width:700px){#aj-ov{align-items:center}#aj-ov .aj-card{border-radius:16px}}
.aj-hd{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px}
.aj-hd h3{margin:0;font-size:18px}
.aj-x{background:none;border:0;color:var(--text2,#9aa3b2);font-size:22px;cursor:pointer;min-width:44px;min-height:44px}
.aj-sub{color:var(--text2,#9aa3b2);font-size:13px;margin:0 0 6px}
.aj-ath{border:1px solid var(--border,rgba(255,255,255,.12));border-radius:12px;padding:12px;margin:10px 0}
.aj-ath h4{margin:0 0 2px;font-size:16px}
.aj-when{color:var(--text2,#9aa3b2);font-size:12px;margin-bottom:6px}
.aj-sum{font-size:14px;line-height:1.45;margin:4px 0 8px}
.aj-flag{background:rgba(255,170,60,.12);border:1px solid rgba(255,170,60,.5);border-radius:8px;padding:6px 10px;font-size:13px;margin:6px 0}
.aj-q{background:rgba(90,162,255,.08);border:1px solid rgba(90,162,255,.45);border-radius:10px;padding:10px;margin:8px 0;display:grid;gap:8px}
.aj-q label{font-size:14px;font-weight:600;display:grid;gap:4px}
.aj-q input{font:inherit;font-size:16px;padding:8px 10px;border-radius:8px;border:1px solid var(--border,rgba(255,255,255,.2));background:rgba(0,0,0,.2);color:inherit;min-height:44px}
.aj-err{color:#ff8a80;font-size:14px}
.aj-t{width:100%;border-collapse:collapse;font-size:13px}
.aj-t th{text-align:left;color:var(--text2,#9aa3b2);font-weight:600;padding:4px 6px;border-bottom:1px solid var(--border,rgba(255,255,255,.15))}
.aj-t td{padding:6px;vertical-align:top;border-top:1px solid var(--border,rgba(255,255,255,.08))}
.aj-old{color:var(--text2,#9aa3b2);text-decoration:line-through}
.aj-new{color:var(--accent,#5aa2ff);font-weight:600}
.aj-why{color:var(--text2,#9aa3b2);font-size:12px}
.aj-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.aj-row button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,.2));background:none;color:var(--text,#e8ecf2);font:inherit;font-weight:600;cursor:pointer}
.aj-row button.go{background:var(--accent,#5aa2ff);border-color:var(--accent,#5aa2ff);color:#06101f}
.aj-done{color:#4cc38a;font-weight:600;font-size:14px}
.aj-wait{padding:10px 0;color:var(--text2,#9aa3b2);font-size:14px}
.aj-scroll{overflow-x:auto}
.aj-btn{margin:6px 0;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--accent,#5aa2ff);background:none;color:var(--accent,#5aa2ff);font:inherit;font-weight:600;cursor:pointer}
.aj-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 14px;padding:12px 14px;border-radius:12px;border:1px solid var(--accent,#5aa2ff);background:rgba(90,162,255,.08)}
.aj-bar b{font-size:15px}.aj-bar span{display:block;color:var(--text2,#9aa3b2);font-size:13px}
.aj-bar button{min-height:44px;padding:0 16px;border-radius:10px;border:0;background:var(--accent,#5aa2ff);color:#06101f;font:inherit;font-weight:700;cursor:pointer;flex:none}
`;
AJ.css=function(){if(document.getElementById('aj-css'))return;const s=document.createElement('style');s.id='aj-css';s.textContent=AJ.CSS;document.head.appendChild(s);};
AJ.open=function(){
  AJ.css();let ov=document.getElementById('aj-ov');
  if(!ov){ov=document.createElement('div');ov.id='aj-ov';
    ov.innerHTML='<div class="aj-card" role="dialog" aria-label="Review adjustments"><div class="aj-hd"><h3>Review adjustments</h3><button class="aj-x" aria-label="Close">×</button></div><p class="aj-sub">Nothing changes until you tap Apply. Close this to review later. It stays on Today.</p><div id="aj-body"></div><div class="aj-row"><button data-later>Review later</button></div></div>';
    ov.querySelector('.aj-x').onclick=AJ.close;ov.querySelector('[data-later]').onclick=AJ.close;
    ov.addEventListener('click',e=>{if(e.target===ov)AJ.close();});document.body.appendChild(ov);}
  AJ.render();
};
AJ.close=function(){const ov=document.getElementById('aj-ov');if(ov)ov.remove();AJ.paintBar();};
AJ.refresh=function(){if(document.getElementById('aj-ov'))AJ.render();AJ.paintBar();};
AJ.itemHtml=function(it){
  const a=ath(it.athId),p=S.programs&&S.programs[it.athId];
  const head='<h4>'+esc(nm(a)||'Athlete')+'</h4><div class="aj-when">'+esc(pretty(it.date))+(it.week!=null?' · W'+esc(it.week)+' '+esc(it.day||''):'')+'</div>';
  if(it.status==='reading')return '<div class="aj-ath">'+head+'<div class="aj-wait">Claude is reading the notes…</div></div>';
  if(it.status==='error')return '<div class="aj-ath">'+head+'<div class="aj-err">'+esc(it.err)+'</div><div class="aj-row"><button class="go" onclick="AJ.retry(\''+it.id+'\')">Try again</button><button onclick="AJ.skip(\''+it.id+'\')">Dismiss</button></div></div>';
  const pl=it.plan||{changes:[],flags:[],questions:[]};
  const answered=new Set((it.answers||[]).map(x=>x.q));
  const qs=pl.questions.filter(q=>!answered.has(q));
  const rows=p?pl.changes.map(c=>{
    const e=AJ.exAt(p,c.key);if(!e)return '';
    const diff=FIELDS.filter(f=>c[f]!=null&&String(c[f])!==''&&String(c[f])!==String(e[f]==null?'':e[f])).map(f=>'<div>'+f+': <span class="aj-old">'+esc(e[f]||'—')+'</span> → <span class="aj-new">'+esc(c[f])+'</span></div>').join('');
    if(!diff)return '';
    return '<tr><td>'+esc(AJ.where(p,c.key))+'<br><b>'+esc(e.pair||'')+'</b></td><td><b>'+esc(e.name)+'</b>'+diff+(c.reason?'<div class="aj-why">'+esc(c.reason)+'</div>':'')+'</td></tr>';
  }).filter(Boolean):[];
  return '<div class="aj-ath">'+head
    +'<div class="aj-sum">'+esc(pl.summary)+'</div>'
    +pl.flags.map(f=>'<div class="aj-flag">'+esc(f)+'</div>').join('')
    +(qs.length?'<div class="aj-q">'+qs.map((q,i)=>'<label>'+esc(q)+'<input type="text" autocomplete="off" id="aj-q-'+it.id+'-'+i+'" data-qa="'+it.id+'" data-q="'+esc(q)+'" placeholder="Your answer"></label>').join('')
      +'<div class="aj-row" style="margin-top:0"><button class="go" onclick="AJ.answer(\''+it.id+'\')">Send answers</button></div></div>':'')
    +(rows.length?'<div class="aj-scroll"><table class="aj-t"><thead><tr><th>When</th><th>Change</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':(qs.length?'':'<div class="aj-done">Run as written. No changes needed.</div>'))
    +'<div class="aj-row">'+(rows.length?'<button class="go" onclick="AJ.apply(\''+it.id+'\')">Apply'+(qs.length?' these now':'')+'</button>':'<button class="go" onclick="AJ.apply(\''+it.id+'\')">Done</button>')+'<button onclick="AJ.skip(\''+it.id+'\')">Skip</button></div>'
    +'</div>';
};
AJ.render=function(){
  const b=document.getElementById('aj-body');if(!b)return;
  // keep typed answers through re-renders
  const keep={};b.querySelectorAll('input[data-qa]').forEach(i=>{if(i.value)keep[i.id]=i.value;});
  const list=AJ.pending();
  const recent=Object.keys(AJ.box()).map(k=>AJ.box()[k]).filter(x=>x&&x.status==='applied'&&Date.now()-(x.applied||0)<6e4);
  b.innerHTML=(list.map(AJ.itemHtml).join('')
    +recent.map(it=>'<div class="aj-ath"><h4>'+esc(nm(ath(it.athId)))+'</h4><div class="aj-done">Applied: '+esc((it.appliedLines||[]).length)+' change'+((it.appliedLines||[]).length===1?'':'s')+'</div></div>').join(''))
    ||'<div class="aj-wait">Nothing to review.</div>';
  Object.keys(keep).forEach(id=>{const i=document.getElementById(id);if(i)i.value=keep[id];});
};
/* Today banner */
AJ.paintBar=function(){
  try{
    const pg=document.getElementById('pg-today');if(!pg)return;
    let bar=pg.querySelector('.aj-bar');
    const list=AJ.pending(),n=list.length;
    if(!n){if(bar)bar.remove();return;}
    AJ.css();
    const reading=list.filter(x=>x.status==='reading').length,qs=list.filter(x=>x.plan&&x.plan.questions&&x.plan.questions.length).length;
    const names=[...new Set(list.map(x=>(ath(x.athId)||{}).first).filter(Boolean))].join(', ');
    const html='<div><b>'+n+' adjustment'+(n===1?'':'s')+' to review</b><span>'+esc(names)+(reading?' · reading notes…':'')+(qs?' · '+qs+' with questions':'')+'</span></div><button type="button" onclick="AJ.open()">Review</button>';
    if(!bar){bar=document.createElement('div');bar.className='aj-bar';const wrap=pg.querySelector('.td-wrap')||pg;const head=wrap.querySelector('.td-head');if(head&&head.nextSibling)wrap.insertBefore(bar,head.nextSibling);else wrap.insertBefore(bar,wrap.firstChild);}
    bar.innerHTML=html;
  }catch(e){console.warn('[AJ] bar',e);}
};

/* ---------- hooks ---------- */
AJ.install=function(){
  if(!hasS()||!window.TD||!TD.finish||!TD.render)return false;
  if(AJ._done)return true;AJ._done=true;
  AJ.css();AJ.installSync();
  // reset items stuck in "reading" from a closed app
  try{AJ.pending().forEach(it=>{if(it.status==='reading'){it.status='error';it.err='Interrupted. Tap Try again.';}});}catch(e){}
  const _fin=TD.finish;
  TD.finish=function(){
    let items=[];
    try{
      const ink=TD.ink||{},u=ink.unit,ns=ink.ns||[];
      const typed=(window.DS&&DS.typedNotes)?DS.typedNotes():{};
      const date=(ink.rec&&ink.rec.date)||today();
      if(u&&Array.isArray(u.ids))u.ids.forEach((id,i)=>{
        const lines=typed[id]||[];const x=ns[i];
        if(lines.length)items.push({id,notes:lines.join('\n'),date,week:x&&x.w&&x.w.week,day:x&&x.d&&x.d.day});
      });
    }catch(e){console.warn('[AJ] collect',e);}
    const r=_fin.apply(this,arguments);
    if(items.length&&!AJ.off())setTimeout(()=>AJ.run(items),300);
    return r;
  };
  const _render=TD.render;
  TD.render=function(){const r=_render.apply(this,arguments);AJ.paintBar();return r;};
  const _sad=window.showAthDetail;
  if(typeof _sad==='function')window.showAthDetail=function(id){
    const r=_sad.apply(this,arguments);
    try{
      const det=document.getElementById('ath-detail');
      if(det&&S.programs&&S.programs[id]&&!det.querySelector('.aj-btn')){
        const b=document.createElement('button');b.className='aj-btn';b.type='button';b.textContent='Adjust from notes';
        b.onclick=()=>AJ.forAthlete(id);det.insertBefore(b,det.firstChild);
      }
    }catch(e){console.warn('[AJ] button',e);}
    return r;
  };
  AJ.paintBar();
  console.log('%c[AJ] Adjust from notes v'+AJ.ver,'color:#5aa2ff');
  return true;
};
AJ.off=function(){try{return localStorage.getItem('aj_auto')==='off';}catch(e){return false;}};
(function boot(n){if(AJ.install())return;if(n<40)setTimeout(()=>boot(n+1),500);})(0);
})();
