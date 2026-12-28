/* lift-dropin.js — REP CHECK. Side-view lift video → pose on every frame → per-rep checks, scores,
   bar speed and the 3 things to fix next session. Lives at the top of the Film Room.
   Runs on the device (BlazePose 33-point, MoveNet fallback). No API key, video never leaves the phone.
   Saved into S.filmAnalyses (kind:'lift') so it syncs, shows in Film history and "Save to Session" works.
   Pure analysis core = LIFT.analyze(frames, opts) — tested against synthetic reps with known angles. */
(function(){
'use strict';
if (window.LIFT) return;
const LIFT = window.LIFT = {ver:'1.1'};

/* ======================= geometry ======================= */
const D = 180/Math.PI;
const pt = (fr, n) => fr.kp[n];
function ang3(a,b,c){ // angle at b, 0–180
  const v1x=a.x-b.x, v1y=a.y-b.y, v2x=c.x-b.x, v2y=c.y-b.y;
  const m=Math.hypot(v1x,v1y)*Math.hypot(v2x,v2y); if(!m) return NaN;
  return Math.acos(Math.max(-1,Math.min(1,(v1x*v2x+v1y*v2y)/m)))*D;
}
// segment lower→upper, signed angle from vertical; + = tipped toward the direction the athlete faces
function fromVert(lo, up, f){ return Math.atan2(f*(up.x-lo.x), lo.y-up.y)*D; }
const mid = (a,b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2, s:Math.min(a.s,b.s)});
const median = a => { const b=a.filter(Number.isFinite).sort((x,y)=>x-y); if(!b.length) return NaN; const m=b.length>>1; return b.length%2?b[m]:(b[m-1]+b[m])/2; };
const r0 = v => Math.round(v), r1 = v => Math.round(v*10)/10, r2 = v => Math.round(v*100)/100;
const sg = v => (v>0?'+':'')+v;

const JOINTS = ['shoulder','elbow','wrist','hip','knee','ankle','heel','foot_index'];

/* ---- clean the raw pose track: choose near side, fill dropouts, smooth ---- */
function prepare(raw){
  const n = raw.length;
  // near side = higher mean confidence on the main chain
  const conf = side => { let s=0,c=0; raw.forEach(fr=>['shoulder','elbow','wrist','hip','knee','ankle'].forEach(j=>{const p=fr.kp[side+'_'+j]; if(p){s+=p.s;c++;}})); return c?s/c:0; };
  const side = conf('left') >= conf('right') ? 'left' : 'right';
  const names = JOINTS.map(j=>side+'_'+j).concat(['nose','left_ear','right_ear','left_shoulder','right_shoulder']);
  const hasFoot = raw.filter(fr=>fr.kp[side+'_heel'] && fr.kp[side+'_heel'].s>0.3).length > n*0.5;
  const fps = n>1 ? (n-1)/(raw[n-1].t-raw[0].t) : 30;
  const k = Math.max(2, Math.round(3*fps/30)); // SG half-window: 3 at 30 fps, 6 at 60 fps (~0.1 s each side)
  const sgc = []; for(let i=-k;i<=k;i++) sgc.push((3*(3*k*k+3*k-1)-15*i*i)/((2*k+1)*(4*k*k+4*k-3)));
  const out = raw.map(fr=>({t:fr.t, kp:{}}));
  names.forEach(nm=>{
    const xs=[], ys=[], ss=[];
    raw.forEach((fr,i)=>{ const p=fr.kp[nm]; const ok=p&&p.s>=0.3&&Number.isFinite(p.x); xs[i]=ok?p.x:NaN; ys[i]=ok?p.y:NaN; ss[i]=p?p.s:0; });
    const fill = a => { // linear interpolation across dropouts, hold at ends
      const idx=a.map((v,i)=>Number.isFinite(v)?i:-1).filter(i=>i>=0); if(!idx.length) return null;
      const r=a.slice(); for(let i=0;i<n;i++){ if(Number.isFinite(r[i])) continue;
        const nx=idx.find(j=>j>i), pv=[...idx].reverse().find(j=>j<i);
        r[i] = pv==null ? a[nx] : nx==null ? a[pv] : a[pv]+(a[nx]-a[pv])*(i-pv)/(nx-pv); }
      return r; };
    const smooth = a => a.map((_,i)=>{ if(i<k||i>=n-k){ let s=0,c=0; for(let j=Math.max(0,i-1);j<=Math.min(n-1,i+1);j++){s+=a[j];c++;} return s/c; }
      let s=0; for(let j=-k;j<=k;j++) s+=sgc[j+k]*a[i+j]; return s; });
    const fx=fill(xs), fy=fill(ys); if(!fx) return;
    const sx=smooth(fx), sy=smooth(fy);
    out.forEach((fr,i)=>{ fr.kp[nm.replace(side+'_','N_')]={x:sx[i], y:sy[i], s:ss[i]}; if(nm.startsWith('left_')||nm.startsWith('right_')||nm==='nose') fr.kp[nm]={x:sx[i],y:sy[i],s:ss[i]}; });
  });
  return {frames:out, side, hasFoot, fps};
}

/* facing: toes point forward (BlazePose), else nose ahead of the ears */
function facing(fr, hasFoot){
  const v=[]; fr.forEach(f=>{ const h=f.kp.N_heel, t=f.kp.N_foot_index, nz=f.kp.nose, e1=f.kp.left_ear, e2=f.kp.right_ear;
    if(hasFoot&&h&&t) v.push(Math.sign(t.x-h.x)); else if(nz&&(e1||e2)){ const e=e1&&e2?mid(e1,e2):(e1||e2); v.push(Math.sign(nz.x-e.x)); } });
  return v.reduce((a,b)=>a+b,0) >= 0 ? 1 : -1;
}

/* per-frame measures, all in degrees / pixels */
function measures(P, f, Hpx){
  return P.frames.map(fr=>{
    const g=n=>fr.kp['N_'+n]; const S=g('shoulder'),E=g('elbow'),W=g('wrist'),Hp=g('hip'),K=g('knee'),A=g('ankle'),He=g('heel'),T=g('foot_index');
    const midfootX = P.hasFoot&&He&&T ? (He.x+T.x)/2 : A.x + f*0.04*Hpx;
    return { t:fr.t, Hpx, S,E,W,Hp,K,A,He, midfootX,
      knee: ang3(Hp,K,A), hip: ang3(S,Hp,K), elbow: ang3(S,E,W),
      trunk: fromVert(Hp,S,f), shin: fromVert(A,K,f), forearm: fromVert(E,W,f), arm: fromVert(S,W,f),
      thighElev: Math.atan2(K.y-Hp.y, Math.abs(Hp.x-K.x))*D,
      conf: ['shoulder','elbow','wrist','hip','knee','ankle'].reduce((s,j)=>s+((fr.kp['N_'+j]||{}).s||0),0)/6 };
  });
}

/* segments where pred holds for ≥ minLen frames */
function runs(arr, pred, minLen){ const r=[]; let s=-1; arr.forEach((v,i)=>{ if(pred(v,i)){ if(s<0)s=i; } else if(s>=0){ if(i-s>=minLen) r.push([s,i-1]); s=-1; } }); if(s>=0&&arr.length-s>=minLen) r.push([s,arr.length-1]); return r; }
const argmax = (M,a,b,fn) => { let bi=a,bv=-Infinity; for(let i=a;i<=b;i++){ const v=fn(M[i]); if(v>bv){bv=v;bi=i;} } return bi; };
const argmin = (M,a,b,fn) => argmax(M,a,b,m=>-fn(m));

/* vertical velocity (m/s, + = up) of a point by central difference */
function vel(M, i, key, mPerPx){ const a=M[Math.max(0,i-1)], b=M[Math.min(M.length-1,i+1)]; const dt=b.t-a.t; return dt>0 ? (a[key].y-b[key].y)*mPerPx/dt : 0; }

/* ======================= status rules ======================= */
// band: [targetMax, borderlineMax] on |value| (or on value with dir)
function grade(v, tgt, bord){ if(!Number.isFinite(v)) return 'na'; const a=Math.abs(v); return a<=tgt?'target':a<=bord?'borderline':'error'; }
const PEN = {error:12, borderline:4, target:0, variant:0, info:0, na:0};

/* ======================= lift definitions ======================= */
const LIFTS = {
  push_press: { label:'Push press', bar:'W', primary:'Front and side delts, triceps, upper traps and serratus, with the legs driving and the trunk holding still.',
    reps(M,H){ // wrist above shoulder by > 0.22 H = overhead
      const h=M.map(m=>(m.S.y-m.W.y)/H); const tops=runs(h,v=>v>0.22,3); const out=[]; let prevEnd=0;
      tops.forEach(([a,b])=>{
        const rackH=median(h.slice(prevEnd, a).filter(v=>v<0.12)); const rk0=Number.isFinite(rackH)?rackH:0.02;
        let ps=a; while(ps>prevEnd && h[ps]>rk0+0.02) ps--;               // bar leaves the shoulders
        const winA=Math.max(prevEnd, ps-Math.round(1.2/((M[1]||M[0]).t-M[0].t||1/30)));
        const kMin=argmin(M,winA,a,m=>m.knee);
        const stand=median(M.slice(winA,kMin+1).map(m=>m.knee));
        let ds=kMin; while(ds>winA && M[ds].knee < Math.max(stand,170)-5) ds--;
        const hmax=Math.max(...h.slice(a,b+1));
        let reach=a; while(reach<b && h[reach]<0.97*hmax) reach++;
        let ha=reach; while(ha<b && h[ha]<hmax-0.01) ha++; let hb=b; while(hb>ha && h[hb]<hmax-0.01) hb--;
        const lock=Math.round((ha+hb)/2);                                    // middle of the hold overhead
        let rk=b; while(rk<M.length-1 && h[rk]>rk0+0.01) rk++;
        out.push({start:ds, dip:kMin, reach, lock, hold:[ha,hb], top:[a,b], lowerStart:hb, end:rk});
        prevEnd=rk; });
      return out; },
    checks:[
      {k:'dipTorso', label:'Torso in the dip', unit:'° shift', m:(M,r)=>Math.abs(M[r.dip].trunk-M[r.start].trunk),
        st:v=>grade(v,3,6), skipStrict:true,
        fix:v=>['Dip straight down.','Torso upright, knees forward, heels down. Torso tipped '+r0(v)+'° in the dip.']},
      {k:'dipDepth', label:'Dip depth (knee)', unit:'°', m:(M,r)=>M[r.dip].knee,
        st:v=>v>165?'variant':v<115?'error':'variant', norm:'120–150° for a push press',
        fix:v=>['Shorten the dip.','Knee bends to '+r0(v)+'°. Quick quarter dip, 120–150°, then drive.']},
      {k:'elbow', label:'Elbow at lockout', unit:'°', m:(M,r)=>median(M.slice(r.hold[0],r.hold[1]+1).map(m=>m.elbow)),
        st:v=>v>=168?'target':v>=160?'borderline':'error', norm:'168° or more',
        fix:v=>['Finish the lockout.','Elbow stops at '+r0(v)+'°. Press until the biceps reach the ears.']},
      {k:'arm', label:'Arm at the top', unit:'°', m:(M,r)=>M[r.lock].arm, st:v=>grade(v,5,10), norm:'wrist over the shoulder',
        fix:v=>['Stack the bar over the shoulder.','Arm finishes '+Math.abs(r0(v))+'° '+(v>0?'in front':'behind')+'. Push the head through at the top.']},
      {k:'barMid', label:'Bar vs midfoot at the top', unit:' cm', cm:true, m:(M,r,f)=>f*(M[r.lock].W.x-M[r.lock].midfootX), st:v=>grade(v,6,10), norm:'within 6 cm of midfoot',
        fix:v=>['Press back over the midfoot.','Bar finishes '+Math.abs(r0(v))+' cm '+(v>0?'in front of':'behind')+' the midfoot.']},
      {k:'leanBack', label:'Lean-back at the top', unit:'°', m:(M,r)=>-M[r.lock].trunk, st:v=>v<=7?'target':v<=12?'borderline':'error', norm:'under 7°, ribs down',
        fix:v=>['Ribs down at lockout.','Torso leans back '+r0(v)+'° at the top. Squeeze glutes, ribs down.']},
      {k:'rack', label:'Forearm in the rack', unit:'°', m:(M,r)=>M[r.start].forearm, st:v=>grade(v,10,20), norm:'vertical, within 10°',
        fix:v=>['Stack the forearms.','Forearm sits '+Math.abs(r0(v))+'° off vertical in the rack. Elbows under the wrists.']},
      {k:'legs', label:'Knee at lockout', unit:'°', m:(M,r)=>M[r.lock].knee, st:v=>v>=170?'target':v>=160?'borderline':'variant', norm:'legs straight before the arms finish',
        fix:v=>['Legs finish first.','Knee is '+r0(v)+'° at lockout. Finish the leg drive, then the press.']},
      {k:'lower', label:'Lowering', unit:' s', dec:1, m:(M,r)=>M[r.end].t-M[r.lowerStart].t, st:()=>'info', norm:'measured, not scored'},
    ],
    variant(reps){ return reps.length && reps.every(r=>r.vals.dipDepth>165) ? 'Strict press' : 'Push press'; },
    concentric:r=>[r.dip, r.reach] },

  squat: { label:'Squat', bar:'S', primary:'Quads, glutes and adductors, with the trunk holding the bar over the midfoot.',
    reps(M,H){
      const stand=median(M.filter(m=>m.knee>165).map(m=>m.Hp.y)); const d=M.map(m=>(m.Hp.y-stand)/H);
      return runs(d,v=>v>0.12,3).map(([a,b])=>{ const bot=argmax(M,a,b,m=>m.Hp.y); let s=a; while(s>0&&d[s]>0.008)s--; let e=b; while(e<M.length-1&&d[e]>0.008)e++;
        return {start:s, bottom:bot, end:e, standY:stand, cut:e===M.length-1&&d[e]>0.02}; }); },
    checks:[
      {k:'depth', label:'Depth (thigh vs parallel)', unit:'°', m:(M,r)=>M[r.bottom].thighElev, st:v=>v<=5?'target':v<=15?'borderline':'error', norm:'hip at or below the knee',
        fix:v=>['Hit depth.','Thigh stops '+r0(v)+'° above parallel. Sit the hips to knee height.']},
      {k:'torsoShin', label:'Torso vs shin at the bottom', unit:'°', m:(M,r)=>M[r.bottom].trunk-M[r.bottom].shin, st:v=>grade(v,12,20), norm:'torso and shin near parallel',
        fix:v=>v>0?['Chest up out of the hole.','Torso is '+r0(v)+'° more forward than the shin. Knees forward, chest tall.']:['Sit back more.','Shin is '+Math.abs(r0(v))+'° more forward than the torso.']},
      {k:'heel', label:'Heel lift at the bottom', unit:' cm', cm:true, foot:true, m:(M,r)=>(median(M.filter(m=>m.knee>165).map(m=>m.He.y))-M[r.bottom].He.y), st:v=>v<=1.5?'target':v<=3?'borderline':'error', norm:'heel stays down',
        fix:v=>['Heels down.','Heel lifts '+r1(v)+' cm. Whole foot, weight midfoot.']},
      {k:'barMid', label:'Bar vs midfoot at the bottom', unit:' cm', cm:true, m:(M,r,f)=>f*(M[r.bottom].S.x-M[r.bottom].midfootX), st:v=>grade(v,6,10), norm:'within 6 cm of midfoot',
        fix:v=>['Keep the bar over midfoot.','Bar sits '+Math.abs(r0(v))+' cm '+(v>0?'in front of':'behind')+' midfoot at the bottom.']},
      {k:'hipsFirst', label:'Hips rise first', unit:'° tip', m:(M,r)=>hipsFirst(M,r.bottom,r.end,'Hp'), st:v=>v<=4?'target':v<=8?'borderline':'error', norm:'chest and hips rise together',
        fix:v=>['Chest and hips rise together.','Torso tips '+r0(v)+'° forward out of the hole.']},
      {k:'lockout', label:'Knee at the top', unit:'°', m:(M,r)=>finish(M,r,'knee'), st:v=>v>=168?'target':v>=160?'borderline':'error', norm:'full stand, 168° or more',
        fix:v=>['Stand all the way up.','Knee finishes at '+r0(v)+'°.']},
      {k:'down', label:'Lowering', unit:' s', dec:1, m:(M,r)=>M[r.bottom].t-M[r.start].t, st:()=>'info', norm:'measured, not scored'},
    ],
    variant:()=> 'Squat', concentric:r=>[r.bottom, r.end] },

  trap_bar: { label:'Trap bar deadlift', bar:'W', primary:'Glutes, quads and hamstrings, with the back holding position off the floor.',
    reps(M,H){ return hingeReps(M); },
    checks:[
      {k:'back', label:'Back angle at the start', unit:'°', m:(M,r)=>M[r.bottom].trunk, st:v=>v<=55?'target':v<=65?'borderline':'error', norm:'30–55° from vertical',
        fix:v=>['Hips down at the start.','Back is '+r0(v)+'° from vertical off the floor. Chest up, hips lower.']},
      {k:'hipsFirst', label:'Hips rise first', unit:'° tip', m:(M,r)=>hipsFirst(M,r.bottom,r.lock,'W'), st:v=>v<=3?'target':v<=7?'borderline':'error', norm:'back angle holds off the floor',
        fix:v=>['Push the floor away.','Torso tips '+r0(v)+'° as the bar leaves. Legs and back rise together.']},
      {k:'path', label:'Hand path drift', unit:' cm', cm:true, m:(M,r)=>pathDrift(M,r.bottom,r.lock), st:v=>v<=5?'target':v<=9?'borderline':'error', norm:'straight up, within 5 cm',
        fix:v=>['Stand straight up.','Hands drift '+r0(v)+' cm on the way up.']},
      {k:'lockHip', label:'Hip at lockout', unit:'°', m:(M,r)=>Math.max(...M.slice(r.win[0],r.win[1]+1).map(m=>m.hip)), st:v=>v>=170?'target':v>=160?'borderline':'error', norm:'170° or more',
        fix:v=>['Finish the hips.','Hip stops at '+r0(v)+'°. Squeeze glutes to stand tall.']},
      {k:'leanBack', label:'Lean-back at lockout', unit:'°', m:(M,r)=>Math.max(...M.slice(r.win[0],r.win[1]+1).map(m=>-m.trunk)), st:v=>v<=7?'target':v<=12?'borderline':'error', norm:'under 7°',
        fix:v=>['Stand tall, no lean-back.','Torso leans back '+r0(v)+'° at the top.']},
    ],
    variant:()=> 'Trap bar deadlift', concentric:r=>[r.bottom, r.lock] },

  rdl: { label:'RDL', bar:'W', primary:'Hamstrings and glutes through the hinge, with the back holding position.',
    reps(M,H){ return hingeReps(M); },
    checks:[
      {k:'hinge', label:'Hinge depth (torso)', unit:'°', m:(M,r)=>M[r.arrive].trunk, st:()=>'info', norm:'measured, 45–80° typical'},
      {k:'kneeBot', label:'Knee at the bottom', unit:'°', m:(M,r)=>M[r.arrive].knee, st:v=>v>175?'borderline':v>=145?'target':v>=135?'borderline':'error', norm:'soft knee, 145–175°',
        fix:v=>v>175?['Soft knee.','Knee locked at '+r0(v)+'°. Unlock the knee before the hinge.']:['Hinge, don\'t squat.','Knee bends to '+r0(v)+'°. Push the hips back, shins stay vertical.']},
      {k:'hipBack', label:'Hips back', unit:' cm', cm:true, m:(M,r,f)=>-f*(M[r.arrive].Hp.x-M[r.start].Hp.x), st:v=>v>=8?'target':v>=4?'borderline':'error', norm:'8 cm or more',
        fix:v=>['Hips back.','Hips only travel '+r0(v)+' cm back. Reach the hips to the wall.']},
      {k:'handLeg', label:'Hands to leg at the bottom', unit:' cm', cm:true, m:(M,r,f)=>handToLeg(M[r.arrive],f), st:v=>v<=10?'target':v<=15?'borderline':'error', norm:'bar close to the legs',
        fix:v=>['Keep the bar on the legs.','Hands drift '+r0(v)+' cm off the leg at the bottom. Lats tight.']},
      {k:'lockHip', label:'Hip at lockout', unit:'°', m:(M,r)=>Math.max(...M.slice(r.win[0],r.win[1]+1).map(m=>m.hip)), st:v=>v>=170?'target':v>=160?'borderline':'error', norm:'170° or more',
        fix:v=>['Finish the hips.','Hip stops at '+r0(v)+'°.']},
      {k:'leanBack', label:'Lean-back at lockout', unit:'°', m:(M,r)=>Math.max(...M.slice(r.win[0],r.win[1]+1).map(m=>-m.trunk)), st:v=>v<=7?'target':v<=12?'borderline':'error', norm:'under 7°',
        fix:v=>['Stand tall, no lean-back.','Torso leans back '+r0(v)+'° at the top.']},
      {k:'down', label:'Lowering', unit:' s', dec:1, m:(M,r)=>M[r.arrive].t-M[r.start].t, st:()=>'info', norm:'measured, not scored'},
    ],
    variant:()=> 'RDL', concentric:r=>[r.bottom, r.lock] },

  split_squat: { label:'Split squat', bar:'S', frontNear:true, primary:'Quads and glutes of the front leg, with the trunk holding still.',
    reps(M,H){ return dropReps(M,H,'Hp',0.10); },
    checks:[
      {k:'depth', label:'Depth (front thigh vs parallel)', unit:'°', m:(M,r)=>M[r.bottom].thighElev, st:v=>v<=10?'target':v<=25?'borderline':'error', norm:'front thigh near parallel',
        fix:v=>['Get deeper.','Front thigh stops '+r0(v)+'° above parallel. Drop the back knee straight down.']},
      {k:'heel', label:'Front heel lift', unit:' cm', cm:true, foot:true, m:(M,r)=>M[r.start].He.y-M[r.bottom].He.y, st:v=>v<=1.5?'target':v<=3?'borderline':'error', norm:'heel stays down',
        fix:v=>['Front heel down.','Front heel lifts '+r1(v)+' cm. Longer stance or a lighter load.']},
      {k:'tip', label:'Torso change on the way up', unit:'° tip', m:(M,r)=>hipsFirst(M,r.bottom,r.end,'Hp'), st:v=>v<=6?'target':v<=12?'borderline':'error', norm:'torso holds its angle',
        fix:v=>['Hold the torso angle.','Torso tips '+r0(v)+'° forward out of the bottom.']},
      {k:'lockout', label:'Front knee at the top', unit:'°', m:(M,r)=>finish(M,r,'knee'), st:v=>v>=155?'target':v>=145?'borderline':'error', norm:'155° or more',
        fix:v=>['Stand all the way up.','Front knee finishes at '+r0(v)+'°.']},
      {k:'lean', label:'Torso lean at the bottom', unit:'°', m:(M,r)=>M[r.bottom].trunk, st:()=>'info', norm:'measured, not scored: upright for quads, tipped for glutes'},
      {k:'down', label:'Lowering', unit:' s', dec:1, m:(M,r)=>M[r.bottom].t-M[r.start].t, st:()=>'info', norm:'measured, not scored'},
    ],
    variant:()=> 'Split squat', concentric:r=>[r.bottom, r.end] },

  pushup: { label:'Push-up', bar:'S', primary:'Chest, triceps and front delts, with the trunk holding a straight line.',
    reps(M,H){ return dropReps(M,H,'S',0.03).filter(r=>M[r.bottom].elbow<150); },
    checks:[
      {k:'depth', label:'Elbow at the bottom', unit:'°', m:(M,r)=>M[r.bottom].elbow, st:v=>v<=95?'target':v<=110?'borderline':'error', norm:'95° or less',
        fix:v=>['Go lower.','Elbow only bends to '+r0(v)+'°. Chest to a fist off the floor.']},
      {k:'line', label:'Body line (hips)', unit:'°', m:(M,r)=>{ const L=M.slice(r.start,r.end+1).map(bodyLine); return L.reduce((a,b)=>Math.abs(b)>Math.abs(a)?b:a,0); }, st:v=>grade(v,14,22), norm:'straight from shoulder to ankle',
        fix:v=>v>0?['Hips up, ribs down.','Hips sag '+r0(v)+'° out of line. Squeeze glutes.']:['Hips down.','Hips pike '+Math.abs(r0(v))+'° out of line.']},
      {k:'lockout', label:'Elbow at the top', unit:'°', m:(M,r)=>finish(M,r,'elbow'), st:v=>v>=158?'target':v>=148?'borderline':'error', norm:'158° or more',
        fix:v=>['Finish the press.','Elbow stops at '+r0(v)+'°. Push the floor away at the top.']},
      {k:'down', label:'Lowering', unit:' s', dec:1, m:(M,r)=>M[r.bottom].t-M[r.start].t, st:()=>'info', norm:'measured, not scored'},
    ],
    variant:()=> 'Push-up', concentric:r=>[r.bottom, r.end] },
};
/* reps where one point drops from its usual top height and comes back (split squat hips, push-up shoulders) */
/* the straightest the joint gets as the rep finishes: the rep is marked over just before the last few degrees */
function finish(M,r,key){ if(r.cut) return NaN; /* the clip stops before the rep does */ const t=M[r.end].t+0.7; let v=M[r.end][key]; for(let i=r.end;i<M.length&&M[i].t<=t;i++) if(M[i][key]>v) v=M[i][key]; return v; }
function dropReps(M,H,key,min){
  const ys=M.map(m=>m[key].y).slice().sort((a,b)=>a-b), top=ys[Math.floor(ys.length*0.12)], d=M.map(m=>(m[key].y-top)/H);
  return runs(d,v=>v>min,3).map(([a,b])=>{ const bot=argmax(M,a,b,m=>m[key].y); let s=a; while(s>0&&d[s]>0.012)s--; let e=b; while(e<M.length-1&&d[e]>0.012)e++; return {start:s,bottom:bot,end:e,cut:e===M.length-1&&d[e]>0.02}; });
}
/* + = hips sag below the shoulder-to-ankle line, − = hips piked above it */
function bodyLine(m){ const off=180-ang3(m.S,m.Hp,m.A), t=(m.Hp.x-m.S.x)/((m.A.x-m.S.x)||1), y=m.S.y+(m.A.y-m.S.y)*t; return m.Hp.y>y?off:-off; }

/* one photo = one moment. Which checks can honestly be read from it */
const PHOTO = {
  squat: (m)=> m.knee<150 ? ['the bottom',['depth','torsoShin','barMid']] : null,
  split_squat: (m)=> m.knee<150 ? ['the bottom',['depth','lean']] : null,
  trap_bar: (m)=> m.trunk>25 ? ['the start',['back']] : ['lockout',['lockHip','leanBack']],
  rdl: (m)=> m.trunk>30 ? ['the bottom',['kneeBot','handLeg','hinge']] : ['lockout',['lockHip','leanBack']],
  push_press: (m,H)=> (m.S.y-m.W.y)/H>0.22 ? ['lockout',['elbow','arm','barMid','leanBack','legs']] : ['the rack',['rack']],
  pushup: (m)=> m.elbow<=135 ? ['the bottom',['depth','line']] : ['the top',['lockout','line']],
};
const WANT = {squat:'the bottom of the squat', split_squat:'the bottom of the rep'};
function hingeReps(M){ // reps = torso past 30°; bottom = liftoff (last frame the hands sit at their lowest); top = hands highest after
  const H = M.length ? M[0].Hpx : 1;
  const stand = median(M.filter(m=>m.trunk<12).map(m=>m.trunk)); const st=Number.isFinite(stand)?stand:3;
  const segs = runs(M.map(m=>m.trunk), v=>v>25, 3);
  return segs.map(([a,b],si)=>{ if(Math.max(...M.slice(a,b+1).map(m=>m.trunk))<30) return null;
    const lowY=Math.max(...M.slice(a,b+1).map(m=>m.W.y)); const tol=0.008*H;
    let arrive=a; while(arrive<b && M[arrive].W.y<lowY-tol) arrive++;
    let bot=b; while(bot>arrive && M[bot].W.y<lowY-tol) bot--;
    let s=a; while(s>0&&M[s].trunk>st+3)s--;
    const nextA = si+1<segs.length ? segs[si+1][0] : M.length-1;
    let hiY=Infinity; for(let i=b;i<=nextA;i++) hiY=Math.min(hiY,M[i].W.y);
    let l=b; while(l<nextA && M[l].W.y>hiY+tol) l++;
    return {start:s, arrive, bottom:bot, lock:l, win:[l,nextA], end:l}; }).filter(Boolean);   // lockout window runs to the next descent
}
// forward tip of the torso over the first 60% of the rise of `key` (hip for squat, hands for pulls)
function hipsFirst(M,a,b,key){ const y0=M[a][key].y, y1=Math.min(...M.slice(a,b+1).map(m=>m[key].y)); const goal=y0-(y0-y1)*0.6;
  let i=a; while(i<b && M[i][key].y>goal) i++; let mx=0; for(let j=a;j<=i;j++) mx=Math.max(mx, M[j].trunk-M[a].trunk); return mx; }
function pathDrift(M,a,b){ const x0=M[a].W.x; return Math.max(...M.slice(a,b+1).map(m=>Math.abs(m.W.x-x0))); }
function handToLeg(m,f){ // horizontal gap from hands to the near leg line at hand height
  const seg = m.W.y > m.K.y ? [m.K,m.A] : [m.Hp,m.K]; const [p,q]=seg; const tt=(m.W.y-p.y)/((q.y-p.y)||1);
  const lx=p.x+(q.x-p.x)*Math.max(0,Math.min(1,tt)); return f*(m.W.x-lx); }

/* ======================= analyze ======================= */
LIFT.LIFTS = LIFTS;
LIFT.analyze = function(raw, opt){
  opt = opt||{};
  if (!raw || raw.length < 10) return {error:'Not enough frames with a body in them. Refilm with the whole body in the shot.'};
  const L = LIFTS[opt.lift]; if(!L) return {error:'Unknown lift'};
  const P = prepare(raw); const f = facing(P.frames, P.hasFoot);
  // scale: thigh + shank ≈ 0.491 × standing height (Winter). Stable in any posture.
  const legPx = median(P.frames.map(fr=>{ const g=n=>fr.kp['N_'+n]; return Math.hypot(g('hip').x-g('knee').x,g('hip').y-g('knee').y)+Math.hypot(g('knee').x-g('ankle').x,g('knee').y-g('ankle').y); }));
  const Hpx = legPx/0.491, Hcm = opt.heightCm || 170, cmPerPx = Hcm/Hpx, mPerPx = cmPerPx/100;
  const M = measures(P, f, Hpx);
  // camera check: from the side the shoulders overlap
  const sw = median(P.frames.map(fr=>Math.abs(fr.kp.left_shoulder.x-fr.kp.right_shoulder.x)))/Hpx;
  const warnings = [];
  if (sw > 0.12) warnings.push('Shoulders look open to the camera. Film straight from the side for true angles.');
  if (!P.hasFoot) warnings.push('Feet not tracked: midfoot estimated from the ankle, heel lift not measured.');
  if (!opt.heightCm) warnings.push('No height entered: cm and m/s are scaled from a 170 cm (5\'7") athlete.');

  if (L.frontNear && !frontNear(raw, P, f)) return {error:'The front leg has to be the one nearest the camera. Film from the other side, or have the athlete switch legs.', warnings, sw};
  const segs = L.reps(M, Hpx), skip = opt.skip||[];
  if (!segs.length) return {error:'No reps found. Check the lift picked matches the video and the whole body stays in frame.', warnings, sw};
  const reps = segs.map((r,i)=>{
    const vals={}, st={};
    L.checks.forEach(c=>{ if((c.foot && !P.hasFoot) || skip.includes(c.k)){ vals[c.k]=NaN; st[c.k]='na'; return; }
      let v=c.m(M,r,f); if(c.cm) v*=cmPerPx; vals[c.k]=v; st[c.k]=Number.isFinite(v)?c.st(v):'na'; });
    const [ca,cb]=L.concentric(r), bk=L.bar;
    let peak=0; for(let j=ca;j<=cb;j++) peak=Math.max(peak, vel(M,j,bk,mPerPx));
    const dt=M[cb].t-M[ca].t, avg = dt>0 ? (M[ca][bk].y-M[cb][bk].y)*mPerPx/dt : 0;
    const conf = M.slice(r.start, r.end+1).reduce((s,m)=>s+m.conf,0)/Math.max(1,r.end-r.start+1);
    return {i, seg:r, vals, st, peak, avg, conf, t0:M[r.start].t, t1:M[r.end].t};
  });
  const variant = L.variant(reps.map(r=>({vals:r.vals})));
  const strict = variant==='Strict press';
  reps.forEach(r=>{ if(strict) L.checks.forEach(c=>{ if(c.skipStrict) r.st[c.k]='na'; });
    r.score = Math.max(0, 100 - L.checks.reduce((s,c)=>s+(PEN[r.st[c.k]]||0),0)); });
  // velocity
  const best = Math.max(...reps.map(r=>r.peak)); const last = reps[reps.length-1].peak;
  const vloss = reps.length>1 && best>0 ? (best-last)/best*100 : 0;
  const avgScore = Math.round(reps.reduce((s,r)=>s+r.score,0)/reps.length);
  const meanAvg = reps.reduce((s,r)=>s+r.avg,0)/reps.length;
  if (reps.some(r=>r.conf<0.5)) warnings.push('Low tracking confidence on some reps: baggy clothes, poor light or the body leaving the frame. Treat those numbers loosely.');

  // per-check summary
  const rows = L.checks.map(c=>{
    const vs=reps.map(r=>r.vals[c.k]), ss=reps.map(r=>r.st[c.k]);
    const nErr=ss.filter(s=>s==='error').length, nBord=ss.filter(s=>s==='borderline').length;
    const overall = nErr ? 'error' : nBord ? 'borderline' : ss.every(s=>s==='na') ? 'na' : ss.includes('variant') ? 'variant' : ss.every(s=>s==='info'||s==='na') ? 'info' : 'target';
    const worst = (()=>{ let wi=-1, wv=-1; ss.forEach((s,i)=>{ const w={error:3,borderline:2}[s]||0; if(w>wv||(w===wv&&Math.abs(vs[i])>Math.abs(vs[wi]))){wv=w;wi=i;} }); return vs[wi]; })();
    return {k:c.k, label:c.label, unit:c.unit, dec:c.dec, norm:c.norm||'', vals:vs, sts:ss, nErr, nBord, overall, worst, fix:c.fix?c.fix(worst):null};
  });
  const n=reps.length, inReps=x=> x===n ? (n===1?'the rep':'every rep') : x+' of '+n+' reps';
  const errs=rows.filter(r=>r.nErr).sort((a,b)=>b.nErr-a.nErr), bords=rows.filter(r=>!r.nErr&&r.nBord).sort((a,b)=>b.nBord-a.nBord);
  const passes=rows.filter(r=>r.overall==='target').map(r=>r.label.toLowerCase());
  let verdict = errs.length===0 && bords.length<=1 ? 'Solid, repeatable technique.' : errs.length ? 'Fixable technique.' : 'Good technique with a couple of things to tighten.';
  if (passes.length) verdict += ' On target: '+passes.slice(0,3).join(', ')+'.';
  if (errs.length) verdict += ' Main error, in '+inReps(errs[0].nErr)+': '+errs[0].label.toLowerCase()+' ('+fmt(errs[0].worst,errs[0])+').';
  if (bords.length) verdict += ' Borderline: '+bords.slice(0,2).map(b=>b.label.toLowerCase()+' ('+fmt(b.worst,b)+')').join(', ')+'.';
  if (vloss>=20) verdict += ' Bar speed drops '+r0(vloss)+'% by the last rep.';
  const next = errs.concat(bords).filter(r=>r.fix).slice(0,3).map(r=>({head:r.fix[0], body:r.fix[1]}));
  const grade_ = avgScore>=90?'A':avgScore>=80?'B':avgScore>=70?'C':avgScore>=60?'D':'F';
  return { lift:opt.lift, liftLabel:L.label, variant, primary:L.primary, facing:f>0?'right':'left', side:P.side, fps:r0(P.fps), frames:raw.length,
    heightCm:Hcm, heightEntered:!!opt.heightCm, foot:P.hasFoot, warnings, sw:r2(sw),
    reps: reps.map(r=>({score:r.score, peak:r2(r.peak), avg:r2(r.avg), conf:r2(r.conf), t0:r2(r.t0), t1:r2(r.t1)})),
    rows: rows.map(({fix,...x})=>x), avgScore, grade:grade_, meanAvg:r2(meanAvg), vloss:r0(vloss), nErr:errs.length, nBord:bords.length, verdict, next,
    _M: M, _segs: segs };
};
function frontNear(raw, P, f){ // the tracked (near) foot sits ahead of the far one
  const far = P.side==='left'?'right':'left'; const d=raw.map(fr=>{ const a=fr.kp[P.side+'_ankle'], b=fr.kp[far+'_ankle']; return a&&b ? f*(a.x-b.x) : NaN; }); return !(median(d)<0);
}
/* one frame: which position it is, the checks that position allows, and the same rules as video */
LIFT.photo = function(frame, opt){
  const L=LIFTS[opt.lift]; if(!L||!frame||!frame.kp) return {error:'No body found in this photo. Use one with the whole body in the shot.'};
  const P=prepare([frame]), f=facing(P.frames,P.hasFoot), g=n=>P.frames[0].kp['N_'+n];
  if(['shoulder','elbow','wrist','hip','knee','ankle'].some(n=>!g(n))) return {error:'Part of the body is hidden or cut off. Use a photo with the whole body in the shot.'};
  const Hpx=(Math.hypot(g('hip').x-g('knee').x,g('hip').y-g('knee').y)+Math.hypot(g('knee').x-g('ankle').x,g('knee').y-g('ankle').y))/0.491, cm=(opt.heightCm||170)/Hpx;
  const M=measures(P,f,Hpx), k=P.frames[0].kp, sw=Math.abs(k.left_shoulder.x-k.right_shoulder.x)/Hpx, warnings=[];
  if(sw>0.12) warnings.push('Shoulders look open to the camera. Film straight from the side for true angles.');
  if(L.frontNear && !frontNear([frame],P,f)) return {error:'The front leg has to be the one nearest the camera. Take it from the other side.', sw, _M:M};
  const pos=PHOTO[opt.lift](M[0],Hpx); if(!pos) return {error:'This photo looks like the top of the rep. Use one at '+WANT[opt.lift]+'.', sw, _M:M};
  const z={start:0,dip:0,reach:0,lock:0,hold:[0,0],top:[0,0],lowerStart:0,bottom:0,arrive:0,win:[0,0],end:0};
  const rows=L.checks.filter(c=>pos[1].includes(c.k)&&!(opt.skip||[]).includes(c.k)).map(c=>{ let v=c.m(M,z,f); if(c.cm) v*=cm; const s=c.st(v);
    return {k:c.k,label:c.label,unit:c.unit,dec:c.dec,norm:c.norm||'',vals:[v],sts:[s],nErr:+(s==='error'),nBord:+(s==='borderline'),overall:s,worst:v,fix:c.fix&&(s==='error'||s==='borderline')?c.fix(v):null}; });
  return {lift:opt.lift, liftLabel:L.label, variant:L.label, position:pos[0], side:P.side, facing:f>0?'right':'left', rows, sw, conf:M[0].conf, warnings, heightCm:opt.heightCm||170, heightEntered:!!opt.heightCm, _M:M};
};
function fmt(v,row){ if(!Number.isFinite(v)) return '–'; const d=row.dec||0; const s=d?(Math.round(v*10)/10).toFixed(1):String(Math.round(v)); return s+(row.unit||''); }
LIFT.fmt = fmt;

/* ======================= pose (browser) ======================= */
let _det=null, _detKind='';
function addScript(src){ return new Promise((res,rej)=>{ if([...document.scripts].some(s=>s.src===src)) return res(); const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('Could not load '+src)); document.head.appendChild(s); }); }
async function detector(onMsg){
  if (_det) return _det;
  if (!window.tf) await addScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js');
  if (!window.poseDetection) await addScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js');
  try { await tf.setBackend('webgl'); } catch(e){}
  await tf.ready();
  try { onMsg&&onMsg('Loading 33-point body model…');
    _det = await poseDetection.createDetector(poseDetection.SupportedModels.BlazePose, {runtime:'tfjs', modelType:'full', enableSmoothing:false}); _detKind='BlazePose (33 points)';
  } catch(e){ console.warn('[LIFT] BlazePose from the first source failed, trying the second', e);
    try { const base='https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/'; await addScript(base+'pose.js');
      _det = await poseDetection.createDetector(poseDetection.SupportedModels.BlazePose, {runtime:'mediapipe', solutionPath:base.slice(0,-1), modelType:'full', enableSmoothing:false});
      const c=document.createElement('canvas'); c.width=c.height=64; await _det.estimatePoses(c); _detKind='BlazePose (33 points)'; return _det;
    } catch(e2){ _det=null; console.warn('[LIFT] second source failed, MoveNet fallback', e2); }
    onMsg&&onMsg('Loading 17-point body model…');
    _det = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {modelType:poseDetection.movenet.modelType.SINGLEPOSE_THUNDER}); _detKind='MoveNet Thunder (17 points)'; }
  return _det;
}
const kpOf = p => { if(!p||!p.keypoints) return null; const kp={}; p.keypoints.forEach(k=>{ if(k.name) kp[k.name]={x:k.x,y:k.y,s:k.score==null?1:k.score}; }); return kp.left_hip&&kp.right_hip&&kp.left_knee ? kp : null; };
LIFT.detectStill = async function(cv, onMsg){ const det=await detector(onMsg); try{ det.reset&&det.reset(); }catch(e){} let kp=null; for(let i=0;i<3;i++){ const p=await det.estimatePoses(cv); kp=kpOf(p&&p[0])||kp; } try{ det.reset&&det.reset(); }catch(e){} return kp&&{t:0,kp}; };
LIFT.frameAt = async function(v,t,w){ await seek(v,t); const cw=Math.min(w||720,v.videoWidth), c=document.createElement('canvas'); c.width=cw; c.height=Math.round(v.videoHeight*cw/v.videoWidth); c.getContext('2d').drawImage(v,0,0,c.width,c.height); return c; };
function seek(v,t){ return new Promise(res=>{ const done=()=>{v.removeEventListener('seeked',done);res();}; v.addEventListener('seeked',done); v.currentTime=t; setTimeout(done,1500); }); }
LIFT.track = async function(file, onProg){
  const det = await detector(m=>onProg&&onProg(0,m)); try{ det.reset&&det.reset(); }catch(e){}
  const v=document.createElement('video'); v.muted=true; v.playsInline=true; v.setAttribute('playsinline',''); v.preload='auto'; v.src=URL.createObjectURL(file);
  await new Promise((res,rej)=>{ v.onloadeddata=res; v.onerror=()=>rej(new Error('This video format could not be read. Try a .mov or .mp4 from the camera.')); setTimeout(res,8000); });
  const dur=Math.min(v.duration||0, 30); if(!dur) throw new Error('Video has no length.');
  const step=1/30, cw=Math.min(480, v.videoWidth), ch=Math.round(v.videoHeight*cw/v.videoWidth);
  const cv=document.createElement('canvas'); cv.width=cw; cv.height=ch; const cx=cv.getContext('2d');
  const frames=[]; let thumb=null, bestH=-1;
  for (let t=0; t<=dur-0.001; t+=step){
    await seek(v,t); cx.drawImage(v,0,0,cw,ch);
    let poses=[]; try{ poses = await det.estimatePoses(cv); }catch(e){}
    const p=poses&&poses[0];
    if (p && p.keypoints){ const kp={}; p.keypoints.forEach(k=>{ if(k.name) kp[k.name]={x:k.x,y:k.y,s:k.score==null?1:k.score}; });
      if (kp.left_hip && kp.right_hip && kp.left_knee) frames.push({t:v.currentTime||t, kp}); }
    onProg && onProg(t/dur, 'Tracking frame '+(frames.length)+' · '+t.toFixed(1)+' of '+dur.toFixed(1)+' s');
  }
  return {frames, url:v.src, w:cw, h:ch, model:_detKind, duration:dur};
};
LIFT.thumb = async function(url, t, w){ const v=document.createElement('video'); v.muted=true; v.playsInline=true; v.src=url; await new Promise(r=>{v.onloadeddata=r;setTimeout(r,4000);}); await seek(v,t);
  const cw=w||240, ch=Math.round(v.videoHeight*cw/v.videoWidth); const c=document.createElement('canvas'); c.width=cw; c.height=ch; c.getContext('2d').drawImage(v,0,0,cw,ch); try{return c.toDataURL('image/jpeg',0.7);}catch(e){return null;} };

