/* Builds the public, locked copy of the site.
     node tools/lock/build.mjs OUT_FOLDER [PREVIOUS_FOLDER]
   Needs tools/lock/lock-code.txt (safe to share; made in the app). No passphrase is needed or known here.
   PREVIOUS_FOLDER is the current public copy: unchanged files keep their sealed name so devices don't download them again. */
import './lock.js';
import { cp, rm, mkdir, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const L=globalThis.SBLOCK, HERE=path.dirname(fileURLToPath(import.meta.url)), ROOT=path.resolve(HERE,'../..');
const [,,out,prev]=process.argv; if(!out)throw new Error('Give an output folder');
const LOCKED=['index.html','programs.html','film'], OPEN=['manifest.json','apple-touch-icon.png','icon-192.png','icon-512.png','glass-bg.jpg','speed.html','identity.html','daily'];
const code=(await readFile(path.join(HERE,'lock-code.txt'),'utf8')).trim(), {pub}=L.parse(code);
const walk=async p=>{const s=await stat(path.join(ROOT,p));if(!s.isDirectory())return [p];const o=[];for(const n of (await readdir(path.join(ROOT,p))).sort())o.push(...await walk(p+'/'+n));return o;};
const STATE=path.join(HERE,'sealed.json'); let old={};try{old=JSON.parse(await readFile(STATE,'utf8'));}catch(e){}
if(old.code!==code)old={code,files:{}};
await rm(out,{recursive:true,force:true});await mkdir(path.join(out,'locked'),{recursive:true});
const files={},state={code,files:{}}, words=new Set();
for(const p of (await Promise.all(LOCKED.map(walk))).flat()){
  const d=await readFile(path.join(ROOT,p)), h=createHash('sha256').update(d).digest('hex'), was=old.files[p];
  let f=was&&was.h===h?was.f:'', b=null;
  if(f&&prev)try{b=await readFile(path.join(prev,f));}catch(e){}
  if(!b){b=await L.seal(pub,d,p);f='locked/'+createHash('sha256').update(b).digest('hex').slice(0,24)+'.bin';}
  await writeFile(path.join(out,f),b);files[p]={f};state.files[p]={h,f};
  for(const m of d.toString('latin1').matchAll(/\b(?:first|last|athName|name):\s*['"]([A-Z][a-z]+(?: [A-Z][A-Za-z']+)?)['"]/g))words.add(m[1]);
}
for(const p of OPEN)await cp(path.join(ROOT,p),path.join(out,p),{recursive:true});
await cp(path.join(HERE,'unlock.html'),path.join(out,'index.html'));await cp(path.join(HERE,'lock.js'),path.join(out,'lock.js'));await cp(path.join(HERE,'sw-locked.js'),path.join(out,'sw.js'));
await writeFile(path.join(out,'locked.json'),JSON.stringify({v:1,code,files:Object.fromEntries(Object.entries(files))}));
await writeFile(path.join(out,'.nojekyll'),'');await writeFile(path.join(out,'robots.txt'),'User-agent: *\nDisallow: /\n');
/* stop if a roster name is readable anywhere in the public copy */
const roster=JSON.parse(await readFile(path.join(HERE,'roster-names.json'),'utf8').catch(()=>'[]'));
const bad=[];const scan=async d=>{for(const n of await readdir(d)){const p=path.join(d,n);if((await stat(p)).isDirectory()){await scan(p);continue;}if(/\.(bin|png|jpe?g|woff2?)$/.test(n))continue;const t=await readFile(p,'utf8');for(const w of roster)if(new RegExp('\\b'+w.replace(/[^\w' ]/g,'')+'\\b').test(t))bad.push(path.relative(out,p)+': '+w);}};
await scan(out);
if(!roster.length)bad.push('roster-names.json is missing');
if(bad.length){await rm(out,{recursive:true,force:true});console.error('STOPPED. Names are readable in:\n  '+bad.join('\n  '));process.exit(1);}
await writeFile(STATE,JSON.stringify(state));
console.log('Built '+Object.keys(files).length+' locked files. No roster name is readable.');
