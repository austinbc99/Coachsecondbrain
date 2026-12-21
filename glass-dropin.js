/* ═══════════════════════════════════════════════════════════════════════
   COACH OS — GLASS LOOK  v1.0  (Dec 21 2026)
   Coach Austin C., ATC · Head Coach, FitClub CT

   Frosted-glass dashboard over a mountain sky (Athlete-OS reference):
   left icon rail on iPad/desktop, icon pill strip on phone, big two-tone
   headline on Today, translucent cards, three looks picked from the top
   bar: Glass · Calm · Editorial. Display only — no data is touched.

   Loads LAST. Every rule is scoped under html[data-gl][data-gl] so it
   beats the CoachRx (html[data-crx]) layer on specificity. Paper session
   sheet and print stay paper (only the selectors CoachRx already themes
   are restyled here).
   Background image: glass-bg.jpg (repo root). Look stored in
   localStorage 'gl_theme' (glass|calm|editorial|off). 'off' = old navy.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.GL){return;}
const GL=window.GL={ver:'1.2'};
const KEY='gl_theme', LOOKS=['glass','calm','editorial'];
GL.get=function(){try{const v=localStorage.getItem(KEY);return v==='off'||LOOKS.includes(v)?v:'glass';}catch(e){return 'glass';}};
GL.set=function(v){try{localStorage.setItem(KEY,v);}catch(e){} GL.apply();};

const P='html[data-gl][data-gl]';
const CSS=`
${P}:root{
  --gl-ink:#ffffff; --gl-ink2:rgba(238,244,255,.84); --gl-ink3:rgba(228,236,252,.66);
  --gl-card:rgba(190,210,255,.10); --gl-card2:rgba(255,255,255,.13);
  --gl-line:rgba(255,255,255,.16); --gl-line2:rgba(255,255,255,.26);
  --gl-blur:blur(22px) saturate(150%);
  --gl-shade:rgba(10,18,40,.18);
  --gl-acc:#ffffff; --gl-accbg:rgba(255,255,255,.92); --gl-accink:#17233f;
  --gl-hot:#ff8a5c; --gl-good:#7ee2a8; --gl-warn:#ffc46b;
  --gl-disp:'SF Pro Display',-apple-system,'Inter','Segoe UI',Roboto,Arial,sans-serif;
  --gl-head:var(--gl-disp);
  --gl-r:22px;
  --bg:#1a2744; --bg2:rgba(30,44,76,.92); --bg3:rgba(42,58,96,.94); --bg4:rgba(54,72,114,.96);
  --gl-solid:rgba(20,31,58,.93);
  --border:var(--gl-line); --border2:var(--gl-line2);
  --text:#fff; --text2:var(--gl-ink2); --text3:var(--gl-ink3);
  --glass:var(--gl-card); --well:rgba(255,255,255,.07);
  --brand:#ffffff; --brand2:#ffffff; --bdim:rgba(255,255,255,.14); --sky:#ffffff;
  --accent:var(--gl-good); --orange:var(--gl-warn); --red:#ff8f8f;
  --disp:var(--gl-disp); --mono:var(--gl-disp);
}
${P}[data-gl="calm"]:root{
  --gl-card:rgba(20,28,48,.42); --gl-card2:rgba(30,40,64,.5);
  --gl-line:rgba(255,255,255,.10); --gl-line2:rgba(255,255,255,.18);
  --gl-blur:blur(30px) saturate(110%);
  --bg:#151d30; --gl-solid:rgba(16,22,38,.94);
  --gl-ink2:rgba(225,232,245,.7); --gl-ink3:rgba(210,220,240,.46);
}
${P}[data-gl="editorial"]:root{
  --gl-card:rgba(12,14,20,.72); --gl-card2:rgba(22,24,32,.8);
  --gl-line:rgba(255,255,255,.12); --gl-line2:rgba(255,255,255,.22);
  --gl-blur:none; --gl-r:6px;
  --gl-head:'Iowan Old Style','Charter','Georgia','Times New Roman',serif;
  --gl-ink2:rgba(236,232,224,.74); --gl-ink3:rgba(236,232,224,.5);
  --gl-accbg:#ece6da; --gl-accink:#121318;
  --bg:#0f1014; --bg2:rgba(24,25,31,.96); --bg3:rgba(34,35,42,.97); --bg4:rgba(46,47,56,.98); --gl-solid:rgba(13,14,18,.97);
}

/* ---- the sky ---- */
${P}{background:#22324f !important;background-image:none !important;}
${P} body{background:transparent !important;background-image:none !important;}
${P} #shell{position:relative;z-index:1;}
#gl-bg{position:fixed;inset:0;z-index:0;transform:translateZ(0);-webkit-backface-visibility:hidden;backface-visibility:hidden;pointer-events:none;background:#22324f url('glass-bg.jpg') center 38%/cover no-repeat;}
#gl-bg::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,24,50,.34) 0%,rgba(14,24,50,.26) 45%,rgba(8,12,26,.5) 100%);}
html:not([data-gl]) #gl-bg{display:none;}
${P}[data-gl="calm"] #gl-bg{filter:blur(26px) saturate(.85) brightness(.72);transform:translateZ(0) scale(1.08);}
${P}[data-gl="editorial"] #gl-bg{filter:grayscale(.35) brightness(.45);}
${P}[data-gl="editorial"] #gl-bg::after{background:linear-gradient(180deg,rgba(10,10,14,.55),rgba(10,10,14,.82));}
${P} #shell,${P} #pages,${P} #topbar,${P} #nav-wrap,${P} .page{background:transparent !important;}
${P} body{font-family:var(--gl-disp) !important;color:var(--gl-ink);-webkit-font-smoothing:antialiased;}

/* ---- glass surfaces (same set CoachRx themes; paper sheet untouched) ---- */
${P} .card,${P} .prog-week,${P} .dash-stat,${P} .st,${P} .sess-item,${P} .hist-item,${P} .spark-wrap,${P} .story-card,${P} .lb-row,
${P} #pg-progress .crx-card,${P} #pg-today .td-bar,${P} #pg-today .td-card,${P} #pg-today .td-emptyday,${P} .ds-none,${P} .tx-needs,
${P} #ps-config,${P} #prog-settings,${P} #ps-list-card,${P} #pg-lab .lab-bar,${P} .br-chart,${P} #gv-gcard,${P} .crx-tile{
  background:var(--gl-card) !important;border:1px solid var(--gl-line) !important;border-radius:var(--gl-r) !important;
  -webkit-backdrop-filter:var(--gl-blur);backdrop-filter:var(--gl-blur);
  box-shadow:0 18px 40px var(--gl-shade),inset 0 1px 0 rgba(255,255,255,.10) !important;
}
${P} .card .card,${P} .card .st,${P} .card .dash-stat,${P} .crx-card .crx-tile{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(255,255,255,.05) !important;box-shadow:none !important;border-radius:calc(var(--gl-r) - 8px) !important;}
${P} #pg-today .td-card.empty,${P} #pg-today .td-emptyday{border-style:dashed !important;border-color:var(--gl-line2) !important;}
${P} .alert-row,${P} #pg-progress .crx-strip,${P} #crx-ex .crx-strip{background:rgba(255,255,255,.07) !important;border:1px solid var(--gl-line) !important;border-radius:14px !important;}
${P} .card-title,${P} .tbl th,${P} label,${P} .dash-stat-l,${P} .st-l{font:600 10.5px var(--gl-disp) !important;letter-spacing:.12em !important;text-transform:uppercase;color:var(--gl-ink2) !important;}
${P} .card-title::before{background:var(--gl-ink) !important;}
${P} .dash-stat-v,${P} .st-v,${P} #pg-progress .crx-kpi b{font:600 32px/1 var(--gl-disp) !important;letter-spacing:-.03em !important;color:#fff !important;}
${P} .tbl td{border-bottom:1px solid var(--gl-line) !important;}