/* ======================= UI ======================= */
const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const COL = {target:'var(--accent)', borderline:'var(--orange)', error:'var(--red)', variant:'#a78bfa', info:'var(--text2)', na:'var(--text3)'};
const WORD = {target:'on target', borderline:'borderline', error:'fix', variant:'variant', info:'measured', na:'not measured'};
const CSS = `
#lift-card .lc-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#lift-card select,#lift-card input[type=number]{font-size:13px;padding:6px 10px}
#lift-prog{height:3px;background:var(--border);margin-top:10px;display:none}#lift-prog i{display:block;height:100%;width:0;background:var(--accent);transition:width .2s}
#lift-msg{font-size:10px;color:var(--text2);margin-top:6px;min-height:14px}
.lr{font-family:var(--mono)}.lr h2{font-family:var(--disp);font-size:20px;letter-spacing:.5px;color:var(--text);margin:0 0 2px}
.lr .sub{font-size:10px;color:var(--text2)}
.lr .scores{display:flex;gap:10px;margin:12px 0}.lr .sc{border:1px solid var(--border2);padding:8px 12px;text-align:center;min-width:62px}
.lr .sc b{display:block;font-family:var(--disp);font-size:24px;line-height:1.1}.lr .sc span{font-size:9px;color:var(--text2)}
.lr .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:0;border-top:1px solid var(--border2);border-bottom:1px solid var(--border2);margin:10px 0}
.lr .kpi{padding:10px 10px 10px 0}.lr .kpi b{display:block;font-family:var(--disp);font-size:20px;color:var(--text)}.lr .kpi span{font-size:9px;color:var(--text2)}
.lr .verdict{font-size:12px;line-height:1.6;color:var(--text);margin:10px 0 14px}
.lr table{width:100%;border-collapse:collapse;font-size:11px}.lr th{font-size:8px;letter-spacing:2px;text-transform:uppercase;color:var(--text3);text-align:left;padding:6px 6px 6px 0;border-bottom:1px solid var(--border2)}
.lr td{padding:7px 6px 7px 0;border-bottom:1px solid var(--border);color:var(--text);vertical-align:top}.lr td.c{white-space:nowrap}
.lr .dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;vertical-align:1px}
.lr .next{border-top:2px solid var(--orange);padding-top:10px;margin-top:14px}.lr .next ol{margin:6px 0 0 0;padding:0;list-style:none}
.lr .next li{display:flex;gap:10px;margin:7px 0;font-size:11px;line-height:1.5}.lr .next li i{font-style:normal;font-family:var(--disp);font-size:18px;color:var(--orange);line-height:1}
.lr .warn{font-size:10px;color:var(--orange);margin:4px 0}.lr details{margin-top:12px;font-size:10px;color:var(--text2);line-height:1.6}
.lr .replay{position:relative;max-width:420px;margin:10px 0}.lr .replay video,.lr .replay canvas{width:100%;display:block}.lr .replay canvas{position:absolute;inset:0;pointer-events:none}
.lr .tw{overflow-x:auto}`;

