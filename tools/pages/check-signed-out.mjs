/* Signed-out check. Asks for every file in this repo at an address, with no cookies, and lists anything
   that answers without the sign-in.
     node tools/pages/check-signed-out.mjs https://PROJECT.pages.dev [https://PREVIEW.PROJECT.pages.dev ...]
   Exit 0: everything blocked. 1: something is reachable. 2: some addresses gave no clear answer. */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask } from './gate.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sites = process.argv.slice(2);
if (!sites.length || sites.some(s => !/^https?:\/\//.test(s))) { console.error('Give one or more addresses starting with https://'); process.exit(2); }
const repo = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT }).toString().split('\0').filter(Boolean);
const paths = new Set(['', 'index', 'daily', 'film', 'film/', '_headers', '404', 'this-page-does-not-exist', '.git/config', '.git/HEAD', '_site/index.html']);
for (const f of repo) {
  paths.add(f);
  if (f.endsWith('.html')) { paths.add(f.replace(/\.html$/, '')); if (f.endsWith('/index.html')) paths.add(f.slice(0, -10)); }
}
let open = 0, unknown = 0, total = 0;
for (const s of sites) {
  const base = s.replace(/\/*$/, '/'), list = [...paths];
  let n = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (list.length) {
      const p = list.shift(), url = base + p.split('/').map(encodeURIComponent).join('/');
      let r = await ask(url); if (r.state === 'unknown') r = await ask(url);
      total++;
      if (r.state === 'open') { open++; console.log('REACHABLE  ' + url + '  ' + r.why); }
      else if (r.state === 'unknown') { unknown++; console.log('UNCLEAR    ' + url + '  ' + r.why); }
      else n++;
    }
  }));
  console.log(base + '  ' + n + ' of ' + paths.size + ' blocked');
}
console.log(open ? 'FAIL: ' + open + ' of ' + total + ' reachable without signing in.' : unknown ? 'NOT CONFIRMED: ' + unknown + ' gave no clear answer.' : 'PASS: all ' + total + ' asked for a sign-in.');
process.exitCode = open ? 1 : unknown ? 2 : 0;
