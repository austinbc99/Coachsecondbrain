/* ═══════════════ PROGRAM UPGRADE — college-sheet standard (Dec 14 2026) ═══════════════
   Brings each installed program up to the standard of Austin's references (Duke FH, Louisville,
   Bucknell, Duncan, Speed Kills) without changing his exercise choices:
   · a row that repeats the same sets × reps every week gets a week-to-week progression
     (rows he already progresses are left alone)
   · tempo on lifts that have none (skipped when the program already uses tempo)
   · a med ball throw after the plyos, matched to the day (accel / max-V / COD)
   · a short post-work block to close each session
   · the throw goes right after the plyo group (before the lifts); post work goes last;
     Austin's own exercise order is kept
   Only weeks with nothing logged are rewritten. Each program is upgraded once (p.up1214). */
(function(){
const UP=window.UP={ver:'1.0'};
const lsGet=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
const persist=()=>{try{if(typeof save==='function')save();}catch(e){}};
const RANK={'Movement Prep':0,'Speed / COD':1,'Plyo / Reactive':2,'Throw / Power':3,'Primary Strength':4,'Accessory':5,'Conditioning':6,'Post Work':7};
const low=w=>/retest|deload|test\b/i.test(w.phase||'');
const isTest=n=>/test|vald|ramp|baseline|recheck/i.test(n||'');
const lc=s=>String(s||'').toLowerCase();
const POST='Post Work: 90/90 Switch 6/side · Couch Stretch 30 s/side · Soleus Wall Stretch 30 s/side';

function num(s){const m=/^(\d+)(.*)$/.exec(String(s||'').trim());return m?{n:+m[1],rest:m[2]}:null;}
function secs(s){const m=/^(\d+)\s*s(\b.*)?$/.exec(String(s||'').trim());return m?{n:+m[1],rest:' s'+(m[2]||'')}:null;}

function tempoFor(e){
  const n=lc(e.name);
  if(/jump|hop|bound|throw|toss|clean|snatch|iso|hold|plank|copenhagen|pallof|carry|march|bridge iso|sprint|sled|ohm|erg|bike|row\s*\d|stretch/.test(n))return '';
  if(/nordic/.test(n))return '5/0/0';
  if(/rdl|romanian|good morning|hinge/.test(n))return '3/1/0';
  if(/deadlift|trap bar/.test(n))return '2/0/X';
  if(/squat|lunge|split|rfess|step[- ]?up|bulgarian/.test(n))return '3/0/X';
  if(/press|bench|push[- ]?up|row|pull|chin|lat /.test(n))return '2/0/1';
  if(/calf/.test(n))return '2/1/2';
  return '';
}

function progress(e,base,k,isLow){
  // e: this week's copy; base: the row as written in its first build week; k: build index
  const b=e.block||'';
  if(b==='Movement Prep'||b==='Conditioning'||b==='Post Work'||isTest(e.name))return false;
  const t=secs(base.reps);
  if(t){e.reps=(t.n+(isLow?0:5*Math.min(k,3)))+t.rest;return true;}
  const sn=num(base.sets),rn=num(base.reps);
  if(b==='Speed / COD'){
    if(!sn||!/^1(\/side)?$|^1 each/.test(String(base.reps).trim()))return false;
    e.sets=String(isLow?Math.max(2,sn.n-1):Math.min(6,sn.n+(k>=1?1:0)+(k>=3?1:0)));return true;
  }
  if(b==='Plyo / Reactive'){
    if(!rn)return false;
    if(isLow){if(sn)e.sets=String(Math.max(2,sn.n-1));return true;}
    if(sn&&k>=1)e.sets=String(Math.min(4,sn.n+1));
    if(k>=2)e.reps=(rn.n+Math.max(1,Math.round(rn.n*0.2)))+rn.rest;
    return k>=1;
  }
  if(b==='Primary Strength'||b==='Accessory'){
    if(!rn)return false;
    const w=String(base.weight||'');const rpe=/RPE\s*(\d+)/i.exec(w);
    if(rpe||/%|lb|kg/i.test(w)){
      e.reps=(isLow?rn.n:Math.max(1,rn.n-(k>=2?1:0)))+rn.rest;
      if(rpe)e.weight=w.replace(/RPE\s*\d+/i,'RPE '+(isLow?6:Math.min(8,+rpe[1]+Math.min(k,2))));
      return !isLow||!!rpe;
    }
    e.reps=(isLow?rn.n:rn.n+Math.min(k,2))+rn.rest;return k>=1;
  }
  return false;
}

function throwFor(s){
  const n=(s.exercises||[]).map(e=>lc(e.name)).join(' | ');
  if(/fly|top speed|upright|max v/.test(n))return 'Med Ball Vertical Toss';
  const cod=(n.match(/505|cut|lateral|decel|shuffle|crossover|5-10-5/g)||[]).length;
  return cod>=3?'Med Ball Rotational Scoop Toss':'Med Ball Scoop Toss, Forward';
}

function letters(s){return (s.exercises||[]).map(e=>/^([A-Z])(\d+)$/.exec(e.pair||'')).filter(Boolean);}

UP.upgrade=function(p,opts){
  opts=opts||{};
  const wd=p.weeks_data||[];if(!wd.length)return null;
  const logged=n=>[p.actuals,p.done].some(o=>o&&o['wk'+n]&&Object.keys(o['wk'+n]).length);
  const open=wd.map(w=>!logged(w.week));
  if(!open.some(Boolean))return null;
  const young=+(opts.age||0)&&+opts.age<15;
  let builds=0;const kOf=wd.map(w=>low(w)?-1:builds++);
  const allLifts=[];wd.forEach(w=>(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>(s.exercises||[]).forEach(e=>{
    if(e.block==='Primary Strength'||e.block==='Accessory')allLifts.push(e);}))));
  const hasTempo=allLifts.length&&allLifts.filter(e=>e.tempo).length/allLifts.length>=0.3;
  const stats={prog:0,tempo:0,thr:0,post:0,weeks:[]};
  // rows across weeks, by day / session / name
  const rows={};
  wd.forEach((w,wi)=>(w.days||[]).forEach((d,di)=>(d.sessions||[]).forEach((s,si)=>(s.exercises||[]).forEach(e=>{
    const k=di+'|'+si+'|'+lc(e.name);(rows[k]=rows[k]||[]).push({wi,e});}))));
  Object.values(rows).forEach(list=>{
    const built=list.filter(x=>kOf[x.wi]>=0);
    if(built.length<2)return;
    const sig=x=>[x.e.sets,x.e.reps,x.e.weight].join('|');
    if(new Set(built.map(sig)).size>1)return;           // he already progresses this row
    const base=JSON.parse(JSON.stringify(built[0].e));
    let did=false;
    list.forEach(x=>{if(!open[x.wi])return;if(progress(x.e,base,Math.max(0,kOf[x.wi]),kOf[x.wi]<0))did=true;});
    if(did)stats.prog++;
  });
  wd.forEach((w,wi)=>{
    if(!open[wi])return;stats.weeks.push(w.week);
    (w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>{
      const ex=s.exercises||[];
      if(!hasTempo)ex.forEach(e=>{if((e.block==='Primary Strength'||e.block==='Accessory')&&!e.tempo){const t=tempoFor(e);if(t){e.tempo=t;stats.tempo++;}}});
      const hasSpeed=ex.some(e=>e.block==='Speed / COD');
      const hasThrow=ex.some(e=>e.block==='Throw / Power'||/throw|toss|med ball/i.test(e.name||''));
      if(hasSpeed&&!hasThrow&&!opts.noThrow){
        const L=letters(s);
        // the plyo group = a letter whose FIRST exercise is a plyo (a lift + jump contrast pair doesn't count)
        const firstBlk={};ex.forEach(e=>{const m=/^([A-Z])\d+$/.exec(e.pair||'');if(m&&!(m[1] in firstBlk))firstBlk[m[1]]=e.block;});
        const plyo=ex.filter(e=>e.block==='Plyo / Reactive').map(e=>/^([A-Z])(\d+)$/.exec(e.pair||'')).filter(m=>m&&firstBlk[m[1]]==='Plyo / Reactive');
        const grp=(plyo.length?plyo:L.filter(m=>RANK[firstBlk[m[1]]]<=2)).slice(-1)[0];
        const letter=grp?grp[1]:'B';const nxt=Math.max(0,...L.filter(m=>m[1]===letter).map(m=>+m[2]))+1;
        const k=kOf[wi];
        const at=ex.reduce((a,e,i)=>new RegExp('^'+letter+'\\d+$').test(e.pair||'')?i:a,-1)+1;
        ex.splice(at||ex.length,0,{pair:letter+nxt,name:throwFor(s),block:'Throw / Power',sets:String(k<0?2:(k>=1?3:2)),reps:'3',
          weight:young?'4 lb':'6 lb',tempo:'',rpe:'',rest:'45 s',cue:'',why:'',src:'upgrade'});
        stats.thr++;
      }
      if(!ex.some(e=>e.block==='Post Work'||/post work|cool[- ]?down/i.test(e.name||''))){
        const L=letters(s);const last=L.reduce((a,m)=>m[1]>a?m[1]:a,'A');
        ex.push({pair:String.fromCharCode(last.charCodeAt(0)+1)+'1',name:POST,block:'Post Work',sets:'1',reps:'4 min',weight:'BW',
          tempo:'',rpe:'',rest:'—',cue:'',why:'',src:'upgrade'});
        stats.post++;
      }
    }));
  });
  p.up1214=true;
  return stats;
};

