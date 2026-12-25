/* locksetup-dropin.js — make the passphrase and lock code for the locked public copy.
   The passphrase never leaves this device. The lock code is safe to share: it can only seal files,
   and the opening key inside it is wrapped by the passphrase. See tools/lock/. */
(function(){
'use strict';
const L=window.SBLOCK; if(!L||window.LOCKUP)return;
const U=window.LOCKUP={}, $=i=>document.getElementById(i), small='font-size:11px;color:var(--text2);line-height:1.6;margin:8px 0;';
const box='font-size:15px;letter-spacing:1px;color:var(--text);border:1px solid var(--border);border-radius:var(--r);padding:12px;margin-top:8px;user-select:all;-webkit-user-select:all;word-break:break-all;';
let pass='',made=null;
U.say=(t,bad)=>{const e=$('lk-msg');if(e){e.textContent=t||'';e.style.color=bad?'var(--orange)':'var(--text2)';}};
U.start=function(){
  if(made)return U.code();
  pass=L.newPass();
  $('lk-body').innerHTML='<div style="'+small+'">This is your passphrase. Save it in your password manager now. It opens the app on a new device, and nobody can recover it for you.</div><div id="lk-pass" style="'+box+'"></div>'
    +'<div class="flex" style="flex-wrap:wrap;gap:7px;margin-top:8px;"><button class="btn btn-sm" onclick="LOCKUP.copy(\'lk-pass\')">Copy passphrase</button></div>'
    +'<div class="fg" style="margin-top:12px;"><label for="lk-again">Type or paste it back to show you saved it</label><input type="text" id="lk-again" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false"></div>'
    +'<button class="btn btn-sm btn-primary" id="lk-go" onclick="LOCKUP.make()">Make my lock code</button>';
  $('lk-pass').textContent=pass;U.say('');
};
U.make=async function(){
  if(L.tidy($('lk-again').value)!==L.tidy(pass)){U.say('That does not match. Paste it from your password manager.',true);return;}
  $('lk-go').disabled=true;U.say('Making it. This takes a few seconds.');
  try{
    const s=await L.setup(pass);
    await L.unlock(s.code,pass);                       // prove the passphrase opens it
    await L.keep(s.code,s.key);
    made=s.code;try{localStorage.setItem('fct_lock_code',made);}catch(e){}
    pass='';U.code();
  }catch(e){console.warn('[LOCK]',e);U.say('It could not be made on this device. Nothing was changed.',true);$('lk-go').disabled=false;}
};
U.code=function(){
  $('lk-body').innerHTML='<div style="'+small+'">This is your lock code. Send it to Claude. It is safe to share, because it cannot open anything without your passphrase. Do not send the passphrase.</div><div id="lk-code" style="'+box+'font-size:11px;letter-spacing:0;"></div>'
    +'<div class="flex" style="flex-wrap:wrap;gap:7px;margin-top:8px;"><button class="btn btn-sm btn-primary" onclick="LOCKUP.copy(\'lk-code\')">Copy lock code</button></div>';
  $('lk-code').textContent=made;U.say('');
};
U.copy=async function(id){try{await copyText($(id).textContent);toast(id==='lk-code'?'Lock code copied':'Passphrase copied');}catch(e){U.say('Copy did not work. Press and hold the text to copy it.',true);}};
U.forget=async function(){if(!confirm('Lock this device? You will need the passphrase to open Second Brain here again. Your data stays on the device.'))return;await L.forget();location.reload();};
U.mount=async function(){
  const modal=document.querySelector('#m-settings .modal');if(!modal||$('lk'))return;
  const d=document.createElement('div');d.id='lk';d.style.cssText='margin-top:16px;padding-top:14px;border-top:1px solid var(--border);';
  let on=false;try{const r=await fetch('locked.json',{cache:'no-cache'});on=r.ok&&!!(await r.json()).code;}catch(e){on=false;}
  d.innerHTML='<div class="card-title">Lock the app</div>'+(on
    ?'<div style="'+small+'">The public copy of this app is locked. This device remembers the key.</div><button class="btn btn-sm" onclick="LOCKUP.forget()">Lock this device</button>'
    :'<div style="'+small+'">Locks your athletes’ data in the public copy of this app behind a passphrase. Do this on one device only.</div><button class="btn btn-sm" onclick="LOCKUP.start()">Set up the lock</button>')
    +'<div id="lk-body"></div><div id="lk-msg" role="status" style="font-size:11px;margin-top:8px;line-height:1.6;"></div>';
  modal.appendChild(d);
  if(!on)try{made=localStorage.getItem('fct_lock_code')||null;if(made&&await L.held(made)){U.code();}else made=null;}catch(e){made=null;}
};
U.mount();
})();