function mount(){
  const pg=document.getElementById('pg-film'); if(!pg) return false;
  if (document.getElementById('lift-card')) return true;
  if (!document.getElementById('lift-css')){ const st=document.createElement('style'); st.id='lift-css'; st.textContent=CSS; document.head.appendChild(st); }
  const card=document.createElement('div'); card.className='card'; card.id='lift-card';
  card.innerHTML = '<div class="card-title">Rep check &middot; side-view lift video</div>'
   +'<div class="lc-row"><select id="lift-type">'+Object.entries(LIFTS).map(([k,l])=>'<option value="'+k+'">'+l.label+'</option>').join('')+'</select>'
   +'<input type="number" id="lift-ht" placeholder="Height in" min="40" max="90" style="width:100px">'
   +'<label for="lift-file" class="btn btn-primary" style="cursor:pointer">Analyze video</label>'
   +'<input type="file" id="lift-file" accept="video/*" style="position:absolute;left:-9999px;opacity:0;width:1px;height:1px"></div>'
   +'<div class="sub" style="font-size:10px;color:var(--text2);margin-top:8px">Phone on a tripod at hip height, straight from the side, whole body and bar in frame, up to 30 s. Pick the athlete above.</div>'
   +'<div id="lift-prog"><i></i></div><div id="lift-msg"></div>';
  const ph=pg.querySelector('.ph'); ph ? ph.after(card) : pg.prepend(card);
  const ath=document.getElementById('film-ath');
  const syncHt=()=>{ const a=curAth(); const el=document.getElementById('lift-ht'); if(el) el.value = a&&a.heightIn ? a.heightIn : ''; };
  if (ath) ath.addEventListener('change', syncHt); syncHt();
  document.getElementById('lift-file').addEventListener('change', e=>{ const f=e.target.files[0]; e.target.value=''; if(f) run(f); });
  return true;
}
function curAth(){ const id=(document.getElementById('film-ath')||{}).value; return id && typeof S==='object' ? (S.athletes||[]).find(a=>a.id===id) : null; }
let busy=false, lastVideo=null;
async function run(file){
  if (busy) return; busy=true;
  const prog=document.getElementById('lift-prog'), bar=prog.querySelector('i'), msg=document.getElementById('lift-msg');
  const say=(p,m)=>{ prog.style.display='block'; bar.style.width=Math.round(p*100)+'%'; if(m) msg.textContent=m; };
  try{
    const lift=document.getElementById('lift-type').value;
    const htIn=parseFloat(document.getElementById('lift-ht').value);
    const a=curAth(); if(a && htIn>=40 && htIn<=90 && a.heightIn!==htIn){ a.heightIn=htIn; try{save();}catch(e){} }
    say(0,'Loading body model…');
    const tr=await LIFT.track(file, say);
    say(1,'Scoring reps…');
    const res=LIFT.analyze(tr.frames, {lift, heightCm: htIn>=40&&htIn<=90 ? htIn*2.54 : null});
    if (res.error){ msg.textContent=res.error+(res.warnings&&res.warnings.length?' '+res.warnings.join(' '):''); prog.style.display='none'; busy=false; return; }
    res.model=tr.model;
    lastVideo={url:tr.url, M:res._M, segs:res._segs, w:tr.w, h:tr.h};
    const thumbT = res.reps[0] ? (res.reps[0].t0+res.reps[0].t1)/2 : 0;
    let thumb=null; try{ thumb=await LIFT.thumb(tr.url, thumbT, 160); }catch(e){}
    const {_M,_segs,...keep}=res;
    const an_=typeof an==='function'?an:(x=>x.first+' '+x.last);
    const analysis={ id:(typeof uid==='function'?uid():Date.now().toString(36)), kind:'lift', ts:new Date().toLocaleString(), date:(typeof today==='function'?today():new Date().toISOString().slice(0,10)),
      athId:a?a.id:'', athName:a?an_(a):'', movementLabel:res.variant+' · rep check', thumbnail:thumb,
      result:{ overallGrade:res.grade, summary:res.verdict+(res.next.length?' Next: '+res.next.map(x=>x.head).join(' '):''), lift:keep } };
    if (typeof S==='object'){ if(!S.filmAnalyses) S.filmAnalyses=[]; S.filmAnalyses.unshift(analysis); if(S.filmAnalyses.length>20) S.filmAnalyses=S.filmAnalyses.slice(0,20); try{save();}catch(e){} }
    try{ renderFilmHistory(); }catch(e){}
    prog.style.display='none'; msg.textContent='';
    showFilmOutput(analysis);
    lastVideo.id=analysis.id; mountReplay();
    const out=document.getElementById('film-output'); if(out&&out.scrollIntoView) out.scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){ console.error('[LIFT]',e); msg.textContent='Could not analyze: '+(e.message||e)+'. Needs a connection the first time to load the body model.'; prog.style.display='none'; }
  busy=false;
}