UP.SKIP=/^(maria-dec26-b1v2|gracie-|miaf-|austin-)/;
UP.runAll=function(){
  const key='up_college_1214';
  if(lsGet(key)==='1')return 0;
    if(typeof S!=='object'||!S||!S.programs||!Array.isArray(S.athletes)||!S.athletes.length)return -1;
  let n=0;
  Object.keys(S.programs).forEach(id=>{
    const p=S.programs[id];if(!p||p.up1214||UP.SKIP.test(p.programVersion||''))return;
    const a=S.athletes.find(x=>x.id===id)||{};
    const st=UP.upgrade(p,{age:a.age,noThrow:/row/i.test(a.sport||'')});
    if(!st)return;
    if(!Array.isArray(p.adjustLog))p.adjustLog=[];
    p.adjustLog.push({date:'2026-12-14',from:'2026-12-14',summary:'Upgraded to the college-sheet standard (weeks '+st.weeks.join(', ')+'; logged weeks kept).',
      changes:[st.prog+' rows now progress week to week',st.tempo+' lifts given tempo',
        (st.thr?'Med ball throw added after the plyos':'No throw added')+'; post work added to close each session']});
    n++;
  });
  lsSet(key,'1');
  if(n)persist();
  return n;
};
/* Retest days: tests go first (right after movement prep), while the athlete is fresh.
   Test groups move as one unit; the session's letters are reassigned in the new order so the
   sheet still reads A, B, C… Only retest weeks with nothing logged change. */
