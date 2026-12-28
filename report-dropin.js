/* report-dropin.js v1.0 (Dec 28 2026): ONE-PAGE FORM REPORT for a family or an athlete, from a form check.
   Opens only after Austin makes his own call. He edits the words, then shares one letter-size picture (it prints on one page).
   No score on it: the scan's numbers have not been checked against his eye yet. */
(function(){
'use strict';
if(window.FR)return;
const R=window.FR={ver:'1.0',c:null,imgs:[]}, $=id=>document.getElementById(id), esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DR={squat:['Goblet Squat, 3 s down, 1 s pause: 3 × 5, light','Box Squat to Parallel: 3 × 5, light','Front Plank: 3 × 20 s'],split_squat:['Split Squat Hold, bottom: 3 × 20 s each side','Split Squat, 3 s down: 3 × 5 each side, bodyweight','Side Plank: 2 × 20 s each side'],trap_bar:['Trap Bar Hold at the Start: 3 × 10 s, light','Hip Hinge with Dowel: 2 × 8','Trap Bar Deadlift, 3 s down: 3 × 4, light'],rdl:['Hip Hinge with Dowel: 2 × 8','RDL, 3 s down: 3 × 5, light','Hip Bridge Hold: 3 × 20 s'],push_press:['Dip and Hold: 3 × 5, empty bar','Half-Kneeling Press: 2 × 8 each side, light','Dead Bug: 2 × 6 each side'],strict_press:['Half-Kneeling Press: 2 × 8 each side, light','Dead Bug: 2 × 6 each side','Wall Slide: 2 × 8'],pushup:['Hands-Elevated Push-Up, 3 s down: 3 × 6','Front Plank: 3 × 20 s','Push-Up Top Hold: 3 × 10 s']};
const HEEL='Ankle Rock, knee to wall: 2 × 10 each side';
const POINT={good:'Good form. Keep building on it.',close:'Almost there. One thing to tighten up.',fix:'One main thing to work on.'};
const readDB=id=>new Promise(ok=>{const r=indexedDB.open('fct_form',1);r.onerror=()=>ok(null);r.onsuccess=()=>{try{const g=r.result.transaction('pic','readonly').objectStore('pic').get(id);g.onsuccess=()=>ok(g.result||null);g.onerror=()=>ok(null);}catch(e){ok(null);}};});
R.draft=function(c){
  const v=c.coach&&c.coach.v||c.verdict,note=(c.coach&&c.coach.note||'').trim(),f=(c.fixes||[]).concat(c.ai&&c.ai.fixes||[]),ok=(c.rows||[]).filter(r=>r.overall==='target').slice(0,2).map(r=>String(r.label).replace(/\s*\(.*?\)/,'').toLowerCase());
  const good=ok.length?'What looked good: '+ok.join(' and ')+'.':'';
  let d=(DR[c.lift]||[]).slice();if((c.rows||[]).some(r=>/heel/i.test(r.label)&&r.overall==='error'))d=[HEEL].concat(d).slice(0,3);
  return{saw:[note,v!=='good'&&f[0]&&!note?f[0].head+'.':'',good].filter(Boolean).join(' ')||POINT[v]||'',why:v==='good'?'Clean positions let us add load and speed safely.':f[0]?f[0].body:'',next:c.coach&&c.coach.rep&&c.coach.rep.next||d.join('\n')};
};
R.open=async function(id){
  const c=S.formChecks&&S.formChecks[id];if(!c)return;if(!(c.coach&&c.coach.v)){if(typeof toast==='function')toast('Make your call first, then the report');return;}
  R.c=c;const p=await readDB(id);R.imgs=p?[p.marked||p.raw[0]].concat(p.raw.slice(p.marked?1:1,3)).filter(Boolean):[];
  const d=Object.assign(R.draft(c),c.coach.rep||{});let o=$('fr');if(!o){o=document.createElement('div');o.id='fr';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','Form report');document.body.appendChild(o);o.addEventListener('input',()=>{clearTimeout(R.t);R.t=setTimeout(R.draw,250);});}
  o.innerHTML='<div class="fr-b"><div class="fr-h"><b>Report for '+esc(c.athName)+'</b><button type="button" onclick="FR.close()">Close</button></div><div class="fr-g"><div><label>What I saw<textarea id="fr-saw" rows="4" maxlength="420">'+esc(d.saw)+'</textarea></label><label>Why it matters<textarea id="fr-why" rows="4" maxlength="420">'+esc(d.why)+'</textarea></label><label>Next week, one per line<textarea id="fr-next" rows="4" maxlength="330">'+esc(d.next)+'</textarea></label><div class="fr-a"><button type="button" class="go" id="fr-go" onclick="FR.share()">Share or print</button></div><p>'+(R.imgs.length?'':'The picture is on the device that scanned it, so this copy has no photo. ')+'Read it over before you send it. It goes only where you share it.</p></div><canvas id="fr-cv" width="1275" height="1650" role="img" aria-label="Report preview"></canvas></div></div>';
  o.hidden=false;R.prev=document.activeElement;$('fr-saw').focus();await R.draw();
};
R.close=function(){R.keep();const o=$('fr');if(o)o.hidden=true;try{R.prev&&R.prev.focus();}catch(e){}};
R.vals=()=>({saw:$('fr-saw').value.trim(),why:$('fr-why').value.trim(),next:$('fr-next').value.trim()});
R.keep=function(){const c=R.c;if(!c||!$('fr-saw'))return;const v=R.vals();if(JSON.stringify(v)!==JSON.stringify(c.coach.rep||{})){c.coach={...c.coach,rep:v};try{save();}catch(e){}}};
const im=src=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=src;});
R.draw=async function(){
  const cv=$('fr-cv');if(!cv||!R.c)return;const x=cv.getContext('2d'),c=R.c,v=R.vals(),W=1275,H=1650,M=90,F='-apple-system,"SF Pro Text","Helvetica Neue",Arial,sans-serif';const pics=(await Promise.all(R.imgs.map(im))).filter(Boolean);
  x.fillStyle='#fff';x.fillRect(0,0,W,H);x.textBaseline='alphabetic';x.fillStyle='#14201b';x.font='700 30px '+F;x.fillText('FitClub CT',M,96);x.font='400 26px '+F;x.fillStyle='#56635d';x.textAlign='right';
  const p=String(c.date).split('-').map(Number);x.fillText(new Date(p[0],p[1]-1,p[2]).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}),W-M,96);x.textAlign='left';
  x.fillStyle='#14201b';x.font='700 62px '+F;x.fillText(c.athName||'Athlete',M,190,W-2*M);x.font='400 34px '+F;x.fillStyle='#56635d';x.fillText(c.ex,M,240,W-2*M);
  let y=280;const ph=pics.length?620:0;
  if(ph){const main=pics.length>1?690:W-2*M,fit=(i,X,Y,w,h)=>{x.fillStyle='#eef1ef';x.fillRect(X,Y,w,h);const k=Math.min(w/i.width,h/i.height),a=i.width*k,b=i.height*k;x.drawImage(i,X+(w-a)/2,Y+(h-b)/2,a,b);};fit(pics[0],M,y,main,ph);if(pics.length>1){const w=W-2*M-main-20,h=pics.length>2?(ph-20)/2:ph;pics.slice(1,3).forEach((i,n)=>fit(i,M+main+20,y+n*(h+20),w,h));}y+=ph+64;}else y+=40;
  R.over=false;const foot=H-110;
  const wrap=(t,w)=>{const o=[];String(t).split('\n').forEach(l=>{let s='';l.split(/\s+/).filter(Boolean).forEach(q=>{if(x.measureText(s?s+' '+q:q).width>w&&s){o.push(s);s=q;}else s=s?s+' '+q:q;});if(s)o.push(s);});return o;};
  const sec=(h,t,list)=>{if(!t)return;x.fillStyle='#14201b';x.font='700 36px '+F;x.fillText(h,M,y);y+=46;x.font='400 30px '+F;x.fillStyle='#26332d';(list?t.split('\n').filter(Boolean):[t]).forEach((q,n)=>{wrap(q,W-2*M-(list?46:0)).forEach((l,i)=>{if(y>foot-20){R.over=true;return;}if(list&&!i){x.font='700 30px '+F;x.fillText((n+1)+'.',M,y);x.font='400 30px '+F;}x.fillText(l,M+(list?46:0),y);y+=41;});});y+=34;};
  sec('What I saw',v.saw);sec('Why it matters',v.why);sec('Next week',v.next,true);
  x.fillStyle='#14201b';x.fillRect(M,foot,W-2*M,2);x.font='600 27px '+F;x.fillText('Coach Austin C., ATC · Head Coach, FitClub CT',M,foot+48);
  const b=$('fr-go');if(b){b.disabled=R.over;b.textContent=R.over?'Too long, cut a few words':'Share or print';}
};
R.share=async function(){
  await R.draw();if(R.over)return;R.keep();const cv=$('fr-cv'),c=R.c,name=((c.athName||'Athlete')+' '+c.ex+' '+c.date).replace(/[^\p{L}\p{N} ._-]/gu,'')+'.png',b=await new Promise(ok=>cv.toBlob(ok,'image/png')),f=new File([b],name,{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});}catch(e){}return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000);
};
const CSS='#fr{position:fixed;inset:0;z-index:100000;background:#0b110e;overflow:auto;-webkit-overflow-scrolling:touch;font:400 16px/1.5 -apple-system,system-ui,sans-serif;color:#f4f1ea}#fr[hidden]{display:none}#fr *{box-sizing:border-box;letter-spacing:normal}#fr .fr-b{max-width:1080px;margin:0 auto;padding:max(20px,env(safe-area-inset-top)) 20px max(30px,env(safe-area-inset-bottom))}#fr .fr-h{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:21px;margin-bottom:16px}#fr .fr-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px}#fr canvas{width:100%;height:auto;border-radius:6px;background:#fff}html body #fr label{display:block;font:400 15px/1.4 -apple-system,system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:#c5cec9;margin-bottom:14px}#fr textarea{width:100%;margin-top:4px;padding:11px 13px;font:inherit;font-size:16px;border-radius:12px;border:1px solid #ffffff2e;background:#ffffff12;color:#f4f1ea}#fr button{font:600 16px/1 inherit;font-family:inherit;min-height:46px;padding:0 20px;border-radius:999px;border:1px solid #ffffff2e;background:transparent;color:#f4f1ea}#fr button.go{background:#f4f1ea;color:#14201b}#fr button:disabled{opacity:.6}#fr p{color:#c5cec9;font-size:15px}@media(max-width:760px){#fr .fr-g{grid-template-columns:1fr}}';
function install(){
  if(!window.FC||!FC.paintList||!$('fc-list'))return false;const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const old=FC.paintList;FC.paintList=function(){const r=old.apply(this,arguments);document.querySelectorAll('#fc-list .fc-call').forEach(d=>{const m=d.querySelector('[id^="fcn-"]'),id=m&&m.id.slice(4),c=id&&S.formChecks[id];if(!c||d.querySelector('.fr-open'))return;const b=document.createElement('button');b.type='button';b.className='fr-open'+(c.coach&&c.coach.v?' fc-go':'');b.textContent='Make report';b.onclick=()=>R.open(id);const a=[...d.querySelectorAll('.fc-acts')].pop();a.insertBefore(b,a.firstChild);});return r;};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('fr')&&!$('fr').hidden)R.close();});FC.paintList();return true;
}
(function boot(n){let ok=false;try{ok=install();}catch(e){console.warn('[FR]',e);}if(!ok&&n<80)setTimeout(()=>boot(n+1),300);})(0);
})();