LIFT.run = f => run(f);
LIFT.render = function(a){
  const R=a.result.lift, n=R.reps.length;
  const sc=s=>s>=90?'var(--accent)':s>=80?'var(--blue)':s>=70?'var(--orange)':'var(--red)';
  const scores=R.reps.map((r,i)=>'<div class="sc"><b style="color:'+sc(r.score)+'">'+r.score+'</b><span>rep '+(i+1)+'</span></div>').join('');
  const best=Math.max(...R.reps.map(r=>r.peak));
  const kpis=[[n,'reps analysed'],[R.avgScore,'average score of 100'],[R.variant,'recognised variant'],[R.nErr+' + '+R.nBord,'to fix: errors + borderline'],
    [R.meanAvg.toFixed(2)+' m/s','average bar speed up'+(R.vloss>0?'; peak drops '+R.vloss+'% by rep '+n:'')]];
  const kp=kpis.map(([b,s])=>'<div class="kpi"><b>'+esc(b)+'</b><span>'+esc(s)+'</span></div>').join('');
  const head='<tr><th>Check</th>'+R.reps.map((_,i)=>'<th>Rep '+(i+1)+'</th>').join('')+'<th>Conclusion</th></tr>';
  const body=R.rows.filter(r=>r.overall!=='na').map(r=>'<tr><td>'+esc(r.label)+'</td>'+r.vals.map((v,i)=>'<td class="c" style="color:'+(r.sts[i]==='error'?'var(--red)':r.sts[i]==='borderline'?'var(--orange)':'var(--text)')+'">'+esc(fmt(v,r))+'</td>').join('')
    +'<td><span class="dot" style="background:'+COL[r.overall]+'"></span><b>'+(r.overall==='info'?esc(r.norm||'measured'):WORD[r.overall])+'</b>'+(r.norm&&r.overall!=='info'?'<span style="color:var(--text2)">, '+esc(r.norm)+'</span>':'')
    +(r.overall==='borderline'||r.overall==='error'?'<span style="color:var(--text2)"> ('+(r.nErr?r.nErr+' fix':'')+(r.nErr&&r.nBord?', ':'')+(r.nBord?r.nBord+' borderline':'')+')</span>':'')+'</td></tr>').join('');
  const spd='<tr><td>Peak speed up</td>'+R.reps.map(r=>'<td class="c" style="color:'+(r.peak===best?'var(--accent)':'var(--text)')+'">'+r.peak.toFixed(2)+'</td>').join('')
    +'<td><span class="dot" style="background:var(--text2)"></span><b>'+(R.vloss>=20?'note':'measured')+'</b><span style="color:var(--text2)">, '+(n>1?R.vloss+'% velocity loss across the set':'m/s')+'</span></td></tr>';
  const next=R.next.length?R.next.map((x,i)=>'<li><i>'+(i+1)+'</i><div><b>'+esc(x.head)+'</b> '+esc(x.body)+'</div></li>').join(''):'<li><i>1</i><div><b>Nothing to fix.</b> Progress load or chase a speed target.</div></li>';
  return '<div class="card lr" data-lift-id="'+esc(a.id)+'">'
   +'<div class="sub">'+esc(a.athName||'No athlete linked')+' &middot; '+esc(a.ts||a.date)+'</div>'
   +'<h2>Rep check: '+esc(R.variant)+'</h2>'
   +'<div class="sub">Filmed from the side, facing '+R.facing+', '+n+' rep'+(n>1?'s':'')+'. '+esc(R.primary)+'</div>'
   +'<div class="scores">'+scores+'</div>'
   +'<div class="kpis">'+kp+'</div>'
   +(R.warnings||[]).map(w=>'<div class="warn">'+esc(w)+'</div>').join('')
   +'<div class="verdict"><b>Verdict:</b> '+esc(R.verdict)+'</div>'
   +'<div class="lift-replay-slot"></div>'
   +'<div class="card-title">What each rep showed</div><div class="tw"><table>'+head+body+spd+'</table></div>'
   +'<div class="next"><div class="card-title" style="margin:0">Next session</div><ol>'+next+'</ol></div>'
   +'<details><summary>How it was measured</summary>'+esc(R.model||'Body model')+' tracked '+R.frames+' frames at ~'+R.fps+' fps on this device. '
   +'Angles come from the '+R.side+' side (nearer the camera). Bar position is taken from the '+(R.lift==='squat'?'shoulder (bar on the back)':'hands')+'. '
   +'Centimetres and m/s are scaled from the athlete\'s height ('+Math.round(R.heightCm)+' cm'+(R.heightEntered?'':', default')+') using leg length; speed uses real frame times. '
   +'Each check is target, borderline or error (error −12, borderline −4 from 100); variants and timings are measured, not scored. '
   +'Side view only: knee cave and spinal rounding cannot be judged from joint points, so they are not scored.</details>'
   +(a.athId?'<div style="margin-top:12px"><button class="btn btn-sm" onclick="saveFilmAsSession(\''+esc(a.id)+'\')">Save to Session</button></div>':'')
   +'</div>';
};