const TEST=/test|vald|laser|best of|film|sweep|ramp/i;
const STD=/5-10-5|\b505\b|pro agility|sprint-to-stop|^10 yd sprint$|^fly 10\b/i;   // standard test drills: tests on a retest day
const PREP=/wall drive|march|a-skip|skip|dribble|ankling/i;
UP.retestFirst=function(p){
  const wd=p.weeks_data||[];let moved=0;
  const logged=n=>[p.actuals,p.done].some(o=>o&&o['wk'+n]&&Object.keys(o['wk'+n]).length);
  wd.forEach(w=>{
    if(!/retest/i.test(w.phase||'')||logged(w.week))return;
    (w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>{
      const ex=s.exercises||[];
      const gk=e=>{const m=/^([A-Z])\d+$/.exec(e.pair||'');return m?m[1]:'~'+e.name;};
      const groups=[];const byKey={};
      ex.forEach(e=>{const k=gk(e);if(!byKey[k]){byKey[k]={k,items:[]};groups.push(byKey[k]);}byKey[k].items.push(e);});
      const prep=groups.filter(g=>g.items.every(e=>e.block==='Movement Prep'));
      const rest=groups.filter(g=>!prep.includes(g));
      const sp=e=>e.block==='Speed / COD'||e.block==='Plyo / Reactive';
      const tst=e=>sp(e)&&(TEST.test(e.name||'')||STD.test(e.name||''));
      const prepD=e=>PREP.test(e.name||'');
      // a test group: at least one test, the rest are tests or prep drills (wall drive, skips…)
      const isT=g=>g.items.some(tst)&&g.items.every(e=>tst(e)||prepD(e));
      const tests=rest.filter(isT),train=rest.filter(g=>!isT(g));
      if(!tests.length||!train.length)return;
      const firstTrain=rest.findIndex(g=>!isT(g)), lastTest=rest.map(isT).lastIndexOf(true);
      if(lastTest<firstTrain)return;                       // already first
      const order=tests.concat(train);
      const letters=rest.map(g=>g.k).filter(k=>/^[A-Z]$/.test(k)).sort();
      let li=0;const map={};
      order.forEach(g=>{if(/^[A-Z]$/.test(g.k))map[g.k]=letters[li++];});
      order.forEach(g=>g.items.forEach(e=>{const m=/^([A-Z])(\d+)$/.exec(e.pair||'');if(m)e.pair=map[m[1]]+m[2];}));
      s.exercises=[].concat(...prep.map(g=>g.items),...order.map(g=>g.items));
      moved++;
    }));
  });
  return moved;
};
UP.runRetest=function(){
  const key='up_retest_1214';
  if(lsGet(key)==='1')return 0;
  if(typeof S!=='object'||!S||!S.programs||!Array.isArray(S.athletes)||!S.athletes.length)return -1;
  let n=0;
  Object.keys(S.programs).forEach(id=>{
    const p=S.programs[id];if(!p||UP.SKIP.test(p.programVersion||''))return;
    const m=UP.retestFirst(p);if(!m)return;
    if(!Array.isArray(p.adjustLog))p.adjustLog=[];
    p.adjustLog.push({date:'2026-12-14',from:'2026-12-14',summary:'Retest days: tests moved to the start of the session ('+m+' session'+(m>1?'s':'')+').',changes:['Tests run right after movement prep, before any training; letters reassigned in the new order']});
    n++;
  });
  lsSet(key,'1');if(n)persist();
  return n;
};
/* Dec 14 audit fixes (one-time; unlogged weeks only):
   · Allegra: her TRX / push-up / face-pull circuit was filed under Plyo / Reactive → Accessory,
     and the plyo-style progression the upgrade gave it is undone (back to 3 × 8–12 push-ups,
     3 × 15 face pulls); week 1's second erg piece D1 → D2 (letter clash)
   · Maria: tempo X/0/X on the trap bar jump is removed (a jump has no tempo)
   · Chloe wk 5 Day A: the med ball throw moves ahead of the squat screen */
