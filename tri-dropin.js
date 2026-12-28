/* tri-dropin.js v1.0 (Dec 28 2026): TRIPHASIC PLANNER, from Austin's copy of the Dietz and Peterson book, reworded and fitted to 1-3x a week.
   Pick how many weeks to the season and it lays the blocks out backward from day one. The builder's rules live in COACHING_BIBLE. */
(function(){
'use strict';
if(window.TRI)return;
const T=window.TRI={ver:'1.0'};
T.B={
  ecc:{n:'Eccentric',load:'65 to 80%',rpe:'RPE 6 to 7',tempo:'5-0-X',sets:'3 × 4 to 5',pair:'Low box jump, 3 reps',w:'Slow down, fast up. One slow lift per session, first in strength.'},
  iso:{n:'Isometric',load:'70 to 80%',rpe:'RPE 7',tempo:'1-3-X',sets:'3 to 4 × 3 to 4',pair:'Paused jump, 3 reps',w:'Drop in fast, stop hard, hold, explode.'},
  con:{n:'Concentric',load:'80 to 87%',rpe:'RPE 8',tempo:'1-0-X',sets:'4 to 5 × 1 to 3',pair:'Hurdle hop or depth jump, 3 reps',w:'Never more than 3 reps a set. Singles above 85%.'},
  pow:{n:'Power',load:'55 to 75%',rpe:'Fast bar',tempo:'X',sets:'4 to 5 × 3',pair:'French contrast',w:'Stop the lift when bar speed drops 5%.'},
  peak:{n:'Peak',load:'25 to 50%',rpe:'Light, max speed',tempo:'X',sets:'2 to 3 × 7 to 10 s',pair:'Band-assisted or light jumps',w:'Same load each week. Beat last week’s reps in the same time.'}};
/* weeks to the season -> blocks in order. Short on time, the heavy end goes first, because the fast end is what shows up in games */
T.plan=function(w){
  w=Math.max(1,Math.min(24,Math.round(w)||0));const out=[],add=(k,n)=>{if(n>0)out.push([k,n]);};
  if(w<=2)add('peak',w);
  else if(w<=6){add('pow',w-2);add('peak',2);}
  else{const peak=w>=11?3:2,pow=w>=11?4:3;let s=w-peak-pow;
    if(s===2){add('ecc',1);add('iso',1);}else if(s===3){add('ecc',1);add('iso',1);add('con',1);}
    else{const extra=Math.max(0,s-9);s-=extra;const e=Math.ceil(s/3),i=Math.ceil((s-e)/2);if(extra)out.push(['base',extra]);add('ecc',e);add('iso',i);add('con',s-e-i);}
    add('pow',pow);add('peak',peak);}
  return out;
};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
T.weeks=10;T.freq=2;
T.paint=function(){
  const el=document.getElementById('tri-out');if(!el)return;let at=1;
  el.innerHTML='<div class="tri-s"><table><thead><tr><th>Weeks</th><th>Block</th><th>Load</th><th>Tempo</th><th>Sets × reps</th><th>Pair with</th></tr></thead><tbody>'+T.plan(T.weeks).map(([k,n])=>{const a=at;at+=n;const wk=n>1?a+' to '+(at-1):a;
    if(k==='base')return'<tr><td>'+wk+'</td><td><b>Base</b></td><td>RPE 6 to 7</td><td>Normal</td><td>3 × 6 to 8</td><td>Landings</td></tr>';
    const b=T.B[k];return'<tr><td>'+wk+'</td><td><b>'+b.n+'</b></td><td>'+b.load+'<small>'+b.rpe+'</small></td><td>'+b.tempo+'</td><td>'+b.sets+'</td><td>'+b.pair+'</td></tr><tr class="tri-n"><td></td><td colspan="5">'+esc(b.w)+'</td></tr>';}).join('')+'</tbody></table></div>'
    +'<p class="tri-p">'+(T.freq===1?'<b>1x a week:</b> do the block’s lift that day. One slow or paused lift is enough.':T.freq===2?'<b>2x a week:</b> day 1 uses the block’s tempo. Day 2 is heavier and fast, with no slow or paused work.':'<b>3x a week:</b> day 1 block tempo, day 2 heavy and fast, day 3 lighter with the block tempo. Never two hard days in a row.')+'</p>';
  document.querySelectorAll('#tri [data-f]').forEach(b=>{const on=+b.dataset.f===T.freq;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
};
const CSS='#tri{font:400 16px/1.5 var(--gl-disp,-apple-system),system-ui,sans-serif;color:var(--text)}#tri *{letter-spacing:normal;box-sizing:border-box}#tri h3{font-weight:600;font-size:19px;margin:24px 0 8px;color:var(--text)}#tri .tri-c{display:flex;flex-wrap:wrap;gap:16px;align-items:end}#tri .tri-c label,html body #tri label{display:block;font:400 14px/1.4 var(--gl-disp,-apple-system),system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:var(--text2)}#tri input{display:block;width:110px;min-height:46px;font-size:18px;margin-top:4px;padding:8px 12px;border-radius:12px}#tri button{font:600 15px/1 inherit;font-family:inherit;min-height:46px;min-width:58px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:transparent;color:var(--text);cursor:pointer}#tri button.on{background:#f4f1ea;color:#14201b}#tri .tri-s{overflow-x:auto;margin-top:16px}#tri table{width:100%;min-width:620px;border-collapse:collapse}#tri th{font-size:13px;text-align:left;color:var(--text2);font-weight:400;text-transform:none;padding:6px 12px 6px 0}#tri td{padding:12px 12px 4px 0;font-size:15px;vertical-align:top;border-top:1px solid rgba(255,255,255,.14);color:var(--text)}#tri tr.tri-n td{border:0;padding:0 12px 12px 0;color:var(--text2);font-size:14px}#tri small{display:block;font-size:13px;color:var(--text2)}#tri .tri-p{margin:14px 0 0}#tri ul{margin:0;padding:0;list-style:none}#tri li{padding:10px 0;border-top:1px solid rgba(255,255,255,.14)}';
T.mount=function(){
  const box=document.getElementById('pages');if(!box||typeof pageInits!=='object')return false;if(document.getElementById('pg-tri'))return true;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const pg=document.createElement('div');pg.className='page';pg.id='pg-tri';
  pg.innerHTML='<div class="ph"><div><div class="ph-title">Triphasic planner</div></div></div><div id="tri" class="card"><div class="tri-c"><label>Weeks to the season<input id="tri-w" type="number" inputmode="numeric" min="1" max="24" value="10"></label><div role="group" aria-label="Sessions a week"><span style="display:block;font-size:14px;color:var(--text2);margin-bottom:4px">Sessions a week</span>'+[1,2,3].map(n=>'<button type="button" data-f="'+n+'">'+n+'x</button>').join(' ')+'</div></div><div id="tri-out"></div>'
    +'<h3>Before you start</h3><ul><li><b>Put the tempo on a squat or split squat.</b> The book skips deadlifts for slow and paused work because there is no lowering to rebound from. Keep the trap bar for concentric and power weeks.</li><li><b>New lifters get a base first.</b> Under a year of lifting, stay on normal tempo with good positions.</li><li><b>Spot every slow or paused set.</b> Nothing slow above 85%.</li><li><b>No slow lowering in season,</b> and none within 48 hours of a game.</li><li><b>In season:</b> two short lifts at most, no added volume or conditioning. Practice is the volume.</li></ul>'
    +'<h3>French contrast, for power weeks</h3><ul><li><b>1.</b> Heavy lift, 1 to 3 reps at 80 to 85%</li><li><b>2.</b> Bodyweight jump, 3 to 4 reps</li><li><b>3.</b> Loaded jump, 3 to 4 reps at about 30%</li><li><b>4.</b> Fast or band-assisted jump, 4 reps</li><li>About 20 seconds between exercises, 3 to 4 minutes between rounds, 2 to 3 rounds.</li></ul>'
    +'<h3>When to end a lift or sprint</h3><ul><li><b>Trains again tomorrow:</b> stop at a 3% drop from today’s best.</li><li><b>Two days off:</b> 4 to 5%.</li><li><b>Three days off:</b> 6 to 7%.</li></ul></div>';
  box.appendChild(pg);
  pg.addEventListener('input',e=>{if(e.target.id==='tri-w'&&+e.target.value>0){T.weeks=+e.target.value;T.paint();}});
  pg.addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b){T.freq=+b.dataset.f;T.paint();}});
  pageInits.tri=T.paint;T.paint();
  if(window.CRX&&CRX.openMenu&&!CRX.openMenu.__tri){const prev=CRX.openMenu,f=function(){const r=prev.apply(this,arguments),m=document.querySelectorAll('#crx-menu .crx-mh');if(m.length&&!document.getElementById('tri-link')){const b=document.createElement('button');b.type='button';b.id='tri-link';b.innerHTML='<span>Triphasic planner</span><small>Blocks to the season</small>';b.onclick=()=>{CRX.closeMenu();go('tri');};let x=m[0];while(x.nextElementSibling&&x.nextElementSibling.tagName==='BUTTON'&&/Form check/.test(x.nextElementSibling.textContent))x=x.nextElementSibling;x.after(b);}return r;};f.__tri=true;f.__fc=prev.__fc;CRX.openMenu=f;}
  return true;
};
(function boot(n){let ok=false;try{ok=!!window.CRX&&!!CRX.openMenu&&T.mount();}catch(e){console.warn('[TRI]',e);}if(!ok&&n<60)setTimeout(()=>boot(n+1),300);})(0);
})();