/* skeleton replay over the video (only right after analysis; video is not stored) */
function mountReplay(){
  if (!lastVideo) return; const card=document.querySelector('.lr[data-lift-id="'+lastVideo.id+'"]'); if(!card) return;
  const slot=card.querySelector('.lift-replay-slot'); if(!slot||slot.firstChild) return;
  slot.innerHTML='<div class="replay"><video playsinline muted controls src="'+lastVideo.url+'"></video><canvas></canvas></div>';
  const v=slot.querySelector('video'), c=slot.querySelector('canvas'), M=lastVideo.M, segs=lastVideo.segs;
  c.width=lastVideo.w; c.height=lastVideo.h; const x=c.getContext('2d');
  const draw=()=>{ x.clearRect(0,0,c.width,c.height); if(!M.length) return; let i=0; const t=v.currentTime; while(i<M.length-1&&M[i+1].t<=t) i++; const m=M[i];
    const L=(a,b,col)=>{x.strokeStyle=col;x.lineWidth=3;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke();};
    L(m.S,m.E,'#ffae00');L(m.E,m.W,'#ffae00');L(m.S,m.Hp,'#00e5a0');L(m.Hp,m.K,'#3ba7ff');L(m.K,m.A,'#3ba7ff');
    x.setLineDash([4,4]);x.strokeStyle='rgba(255,255,255,.5)';x.lineWidth=1;x.beginPath();x.moveTo(m.midfootX,0);x.lineTo(m.midfootX,c.height);x.stroke();x.setLineDash([]);
    [m.S,m.E,m.W,m.Hp,m.K,m.A].forEach(p=>{x.fillStyle='#fff';x.beginPath();x.arc(p.x,p.y,3.5,0,7);x.fill();});
    const ri=segs.findIndex(s=>i>=s.start&&i<=s.end); x.fillStyle='rgba(0,0,0,.6)';x.fillRect(6,6,150,40);x.fillStyle='#fff';x.font='11px monospace';
    x.fillText((ri>=0?'Rep '+(ri+1):'Between reps'),12,22); x.fillText('knee '+Math.round(m.knee)+'°  elbow '+Math.round(m.elbow)+'°',12,38); };
  ['timeupdate','seeked','play'].forEach(ev=>v.addEventListener(ev,draw)); const loop=()=>{ draw(); if(!v.paused&&!v.ended) requestAnimationFrame(loop); }; v.addEventListener('play',loop);
  v.addEventListener('loadeddata',draw); v.playbackRate=0.5;
}

function install(){
  if (typeof showFilmOutput!=='function') return false;
  if (!window.showFilmOutput.__lift){
    const prev=window.showFilmOutput;
    const wrapped=function(a){ if(a&&a.kind==='lift'&&a.result&&a.result.lift){ const out=document.getElementById('film-output'); if(out){ out.innerHTML=LIFT.render(a); if(lastVideo&&lastVideo.id===a.id) mountReplay(); } return; } return prev.apply(this,arguments); };
    wrapped.__lift=true; window.showFilmOutput=wrapped;
  }
  if (typeof pageInits==='object' && pageInits.film && !pageInits.film.__lift){ const pf=pageInits.film; const w=function(){ const r=pf.apply(this,arguments); try{mount();}catch(e){} return r; }; w.__lift=true; pageInits.film=w; }
  return mount();
}
(function boot(n){ let ok=false; try{ ok=install(); }catch(e){ console.warn('[LIFT] install',e); } if(!ok&&n<40) setTimeout(()=>boot(n+1),500); else console.log('%c[LIFT] Rep check v'+LIFT.ver,'color:#00e5a0'); })(0);
})();