UP.fixAudit=function(){
  const key='up_audit_1214';
  if(lsGet(key)==='1')return 0;
  if(typeof S!=='object'||!S||!S.programs||!Array.isArray(S.athletes)||!S.athletes.length)return -1;
  const byName=(f,l)=>S.athletes.find(a=>a.first===f&&(!l||(a.last||'')===l));
  const open=(p,w)=>![p.actuals,p.done].some(o=>o&&o['wk'+w.week]&&Object.keys(o['wk'+w.week]).length);
  const note=(p,summary,changes)=>{if(!Array.isArray(p.adjustLog))p.adjustLog=[];p.adjustLog.push({date:'2026-12-14',from:'2026-12-14',summary,changes});};
  let n=0;
  const al=byName('Allegra'),ap=al&&S.programs[al.id];
  if(ap){let c=0;
    ap.weeks_data.forEach(w=>{if(!open(ap,w))return;(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>{
      (s.exercises||[]).forEach(e=>{
        if(e.block==='Plyo / Reactive'&&/trx|push-up|face pull/i.test(e.name||'')){e.block='Accessory';c++;
          if(/^push-up$/i.test(e.name)){e.sets='3';e.reps='8–12';}
          if(/^band face pull$/i.test(e.name)){e.sets='3';e.reps='15';}}
      });
      const d1=(s.exercises||[]).filter(e=>e.pair==='D1');if(d1.length>1){d1[1].pair='D2';c++;}
    }));});
    if(c){note(ap,'Audit: circuit exercises filed as Accessory, not Plyo; week 1 letters fixed.',['TRX moves, push-ups and face pulls → Accessory (push-ups 3 × 8–12, face pulls 3 × 15)','Week 1: Erg 4 × 500 m is D2']);n++;}
  }
  const mp=S.programs['ds-maria-barrios'];
  if(mp){let c=0;mp.weeks_data.forEach(w=>{if(!open(mp,w))return;(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>(s.exercises||[]).forEach(e=>{
    if(/trap bar jump/i.test(e.name||'')&&/^x\/0\/x$/i.test(e.tempo||'')){e.tempo='';c++;}})));});
    if(c){note(mp,'Audit: tempo removed from the trap bar jump.',['Trap Bar Jump: no tempo (it is a jump)']);n++;}
  }
  const ch=byName('Chloe','Smith'),cp=ch&&S.programs[ch.id];
  if(cp){let c=0;cp.weeks_data.forEach(w=>{if(!open(cp,w))return;(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>{
    const ex=s.exercises||[];const ti=ex.findIndex(e=>e.block==='Throw / Power'),li=ex.findIndex(e=>e.block==='Primary Strength');
    if(ti>li&&li>=0){const t=ex.splice(ti,1)[0];const lp=ex[li].pair;ex.splice(li,0,t);
      if(/^[A-Z]\d+$/.test(t.pair||'')&&/^[A-Z]\d+$/.test(lp||'')&&t.pair[0]===lp[0]){const tp=t.pair;t.pair=lp;ex[li+1].pair=tp;}c++;}
  }));});
    if(c){note(cp,'Audit: med ball throw moved ahead of the lift.',['Throw before the squat screen on '+c+' day(s)']);n++;}
  }
  lsSet(key,'1');if(n)persist();return n;
};
/* Dec 14: 75-minute cap (Austin pushes for 60). Sessions estimated over 75 min are trimmed, in order:
   accessories to 2 sets → throw to 2 sets → the program's own cut-order items become "If time" →
   speed sets down by one (never below 2), largest first. Logged weeks untouched. Rules say
   "75-min cap, push for 60". Estimate: sets × (work + rest); a lettered pair shares one rest per round. */