/* ---- headlines ---- */
${P} .ph{border-bottom:0 !important;}
${P} .ph-title,${P} #pg-today .td-title,${P} #pg-progress .crx-name{font-family:var(--gl-head) !important;font-weight:600 !important;letter-spacing:-.035em !important;color:#fff !important;text-shadow:0 2px 24px rgba(10,20,50,.25);}
${P} .ph-title,${P} #pg-today .td-title{font-size:46px !important;line-height:1.04 !important;}
${P}[data-gl="editorial"] .ph-title,${P}[data-gl="editorial"] #pg-today .td-title{font-weight:500 !important;letter-spacing:-.02em !important;font-size:50px !important;}
${P} .ph-title::before,${P} #pg-today .td-date{font:500 12.5px var(--gl-disp) !important;letter-spacing:.01em !important;text-transform:none !important;color:var(--gl-ink2) !important;}
${P} .gl-dim{color:var(--gl-ink3);}
${P} #pages{text-shadow:0 1px 2px rgba(8,16,40,.18);}
${P}[data-gl="editorial"] #pages,${P} #td-paper,${P} #td-paper *{text-shadow:none !important;}
${P}[data-gl="editorial"] #pg-progress .crx-ct,${P}[data-gl="editorial"] .m-title{font-family:var(--gl-head) !important;font-weight:600 !important;}
${P} .ph-sub{color:var(--gl-ink2) !important;font-family:var(--gl-disp) !important;letter-spacing:0 !important;}

