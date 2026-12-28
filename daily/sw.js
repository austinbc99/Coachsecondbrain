/* First Light service worker. Scope: this folder only.
   When any file changes, change the version here AND in index.html, app.css, core.js, app.js
   (the "daily-version" line). Install refuses a mix of old and new files.

   Older versions of the parent folder's worker deleted every cache on this origin except their own.
   So each shell file is kept twice: in a versioned cache, and in IndexedDB. If the cache is gone the
   IndexedDB copy is served and the cache is rebuilt. This worker only ever deletes its own caches. */
const VERSION = '2027.10.0';
const PREFIX = 'daysheet-', CACHE = PREFIX + VERSION;
const SHELL = ['index.html', 'app.css', 'core.js', 'app.js', 'manifest.json', 'hanken.woff2', 'newsreader.woff2', 'doto.woff2', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask.png'];
const CHECKED = ['index.html', 'app.css', 'core.js', 'app.js'];
const BASE = new URL('./', self.location).href;

function db() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('daysheet-shell', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function store(mode, fn) {
  const d = await db();
  try { return await new Promise((ok, no) => { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { d.close(); }
}
/* Behind a sign-in, an expired session answers with a redirect to another site. That must never be saved as the app,
   and opening the app while online has to reach the sign-in. GitHub Pages has no sign-in, so nothing is checked there. */
const GATED = !self.location.hostname.endsWith('.github.io');
const TYPES = { html: /html/, css: /css/, js: /javascript/, json: /json/, png: /^image\//, woff2: /font|octet/ };
const good = (name, r) => r.status === 200 && r.type === 'basic' && !r.redirected && TYPES[name.split('.').pop()].test(r.headers.get('Content-Type') || '');
const at = name => BASE + (name === 'index.html' ? '' : name);           // some hosts redirect index.html to the folder
async function signedOut() {
  if (!GATED || self.navigator.onLine === false) return false;
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 2500);   // on slow gym wifi the saved copy opens anyway
  try { return (await fetch(BASE, { redirect: 'manual', cache: 'no-store', signal: ac.signal })).type === 'opaqueredirect'; } catch (e) { return false; } finally { clearTimeout(t); }
}
const reply = f => new Response(f.body, { headers: { 'Content-Type': f.type } });

self.addEventListener('install', e => e.waitUntil((async () => {
  const files = await Promise.all(SHELL.map(async name => {
    const r = await fetch(at(name), { cache: 'reload' });
    if (!good(name, r)) throw new Error('Could not load ' + name);
    const body = await r.arrayBuffer();
    if (CHECKED.includes(name) && !new TextDecoder().decode(body).includes('daily-version: ' + VERSION)) throw new Error('Version mismatch in ' + name);
    return { name, body, type: r.headers.get('Content-Type') || 'application/octet-stream' };
  }));
  const c = await caches.open(CACHE);
  await Promise.all(files.map(f => c.put(BASE + f.name, reply(f))));
  try { await store('readwrite', s => { files.forEach(f => s.put({ body: f.body, type: f.type }, VERSION + '|' + f.name)); }); } catch (err) {}
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
  try {
    const keys = await store('readonly', s => s.getAllKeys());
    await store('readwrite', s => { keys.filter(k => !String(k).startsWith(VERSION + '|')).forEach(k => s.delete(k)); });
  } catch (err) {}
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'use-new-version') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(BASE)) return;
  const name = e.request.mode === 'navigate' ? 'index.html' : e.request.url.slice(BASE.length).split(/[?#]/)[0];
  if (!SHELL.includes(name)) return;
  e.respondWith((async () => {
    if (e.request.mode === 'navigate' && await signedOut()) try { return await fetch(e.request); } catch (err) {}
    try { const c = await caches.open(CACHE), hit = await c.match(BASE + name); if (hit) return hit; } catch (err) {}
    try {
      const f = await store('readonly', s => s.get(VERSION + '|' + name));
      if (f) { e.waitUntil(caches.open(CACHE).then(c => c.put(BASE + name, reply(f))).catch(() => {})); return reply(f); }
    } catch (err) {}
    return fetch(e.request);
  })());
});