const secsOf=r=>{r=String(r||'').toLowerCase();const m=/(\d+):(\d+)/.exec(r);if(m)return +m[1]*60+ +m[2];const n=parseFloat(r);if(isNaN(n))return 30;return /min/.test(r)?n*60:n;};
const setsOf=x=>{const s=String(x||'');const m=/(\d+)\s*R\s*\/\s*(\d+)\s*L/.exec(s);if(m)return +m[1]+ +m[2];const n=parseInt(s,10);return isNaN(n)?0:n;};
const workOf=e=>{const r=String(e.reps||''),n=parseFloat(r)||1,side=/side/.test(r)?2:1;
  if(/min/.test(r))return n*60;const m=/(\d+)\s*s\b/.exec(r);if(m)return +m[1]*side+5;
  if(/sprint|yd|fly|505|5-10-5|decel|cut|start|ohm|run/i.test(e.name||''))return 6*side;
  return Math.min(45,Math.max(10,n*3*side));};
UP.minutes=function(ex){
  let t=0;const g=new Map();
  ex.forEach(e=>{
    if(e.skip||e.ifTime)return;
    if(e.block==='Movement Prep'){const n=parseFloat(e.reps);t+=(n&&/min/.test(String(e.reps))?n*60:90);return;}
    if(e.block==='Post Work'){t+=240;return;}
    const m=/^([A-Z])\d+$/.exec(e.pair||'');const k=m?m[1]:'~'+e.name;
    if(!g.has(k))g.set(k,[]);g.get(k).push(e);
  });
  g.forEach(list=>{
    const S=Math.max(1,...list.map(e=>setsOf(e.sets)||1));
    if(list.length===1){const e=list[0];t+=S*(workOf(e)+Math.min(secsOf(e.rest),240));return;}
    t+=S*(list.reduce((a,e)=>a+workOf(e)+15,0)+Math.min(Math.max(...list.map(e=>secsOf(e.rest))),240));
  });
  return t/60+3;
};
UP.CAP=75;
UP.fitSession=function(ex,cut){
  const over=()=>UP.minutes(ex)>UP.CAP;const log=[];
  if(!over())return log;
  ex.filter(e=>e.block==='Accessory'&&/^\d+$/.test(String(e.sets))&&+e.sets>2).forEach(e=>{e.sets='2';});
  if(!over())return log.concat('accessories 2 sets');log.push('accessories 2 sets');
  ex.filter(e=>e.block==='Throw / Power'&&/^\d+$/.test(String(e.sets))&&+e.sets>2).forEach(e=>{e.sets='2';});
  if(!over())return log.concat('throw 2 sets');
  for(const L of cut){
    const e=ex.find(x=>x.pair===L&&!x.ifTime);if(!e)continue;
    e.ifTime=true;e.sets='If time';log.push(L+' if time');
    if(!over())return log;
  }
  let guard=0;
  while(over()&&guard++<12){
    const sp=ex.filter(e=>e.block==='Speed / COD'&&/^\d+$/.test(String(e.sets))&&+e.sets>2&&!/test|vald|ramp|laser/i.test(e.name||''));
    if(!sp.length)break;
    sp.sort((a,b)=>+b.sets-+a.sets)[0].sets=String(+sp[0].sets-1);
    if(log[log.length-1]!=='speed sets -1')log.push('speed sets -1');
  }
  if(over()){
    ex.filter(e=>e.block==='Plyo / Reactive'&&/^\d+$/.test(String(e.sets))&&+e.sets>2).forEach(e=>{e.sets=String(+e.sets-1);});
    log.push('plyo sets -1');
  }
  let g2=0;
  while(over()&&g2++<4){
    const acc=ex.filter(e=>e.block==='Accessory'&&!e.ifTime);if(!acc.length)break;
    const e=acc[acc.length-1];e.ifTime=true;e.sets='If time';log.push((e.pair||e.name)+' if time');
  }
  return log;
};
UP.fitAll=function(){
  const key='up_cap75_1214';
  if(lsGet(key)==='1')return 0;
  if(typeof S!=='object'||!S||!S.programs||!Array.isArray(S.athletes)||!S.athletes.length)return -1;
  let n=0;
  Object.keys(S.programs).forEach(id=>{
    const p=S.programs[id];if(!p||/^austin-/.test(p.programVersion||''))return;
    const rules=(p.rules||[]).join(' ');
    const cm=/cut order:([^.]*)/i.exec(rules);const cut=cm?(cm[1].match(/\b[A-Z]\d+\b/g)||[]):[];
    const logged=w=>[p.actuals,p.done].some(o=>o&&o['wk'+w.week]&&Object.keys(o['wk'+w.week]).length);
    const lines=[];
    (p.weeks_data||[]).forEach(w=>{if(logged(w))return;(w.days||[]).forEach(d=>(d.sessions||[]).forEach(s=>{
      const before=UP.minutes(s.exercises||[]);const l=UP.fitSession(s.exercises||[],cut);
      if(l.length)lines.push('W'+w.week+' '+d.day+': ~'+Math.round(before)+' → ~'+Math.round(UP.minutes(s.exercises))+' min ('+l.join(', ')+')');
    }));});
    if(Array.isArray(p.rules))p.rules=p.rules.map(r=>r.replace(/\b60-min cap\b/,'75-min cap, push for 60'));
    if(lines.length){
      if(Array.isArray(p.rules)&&!p.rules.some(r=>/75-min cap/.test(r)))p.rules.push('75-min cap, push for 60.');
      if(!Array.isArray(p.adjustLog))p.adjustLog=[];
      p.adjustLog.push({date:'2026-12-14',from:'2026-12-14',summary:'Sessions trimmed to fit 75 min ('+lines.length+' sessions).',changes:lines.slice(0,12)});
      n++;
    }
  });
  lsSet(key,'1');if(n)persist();return n;
};
})();
