/* home-dropin.js v1.0 (Dec 27 2026): a Home button that opens the shared home page in First Light.
   A link only. It reads nothing and changes no data. */
(function(){
'use strict';
if(window.HOMEBTN)return; window.HOMEBTN={ver:'1.0'};
function mount(){
  var r=document.querySelector('#topbar .tb-right'); if(!r)return false;
  if(document.getElementById('home-btn'))return true;
  var a=document.createElement('a'); a.id='home-btn'; a.href='daily/#home'; a.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.5 12 4l8.5 7.5M5.5 10v9.5h13V10"/></svg><span>Home</span>'; a.setAttribute('aria-label','Home: First Light and Second Brain');
  a.style.cssText='display:inline-flex;align-items:center;min-height:38px;padding:0 15px;margin-right:8px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.10);color:#fff;font:600 12px -apple-system,system-ui,sans-serif;text-decoration:none;flex:none;white-space:nowrap';
  var st=document.createElement('style'); st.textContent='#home-btn svg{display:none}@media (max-width:480px){#home-btn{width:36px;min-height:36px!important;padding:0!important;margin-right:4px!important;justify-content:center}#home-btn svg{display:block}#home-btn span{display:none}html #topbar.topbar,html[data-gl] #topbar .tb-logo{max-width:66px}}'; document.head.appendChild(st);
  r.insertBefore(a,r.firstChild); return true;
}
(function boot(n){ if(!mount()&&n<40)setTimeout(function(){boot(n+1);},300); })(0);
})();
