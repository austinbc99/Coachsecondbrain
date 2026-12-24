/* Cloudflare Pages build.   Build command: node tools/pages/build.mjs   Output directory: _site
   GitHub Pages ignores this folder.

   Until the project variable PUBLISH_APP is "yes", and always for preview branches, only a blank
   sign-in test page is published. With it on, this first asks the live addresses, signed out. If any
   of them answers without the sign-in, the build fails and nothing new is published. */
import { cp, rm, mkdir, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask } from './gate.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), OUT = path.join(ROOT, '_site');
/* only what the apps load. Everything else in the repo (tools, docs, rollback copies) stays out. */
export const PUBLISH = ['index.html', 'sw.js', 'manifest.json', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'glass-bg.jpg',
  'programs.html', 'speed.html', 'identity.html', 'film', 'daily'];
const MAIN = process.env.PRODUCTION_BRANCH || 'main';

async function files(dir, base = dir) {
  const out = [];
  for (const n of await readdir(dir)) { const p = path.join(dir, n); if ((await stat(p)).isDirectory()) out.push(...await files(p, base)); else out.push(path.relative(base, p)); }
  return out;
}
/* a file the pages ask for but this list forgot would break the app only after deploying: stop here instead */
async function missing() {
  const have = new Set(await files(OUT)), bad = [];
  for (const f of have) {
    if (!/\.(html|css|json)$/.test(f)) continue;
    const text = await readFile(path.join(OUT, f), 'utf8');
    for (const m of text.matchAll(/(?:\s(?:src|href)=|url\(|"src":\s*|"key?frames?":\s*)["']?([\w./-]+\.(?:js|css|json|html|png|jpe?g|svg|woff2?))["')]/g)) {
      if (/^\/\//.test(m[1])) continue;
      const p = path.posix.normalize(path.posix.join(path.posix.dirname(f.replaceAll('\\', '/')), m[1]));
      let inRepo = false; try { inRepo = (await stat(path.join(ROOT, p))).isFile(); } catch (e) {}
      if (inRepo && !have.has(p)) bad.push(f + ' needs ' + p);
    }
  }
  return bad;
}
async function guarded() {
  const url = process.env.CF_PAGES_URL;
  if (!url) return ['CF_PAGES_URL is not set, so the addresses cannot be checked'];
  const u = new URL(url), labels = u.host.split('.'), project = labels.slice(1).join('.'), bad = [];
  const list = [u.protocol + '//' + project + '/', u.origin + '/'];
  if (process.env.CUSTOM_DOMAIN) list.push('https://' + process.env.CUSTOM_DOMAIN + '/');
  for (const x of list) { const r = await ask(x); console.log((r.state + '       ').slice(0, 8), x, r.why); if (r.state !== 'blocked') bad.push(x + ' (' + r.why + ')'); }
  return bad;
}

await rm(OUT, { recursive: true, force: true }); await mkdir(OUT);
const want = process.env.PUBLISH_APP === 'yes', main = !process.env.CF_PAGES || process.env.CF_PAGES_BRANCH === MAIN;
await cp(path.join(HERE, '_headers'), path.join(OUT, '_headers'));
await cp(path.join(HERE, '404.html'), path.join(OUT, '404.html'));                // without it, Pages answers every wrong address with the app
if (!want || !main) {
  await cp(path.join(HERE, 'blank.html'), path.join(OUT, 'index.html'));
  await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify({ name: 'Sign-in test', short_name: 'Sign-in test', start_url: './', display: 'standalone', background_color: '#0e0f11', theme_color: '#0e0f11' }));
  console.log('Published the blank test page only.' + (want ? ' This is a preview branch.' : ' Set PUBLISH_APP to yes when the sign-in works.'));
} else {
  if (process.env.CF_PAGES) {
    const bad = await guarded();
    if (bad.length) { await rm(OUT, { recursive: true, force: true }); console.error('STOPPED. Nothing was published. No sign-in at:\n  ' + bad.join('\n  ')); process.exit(1); }
  }
  for (const f of PUBLISH) await cp(path.join(ROOT, f), path.join(OUT, f), { recursive: true });
  const bad = await missing();
  if (bad.length) { await rm(OUT, { recursive: true, force: true }); console.error('STOPPED. Files the app needs are not on the list:\n  ' + bad.join('\n  ')); process.exit(1); }
  console.log('Published ' + (await files(OUT)).length + ' files.');
}