/* ---- buttons / inputs ---- */
${P} .btn,${P} button.btn,${P} label.btn,${P} #pg-today .td-btn,${P} .td-link{border-radius:999px !important;border:1px solid var(--gl-line2) !important;background:rgba(255,255,255,.08) !important;color:#fff !important;font:600 12px var(--gl-disp) !important;letter-spacing:.01em !important;}
${P} .btn:hover,${P} #pg-today .td-btn:hover{background:rgba(255,255,255,.16) !important;}
${P} .btn-primary,${P} #pg-today .td-btn.go,${P} .crx-new-btn,${P} #rx-cap-fab,${P} .tb-brain,${P} #td-pick .tp-done{background:var(--gl-accbg) !important;border-color:transparent !important;color:var(--gl-accink) !important;box-shadow:0 8px 24px rgba(10,20,50,.25) !important;}
${P} .btn-danger{color:#ffb0b0 !important;border-color:rgba(255,160,160,.4) !important;}
${P} input,${P} select,${P} textarea,${P} #pg-today .td-in{background:rgba(255,255,255,.08) !important;border:1px solid var(--gl-line2) !important;color:#fff !important;border-radius:12px !important;}
${P} input::placeholder,${P} textarea::placeholder{color:var(--gl-ink3) !important;}
${P} input:focus,${P} select:focus,${P} textarea:focus{border-color:rgba(255,255,255,.7) !important;box-shadow:0 0 0 3px rgba(255,255,255,.14) !important;}
${P} select option{background:#1c2a48;color:#fff;}
${P} input[type=checkbox]{accent-color:#fff;}
${P} .tag,${P} .flag,${P} .pct-badge,${P} #pg-progress .crx-pill{border-radius:999px !important;}
${P} .tag{background:rgba(255,255,255,.09) !important;border:1px solid var(--gl-line) !important;color:var(--gl-ink2) !important;}
${P} #pg-progress .crx-seg,${P} #crx-ex .crx-seg{background:rgba(255,255,255,.08) !important;border:1px solid var(--gl-line) !important;}
${P} #pg-progress .crx-seg button.on,${P} #crx-ex .crx-seg button.on{background:rgba(255,255,255,.92) !important;color:#17233f !important;box-shadow:none !important;}
${P} .ath-card.sel{background:rgba(255,255,255,.14) !important;border:1px solid rgba(255,255,255,.45) !important;}
${P} .ath-av,${P} #pg-progress .crx-av{background:linear-gradient(135deg,#7aa2ff,#4c62d8) !important;color:#fff !important;}

/* ---- overlays ---- */
${P} .mo,${P} #crx-ex,${P} #crx-menu-bg{background:rgba(8,14,32,.45) !important;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}
${P} .modal,${P} #ai-panel,${P} #crx-menu,${P} #crx-ex .crx-ex-box{background:rgba(32,44,74,.72) !important;border:1px solid var(--gl-line2) !important;border-radius:24px !important;-webkit-backdrop-filter:blur(30px) saturate(150%);backdrop-filter:blur(30px) saturate(150%);}
${P}[data-gl="editorial"] .modal,${P}[data-gl="editorial"] #ai-panel,${P}[data-gl="editorial"] #crx-menu,${P}[data-gl="editorial"] #crx-ex .crx-ex-box{background:rgba(16,17,22,.95) !important;border-radius:8px !important;}
${P} #toast{background:rgba(32,44,74,.85) !important;border:1px solid var(--gl-line2) !important;border-left:3px solid #fff !important;border-radius:14px !important;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);}

/* full-screen pickers/reviews: solid frosted panel so the page behind can't show through */
${P} #td-pick,${P} #rv-ov{background:var(--gl-solid) !important;-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);}

/* ---- look switcher ---- */
#gl-switch{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.18);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);margin-right:10px;flex:none;}
#gl-switch button{min-height:30px;padding:0 13px;border:0;border-radius:999px;background:transparent;color:rgba(255,255,255,.78);font:600 12px var(--gl-disp,-apple-system,sans-serif);cursor:pointer;}
#gl-switch button.on{background:rgba(255,255,255,.92);color:#17233f;}
html:not([data-gl]) #gl-switch button.on{background:transparent;color:rgba(255,255,255,.78);}
${P}[data-gl="editorial"] #gl-switch button.on{background:#ece6da;color:#121318;}

/* ---- nav icons (both layouts) ---- */
${P} #nav .tab .gl-ic{display:none;}
html[data-gl] #nav .tab .gl-orig{display:none !important;}
${P} #nav .tab .gl-lb{font:600 11px var(--gl-disp);letter-spacing:.01em;text-transform:none;}
${P} #nav .tab .gl-ic svg{width:20px;height:20px;display:block;}

/* ---- phone / iPad portrait: glass pill strip ---- */
@media (max-width:899px){
  ${P} #topbar{border-bottom:0 !important;}
  ${P} #nav-wrap{border-bottom:0 !important;padding:4px 10px 8px !important;}
  ${P} #nav{gap:6px !important;padding:5px !important;border-radius:999px;background:rgba(255,255,255,.09);border:1px solid var(--gl-line);-webkit-backdrop-filter:var(--gl-blur);backdrop-filter:var(--gl-blur);scrollbar-width:none;}
  ${P} #nav::-webkit-scrollbar{display:none;}
  ${P} #nav .tab{display:flex;flex-direction:row !important;min-height:38px !important;padding:0 13px !important;border:0 !important;border-radius:999px !important;align-items:center !important;gap:6px;color:rgba(255,255,255,.75) !important;background:transparent !important;}
  ${P} #nav .tab .gl-ic{display:block;} ${P} #nav .tab .gl-ic svg{width:17px;height:17px;}
  ${P} #nav .tab .gl-lb{font-size:12.5px;}
  ${P} #nav .tab.active{background:rgba(255,255,255,.92) !important;color:#17233f !important;}
  ${P}[data-gl="editorial"] #nav .tab.active{background:#ece6da !important;color:#121318 !important;}
  ${P} .ph-title,${P} #pg-today .td-title{font-size:36px !important;}
  #gl-switch button{padding:0 9px;font-size:11.5px;}
}
@media (max-width:420px){
  #gl-switch{margin-right:6px;} #gl-switch button{padding:0 7px;font-size:11px;min-height:28px;}
  html[data-gl] #topbar .tb-logo{width:84px !important;}
}

/* ---- iPad landscape / desktop: left icon rail ---- */
@media (min-width:900px){
  ${P} #shell{display:grid !important;grid-template-columns:96px minmax(0,1fr) !important;grid-template-rows:72px minmax(0,1fr) !important;}
  ${P} #topbar{grid-column:2 !important;grid-row:1 !important;height:72px !important;min-height:72px !important;padding:0 28px 0 18px !important;border-bottom:0 !important;}
  ${P} #shell #nav-wrap{grid-column:1 !important;grid-row:1 / span 2 !important;margin:14px 0 14px 14px !important;justify-self:stretch !important;width:auto !important;max-width:none !important;min-width:0 !important;align-self:stretch !important;
    display:flex !important;flex-direction:column !important;align-items:center !important;padding:14px 0 !important;
    background:var(--gl-card) !important;border:1px solid var(--gl-line) !important;border-radius:28px !important;
    -webkit-backdrop-filter:var(--gl-blur);backdrop-filter:var(--gl-blur);box-shadow:0 18px 40px var(--gl-shade),inset 0 1px 0 rgba(255,255,255,.1);overflow:hidden;}
  ${P}[data-gl="editorial"] #shell #nav-wrap{border-radius:8px !important;}
  ${P} #shell #nav-wrap::before{content:'AC';flex:none;width:44px;height:44px;border-radius:14px;display:grid;place-items:center;margin-bottom:14px;
    background:linear-gradient(135deg,#8fb0ff,#5468e0);color:#fff;font:700 15px var(--gl-disp);letter-spacing:.02em;box-shadow:0 6px 18px rgba(40,60,160,.4);}
  ${P} #shell #nav-wrap #nav{display:flex !important;flex-direction:column !important;align-items:center !important;gap:6px !important;overflow-y:auto !important;overflow-x:hidden !important;width:100%;padding:0 !important;scrollbar-width:none;}
  ${P} #shell #nav-wrap #nav::-webkit-scrollbar{display:none;}
  ${P} #shell #nav-wrap #nav .tab{width:64px !important;min-height:58px !important;padding:8px 0 6px !important;margin:0 !important;border:0 !important;border-radius:18px !important;
    flex-direction:column !important;align-items:center !important;justify-content:center !important;gap:5px !important;
    background:transparent !important;box-shadow:none !important;color:rgba(255,255,255,.66) !important;}
  ${P} #shell #nav-wrap #nav .tab .gl-ic{display:block;}
  ${P} #shell #nav-wrap #nav .tab .gl-lb{font-size:10px;letter-spacing:.02em;max-width:60px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  ${P} #shell #nav-wrap #nav .tab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}
  ${P} #shell #nav-wrap #nav .tab.active{background:rgba(110,140,255,.42) !important;color:#fff !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),0 8px 20px rgba(40,60,160,.35) !important;}
  ${P}[data-gl="editorial"] #shell #nav-wrap #nav .tab.active{background:#ece6da !important;color:#121318 !important;box-shadow:none !important;border-radius:6px !important;}
  ${P} #pages{grid-column:2 !important;grid-row:2 !important;}
  ${P} .page{padding:18px 34px 90px 22px !important;}
}
`;

/* ── icons (24px stroke) ── */
const I=(d)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
const ICONS={
  dash:I('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'),
  today:I('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'),
  progress:I('<path d="M3 17l5-5 4 3 8-8"/><path d="M15 7h5v5"/>'),
  athletes:I('<circle cx="14.5" cy="4.5" r="1.8"/><path d="M9 21l3-6 3 2.5V21"/><path d="M6 12l3-3.5 4 .5 2.5 3.5 3 .5"/><path d="M12 15l1-6"/>'),
  lab:I('<path d="M9 3h6"/><path d="M10 3v6l-5.5 9.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7.5 15h9"/>'),
  programs:I('<path d="M6.5 6.5v11"/><path d="M17.5 6.5v11"/><path d="M3.5 9v6"/><path d="M20.5 9v6"/><path d="M6.5 12h11"/>'),
  content:I('<rect x="3" y="6.5" width="18" height="13" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8.5 6.5 10 4h4l1.5 2.5"/>'),
  transfer:I('<path d="M4 8h14l-3.5-3.5"/><path d="M20 16H6l3.5 3.5"/>'),
  runner:I('<path d="M4.5 17a8 8 0 1 1 15 0"/><path d="M12 13l4-4"/><circle cx="12" cy="13" r="1.3"/>'),
  more:I('<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>'),
  vald:I('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 15v-3"/><path d="M12 15V9"/><path d="M16 15v-5"/>'),
  film:I('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>'),
  sprint:I('<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>'),
  calendar:I('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17"/><path d="M8 3v4"/><path d="M16 3v4"/>'),
  fallback:I('<circle cx="12" cy="12" r="7.5"/>')
};
const LABELS={dash:'Today',more:'More',transfer:'Transfer'};

GL.decorateNav=function(){
  const nav=document.getElementById('nav'); if(!nav)return;
  nav.querySelectorAll('.tab').forEach(t=>{
    if(t.querySelector(':scope > .gl-lb'))return;
    const pg=t.dataset.page||'';
    let label=(t.textContent||'').replace(/[\u2190-\u2BFF\u{1F000}-\u{1FFFF}\uFE0F\u22EF\u2026]/gu,'').trim()||LABELS[pg]||pg;
    const ic=document.createElement('i'); ic.className='gl-ic'; ic.setAttribute('aria-hidden','true'); ic.innerHTML=ICONS[pg]||ICONS.fallback;
    const lb=document.createElement('span'); lb.className='gl-lb'; lb.textContent=label;
    [...t.childNodes].forEach(n=>{if(n.nodeType===3&&n.textContent.trim()){const w=document.createElement('span');w.className='gl-orig';n.replaceWith(w);w.appendChild(n);}else if(n.nodeType===1&&!n.classList.contains('gl-ic'))n.classList.add('gl-orig');});
    t.appendChild(ic); t.appendChild(lb);
    if(!t.title)t.title=label;
  });
};

/* ── Today headline: "3 in today. 1 of 2 logged." ── */
GL.headline=function(){
  if(GL.get()==='off')return;
  const el=document.querySelector('#pg-today .td-title'); if(!el||!window.TD)return;
  try{
    const units=TD.units(TD.plan())||[];
    const nIn=units.reduce((n,u)=>n+(u.ids?u.ids.length:0),0);
    let a,b;
    if(!nIn){a='Open day.';b=' Nobody\u2019s in yet.';}
    else{
      const ws=units.map(u=>u.ids.map(id=>TD.next(id)).filter(Boolean)).filter(l=>l.length);
      const done=ws.filter(l=>l.every(n=>n.done)).length;
      a=nIn+' in today.';
      b=!ws.length?' No sessions on the program.':done===ws.length?' All logged.':done?(' '+done+' of '+ws.length+' logged.'):(' '+ws.length+' session'+(ws.length===1?'':'s')+' to run.');
    }
    if(el.dataset.gl===a+b)return;
    el.dataset.gl=a+b;
    el.innerHTML='';el.appendChild(document.createTextNode(a));
    const s=document.createElement('span');s.className='gl-dim';s.textContent=b;el.appendChild(s);
  }catch(e){console.warn('[GL] headline',e);}
};

/* ── switcher ── */
GL.mountSwitch=function(){
  const right=document.querySelector('#topbar .tb-right'); if(!right)return;
  let sw=document.getElementById('gl-switch');
  if(!sw){
    sw=document.createElement('div');sw.id='gl-switch';sw.setAttribute('role','group');sw.setAttribute('aria-label','Look');
    sw.innerHTML=LOOKS.map(k=>'<button type="button" data-k="'+k+'">'+k[0].toUpperCase()+k.slice(1)+'</button>').join('');
    sw.addEventListener('click',e=>{const b=e.target.closest('button');if(b)GL.set(b.dataset.k);});
    right.insertBefore(sw,right.firstChild);
  }
  const cur=GL.get();
  sw.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.k===cur);b.setAttribute('aria-pressed',b.dataset.k===cur);});
};

GL.mountCSS=function(){
  let st=document.getElementById('gl-css');
  if(!st){st=document.createElement('style');st.id='gl-css';st.textContent=CSS;}
  if(!st.isConnected)document.head.appendChild(st);   // added once, never moved: wins on specificity (moving a <style> restyles the whole page = flashing)
  if(!document.getElementById('gl-bg')){const d=document.createElement('div');d.id='gl-bg';d.setAttribute('aria-hidden','true');document.body.insertBefore(d,document.body.firstChild);}
};

GL.apply=function(){
  const v=GL.get(), root=document.documentElement;
  if(v==='off')root.removeAttribute('data-gl'); else root.setAttribute('data-gl',v);
  const tc=document.querySelector('meta[name="theme-color"]');
  if(tc)tc.setAttribute('content',v==='off'?(tc.dataset.glOrig||tc.content):(v==='editorial'?'#141518':'#2a3c62'));
  GL.mountSwitch(); GL.headline();
};

GL.install=function(){
  if(!document.body||!document.getElementById('nav'))return false;
  const tc=document.querySelector('meta[name="theme-color"]'); if(tc&&!tc.dataset.glOrig)tc.dataset.glOrig=tc.content;
  GL.mountCSS(); GL.decorateNav(); GL.apply();
  let q=false;
  const tick=()=>{q=false;GL.decorateNav();GL.headline();GL.mountSwitch();};
  new MutationObserver(()=>{if(!q){q=true;requestAnimationFrame(tick);}}).observe(document.body,{childList:true,subtree:true});
  return true;
};
(function boot(n){let ok=false;try{ok=GL.install();}catch(e){console.warn('[GL] install',e);} if(!ok&&n<20)setTimeout(()=>boot(n+1),300);})(0);
})();
