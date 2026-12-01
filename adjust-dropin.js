/* adjust-dropin.js — Adjust from notes (Dec 1 2026)
   Austin writes or types notes on the session sheet → on Finish, Claude reads each
   athlete's notes against today's session and the upcoming sessions (rest of this week
   + next week) and proposes changes. Austin reviews and taps Apply; changes are written
   into that athlete's program on this device, then sync pushes them. Also callable from
   an athlete's page: "Adjust from notes" uses their latest session notes. */
(function(){
if(window.AJ)return;
const AJ=window.AJ={ver:'1.0'};
const hasS=()=>typeof S==='object'&&S;
const ath=id=>(S.athletes||[]).find(a=>a.id===id);
const nm=a=>a?((a.first||'')+' '+(a.last||'')).trim():'';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const persist=()=>{try{if(typeof save==='function')save();}catch(e){console.warn('[AJ] save',e);}};
const toastMsg=m=>{try{if(typeof toast==='function')toast(m);}catch(e){}};
const today=()=>(window.TD&&TD.localDate)?TD.localDate():new Date().toISOString().slice(0,10);
const FIELDS=['sets','reps','weight','rest','cue'];

/* program position → the sessions to send */
AJ.dayIndex=function(p,week,day){
  const wi=(p.weeks_data||[]).findIndex(w=>String(w.week)===String(week));
  if(wi<0)return null;
  const di=(p.weeks_data[wi].days||[]).findIndex(d=>String(d.day)===String(day));
  return di<0?null:{wi,di};
};
AJ.lastPos=function(id){
  const p=S.programs&&S.programs[id];if(!p||!Array.isArray(p.weeks_data))return null;
  const log=(p.sessionLog||[]).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const l=log[log.length-1];
  if(l){const ix=AJ.dayIndex(p,l.week,l.day);if(ix)return Object.assign({week:l.week,day:l.day},ix);}
  const w=p.weeks_data[0],d=w&&w.days&&w.days[0];
  return d?{week:w.week,day:d.day,wi:0,di:0}:null;
};
AJ.slice=function(p,pos){
  // today's session + the rest of this week + all of next week
  const out=[];const W=p.weeks_data||[];
  for(let wi=pos.wi;wi<W.length&&wi<=pos.wi+1;wi++){
    (W[wi].days||[]).forEach((d,di)=>{
      if(wi===pos.wi&&di<pos.di)return;
      const ex=[];
      (d.sessions||[]).forEach((se,si)=>(se.exercises||[]).forEach((e,ei)=>{
        ex.push({key:wi+'|'+di+'|'+si+'|'+ei,code:e.pair||e.block||'',name:e.name,sets:e.sets,reps:e.reps,weight:e.weight,rest:e.rest,cue:e.cue||''});
      }));
      out.push({week:W[wi].week,day:d.day,today:wi===pos.wi&&di===pos.di,exercises:ex});
    });
  }
  return out;
};
AJ.exAt=function(p,key){
  const [wi,di,si,ei]=String(key).split('|').map(Number);
  try{return p.weeks_data[wi].days[di].sessions[si].exercises[ei]||null;}catch(e){return null;}
};

/* ask Claude */
AJ.prompt=function(a,notes,sessions){
  return 'You are the programming assistant for Coach Austin C., ATC (FitClub CT, youth speed and strength). '
  +'He just finished a session and wrote notes. Read the notes against what was prescribed today and decide what should change in the upcoming sessions listed (rest of this week and next week).\n\n'
  +'Rules: change only what the notes or logged numbers actually justify (pain or soreness → reduce or swap that movement; load moved easily or RPE well under target → progress the next exposure by a sensible step; load too heavy, missed reps or RPE over target → hold or reduce; missed exercise → carry or drop). Keep his program structure and lettering. Keep loads in the same units and style he uses (e.g. "105 lb", "RPE 7", "BW"). Never invent numbers he did not log; if the notes are vague, make no change for that item. If nothing should change, return an empty changes list.\n\n'
  +'Athlete: '+nm(a)+(a.sport?' · '+a.sport:'')+(a.status?' · '+a.status:'')+(a.goals?' · goals: '+a.goals:'')+(a.notes?'\nCoach notes on file: '+String(a.notes).slice(0,600):'')+'\n\n'
  +'TODAY\'S NOTES:\n'+notes+'\n\n'
  +'SESSIONS (JSON; "today": true is the session just done; each exercise has a key):\n'+JSON.stringify(sessions)+'\n\n'
  +'Reply with JSON only, no prose, in exactly this shape:\n'
  +'{"summary":"one or two plain sentences on what the notes say and what you changed","changes":[{"key":"<exercise key>","sets":"","reps":"","weight":"","rest":"","cue":"","reason":"short reason"}],"flags":["anything he should check in person, e.g. pain that needs assessment"]}\n'
  +'In each change include only the fields that change (leave the others out). Only use keys from the list, and never change the session marked today (it is already done).';
};
AJ.ask=async function(a,notes,sessions){
  if(typeof apiFetch!=='function')throw new Error('no_api');
  if(typeof _apiKey!=='undefined'&&!_apiKey)throw new Error('no_key');
  const r=await apiFetch({max_tokens:3000,messages:[{role:'user',content:AJ.prompt(a,notes,sessions)}]});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const m=(j&&j.error&&j.error.message)||('HTTP '+r.status);throw new Error(m);}
  const txt=((j.content||[]).find(c=>c.type==='text')||{}).text||'';
  const m=txt.match(/\{[\s\S]*\}/);if(!m)throw new Error('Claude did not return a plan');
  const plan=JSON.parse(m[0]);
  plan.changes=(Array.isArray(plan.changes)?plan.changes:[]).filter(c=>c&&typeof c.key==='string');
  plan.flags=Array.isArray(plan.flags)?plan.flags.filter(Boolean).map(String):[];
  return plan;
};
AJ.errText=function(e){
  const m=String(e&&e.message||e);
  if(m==='no_key'||/x-api-key|authentication/i.test(m))return 'Add your Claude API key in Settings (key button) so notes can adjust programs.';
  if(/credit balance/i.test(m))return 'Your Claude API account is out of credits. Add credits at console.anthropic.com, then tap Adjust from notes again.';
  if(/Failed to fetch|NetworkError|Load failed/i.test(m))return 'No connection. Your notes are saved; tap Adjust from notes when you’re back online.';
  return 'Couldn’t adjust: '+m;
};

/* run for a list of {id, notes, week?, day?} */
AJ.run=async function(items){
  items=(items||[]).filter(x=>x&&x.notes&&S.programs&&S.programs[x.id]);
  if(!items.length)return [];
  AJ.open();AJ.setBody('<div class="aj-wait">Reading notes for '+items.map(x=>esc(nm(ath(x.id)))).join(', ')+'…</div>');
  const results=[];
  for(const it of items){
    const a=ath(it.id),p=S.programs[it.id];
    let pos=it.week!=null?AJ.dayIndex(p,it.week,it.day):null;
    if(pos)pos=Object.assign({week:it.week,day:it.day},pos);else pos=AJ.lastPos(it.id);
    if(!pos){results.push({id:it.id,err:'No program position found.'});continue;}
    const sessions=AJ.slice(p,pos);
    try{
      const plan=await AJ.ask(a,it.notes,sessions);
      const valid=new Set(sessions.filter(s=>!s.today).flatMap(s=>s.exercises.map(e=>e.key)));
      plan.changes=plan.changes.filter(c=>valid.has(c.key));
      results.push({id:it.id,pos,plan,notes:it.notes});
    }catch(e){results.push({id:it.id,err:AJ.errText(e)});}
  }
  AJ.results=results;AJ.render();
  return results;
};

/* review sheet */
AJ.CSS=`
#aj-ov{position:fixed;inset:0;z-index:9999;background:rgba(4,8,16,.6);display:flex;align-items:flex-end;justify-content:center;padding:env(safe-area-inset-top,0px) 0 0}
#aj-ov .aj-card{background:var(--bg2,#121826);color:var(--text,#e8ecf2);width:100%;max-width:880px;max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px max(16px,env(safe-area-inset-left,0px)) calc(16px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(0,0,0,.4)}
@media(min-width:700px){#aj-ov{align-items:center}#aj-ov .aj-card{border-radius:16px}}
.aj-hd{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}
.aj-hd h3{margin:0;font-size:18px}
.aj-x{background:none;border:0;color:var(--text2,#9aa3b2);font-size:22px;cursor:pointer;min-width:44px;min-height:44px}
.aj-ath{border:1px solid var(--border,rgba(255,255,255,.12));border-radius:12px;padding:12px;margin:10px 0}
.aj-ath h4{margin:0 0 4px;font-size:16px}
.aj-sum{color:var(--text2,#9aa3b2);font-size:14px;line-height:1.45;margin:4px 0 8px}
.aj-flag{background:rgba(255,170,60,.12);border:1px solid rgba(255,170,60,.5);border-radius:8px;padding:6px 10px;font-size:13px;margin:6px 0}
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
.aj-wait{padding:20px 0;color:var(--text2,#9aa3b2)}
.aj-scroll{overflow-x:auto}
.aj-btn{margin:6px 0;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--accent,#5aa2ff);background:none;color:var(--accent,#5aa2ff);font:inherit;font-weight:600;cursor:pointer}
`;
AJ.css=function(){if(document.getElementById('aj-css'))return;const s=document.createElement('style');s.id='aj-css';s.textContent=AJ.CSS;document.head.appendChild(s);};
AJ.open=function(){
  AJ.css();let ov=document.getElementById('aj-ov');
  if(!ov){ov=document.createElement('div');ov.id='aj-ov';ov.innerHTML='<div class="aj-card" role="dialog" aria-label="Adjust from notes"><div class="aj-hd"><h3>Adjust from notes</h3><button class="aj-x" aria-label="Close">×</button></div><div id="aj-body"></div></div>';
    ov.querySelector('.aj-x').onclick=AJ.close;ov.addEventListener('click',e=>{if(e.target===ov)AJ.close();});document.body.appendChild(ov);}
};
AJ.close=function(){const ov=document.getElementById('aj-ov');if(ov)ov.remove();};
AJ.setBody=function(h){const b=document.getElementById('aj-body');if(b)b.innerHTML=h;};
AJ.where=function(p,key){const [wi,di]=String(key).split('|').map(Number);const w=p.weeks_data[wi],d=w&&w.days[di];return 'W'+(w?w.week:'?')+' '+(d?d.day:'');};
AJ.render=function(){
  const R=AJ.results||[];
  const h=R.map((r,ri)=>{
    const a=ath(r.id),p=S.programs[r.id];
    if(r.err)return '<div class="aj-ath"><h4>'+esc(nm(a))+'</h4><div class="aj-err">'+esc(r.err)+'</div></div>';
    const pl=r.plan;
    const rows=pl.changes.map(c=>{
      const e=AJ.exAt(p,c.key);if(!e)return '';
      const diff=FIELDS.filter(f=>c[f]!=null&&String(c[f])!==''&&String(c[f])!==String(e[f]==null?'':e[f])).map(f=>'<div>'+f+': <span class="aj-old">'+esc(e[f]||'—')+'</span> → <span class="aj-new">'+esc(c[f])+'</span></div>').join('');
      if(!diff)return '';
      return '<tr><td>'+esc(AJ.where(p,c.key))+'<br><b>'+esc(e.pair||'')+'</b></td><td><b>'+esc(e.name)+'</b>'+diff+(c.reason?'<div class="aj-why">'+esc(c.reason)+'</div>':'')+'</td></tr>';
    }).filter(Boolean);
    return '<div class="aj-ath"><h4>'+esc(nm(a))+'</h4>'
      +'<div class="aj-sum">'+esc(pl.summary||'')+'</div>'
      +pl.flags.map(f=>'<div class="aj-flag">'+esc(f)+'</div>').join('')
      +(rows.length?'<div class="aj-scroll"><table class="aj-t"><thead><tr><th>When</th><th>Change</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
        +(r.applied?'<div class="aj-done">Applied to '+esc(nm(a))+'’s program</div>':'<div class="aj-row"><button class="go" data-apply="'+ri+'">Apply</button><button data-skip="'+ri+'">Skip</button></div>')
        :'<div class="aj-done">Run as written. No changes needed.</div>')
      +'</div>';
  }).join('');
  AJ.setBody(h||'<div class="aj-wait">No notes to read.</div>');
  document.querySelectorAll('#aj-body [data-apply]').forEach(b=>b.onclick=()=>{AJ.apply(+b.dataset.apply);});
  document.querySelectorAll('#aj-body [data-skip]').forEach(b=>b.onclick=()=>{const r=AJ.results[+b.dataset.skip];r.plan.changes=[];r.plan.summary=(r.plan.summary||'')+' (Skipped.)';AJ.render();});
};
AJ.apply=function(ri){
  const r=AJ.results[ri];if(!r||r.applied)return;
  const p=S.programs[r.id];if(!p)return;
  const date=today();let n=0;const lines=[];
  r.plan.changes.forEach(c=>{
    const e=AJ.exAt(p,c.key);if(!e)return;
    const prev={};let changed=false;
    FIELDS.forEach(f=>{if(c[f]!=null&&String(c[f])!==''&&String(c[f])!==String(e[f]==null?'':e[f])){prev[f]=e[f]==null?'':e[f];e[f]=String(c[f]);changed=true;}});
    if(changed){e.adj={date,reason:String(c.reason||''),prev};n++;lines.push(AJ.where(p,c.key)+' '+(e.pair||'')+' '+e.name+': '+Object.keys(prev).map(f=>f+' '+(prev[f]||'—')+'→'+e[f]).join(', '));}
  });
  if(!Array.isArray(p.adjustLog))p.adjustLog=[];
  p.adjustLog.push({date,summary:String(r.plan.summary||''),changes:lines});
  if(n){if(!S.sessions[r.id])S.sessions[r.id]=[];S.sessions[r.id].push({date,notes:'Adjusted from notes: '+lines.join('; '),adjust:true});}
  r.applied=true;persist();AJ.render();
  toastMsg(n+' change'+(n===1?'':'s')+' applied to '+nm(ath(r.id)));
  try{if(S.page==='today'&&window.TD&&TD.render)TD.render();}catch(e){}
};

/* latest notes for one athlete (athlete page button) */
AJ.latestNotes=function(id){
  const ss=(S.sessions&&S.sessions[id]||[]).filter(s=>s&&s.notes&&!s.adjust);
  if(!ss.length)return null;
  const last=ss.map(s=>s.date).sort().pop();
  return ss.filter(s=>s.date===last).map(s=>s.notes).join('\n');
};
AJ.forAthlete=function(id){
  const notes=AJ.latestNotes(id);
  if(!notes){toastMsg('No session notes yet for '+nm(ath(id)));return;}
  AJ.run([{id,notes}]);
};

/* hooks */
AJ.install=function(){
  if(!hasS()||!window.TD||!TD.finish)return false;
  if(AJ._done)return true;AJ._done=true;
  AJ.css();
  // Finish on the session sheet → read the notes → propose changes
  const _fin=TD.finish;
  TD.finish=function(){
    let items=[];
    try{
      const ink=TD.ink||{},u=ink.unit,ns=ink.ns||[];
      const typed=(window.DS&&DS.typedNotes)?DS.typedNotes():{};
      if(u&&Array.isArray(u.ids))u.ids.forEach((id,i)=>{
        const lines=typed[id]||[];
        const x=ns[i];
        if(lines.length)items.push({id,notes:lines.join('\n'),week:x&&x.w&&x.w.week,day:x&&x.d&&x.d.day});
      });
    }catch(e){console.warn('[AJ] collect',e);}
    const r=_fin.apply(this,arguments);
    if(items.length&&!AJ.off())setTimeout(()=>AJ.run(items),300);
    return r;
  };
  // athlete page button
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
  console.log('%c[AJ] Adjust from notes v'+AJ.ver,'color:#5aa2ff');
  return true;
};
AJ.off=function(){try{return localStorage.getItem('aj_auto')==='off';}catch(e){return false;}};
(function boot(n){if(AJ.install())return;if(n<40)setTimeout(()=>boot(n+1),500);})(0);
})();
