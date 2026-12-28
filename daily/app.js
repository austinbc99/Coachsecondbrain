/* First Light app. daily-version: 2027.10.0 */
(function () {
'use strict';
const C = window.Core, VERSION = '2027.10.0';
const $ = s => document.querySelector(s), view = $('#view'), dlg = $('#sheet');

/* ================= safe markup: everything put into h`` is escaped unless it is already markup ================= */
function Raw(s) { this.s = s; }
const esc = s => String(s).replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const val = v => v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : esc(v);
const h = (s, ...v) => new Raw(s.reduce((o, x, i) => o + x + (i < v.length ? val(v[i]) : ''), ''));
const ic = n => h`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const read = t => ({ ...C.parse(t, today), spent: C.spent(t) });
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

/* ================= storage: IndexedDB, with localStorage standing in if it fails ================= */
const LS = { get(k) { try { return localStorage.getItem('daysheet.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('daysheet.' + k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem('daysheet.' + k); } catch (e) {} } };
const DB = {
  d: null, bad: false,
  open() {
    if (DB.d) return Promise.resolve(DB.d);
    return new Promise((ok, no) => {
      let r; try { r = indexedDB.open('daysheet', 1); } catch (e) { return no(e); }
      r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
      r.onsuccess = () => { DB.d = r.result; DB.d.onversionchange = () => { DB.d.close(); DB.d = null; }; DB.d.onclose = () => { DB.d = null; }; ok(DB.d); };
      r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    });
  },
  async tx(store, mode, fn) {
    for (let i = 0; ; i++) {
      try {
        const d = await DB.open();
        return await new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('storage')); });
      } catch (e) { try { DB.d && DB.d.close(); } catch (x) {} DB.d = null; if (i) throw e; }   // iOS can drop the connection: reopen once
    }
  }
};
const by = {}; Object.keys(C.KINDS).forEach(k => { by[k] = new Map(); });
const recs = new Map(), meta = {};
const index = r => { recs.set(r.id, r); if (!by[r.kind]) return; if (r.deleted) by[r.kind].delete(r.id); else by[r.kind].set(r.id, r); };
const get = id => { const r = recs.get(id); return r && !r.deleted ? r : null; };
const all = k => [...by[k].values()];
let saving = 0, saveFailed = false;
/* anything IndexedDB refuses is parked in localStorage and merged back at the next start */
function park(list) { let o = {}; try { o = JSON.parse(LS.get('parked') || '{}'); } catch (e) {} list.forEach(r => { o[r.id] = r; }); saveFailed = !LS.set('parked', JSON.stringify(o)); DB.bad = true; }
/* the database answers a moment later. Until it does, the same records sit in localStorage, which is written at once, so closing the app in between loses nothing */
const ahead = new Map(); const putAhead = () => { if (ahead.size) LS.set('ahead', JSON.stringify([...ahead.values()])); else LS.del('ahead'); };
async function persist(list) {
  if (!list.length) return; saving++; if (list.length < 400) { list.forEach(r => ahead.set(r.id, r)); putAhead(); }
  try { await DB.tx('records', 'readwrite', s => { list.forEach(r => s.put(r)); }); saveFailed = false; list.forEach(r => { if (ahead.get(r.id) === r) ahead.delete(r.id); }); putAhead(); }
  catch (e) { park(list); if (saveFailed) toast('This phone is out of storage. Export a backup in Settings.'); }
  finally { saving--; }
}
function setMeta(k, v) {
  meta[k] = v; channel && channel.postMessage({ meta: k, v });
  return DB.tx('meta', 'readwrite', s => { s.put(v === undefined ? null : v, k); }).then(() => LS.del('meta.' + k)).catch(() => { LS.set('meta.' + k, JSON.stringify(v === undefined ? null : v)); });
}
let channel = null; try { channel = new BroadcastChannel('daysheet'); } catch (e) {}
if (channel) channel.onmessage = e => { const m = e.data || {}; if (m.meta) meta[m.meta] = m.v; if (m.recs) m.recs.map(C.clean).filter(Boolean).forEach(r => index(C.pick(recs.get(r.id), r))); later(); };
async function load() {
  let list = [], m = {};
  try {
    list = await DB.tx('records', 'readonly', s => s.getAll());
    const keys = await DB.tx('meta', 'readonly', s => s.getAllKeys()), vals = await DB.tx('meta', 'readonly', s => s.getAll()); keys.forEach((k, i) => { m[k] = vals[i]; });
  } catch (e) { DB.bad = true; }
  list.map(C.clean).filter(Boolean).forEach(index);
  let parked = []; try { parked = Object.values(JSON.parse(LS.get('parked') || '{}')); } catch (e) {} try { parked = parked.concat(JSON.parse(LS.get('ahead') || '[]')); } catch (e) {}
  const back = parked.map(C.clean).filter(Boolean); back.forEach(r => index(C.pick(recs.get(r.id), r)));
  ['sync', 'sb', 'sbCache', 'dirty', 'timer', 'persisted', 'lastBackup', 'idImport', 'closedDay', 'moneyHide', 'noInstall'].forEach(k => { const v = LS.get('meta.' + k); if (v) try { m[k] = JSON.parse(v); } catch (e) {} });
  Object.assign(meta, m);
  if (back.length && !DB.bad) { try { await DB.tx('records', 'readwrite', s => { back.forEach(r => s.put(recs.get(r.id))); }); LS.del('parked'); LS.del('ahead'); } catch (e) {} }
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
let seq = 0;
function write(list) {
  const out = list.map(r => { const o = recs.get(r.id); return { ...r, updatedAt: Math.max(Date.now(), o ? o.updatedAt + 1 : 0) }; });
  out.forEach(index); seq++; persist(out); if (channel) channel.postMessage({ recs: out });
  if (!meta.dirty) setMeta('dirty', true); askPersist(); Sync.soon(); chip();
  return out;
}
const put = r => write([r])[0];
const add = (kind, o) => put({ id: kind + ':' + uid(), kind, ...o });
const edit = (id, o) => { const r = get(id); return r ? put({ ...r, ...o }) : null; };
const drop = id => { const r = get(id); if (r) put({ id, kind: r.kind, deleted: true }); return r; };
/* do something, and offer to put the records back exactly as they were */
function undoable(msg, ids, fn) {
  const before = ids.map(id => recs.get(id) || { id, gone: true }); fn(); paint();
  toast(msg, 'Undo', () => { write(before.map(r => r.gone ? { id: r.id, kind: r.id.split(':')[0], deleted: true } : r)); paint(); });
}
let asked = false;
async function askPersist() { if (asked || !navigator.storage || !navigator.storage.persist) return; asked = true; try { const p = await navigator.storage.persisted() || await navigator.storage.persist(); if (p !== meta.persisted) setMeta('persisted', p); } catch (e) {} }

/* ================= settings and day types ================= */
const TYPES = ['coaching', 'off', 'travel', 'light'];
const TYPE = { coaching: { name: 'Coaching', n: 3, focus: 45, who: true, about: 'A full day on the floor.' }, off: { name: 'Off', n: 2, focus: 60, who: false, about: 'No clients. Time for your own work.' }, travel: { name: 'Travel', n: 1, focus: 0, who: false, about: 'On the road. Keep it to one or two things.' }, light: { name: 'Light', n: 1, focus: 20, who: true, about: 'Low energy or a short day.' } };
const WEEK = ['off', 'coaching', 'coaching', 'coaching', 'coaching', 'coaching', 'off'];
const OLD_PROMPTS = ['What went well?', 'What did I learn?', 'What would I change?'];
const PROMPTS = ['One win from today', 'One thing I’m grateful for', 'What would I change?'];
const cfg = () => { const s = get('settings:main') || {}; return { week: Array.isArray(s.week) && s.week.length === 7 ? s.week.map((t, i) => TYPE[t] ? t : WEEK[i]) : WEEK, prompts: PROMPTS.map((p, i) => (s.prompts && s.prompts[i] && s.prompts[i] !== OLD_PROMPTS[i] && s.prompts[i]) || p), line: s.line || '', units: s.units === 'kg' ? 'kg' : 'lb' }; };
const setCfg = o => put({ id: 'settings:main', kind: 'settings', ...cfg(), ...o });
const typeInfo = t => { const r = get('daytype:' + t) || {}, d = TYPE[t]; return { ...d, id: t, n: Math.min(5, Math.max(1, Math.round(r.n || d.n))), focus: Math.min(600, Math.max(0, r.focus == null ? d.focus : r.focus)), who: r.who == null ? d.who : r.who }; };
const typeOf = date => { const d = get('day:' + date); return typeInfo(d && TYPE[d.type] ? d.type : cfg().week[C.dow(date)]); };

/* ================= reading the day ================= */
let today = C.today();
const ord = (a, b) => (a.order || 0) - (b.order || 0) || (a.id < b.id ? -1 : 1);
const tasksOn = date => all('task').filter(t => t.date === date).sort(ord);
const oneOf = date => tasksOn(date).find(t => t.slot === 'one') || null;
const topsOf = date => { const one = oneOf(date); return tasksOn(date).filter(t => (t.slot === 'top' || t.slot === 'one') && t !== one); };
const openTasks = () => all('task').filter(t => !t.done).sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : ord(a, b));
const nextOrder = () => all('task').reduce((m, t) => Math.max(m, t.order || 0), 0) + 1;
const leftovers = () => all('task').filter(t => !t.done && !t.past && t.date && t.date < today && t.date >= C.add(today, -14)).sort((a, b) => a.date > b.date ? -1 : 1);
const minutesOn = date => all('focus').filter(f => f.date === date).reduce((n, f) => n + (f.minutes || 0), 0);
const ritualsOn = date => { const t = typeOf(date).id; return all('ritual').filter(r => !r.types || !r.types.length || r.types.includes(t)).sort(ord); };
const evSort = (a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0;
const eventsOn = date => all('event').filter(e => C.occurs(e, date)).sort(evSort);
const nameList = who => { const f = who.map(w => who.length > 1 ? w.name.split(' ')[0] : w.name); return f.length < 3 ? f.join(' and ') : f.length === 3 ? f[0] + ', ' + f[1] + ' and ' + f[2] : f[0] + ', ' + f[1] + ' and ' + (f.length - 2) + ' more'; };
function dayItems(date, who) {
  const out = eventsOn(date).map(e => ({ time: e.time, end: e.end, title: e.title, ev: e }));
  const d = who !== false && meta.sbCache && meta.sbCache.days && meta.sbCache.days[date];
  if (d) d.slots.forEach((s, i) => out.push({ time: s.t, title: nameList(s.who) || 'Booking', who: s.who, slot: i }));
  return out.sort(evSort);
}
const alsoIn = date => { const d = meta.sbCache && meta.sbCache.days && meta.sbCache.days[date]; return d ? d.also : []; };
const fmt = (d, o) => C.toDate(d).toLocaleDateString('en-US', o);
const dayName = (d, long) => d === today ? 'Today' : d === C.add(today, 1) ? 'Tomorrow' : d === C.add(today, -1) ? 'Yesterday' : fmt(d, long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' });
const inl = d => { const s = dayName(d); return / /.test(s) ? s : s.toLowerCase(); };
const shortDate = d => fmt(d, d.slice(0, 4) === today.slice(0, 4) ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
const hm = m => { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };
const Q = q => /^\d{4}-Q[1-4]$/.test(q) ? 'Q' + q[6] + ' ' + q.slice(0, 4) : 'No quarter';

/* ================= identity: checks are one record per day, the count is added up, so two devices never lose each other's ================= */
const idents = () => all('identity').filter(g => !g.archived).sort(ord), MAXID = 3;
const voteId = (g, d) => 'vote:' + d + ':' + g, voted = (g, d) => !!get(voteId(g, d)), votesOf = id => all('vote').filter(v => v.identityId === id);
const countOf = g => Math.max(0, Math.round((g.base || 0) + votesOf(g.id).reduce((n, v) => n + (v.inc || 0), 0) + all('bump').filter(b => b.identityId === g.id).reduce((n, b) => n + (b.n || 0), 0)));
function toggleVote(id, d) { const g = get(id); if (!g || d > today) return; if (voted(id, d)) drop(voteId(id, d)); else put({ id: voteId(id, d), kind: 'vote', date: d, identityId: id, inc: g.auto && g.target ? 1 : 0 }); }
const bump = (id, n) => add('bump', { date: today, identityId: id, n });
const planOf = d => get('plan:' + d) || {}, firstMove = d => { const f = get('first:' + d); return f ? f.text.trim() : ''; };
const lower1 = s => /^I\b|^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1), stop = s => s.replace(/[.!\s]+$/, '');
const ifThen = p => p.block && p.then ? h`If ${lower1(stop(p.block))} gets in the way, I will ${lower1(stop(p.then))}.` : p.then ? h`If something gets in the way, I will ${lower1(stop(p.then))}.` : p.block ? h`Could get in the way: ${lower1(stop(p.block))}.` : '';
const closed = d => meta.closedDay === d || !!firstMove(C.add(d, 1)) || all('journal').some(j => j.date === d && j.text);
const LEGACY = 'daily_identity_v1';                       // the older page's own storage: never changed or removed; a move file may copy it in where there is none
function legacy() { try { const v = localStorage.getItem(LEGACY); return v ? C.identityData(JSON.parse(v)) : null; } catch (e) { return null; } }

/* ================= focus timer: only timestamps are stored, so a locked phone or a closed app loses nothing ================= */
const T = {
  elapsed: t => Math.max(0, (t.acc || 0) + (t.run ? Date.now() - t.run : 0)),
  start(len, task, title) { const n = Date.now(); setMeta('timer', { start: n, acc: 0, run: n, len: len || 0, taskId: task ? task.id : '', title: task ? task.title : (title || 'Focus'), date: today }); paint(); },
  rest(len) { const n = Date.now(); setMeta('timer', { start: n, acc: 0, run: n, len, taskId: '', title: 'Break', date: today, brk: true }); paint(); },
  pause() { const t = meta.timer; if (t && t.run) { setMeta('timer', { ...t, acc: T.elapsed(t), run: 0 }); paint(); } },
  resume() { const t = meta.timer; if (t && !t.run) { setMeta('timer', { ...t, run: Date.now() }); paint(); } },
  finish(minutes) {
    const t = meta.timer; if (!t) return; if (t.brk) { setMeta('timer', null); paint(); return toast('Break over. Back to it.'); } let m = minutes == null ? Math.round((t.len ? Math.min(T.elapsed(t), t.len * 6e4) : T.elapsed(t)) / 6e4) : minutes;
    if (minutes == null && !t.len && m > 180) { T.pause(); return openSheet('longrun', { m }); }
    setMeta('timer', null); if (!(m >= 1)) { paint(); return toast('Under a minute, so nothing was logged.'); }
    put({ id: 'focus:' + t.start, kind: 'focus', date: C.isDate(t.date) ? t.date : today, minutes: Math.min(1440, m), taskId: t.taskId || '', title: t.title, at: t.start });
    paint(); if (dlg.open || document.activeElement === cap || typing()) toast(hm(m) + ' logged to ' + t.title); else openSheet('after', { m, id: t.taskId || '', title: t.title, len: t.len || 25 });
  },
  tick() {
    const t = meta.timer, run = $('#run');
    if (t && t.run && t.len && T.elapsed(t) >= t.len * 6e4) { T.finish(); chime(); return; }
    minuteDots(t); run.hidden = !t || ['focus', 'lock', 'home', 'think'].includes(page()) || document.activeElement === cap;
    if (!t) return; const s = T.face(t);
    document.querySelectorAll('[data-live=time]').forEach(e => { if (e.textContent !== s) e.textContent = s; });
    const bar = $('#tbar'); if (bar && t.len) bar.setAttribute('width', Math.min(100, T.elapsed(t) / t.len / 600).toFixed(2) + '%');
  },
  face(t) { let s = Math.floor(T.elapsed(t) / 1000); if (t.len) s = Math.max(0, t.len * 60 - s); const m = Math.floor(s / 60) % 60, x = Math.floor(s / 3600); return (x ? x + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
};
let audio = null;
const armSound = () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {} };
function chime() { try { if (!audio || document.hidden) return; [0, .35].forEach(d => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d; o.frequency.value = 523; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .55); }); } catch (e) {} }

/* ================= what is happening now, and how much time is free before the next thing ================= */
function nowNext() {
  const now = C.mins(C.nowTime()), L = dayItems(today, typeOf(today).who).filter(x => x.time).map(x => ({ x, s: C.mins(x.time), e: x.end && x.end > x.time ? C.mins(x.end) : C.mins(x.time) + (x.who ? 60 : 45) }));
  const cur = L.filter(i => i.s <= now && i.e > now).sort((p, q) => q.e - p.e)[0] || null, next = L.find(i => i.s > now) || null; return { cur, next, free: cur ? 0 : next ? next.s - now : Infinity, any: L.length };
}
const at = m => C.clock(String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
function brief() {
  const n = nowNext(); if (n.cur) return n.cur.x.title + ' until ' + at(n.cur.e) + '.' + (n.next ? ' Then ' + n.next.x.title + (n.next.s > n.cur.e ? ' at ' + at(n.next.s) : '') + '.' : '');
  if (n.next) return hm(n.free) + ' free before ' + n.next.x.title + ' at ' + at(n.next.s) + '.';
  return n.any ? 'Nothing left on the schedule.' : 'Nothing on the schedule.';
}
/* the longest block that fits in the gap, leaving five minutes to get there */
function fits() { const n = nowNext(), ty = typeOf(today), most = Math.min(ty.focus && ty.focus < 45 ? 25 : 45, n.free - 5); return n.cur ? 25 : [45, 25, 15].find(v => v <= most) || 10; }
const hello = () => { const t = new Date().getHours(); return t < 4 || t >= 17 ? 'Good evening' : t < 12 ? 'Good morning' : 'Good afternoon'; };
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1), installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/* ================= money: what is left until the next payday. Amounts are whole cents ================= */
const pay = () => { const m = get('money:main'); return m && C.isDate(m.anchor) && C.EVERY[m.every] ? m : null; };
const usd = (n, plain) => !plain && meta.moneyHide ? '••••' : (n < 0 ? '−' : '') + '$' + (Math.abs(n) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 });
const inputUsd = n => n ? (n / 100).toFixed(n % 100 ? 2 : 0) : '';
const sum = (l, f) => l.reduce((n, x) => n + ((f ? f(x) : x.amount) || 0), 0);
/* each payday writes one paycheck, with a fixed id and an old time stamp, so an amount he corrected always wins on every device */
function paychecks() {
  const m = pay(); if (!m) return; const L = []; let p = C.payPeriod(m, today);
  for (let i = 0; i < 80 && p.start >= (m.since || p.start); i++) { const id = 'income:pay:' + p.start; if (!recs.has(id)) L.push({ id, kind: 'income', updatedAt: 1000, date: p.start, amount: m.amount || 0, note: 'Paycheck', pay: true }); p = C.payPeriod(m, C.add(p.start, -1)); }
  if (L.length && mergeIn(L)) { setMeta('dirty', true); Sync.soon(); }
}
function moneyNow() {
  const m = pay(); if (!m) return null; const p = C.payPeriod(m, today), inP = d => d >= p.start && d < p.end;
  const income = all('income').filter(x => inP(x.date)), spend = all('spend').filter(x => inP(x.date)), saved = all('potlog').filter(x => inP(x.date)), paid = all('paid').filter(x => inP(x.paidOn));
  const due = C.billsDue(all('bill'), C.add(p.start, -31), p.end).filter(x => !get('paid:' + x.date + ':' + x.bill.id));
  const bills = sum(due, x => x.bill.amount) + sum(paid), left = sum(income) - bills - sum(spend) - sum(saved);
  return { m, p, income, spend, saved, paid, due, bills, left, days: Math.max(1, C.diff(today, p.end)) };
}
const billSoon = () => C.billsDue(all('bill'), C.add(today, -31), C.add(today, 2)).filter(x => !get('paid:' + x.date + ':' + x.bill.id))[0] || null;
const dueWord = d => d < today ? 'was due ' + inl(d) : 'is due ' + inl(d);
const potSum = id => sum(all('potlog').filter(x => x.potId === id));

/* ================= pages ================= */
const route = () => { const p = (location.hash.slice(1) || 'home').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return ''; } }); return p; };
const PAGES = {}; const page = () => PAGES[route()[0]] ? route()[0] : 'home';
const ui = { edit: false, nt: 'all', nk: 'idea', nq: '', nd: null, nshow: '', push: 0, showN: 25, agAll: false, agOpen: null, agPick: '', fullDay: false, moreTops: false, q: '', ex: null, sets: null, inbox: 0, showPast: 14, sq: '', showSoap: 14 };
const wide = matchMedia('(min-width:768px)');
const head = (t, sub, right) => h`<header class="head"><div><h1>${t}</h1>${sub ? h`<p class="soft">${sub}</p>` : ''}</div>${right || ''}</header>`;
const seg = (items, cur, label) => h`<div class="seg" role="group" aria-label="${label}">${items.map(([href, t]) => h`<a href="#${href}" class="${href === cur ? 'on' : ''}" ${href === cur ? h`aria-current="page"` : ''}>${t}</a>`)}</div>`;
const box = (t, extra) => h`<button type="button" class="chk ${t.done ? 'on' : ''}" role="checkbox" aria-checked="${t.done ? 'true' : 'false'}" aria-label="${t.title}" data-a="done" data-id="${t.id}">${ic('check')}</button>`;
const bar = pct => h`<svg class="bar" aria-hidden="true"><rect class="tr" width="100%" height="100%" rx="3"/><rect class="fi" width="${Math.max(0, Math.min(100, pct || 0)).toFixed(1)}%" height="100%" rx="3"/></svg>`;
const blank = (t, btn) => h`<div class="blank"><p>${t}</p>${btn || ''}</div>`;
const taskRow = (t, o = {}) => h`<li class="row ${t.done ? 'is-done' : ''}" data-row="${t.id}">${box(t)}<button type="button" class="rowt" data-a="sheet" data-v="task" data-id="${t.id}"><span>${t.title}</span>${o.note ? h`<small>${o.note}</small>` : ''}</button>${o.grip ? h`<button type="button" class="ib grip" data-grip="${t.id}" aria-label="Move ${t.title}. Use the up and down arrow keys.">${ic('grip')}</button>` : ''}</li>`;
const itemRow = (x, date, cls) => h`<li class="item ${cls || ''} ${x.who ? 'is-who' : ''}"><button type="button" data-a="${x.who ? 'slot' : 'sheet'}" ${x.who ? h`data-date="${date}" data-id="${x.slot}"` : h`data-v="event" data-date="${date}" data-id="${x.ev.id}"`}><time>${x.time ? C.clock(x.time) : 'All day'}</time><span>${x.title}</span></button></li>`;

function nudge() {
  const left = leftovers(), dow = C.dow(today), h24 = new Date().getHours(), yd = C.add(today, -1);
  if (h24 < 4 && !closed(yd) && tasksOn(yd).length) return h`<button type="button" class="nudge" data-a="sheet" data-v="evening" data-date="${yd}"><span>Up late? ${fmt(yd, { weekday: 'long' })} is still open</span><b>Close it</b></button>`;
  if (IOS && !installed() && !meta.noInstall) return h`<button type="button" class="nudge" data-a="sheet" data-v="install"><span>Put this on your Home Screen before you start</span><b>How</b></button>`;
  if (!meta.idImport && legacy()) return h`<button type="button" class="nudge" data-a="legacy"><span>Your Identity page can move in here</span><b>Look</b></button>`;
  if (left.length) return h`<button type="button" class="nudge" data-a="sheet" data-v="carry"><span>${plural(left.length, 'thing')} left over from ${left.every(t => t.date === C.add(today, -1)) ? 'yesterday' : 'earlier'}</span><b>Sort</b></button>`;
  const wk = dow === 0 ? C.monday(today) : dow === 1 ? C.add(today, -7) : '';
  if (wk) { const r = get('review:' + wk), used = all('task').some(t => (t.date && t.date >= wk && t.date <= C.add(wk, 6))) || all('focus').some(f => f.date >= wk && f.date <= C.add(wk, 6)); if (used && !(r && r.closed)) return h`<a class="nudge" href="#review/${wk}"><span>${dow ? 'Last week is still open' : 'Review the week, set the next one'}</span><b>Review</b></a>`; }
  const bl = billSoon(); if (bl) return h`<a class="nudge calm" href="#money"><span>${bl.bill.title} ${dueWord(bl.date)}</span><b>Open</b></a>`;
  if (h24 >= 18 && recs.size && !closed(today)) return h`<button type="button" class="nudge" data-a="sheet" data-v="evening" data-date="${today}"><span>Close the day, plan tomorrow</span><b>Start</b></button>`;
  if (h24 >= 4 && h24 < 11 && oneOf(today) && !get('plan:' + today) && (idents().length || cfg().line)) return h`<button type="button" class="nudge calm" data-a="sheet" data-v="start"><span>What could get in the way today?</span><b>Plan for it</b></button>`;
  return '';
}
PAGES.today = () => {
  const ty = typeOf(today), one = oneOf(today), tops = topsOf(today), shown = ui.moreTops ? tops : tops.slice(0, ty.n), extra = tops.length - shown.length;
  const others = tasksOn(today).filter(t => !t.slot && !t.done).length, goal = one && one.goalId && get(one.goalId);
  const few = innerHeight < 880 ? 2 : 3, items = dayItems(today, ty.who), now = C.mins(C.nowTime()), ends = x => !x.time ? 1440 : x.end && x.end > x.time ? C.mins(x.end) : C.mins(x.time) + 45;
  const ahead = items.filter(x => ends(x) > now), cut = ui.fullDay || wide.matches ? items : ahead.slice(0, few), also = ty.who ? alsoIn(today) : [];
  const nowAt = cut.findIndex(x => x.time && C.mins(x.time) > now);
  const rit = ritualsOn(today), mins = minutesOn(today) + (meta.timer && !meta.timer.brk && meta.timer.date === today ? Math.floor(T.elapsed(meta.timer) / 6e4) : 0);
  const word = ['', 'Top one', 'Top two', 'Top three', 'Top four', 'Top five'][ty.n], done = shown.filter(t => t.done).length;
  const ids = idents(), voteN = ids.filter(g => voted(g.id, today)).length, first = one ? '' : firstMove(today);
  const idTick = !ids.length ? '' : h`<li><button type="button" class="tick ${voteN === ids.length ? 'on' : ''}" ${ids.length === 1 ? h`role="checkbox" aria-checked="${voteN ? 'true' : 'false'}" data-a="vote" data-id="${ids[0].id}" data-date="${today}"` : h`data-a="sheet" data-v="votes"`}><i>${ic('check')}</i><span>${ids.length === 1 ? ids[0].proof : 'Identity, ' + voteN + ' of ' + ids.length}</span></button></li>`;
  const ticks = rit.map(r => { const on = !!get('tick:' + today + ':' + r.id); return h`<li><button type="button" role="checkbox" aria-checked="${on ? 'true' : 'false'}" class="tick ${on ? 'on' : ''}" data-a="tick" data-id="${r.id}"><i>${ic('check')}</i><span>${r.name}</span></button></li>`; });
  const s = look(), nm = (k, d) => s.cards[k].name || d;
  const L = {
    one: h`<section class="onecard ${one ? one.done ? 'is-done' : '' : 'is-empty'}" aria-label="One thing today"><div class="sh"><h2>${nm('one', 'The one thing')}</h2><a class="link" href="#focus">${ty.focus ? h`${mins} of ${ty.focus} min` : mins ? h`${mins} min today` : 'No target today'}</a></div>
    ${one ? h`<div class="tapetop"><button type="button" class="onet" data-a="sheet" data-v="task" data-id="${one.id}"><strong>${one.title}</strong>${goal ? h`<small>Toward ${goal.title}</small>` : ''}</button>${box(one)}</div>`
      : h`<button type="button" class="onet" data-a="sheet" data-v="start"><strong>${first || 'What is the one thing today?'}</strong><small>${first ? 'Your first move from last night. Tap to set it.' : 'Pick it or write it'}</small></button>`}
    <div class="onefoot">${meta.timer ? h`<b class="num" data-live="time">${T.face(meta.timer)}</b><a class="btn go" href="#lock">Back to it</a>` : h`<b class="num">${fits() + ':00'}</b><button type="button" class="btn go" data-a="focusone" data-v="${fits()}">Lock in</button>`}</div></section>`,
    top: h`<section aria-labelledby="h-top"><div class="sh"><h2 id="h-top">${nm('top', word)}</h2>${shown.length ? h`<span class="soft">${done} of ${shown.length} done</span>` : ''}</div>
    <ul class="rows" data-sort>${shown.map(t => taskRow(t, { grip: shown.length > 1 }))}
    ${shown.length < ty.n ? h`<li><button type="button" class="addrow" data-a="sheet" data-v="pick" data-id="top">${ic('plus')}<span>${shown.length ? 'Add another' : 'Add a priority'}</span></button></li>` : ''}</ul>
    ${extra > 0 ? h`<button type="button" class="link" data-a="moretops">${extra} more held back on a ${ty.name.toLowerCase()} day</button>` : ''}
    ${others ? h`<a class="link" href="#inbox/tasks">${plural(others, 'other task')} for today</a>` : ''}</section>`,
    rituals: h`<section aria-labelledby="h-rit"><div class="sh"><h2 id="h-rit">${nm('rituals', 'Rituals')}</h2></div>${rit.length || ids.length ? h`<ul class="ticks">${ticks}${idTick}</ul>` : h`<button type="button" class="addrow" data-a="sheet" data-v="ritual">${ic('plus')}<span>Add a daily ritual</span></button>`}</section>`,
    schedule: h`<section aria-labelledby="h-day"><div class="sh"><h2 id="h-day">${nm('schedule', wide.matches || ui.fullDay ? 'Your day' : 'Next up')}</h2>${!wide.matches && items.length > Math.min(few, ahead.length) ? h`<button type="button" class="link" data-a="fullday">${ui.fullDay ? 'Show less' : 'Full day'}</button>` : h`<a class="link" href="#plan/week">Week</a>`}</div>
    ${cut.length ? h`<ul class="items">${cut.map((x, i) => [i === nowAt && (ui.fullDay || wide.matches) && i > 0 ? h`<li class="now" aria-label="Now"><span>${C.clock(C.nowTime())}</span></li>` : '', itemRow(x, today, ends(x) <= now ? 'over' : '')])}</ul>` : h`<p class="soft pad">${items.length ? 'Nothing left on the schedule.' : 'Nothing scheduled.'} <button type="button" class="link in" data-a="sheet" data-v="event" data-date="${today}">Add an event</button></p>`}
    ${also.length && (wide.matches || ui.fullDay || !cut.length) ? h`<button type="button" class="link" data-a="sheet" data-v="also" data-date="${today}">${plural(also.length, 'more client')} in, no time set</button>` : ''}</section>`,
    soap: soapCard(s.cards.soap.name), agents: agentsCard(s.cards.agents.name), notes: notesCard(s.cards.notes.name), money: moneyCard(s)
  }, side = k => s.order.filter(c => s.cards[c].side === k).map(c => card(c, L[c], s));
  return h`<div class="todaypage ${ui.edit ? 'editing' : ''}"><header class="dayhead"><div class="dayline"><span>${fmt(today, { weekday: 'long', month: 'long', day: 'numeric' })}</span><span class="dayacts"><button type="button" class="pill" data-a="sheet" data-v="type" data-date="${today}" aria-label="Day type: ${ty.name}. Change">${ty.name}${ic('down')}</button>${ui.edit ? '' : h`<button type="button" class="ib" data-a="edit" aria-label="Edit this page">${ic('edit')}</button>`}</span></div>
    <h1>${hello()}, Austin.</h1><p class="ital">${brief()}</p><a class="saved" href="#settings/sync" data-chip>${chipIn()}</a></header>
  ${ui.edit ? '' : nudge()}
  ${wide.matches ? h`<div class="cols"><div class="col" data-side="l">${side('l')}</div><div class="col" data-side="r">${side('r')}</div></div>` : h`<div class="col" data-side="">${s.order.map(c => card(c, L[c], s))}</div>`}</div>`;
};

PAGES.inbox = r => {
  const tab = r[1] === 'tasks' ? 'inbox/tasks' : 'inbox', list = all('inbox').sort((a, b) => (b.at || 0) - (a.at || 0));
  const top = h`${head('Inbox', '')}${seg([['inbox', list.length ? 'To sort, ' + list.length : 'To sort'], ['inbox/tasks', 'Tasks']], tab, 'Inbox')}`;
  if (tab === 'inbox') return h`${top}${list.length ? h`<ul class="inbox">${list.map((x, i) => { const p = read(x.text), on = ui.inbox ? ui.inbox === x.id : !i; return h`<li class="${on ? 'open' : ''}"><button type="button" class="intext" data-a="inopen" data-id="${x.id}" aria-expanded="${on ? 'true' : 'false'}"><span>${x.text}</span>${hint(p) ? h`<small>${hint(p)}</small>` : ''}</button>${on ? fileButtons(x.id, p) : ''}</li>`; })}</ul>`
    : blank('Nothing to sort. Write anything in the box below: a task, an idea, a note about a client. Try "call the dentist tomorrow 5pm".')}`;
  const open = openTasks(), groups = [['Overdue', t => t.date && t.date < today], ['Today', t => t.date === today], ['Coming up', t => t.date > today], ['This or next week', t => !t.date && t.week], ['No date', t => !t.date && !t.week]];
  const done = all('task').filter(t => t.done && t.doneAt > Date.now() - 7 * 864e5).sort((a, b) => b.doneAt - a.doneAt).slice(0, 15);
  return h`${top}${open.length ? groups.map(([n, f]) => { const l = open.filter(f); return l.length ? h`<section><h2>${n}</h2><ul class="rows">${l.map(t => taskRow(t, { note: [t.date && t.date !== today ? dayName(t.date) : '', t.goalId && get(t.goalId) ? get(t.goalId).title : ''].filter(Boolean).join(', ') }))}</ul></section>` : ''; }) : blank('No open tasks.')}
  <button type="button" class="btn" data-a="sheet" data-v="task">${ic('plus')}Add a task</button>${done.length ? h`<section><h2>Done this week</h2><ul class="rows">${done.map(t => taskRow(t))}</ul></section>` : ''}`;
};
const hint = p => p.spent ? usd(p.spent.amount, true) + (p.spent.note ? ', ' + p.spent.note : '') : [p.date || p.time ? [p.date ? dayName(p.date) : 'Today', p.time ? C.clock(p.time) + (p.end ? ' to ' + C.clock(p.end) : '') : ''].filter(Boolean).join(', ') : '', p.tag ? 'About ' + p.tag : ''].filter(Boolean).join('. ');
const suggest = p => p.spent ? 'spend' : p.time ? 'event' : p.tag ? 'cnote' : 'task';
const fileButtons = (id, p) => { const s = suggest(p), L = [['task', 'Task'], ['event', 'Event'], ['goal', 'Goal'], ['jline', 'Journal'], ['idea', 'Idea'], ['read', 'Reading note'], ['cnote', 'Client note']]; if (p.spent) L.unshift(['spend', 'Spending']); return h`<div class="filebtns" role="group" aria-label="Turn this into">${L.map(([k, t]) => h`<button type="button" class="btn sm ${k === s ? 'go' : ''}" data-a="file" data-v="${k}" data-id="${id}">${t}</button>`)}<button type="button" class="btn sm quiet" data-a="indrop" data-id="${id}">Delete</button></div>`; };

/* ----- plan ----- */
const planTabs = cur => seg([['plan/week', 'Week'], ['plan/month', 'Month'], ['plan/year', 'Year'], ['goals', 'Goals']], cur, 'Plan');
const pager = (label, prev, next, back) => h`<div class="pager"><a class="ib" href="#${prev}" aria-label="Previous">${ic('left')}</a><h2>${label}</h2><a class="ib" href="#${next}" aria-label="Next">${ic('right')}</a>${back ? h`<a class="link" href="#${back}">Today</a>` : ''}</div>`;
const dayBody = (date, quiet) => { const it = dayItems(date), tk = tasksOn(date), also = alsoIn(date); return h`${it.length ? h`<ul class="items">${it.map(x => itemRow(x, date))}</ul>` : ''}${also.length ? h`<button type="button" class="link" data-a="sheet" data-v="also" data-date="${date}">${plural(also.length, 'client')} in, no time set</button>` : ''}${tk.length ? h`<ul class="rows">${tk.map(t => taskRow(t))}</ul>` : ''}${it.length + tk.length + also.length || quiet ? '' : h`<p class="soft">Nothing planned.</p>`}`; };
PAGES.plan = r => {
  const mode = ['week', 'month', 'year'].includes(r[1]) ? r[1] : 'week', at = C.isDate(r[2]) ? r[2] : today;
  if (mode === 'year') {
    const y = +at.slice(0, 4), mark = new Set(); all('event').filter(e => !['daily', 'weekdays', 'weekly', 'biweekly'].includes(e.repeat)).forEach(e => { if (!e.repeat) mark.add(e.date); else if (e.repeat === 'yearly') { for (let d = 1; d <= 31; d++) { const x = y + e.date.slice(4, 8) + String(d).padStart(2, '0'); if (C.isDate(x) && C.occurs(e, x)) mark.add(x); } } });
    return h`${head('Plan')}${planTabs('plan/year')}${pager(y, 'plan/year/' + (y - 1) + '-01-01', 'plan/year/' + (y + 1) + '-01-01', y !== +today.slice(0, 4) && 'plan/year')}
    <div class="year">${[1, 2, 3, 4].map(q => { const g = all('goal').filter(x => x.quarter === y + '-Q' + q).sort(ord); return h`<section><h3>Quarter ${q}</h3><div class="mini3">${[1, 2, 3].map(k => { const m = (q - 1) * 3 + k, first = y + '-' + String(m).padStart(2, '0') + '-01', off = (C.dow(first) + 6) % 7, n = C.lastDay(y, m), c = Array.from({ length: n }, (_, i) => first.slice(0, 8) + String(i + 1).padStart(2, '0')).filter(d => mark.has(d)).length;
      return h`<a class="mini" href="#plan/month/${first}" aria-label="${fmt(first, { month: 'long' })}, ${plural(c, 'dated event')}"><b>${fmt(first, { month: 'short' })}</b><svg viewBox="0 0 70 60" aria-hidden="true">${Array.from({ length: n }, (_, i) => { const d = first.slice(0, 8) + String(i + 1).padStart(2, '0'), p = off + i; return h`<rect x="${p % 7 * 10 + 1}" y="${Math.floor(p / 7) * 10 + 1}" width="8" height="8" rx="1.500" class="${d === today ? 'td' : mark.has(d) ? 'ev' : d < today ? 'ps' : ''}"/>`; })}</svg></a>`; })}</div>
      ${g.length ? h`<ul class="plain">${g.map(x => h`<li><button type="button" class="link ${x.done ? 'struck' : ''}" data-a="sheet" data-v="goal" data-id="${x.id}">${x.title}</button></li>`)}</ul>` : h`<button type="button" class="link" data-a="sheet" data-v="goal" data-date="${y + '-Q' + q}">Set a goal</button>`}</section>`; })}</div><p class="soft note">Light squares have a dated event. Weekly and daily repeats are left out.</p>`;
  }
  if (mode === 'month') {
    const first = at.slice(0, 8) + '01', start = C.monday(first), y = +at.slice(0, 4), m = +at.slice(5, 7), rows = Math.ceil(((C.dow(first) + 6) % 7 + C.lastDay(y, m)) / 7), last = first.slice(0, 8) + C.lastDay(y, m);
    const jump = n => { const f = C.addMonths(first, n); return 'plan/month/' + (f.slice(0, 7) === today.slice(0, 7) ? today : f); };
    return h`${head('Plan')}${planTabs('plan/month')}<div class="cols"><div class="col">${pager(fmt(first, { month: 'long', year: 'numeric' }), jump(-1), jump(1), first.slice(0, 7) !== today.slice(0, 7) && 'plan/month')}
    <div class="month">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => h`<span class="wd" aria-hidden="true">${d}</span>`)}${Array.from({ length: rows * 7 }, (_, i) => { const d = C.add(start, i), out = d < first || d > last, n = dayItems(d).length, tk = tasksOn(d).filter(t => !t.done).length; return h`<a href="#plan/month/${d}" class="${out ? 'out' : ''} ${d === today ? 'td' : ''} ${d === at ? 'on' : ''}" ${d === at ? h`aria-current="date"` : ''} aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${plural(n, 'event')}, ${plural(tk, 'task')}">${+d.slice(8)}<svg aria-hidden="true" viewBox="0 0 24 4">${Array.from({ length: Math.min(3, n) }, (_, k) => h`<rect x="${12 - Math.min(3, n) * 4 + k * 8 + 1}" width="6" height="4" rx="1"/>`)}</svg></a>`; })}</div></div>
    <div class="col">${dayHead(at)}${dayBody(at)}</div></div>`;
  }
  const mon = C.monday(at), w3 = all('task').filter(t => t.week === mon).sort(ord);
  return h`${head('Plan')}${planTabs('plan/week')}${pager(fmt(mon, { month: 'short', day: 'numeric' }) + ' to ' + fmt(C.add(mon, 6), { month: 'short', day: 'numeric' }), 'plan/week/' + C.add(mon, -7), 'plan/week/' + C.add(mon, 7), mon !== C.monday(today) && 'plan/week')}
  ${w3.length ? h`<section class="panel"><h3>This week’s three</h3><ul class="rows">${w3.map(t => taskRow(t, { note: t.date ? dayName(t.date) : '' }))}</ul></section>` : ''}
  <div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = C.add(mon, i); return h`<section class="${d === today ? 'td' : d < today ? 'gone' : ''}">${dayHead(d)}${dayBody(d, 1)}</section>`; })}</div>`;
};
const dayHead = d => h`<div class="dh"><h3>${d === today ? 'Today, ' + fmt(d, { weekday: 'long' }) : fmt(d, { weekday: 'long' })} <span class="soft">${fmt(d, { month: 'short', day: 'numeric' })}</span></h3><button type="button" class="link" data-a="sheet" data-v="type" data-date="${d}" aria-label="Day type for ${dayName(d, 1)}: ${typeOf(d).name}">${typeOf(d).name}</button><button type="button" class="ib" data-a="sheet" data-v="event" data-date="${d}" aria-label="Add an event on ${dayName(d, 1)}">${ic('plus')}</button></div>`;

PAGES.goals = () => {
  const g = all('goal'), cur = C.quarter(today), qs = [...new Set(g.map(x => x.quarter || ''))].sort((a, b) => (a === cur ? -1 : b === cur ? 1 : a < b ? -1 : 1));
  return h`${head(wide.matches ? 'Goals' : 'Plan')}${planTabs('goals')}${g.length ? qs.map(q => h`<section><h2>${Q(q)}</h2><ul class="goals">${g.filter(x => (x.quarter || '') === q).sort((a, b) => !!a.done - !!b.done || ord(a, b)).map(x => { const t = all('task').filter(k => k.goalId === x.id), one = oneOf(today); return h`<li class="${x.done ? 'is-done' : ''}"><button type="button" class="rowt" data-a="sheet" data-v="goal" data-id="${x.id}"><span>${x.title}</span><small>${x.done ? 'Reached' : x.next ? 'Next: ' + x.next : 'No next step yet'}${t.length ? '. ' + t.filter(k => k.done).length + ' of ' + plural(t.length, 'task') + ' done' : ''}</small></button>${x.done ? '' : one && one.goalId === x.id ? h`<p class="soft">This is today’s one thing.</p>` : h`<button type="button" class="btn sm" data-a="goalone" data-id="${x.id}">${x.next ? 'Make it today’s one thing' : 'Set the next step'}</button>`}</li>`; })}</ul></section>`)
    : blank('No goals yet. Keep it to two or three a quarter, each with one next step you can do this week.')}<button type="button" class="btn" data-a="sheet" data-v="goal">${ic('plus')}Add a goal</button>`;
};

/* ----- identity ----- */
const dueText = g => { if (!g.by) return ''; const n = C.diff(today, g.by); return n > 1 ? n + ' days left' : n === 1 ? '1 day left' : n === 0 ? 'due today' : 'was due ' + shortDate(g.by); };
const voteRow = (g, d) => h`<div class="row vote ${voted(g.id, d) ? 'is-done' : ''}"><button type="button" class="chk ${voted(g.id, d) ? 'on' : ''}" role="checkbox" aria-checked="${voted(g.id, d) ? 'true' : 'false'}" aria-label="${g.proof || g.who}" data-a="vote" data-id="${g.id}" data-date="${d}">${ic('check')}</button><button type="button" class="rowt" tabindex="-1" aria-hidden="true" data-a="vote" data-id="${g.id}" data-date="${d}"><span>${g.proof || 'Did it today'}</span></button></div>`;
PAGES.identity = () => {
  const L = idents(), away = all('identity').filter(g => g.archived).sort(ord), rs = all('reset').sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.updatedAt - a.updatedAt);
  return h`${head('Identity', L.length ? '' : 'Who you are becoming, one small action at a time', L.length && L.length < MAXID ? h`<button type="button" class="btn sm" data-a="sheet" data-v="ident">${ic('plus')}Add</button>` : '')}
  ${cfg().line ? h`<p class="mline">${cfg().line}</p>` : ''}
  ${L.length ? h`<div class="idents">${L.map(g => { const c = countOf(g), n = votesOf(g.id).length, sub = [g.target ? c + ' of ' + g.target : '', dueText(g)].filter(Boolean).join(', '); return h`<section class="ident" aria-labelledby="w-${g.id}"><div class="idh"><h2 id="w-${g.id}">I am ${g.who}</h2><button type="button" class="link" data-a="sheet" data-v="ident" data-id="${g.id}" aria-label="Edit: I am ${g.who}">Edit</button></div>
    ${voteRow(g, today)}${g.when && g.then ? h`<p class="soft">When ${g.when}, I will ${g.then}.</p>` : ''}
    <div class="seven" role="group" aria-label="Last 7 days">${[6, 5, 4, 3, 2, 1, 0].map(i => { const d = C.add(today, -i), on = voted(g.id, d); return h`<button type="button" class="${on ? 'on' : ''}" role="checkbox" aria-checked="${on ? 'true' : 'false'}" aria-label="${dayName(d, 1)}" data-a="vote" data-id="${g.id}" data-date="${d}" data-k="7"><i>${ic('check')}</i><span>${i ? fmt(d, { weekday: 'short' }) : 'Today'}</span></button>`; })}</div>
    ${g.goal || g.target ? h`<div class="proof"><p><b>${g.goal || 'My number'}</b>${sub ? h`<span class="soft">${sub}</span>` : ''}</p>${g.target ? h`<div class="cnt">${bar(c / g.target * 100)}<button type="button" class="btn sm" data-a="bump" data-id="${g.id}" data-v="-1" aria-label="Take one off" ${c ? '' : h`disabled`}>−1</button><button type="button" class="btn sm" data-a="bump" data-id="${g.id}" data-v="1" aria-label="Add one">+1</button></div>` : ''}</div>` : ''}
    <p class="soft note">${n ? 'Checked ' + plural(n, 'day') + ' so far.' : 'Your first check starts it.'}</p></section>`; })}</div>`
    : blank('Finish the sentence “I am…”, pick a goal that would prove it, and one small thing you can do every day. Start with one. You can have up to three.', h`<button type="button" class="btn go" data-a="sheet" data-v="ident">Write my first one</button>`)}
  <section class="hard"><h2>Hard day?</h2><p class="soft">Write down what happened and pick one small step.</p><button type="button" class="btn" data-a="sheet" data-v="reset">Reset</button>
  ${rs.length ? h`<details><summary>Earlier resets, ${rs.length}</summary>${rs.slice(0, 40).map(r => h`<div class="wday"><h3>${dayName(r.date)}</h3>${r.what ? h`<p class="pre">${r.what}</p>` : ''}${r.teach ? h`<p>Teaching me: ${r.teach}</p>` : ''}${r.step ? h`<p>Step: ${r.step}${r.taskId && get(r.taskId) && get(r.taskId).done ? ', done' : ''}</p>` : ''}<button type="button" class="link" data-a="del" data-id="${r.id}" aria-label="Delete the reset from ${dayName(r.date)}">Delete</button></div>`)}</details>` : ''}</section>
  ${away.length ? h`<section><h2>Put away</h2><ul class="log">${away.map(g => h`<li><button type="button" data-a="sheet" data-v="ident" data-id="${g.id}"><span>I am ${g.who}<small>${[g.target ? countOf(g) + ' of ' + g.target : '', 'checked ' + plural(votesOf(g.id).length, 'day')].filter(Boolean).join(', ')}</small></span>${ic('right')}</button></li>`)}</ul></section>` : ''}`;
};

/* ----- focus ----- */
const LENS = [[15, '15'], [25, '25'], [45, '45'], [60, '60'], [90, '90'], [0, 'Open']];
function focusWeek() {
  const mon = C.monday(today), v = [0, 1, 2, 3, 4, 5, 6].map(i => minutesOn(C.add(mon, i))), mx = Math.max(60, ...v), tot = v.reduce((x, y) => x + y, 0); if (!tot) return '';
  return h`<section><div class="sh"><h2>This week</h2><span class="soft">${hm(tot)}</span></div><ul class="cols7">${v.map((m, i) => { const d = C.add(mon, i), k = Math.round(m / mx * 72); return h`<li class="${d === today ? 'td' : ''}" aria-label="${dayName(d, 1)}, ${hm(m)}"><svg viewBox="0 0 30 76" aria-hidden="true"><rect class="tr" x="3" width="24" y="2" height="74" rx="7"/>${m ? h`<rect class="fi" x="3" width="24" y="${76 - Math.max(8, k)}" height="${Math.max(8, k)}" rx="7"/>` : ''}</svg><span>${fmt(d, { weekday: 'short' })}</span></li>`; })}</ul></section>`;
}
PAGES.focus = () => {
  const t = meta.timer, ty = typeOf(today), log = all('focus').filter(f => f.date === today).sort((a, b) => b.at - a.at), mins = minutesOn(today);
  const opts = tasksOn(today).filter(x => !x.done && x.slot), sel = opts.find(x => x.id === ui.focusTask) || (ui.focusTask === '' ? null : opts.sort((a, b) => (b.slot === 'one') - (a.slot === 'one') || ord(a, b))[0]) || null, len = ui.len == null ? 25 : ui.len;
  return h`${head('Focus', ty.focus ? mins + ' of ' + ty.focus + ' min today' : mins + ' min today')}${ty.focus ? bar(mins / ty.focus * 100) : ''}
  ${t ? h`<section class="timer"><p class="tt">${t.title}</p><div class="clock" data-live="time" role="timer">${T.face(t)}</div>${t.len ? h`<svg class="bar" aria-hidden="true"><rect class="tr" width="100%" height="100%" rx="3"/><rect id="tbar" class="fi" width="${Math.min(100, T.elapsed(t) / t.len / 600).toFixed(2)}%" height="100%" rx="3"/></svg>` : ''}<p class="soft">${t.brk ? 'Get up, drink some water. Leave the feed alone.' : t.run ? t.len ? 'Keeps counting if you lock the phone. If something pops into your head, park it below.' : 'Counting up. Stop when you are done.' : 'Paused.'}</p><div class="acts">${t.run ? h`<button type="button" class="btn big" data-a="tpause">Pause</button>` : h`<button type="button" class="btn big" data-a="tresume">Resume</button>`}<button type="button" class="btn big go" data-a="tfinish">${t.brk ? 'End break' : 'Finish'}</button></div>${t.brk ? '' : h`<button type="button" class="link" data-a="tcancel">Discard this one</button>`}</section>`
    : h`<section class="timer"><fieldset><legend>Work on</legend><div class="picks">${opts.map(x => h`<button type="button" class="pick ${sel === x ? 'on' : ''}" aria-pressed="${sel === x ? 'true' : 'false'}" data-a="ftask" data-id="${x.id}">${x.title}</button>`)}<button type="button" class="pick ${sel ? '' : 'on'}" aria-pressed="${sel ? 'false' : 'true'}" data-a="ftask" data-id="">No task</button></div></fieldset>
    <fieldset><legend>Minutes</legend><div class="lens">${LENS.map(([v, n]) => h`<button type="button" class="${v === len ? 'on' : ''}" aria-pressed="${v === len ? 'true' : 'false'}" data-a="flen" data-v="${v}">${n}</button>`)}</div></fieldset><button type="button" class="btn big go" data-a="tstart" data-id="${sel ? sel.id : ''}" data-v="${len}">${ic('play')}Start</button></section>`}
  ${t ? '' : focusWeek()}<section><div class="sh"><h2>Today’s log</h2><button type="button" class="link" data-a="sheet" data-v="flog">Add time by hand</button></div>${log.length ? h`<ul class="log">${log.map(f => h`<li><button type="button" data-a="sheet" data-v="flog" data-id="${f.id}"><span>${f.title || 'Focus'}</span><b>${hm(f.minutes)}</b></button></li>`)}</ul>` : h`<p class="soft">Nothing logged yet today.</p>`}</section>`;
};

/* ----- training ----- */
const secs = s => { s = String(s || '').trim(); if (!s) return 0; const m = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(s); const v = m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : /^\d*\.?\d+$/.test(s) ? +s : NaN; return v > 0 && v < 864e3 ? v : NaN; };
const time = s => { if (s < 60) return +s.toFixed(2) + ' s'; const x = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = +(s % 60).toFixed(1); return (x ? x + ':' + String(m).padStart(2, '0') : m) + ':' + (r < 10 ? '0' : '') + r; };
const num = n => +(+n).toFixed(2) + '';
const setText = (s, u) => s.weight ? num(s.weight) + ' ' + u + ' x ' + s.reps : s.reps + (s.reps === 1 ? ' rep' : ' reps');
const liftText = l => { const u = l.unit || cfg().units; if (l.mode === 'dist') return [l.dist ? num(l.dist) + ' ' + (l.unit || 'yd') : '', l.secs ? time(l.secs) : ''].filter(Boolean).join(' in ') || 'Logged'; const g = []; (l.sets || []).forEach(s => { const p = g[g.length - 1]; if (p && p.s.reps === s.reps && p.s.weight === s.weight) p.n++; else g.push({ s, n: 1 }); }); return g.map(x => (x.n > 1 ? x.n + ' sets of ' : '') + setText(x.s, u)).join(', '); };
const exKey = n => String(n || '').trim().toLowerCase();
const exLog = name => all('lift').filter(l => exKey(l.name) === exKey(name)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0));
const exNames = () => { const m = new Map(); all('lift').sort((a, b) => a.date < b.date ? 1 : -1).forEach(l => { const k = exKey(l.name); if (k && !m.has(k)) m.set(k, l.name); }); return [...m.values()]; };
const topSet = l => (l.sets || []).reduce((b, s) => !b || s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b, null);
function best(list) {
  if (!list.length) return null;
  if (list[0].mode === 'dist') {
    const timed = list.filter(l => l.dist && l.secs), key = l => num(l.dist) + ' ' + l.unit;
    if (timed.length) { const c = {}; timed.forEach(l => { c[key(l)] = (c[key(l)] || 0) + 1; }); const k = Object.keys(c).sort((a, b) => c[b] - c[a])[0], same = timed.filter(l => key(l) === k), b = same.reduce((x, l) => l.secs < x.secs ? l : x); return { text: k + ' in ' + time(b.secs), date: b.date, label: 'Time for ' + k + ', lower is faster', rows: same, v: l => l.secs, f: time, low: true }; }
    const d = list.filter(l => l.dist && l.unit === list[0].unit); if (d.length) { const b = d.reduce((x, l) => l.dist > x.dist ? l : x); return { text: num(b.dist) + ' ' + b.unit, date: b.date, label: 'Distance in ' + b.unit, rows: d, v: l => l.dist, f: v => num(v) + ' ' + b.unit }; }
    const s = list.filter(l => l.secs); if (!s.length) return null; const b = s.reduce((x, l) => l.secs > x.secs ? l : x); return { text: time(b.secs), date: b.date, label: 'Longest time', rows: s, v: l => l.secs, f: time };
  }
  const u = list[0].unit || cfg().units, same = list.filter(l => l.mode !== 'dist' && (l.unit || u) === u && topSet(l)); if (!same.length) return null;
  const w = same.some(l => topSet(l).weight), rows = w ? same.filter(l => topSet(l).weight) : same, b = rows.reduce((x, l) => { const p = topSet(x), q = topSet(l); return q.weight > p.weight || (q.weight === p.weight && q.reps > p.reps) ? l : x; });
  return w ? { text: num(topSet(b).weight) + ' ' + u + ' for ' + topSet(b).reps, date: b.date, label: 'Heaviest set each day, ' + u, rows, v: l => topSet(l).weight, f: v => num(v) + ' ' + u } : { text: plural(topSet(b).reps, 'rep'), date: b.date, label: 'Most reps in a set', rows, v: l => topSet(l).reps, f: v => plural(v, 'rep') };
}
function graph(b) {
  const d = new Map(); b.rows.forEach(l => { const v = b.v(l), o = d.get(l.date); if (o == null || (b.low ? v < o : v > o)) d.set(l.date, v); });
  const P = [...d].sort((a, c) => a[0] < c[0] ? -1 : 1); if (P.length < 2) return h`<p class="soft">The graph starts once this has been logged on two days.</p>`;
  const W = Math.max(280, Math.min(640, view.clientWidth - 40)), H = 170, L = 62, R = 14, U = 20, B = 26, x0 = C.diff(P[0][0], P[0][0]), xn = C.diff(P[0][0], P[P.length - 1][0]) || 1, vs = P.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const X = p => L + (C.diff(P[0][0], p[0]) - x0) / xn * (W - L - R), Y = v => hi === lo ? H / 2 : U + (hi - v) / span * (H - U - B - 8), last = P[P.length - 1];
  return h`<figure class="graph"><figcaption>${b.label}</figcaption><p class="read" id="read" aria-live="polite">${shortDate(last[0])}: <b>${b.f(last[1])}</b></p><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${b.label}. ${P.length} days, from ${b.f(P[0][1])} to ${b.f(last[1])}">
  <line class="ax" x1="${L - 8}" x2="${W}" y1="${H - B + 4}" y2="${H - B + 4}"/>${hi !== lo ? [hi, lo].map(v => h`<line class="gr" x1="${L - 8}" x2="${W}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="0" y="${(Y(v) + 4).toFixed(1)}">${b.f(v)}</text>`) : ''}
  <polyline points="${P.map(p => X(p).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}"/>${P.map((p, i) => h`<g class="pt ${i === P.length - 1 ? 'on' : ''}" data-a="pt" data-v="${shortDate(p[0])}: " data-id="${b.f(p[1])}" ${P.length <= 30 ? h`tabindex="0" role="button" aria-label="${shortDate(p[0])}, ${b.f(p[1])}"` : ''}><rect x="${(X(p) - 22).toFixed(1)}" y="0" width="44" height="${H}" fill="transparent"/><circle cx="${X(p).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="4.500"/></g>`)}
  <text x="${L - 8}" y="${H - 5}">${shortDate(P[0][0])}</text><text x="${W}" y="${H - 5}" text-anchor="end">${shortDate(last[0])}</text></svg></figure>`;
}
PAGES.training = r => {
  if (r[1] === 'ex' && r[2]) {
    const list = exLog(r[2]), b = best(list); return h`<a class="back" href="#training">${ic('left')}Training</a>${head(list[0] ? list[0].name : r[2], b ? 'Best: ' + b.text + ', ' + shortDate(b.date) : '')}${b ? graph(b) : ''}<button type="button" class="btn go" data-a="exopen" data-v="${list[0] ? list[0].name : r[2]}">${ic('plus')}Log it today</button><section><h2>Every entry</h2><ul class="log">${list.map(l => h`<li><button type="button" data-a="exopen" data-id="${l.id}"><span>${shortDate(l.date)}<small>${l.note}</small></span><b>${liftText(l)}</b></button></li>`)}</ul></section>`;
  }
  const L = all('lift'), days = [...new Set(L.map(l => l.date))].sort().reverse(), wk = days.filter(d => d >= C.monday(today) && d <= C.add(C.monday(today), 6)).length, td = L.filter(l => l.date === today).sort((a, b) => (a.at || 0) - (b.at || 0)), names = exNames();
  return h`${head('Training', L.length ? plural(wk, 'day') + ' this week' : 'Your own workouts')}
  <section><div class="sh"><h2>Today</h2></div>${td.length ? h`<ul class="log">${td.map(l => h`<li><button type="button" data-a="exopen" data-id="${l.id}"><span>${l.name}<small>${l.note}</small></span><b>${liftText(l)}</b></button></li>`)}</ul>` : h`<p class="soft">Nothing logged today.</p>`}<button type="button" class="btn go" data-a="exopen">${ic('plus')}Log an exercise</button></section>
  <div class="cols">${names.length ? h`<div class="col"><section><h2>Best so far</h2><ul class="log">${names.slice(0, 40).map(n => { const b = best(exLog(n)); return h`<li><a href="#training/ex/${encodeURIComponent(n)}"><span>${n}</span><b>${b ? b.text : ''}</b></a></li>`; })}</ul></section></div>` : ''}
  ${days.some(d => d !== today) ? h`<div class="col"><section><h2>Recent days</h2>${days.filter(d => d !== today).slice(0, 6).map(d => h`<div class="wday"><h3>${dayName(d)}</h3><p>${L.filter(l => l.date === d).sort((a, b) => (a.at || 0) - (b.at || 0)).map((l, i) => h`${i ? '; ' : ''}${l.name} ${liftText(l)}`)}</p></div>`)}</section></div>` : ''}</div>`;
};

/* ----- clients ----- */
const personByRef = ref => { const c = meta.sbCache, p = c && c.people && c.people[ref]; if (p) return p; const n = SB.names().find(x => x.id === ref) || all('cnote').find(x => x.athId === ref) || all('stat').find(x => x.athId === ref); return { id: ref.startsWith('name:') ? '' : ref, name: ref.startsWith('name:') ? ref.slice(5) : n ? n.name : 'Client', next: null, notes: [], away: true }; };
const refOf = w => w.id || 'name:' + w.name;
const notesFor = p => all('cnote').filter(n => p.id && n.athId ? n.athId === p.id : exKey(n.name) === exKey(p.name)).sort((a, b) => (b.at || 0) - (a.at || 0));
const ago = ms => { const d = C.ymd(new Date(ms)); return (d === today ? 'today' : dayName(d)) + ' at ' + C.clock(C.nowTime(new Date(ms))); };
PAGES.clients = r => {
  const sb = meta.sb, c = meta.sbCache;
  if (r[1]) {
    const p = personByRef(r.slice(1).join('/')), n = p.next, mine = notesFor(p); let last = null;
    return h`<a class="back" href="#clients">${ic('left')}Clients</a>${head(p.name, p.sport)}
    <div class="cols wideleft"><div class="col">${n ? h`<section><h2>${n.title || n.day}</h2><p class="soft">Week ${n.week} of ${n.of}, ${n.day}. ${n.done ? 'Already logged for ' + inl(n.for) + '.' : 'For ' + inl(n.for) + '.'}</p>${n.warmup ? h`<p class="warm"><b>Warm-up</b> ${n.warmup}</p>` : ''}${n.rows.length ? h`<table class="prog"><thead><tr><th scope="col"><span class="vh">Order</span></th><th scope="col">Exercise</th><th scope="col">Sets x reps</th><th scope="col">Load</th><th scope="col">Rest</th></tr></thead><tbody>${n.rows.map(e => { const g = (e.pair || '')[0] || '', brk = last !== null && g !== last; last = g; return h`<tr class="${brk ? 'brk' : ''}"><td>${e.pair}</td><th scope="row">${e.name}</th><td>${[e.sets, e.reps].filter(Boolean).join(' x ')}</td><td>${e.load}</td><td>${e.rest}</td></tr>`; })}</tbody></table>` : ''}</section>` : h`<section><h2>Program</h2><p class="soft">${p.away ? 'Only clients on the schedule for the next 7 days are kept here.' : 'No program day found in Second Brain.'}</p></section>`}</div>
    <div class="col">${p.notes.length ? h`<section><h2>Last session notes</h2>${p.notes.map(x => h`<div class="wday"><h3>${shortDate(x.date)}</h3><p class="pre">${x.text}</p></div>`)}</section>` : ''}
    ${statBox(p)}<section><h2>My notes</h2><form data-f="cnote" data-id="${p.id}" data-v="${p.name}"><label class="vh" for="cn">New note about ${p.name}</label><textarea id="cn" name="text" rows="2" placeholder="Add a note"></textarea><button class="btn sm">Save note</button></form><p class="soft note">Notes you write here stay in First Light. They are not added to Second Brain.</p>${mine.map(x => h`<div class="wday"><h3>${shortDate(x.date)}</h3><p class="pre">${x.text}</p><button type="button" class="link" data-a="sheet" data-v="cnedit" data-id="${x.id}" aria-label="Edit the note from ${shortDate(x.date)}">Edit</button></div>`)}</section></div></div>`;
  }
  const names = new Map(); all('cnote').sort((a, b) => (b.at || 0) - (a.at || 0)).forEach(n => { const k = n.athId || 'name:' + n.name; if (!names.has(k)) names.set(k, n); });
  const days = c ? Object.keys(c.days).filter(d => d >= today).sort() : [], person = w => { const p = c.people[w.id]; return h`<li><a href="#clients/${encodeURIComponent(refOf(w))}"><span>${w.name}</span><small>${p && p.next ? 'Week ' + p.next.week + ', ' + p.next.day : ''}</small></a></li>`; };
  return h`${head('Clients', sb ? c ? 'From Second Brain, ' + ago(c.at) : 'Not read yet' : '', sb ? h`<button type="button" class="btn sm" data-a="sbrefresh">${SB.busy ? 'Reading' : 'Refresh'}</button>` : '')}${SB.msg ? h`<p class="msg" role="status">${SB.msg}</p>` : ''}
  ${!sb ? blank('Link Second Brain to see who is in each day, their program day and last session notes. It is read only: First Light never changes anything there.', h`<a class="btn go" href="#settings/brain">Link Second Brain</a>`) : days.length ? days.map(d => h`<section><h2>${dayName(d)}</h2>${c.days[d].slots.map(s => h`<div class="slot"><time>${C.clock(s.t)}</time><ul>${s.who.map(person)}</ul></div>`)}${c.days[d].also.length ? h`<div class="slot"><time>No time</time><ul>${c.days[d].also.map(person)}</ul></div>` : ''}</section>`) : c ? blank('Nobody is on the Second Brain schedule for the next 7 days.') : ''}
  ${names.size ? h`<section><h2>My client notes</h2><ul class="log">${[...names].map(([k, n]) => h`<li><a href="#clients/${encodeURIComponent(k)}"><span>${n.name}<small class="clip">${n.text}</small></span><b>${shortDate(n.date)}</b></a></li>`)}</ul></section>` : ''}`;
};

/* ----- journal ----- */
const jText = d => { const a = all('journal').filter(j => j.date === d && j.text).sort((x, y) => x.p - y.p), b = all('jline').filter(j => j.date === d).sort((x, y) => (x.at || 0) - (y.at || 0)); return { a, b }; };
PAGES.journal = r => {
  const d = C.isDate(r[1]) && r[1] <= today ? r[1] : today, P = cfg().prompts, cur = jText(d);
  return h`${d !== today ? h`<a class="back" href="#journal">${ic('left')}Journal</a>` : ''}${head(d === today ? 'Journal' : dayName(d), fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }))}
  <div class="cols"><div class="col"><section class="entry">${P.map((q, i) => { const e = get('journal:' + d + ':' + i); return h`<label><span>${e && e.text && e.q ? e.q : q}</span><textarea rows="2" data-auto="journal" data-date="${d}" data-p="${i}">${e ? e.text : ''}</textarea></label>`; })}${firstField(d)}<p class="soft note" id="saved">Saves as you type.</p></section>
  ${cur.b.length ? h`<section><h2>Added during the day</h2><ul class="lines">${cur.b.map(x => h`<li><span>${x.text}</span><button type="button" class="ib" data-a="jdrop" data-id="${x.id}" aria-label="Delete this line">${ic('close')}</button></li>`)}</ul></section>` : ''}</div>
  <div class="col"><section><h2>Past days</h2><input type="search" id="jq" placeholder="Search your journal" aria-label="Search your journal" value="${ui.q}"><div id="jlist">${jList()}</div></section></div></div>`;
};
const firstField = d => { const n = C.add(d, 1); return n < today ? '' : h`<label><span>${n === today ? 'Today’s first move' : 'Tomorrow’s first move'}</span><input type="text" maxlength="300" autocomplete="off" data-auto="first" data-date="${n}" value="${firstMove(n)}" placeholder="Suggested as ${n === today ? 'today’s' : 'tomorrow’s'} one thing"></label>`; };
function jList() {
  const q = ui.q.trim().toLowerCase(), days = [...new Set([...all('journal').filter(j => j.text), ...all('jline')].map(j => j.date))].sort().reverse().filter(d => d !== today || q);
  const hit = days.map(d => { const t = jText(d); return { d, s: [...t.a.map(x => ({ q: x.q, t: x.text })), ...t.b.map(x => ({ t: x.text }))] }; }).filter(x => !q || x.s.some(s => (s.t + ' ' + (s.q || '')).toLowerCase().includes(q)) || dayName(x.d, 1).toLowerCase().includes(q));
  const mark = t => { if (!q) return t; const i = t.toLowerCase().indexOf(q); return i < 0 ? t : h`${t.slice(0, i)}<mark>${t.slice(i, i + q.length)}</mark>${t.slice(i + q.length)}`; };
  return h`${hit.length ? hit.slice(0, q ? 60 : ui.showPast).map(x => h`<a class="past" href="#journal/${x.d}"><h3>${dayName(x.d)}</h3>${x.s.map(s => h`<p>${mark(s.t)}</p>`)}</a>`) : h`<p class="soft">${q ? 'No entries match.' : 'Past days show up here.'}</p>`}${!q && hit.length > ui.showPast ? h`<button type="button" class="btn sm" data-a="jmore">Show older</button>` : ''}`;
}

/* ----- SOAP: one record per day. The next day, Today brings back its scripture, action and prayer ----- */
const SOAP = [['s', 'Scripture', 'The words that stood out'], ['o', 'Observation', 'What is it saying?'], ['a', 'Action', 'What will I do about it?'], ['p', 'Prayer', 'Say it to God in your own words']];
const soapOf = d => get('soap:' + d), soapDays = () => all('soap').filter(x => ['ref', 's', 'o', 'a', 'p'].some(k => (x[k] || '').trim())).sort((x, y) => x.date > y.date ? -1 : 1);
/* the last one written before today, for up to a week, so a missed day does not lose it */
const soapBack = () => soapDays().find(x => x.date < today && x.date >= C.add(today, -7) && ['ref', 's', 'a', 'p'].some(k => (x[k] || '').trim())) || null;
const soapCheck = x => h`<button type="button" class="chk ${x.done ? 'on' : ''}" role="checkbox" aria-checked="${x.done ? 'true' : 'false'}" aria-label="Did it: ${x.a}" data-a="soapdone" data-id="${x.id}">${ic('check')}</button>`;
function soapCard(name) {
  const b = soapBack(), t = soapDays().find(x => x.date === today), go = h`<a class="soapgo" href="#soap"><span>${t ? 'Today’s SOAP' : 'Write today’s SOAP'}${t && t.ref ? h`<small>${t.ref}</small>` : t ? '' : h`<small>Scripture, observation, action, prayer</small>`}</span>${ic('right')}</a>`;
  if (!b) return h`<section class="soapcard" aria-labelledby="h-soap"><div class="sh"><h2 id="h-soap">${name || 'SOAP'}</h2></div>${go}</section>`;
  return h`<section class="soapcard" aria-labelledby="h-soap"><div class="sh"><h2 id="h-soap">${name || 'From ' + inl(b.date)}</h2><a class="link" href="#soap/${b.date}">Read it all</a></div>
  ${b.ref || b.s ? h`<div class="sverse">${b.s ? h`<p class="clip3">${b.s}</p>` : ''}${b.ref ? h`<cite>${b.ref}</cite>` : ''}</div>` : ''}
  ${b.a ? h`<div class="sact ${b.done ? 'is-done' : ''}"><div><h3>Action</h3><p class="clip3">${b.a}</p></div>${soapCheck(b)}</div>` : ''}
  ${b.p ? h`<div class="spray"><h3>Prayer</h3><p class="clip3">${b.p}</p></div>` : ''}${go}</section>`;
}
PAGES.soap = r => {
  const d = C.isDate(r[1]) && r[1] <= today ? r[1] : today, e = soapOf(d) || {};
  return h`${d !== today ? h`<a class="back" href="#soap">${ic('left')}SOAP</a>` : ''}${head(d === today ? 'SOAP' : dayName(d), fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }))}
  <div class="cols"><div class="col"><section class="entry"><label><span>Passage</span><input type="text" data-auto="soap" data-p="ref" data-date="${d}" value="${e.ref}" maxlength="120" autocomplete="off" placeholder="Book, chapter and verse"></label>
  ${SOAP.map(([k, n, q]) => h`<label><span>${n}</span><textarea rows="${k === 'o' || k === 'p' ? 3 : 2}" data-auto="soap" data-p="${k}" data-date="${d}" placeholder="${q}">${e[k]}</textarea></label>`)}
  <p class="soft note" id="saved">Saves as you type.${d === today ? ' Tomorrow, Today brings back the scripture, action and prayer.' : ''}</p></section></div>
  <div class="col"><section><h2>Past days</h2><input type="search" id="sq" placeholder="Search passages and prayers" aria-label="Search your SOAP entries" value="${ui.sq}"><div id="slist">${sList()}</div></section></div></div>`;
};
function sList() {
  const q = ui.sq.trim().toLowerCase(), hit = soapDays().filter(x => q ? [x.ref, x.s, x.o, x.a, x.p, dayName(x.date, 1)].join(' ').toLowerCase().includes(q) : x.date !== today), n = q ? 60 : ui.showSoap;
  return h`${hit.length ? hit.slice(0, n).map(x => h`<a class="past" href="#soap/${x.date}"><h3>${dayName(x.date)}${x.ref ? ', ' + x.ref : ''}</h3>${x.s || x.o ? h`<p class="clip">${x.s || x.o}</p>` : ''}${x.a ? h`<p class="clip">${x.done ? 'Did it: ' : 'Action: '}${x.a}</p>` : ''}</a>`) : h`<p class="soft">${q ? 'No entries match.' : 'Past days show up here.'}</p>`}${!q && hit.length > n ? h`<button type="button" class="btn sm" data-a="smore">Show older</button>` : ''}`;
}

/* ----- notes: ideas to start, things worth remembering from reading, and deep thoughts ----- */
const NT = { idea: 'Idea', read: 'Reading', thought: 'Deep thought' }, NTS = { idea: 'Ideas', read: 'Reading', thought: 'Deep thoughts' };
/* days until a reading note comes back. The gap grows each time he has it, and starts over when he does not */
const GAPS = [1, 3, 7, 16, 35, 90];
const notes = () => all('note'), noteSteps = id => all('task').filter(t => t.noteId === id).sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1);
const firstLine = s => String(s || '').trim().split('\n')[0].slice(0, 90), noteName = n => n.title || firstLine(n.text) || firstLine(n.src) || 'Untitled';
const noteDue = () => notes().filter(n => n.due && n.due <= today && n.status !== 'away' && n.status !== 'done').sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : (a.at || 0) - (b.at || 0));
const lastSrc = () => { const l = notes().filter(n => n.type === 'read' && n.src).sort((a, b) => (b.at || 0) - (a.at || 0))[0]; return l && l.date >= C.add(today, -30) ? l.src : ''; };
const newNote = (type, text, o) => { const t = String(text || '').trim(), long = t.includes('\n') || t.length > 90; return { type, title: type === 'read' ? '' : long ? firstLine(t) : t, text: type === 'read' ? t : long ? t : '', src: '', page: '', cue: '', use: '', step: '', status: '', date: today, at: Date.now(), due: type === 'read' ? C.add(today, GAPS[0]) : '', lvl: 0, ...o }; };
const noteTag = n => n.status === 'started' ? 'Started' : n.status === 'done' ? 'Done' : n.status === 'away' ? 'Put away' : n.due ? n.type === 'read' ? 'Back ' + inl(n.due) : 'Set aside until ' + inl(n.due) : '';
const noteRow = n => h`<li><a href="#notes/${encodeURIComponent(n.id)}"><span>${noteName(n)}<small>${[NT[n.type] || 'Note', n.src, noteTag(n)].filter(Boolean).join(', ')}</small></span>${ic('right')}</a></li>`;
function nList() {
  const q = ui.nq.trim().toLowerCase(), L = notes().filter(n => (ui.nt === 'all' || n.type === ui.nt) && (!q || [n.title, n.text, n.src, n.cue, n.use, n.step].join(' ').toLowerCase().includes(q))).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!L.length) return h`<p class="soft">${q ? 'Nothing matches.' : 'Nothing here yet.'}</p>`;
  const live = L.filter(n => n.status === 'started'), rest = L.filter(n => !n.status), old = L.filter(n => n.status === 'done' || n.status === 'away'), cap2 = q ? 100 : ui.showN;
  return h`${live.length ? h`<h3 class="nh">Started</h3><ul class="log">${live.map(noteRow)}</ul>` : ''}${rest.length ? h`${live.length || old.length ? h`<h3 class="nh">${live.length ? 'Waiting' : 'Open'}</h3>` : ''}<ul class="log">${rest.slice(0, cap2).map(noteRow)}</ul>` : ''}${rest.length > cap2 ? h`<button type="button" class="btn sm" data-a="nmore">Show older</button>` : ''}${old.length ? h`<details><summary>Done or put away, ${old.length}</summary><ul class="log">${old.slice(0, 200).map(noteRow)}</ul></details>` : ''}`;
}
PAGES.notes = r => {
  if (r[1] === 'new' && NT[r[2]]) ui.nk = r[2]; else if (r[1]) { const n = get(r[1]); if (n && n.kind === 'note') return notePage(n); }
  const k = ui.nk, d = ui.nd || (ui.nd = obj(JSON.parse(LS.get('note.new') || '{}'))), due = noteDue().length, ask = { idea: 'What is the idea?', read: 'Say it in your own words', thought: 'What is on your mind?' }[k];
  return h`${head('Notes', notes().length ? plural(notes().length, 'note') + (due ? ', ' + due + ' back today' : '') : 'Ideas, reading and deep thoughts', h`<span class="nhead"><a class="btn sm" href="../?open=form">Check form</a><a class="btn sm" href="#think">Deep thought</a></span>`)}
  <div class="cols nbig"><div class="col"><section class="cd c-${k === 'read' ? 'blue' : k === 'thought' ? 'plum' : 'navy'} nadd"><form class="fields" data-f="note"><div class="lens">${Object.keys(NT).map(x => h`<button type="button" class="${x === k ? 'on' : ''}" aria-pressed="${x === k ? 'true' : 'false'}" data-a="nkind" data-v="${x}">${x === 'thought' ? 'Thought' : NT[x]}</button>`)}</div>
  <label class="vh" for="nnew">${ask}</label><textarea id="nnew" name="text" rows="10" maxlength="20000" placeholder="${ask}">${d.text || ''}</textarea>
  ${k === 'read' ? h`<div class="srcrow"><input id="nsrc" name="src" aria-label="Book, article or podcast" placeholder="Book, article or podcast" maxlength="160" autocomplete="off" value="${d.src == null ? lastSrc() : d.src}"><input id="npage" name="page" aria-label="Page" placeholder="Page" maxlength="20" autocomplete="off" value="${d.page || ''}"></div>` : ''}<button class="btn go">Save</button></form></section>
  ${due ? h`<div class="cd c-plum">${notesCard('')}</div>` : ''}</div>
  <div class="col"><section class="cd c-paper"><div class="lens">${[['all', 'All'], ['idea', 'Ideas'], ['read', 'Reading'], ['thought', 'Thoughts']].map(([v, t]) => h`<button type="button" class="${ui.nt === v ? 'on' : ''}" aria-pressed="${ui.nt === v ? 'true' : 'false'}" data-a="nfilter" data-v="${v}">${t}</button>`)}</div><input type="search" id="nq" placeholder="Search your notes" aria-label="Search your notes" value="${ui.nq}"><div id="nlist">${nList()}</div></section></div></div>`;
};
const na = (n, p, tag, l, o) => tag === 'area' ? h`<label class="f"><span>${l}</span><textarea rows="${o.rows || 3}" data-auto="note" data-id="${n.id}" data-p="${p}" maxlength="20000" placeholder="${o.ph || ''}">${n[p]}</textarea></label>` : h`<label class="f"><span>${l}</span><input type="text" data-auto="note" data-id="${n.id}" data-p="${p}" value="${n[p]}" maxlength="300" autocomplete="off" placeholder="${o.ph || ''}"></label>`;
function startBox(n) {
  const st = noteSteps(n.id), open = st.filter(t => !t.done);
  return h`<section class="cd c-green"><h2>${st.length ? open.length ? 'In motion' : 'What is next?' : n.type === 'read' ? 'Put it to use' : 'Start it'}</h2>${st.length ? h`<ul class="rows">${st.slice(-8).map(t => taskRow(t, { note: t.done ? '' : t.date ? dayName(t.date) : 'No date' }))}</ul>` : h`<p class="soft">Give it one small step and a day. It lands on that day’s list.</p>`}
  <div class="fields">${na(n, 'step', 'in', st.length ? 'Next step' : 'First step', { ph: 'Small enough to finish in one sitting' })}<div class="acts"><button type="button" class="btn sm go" data-a="nstart" data-id="${n.id}" data-v="0">Today</button><button type="button" class="btn sm" data-a="nstart" data-id="${n.id}" data-v="1">Tomorrow</button><button type="button" class="btn sm" data-a="nstart" data-id="${n.id}" data-v="one">Today’s one thing</button></div></div></section>`;
}
function notePage(n) {
  const read1 = n.type === 'read', d = n.date;
  return h`<a class="back" href="#notes">${ic('left')}Notes</a>${head(NT[n.type] || 'Note', [dayName(d), noteTag(n)].filter(Boolean).join('. '), h`<a class="btn sm" href="#think/${encodeURIComponent(n.id)}">Think it through</a>`)}
  <div class="cols nbig nopen"><div class="col"><section class="cd c-paper"><div class="fields">${read1 ? h`${na(n, 'text', 'area', 'In your own words', { rows: 5 })}<div class="srcrow">${na(n, 'src', 'in', 'From', { ph: 'Book, article or podcast' })}${na(n, 'page', 'in', 'Page', {})}</div>${na(n, 'cue', 'in', 'Question to ask yourself later', { ph: 'Why does he start with isometrics?' })}${na(n, 'use', 'area', 'How I could use this', { rows: 2, ph: 'Optional' })}` : h`${na(n, 'title', 'in', n.type === 'idea' ? 'The idea' : 'The question or thought', {})}${na(n, 'text', 'area', 'Everything about it', { rows: 8, ph: 'Keep going. It saves as you type.' })}`}</div><p class="soft note" id="saved">Saves as you type.</p></section></div>
  <div class="col">${startBox(n)}${read1 ? h`<section class="cd c-paper"><h2>Remembering it</h2><p>${n.due ? 'You get asked about this ' + (n.due <= today ? 'today' : inl(n.due)) + '.' : n.lvl >= GAPS.length ? 'You know this one. It stopped coming back.' : 'It does not come back.'}</p><button type="button" class="link" data-a="nback" data-id="${n.id}">${n.due ? 'Stop asking me' : 'Ask me again tomorrow'}</button></section>` : ''}
  <section class="cd c-paper"><h2>More</h2><div class="acts">${read1 ? '' : h`<button type="button" class="btn sm" data-a="naside" data-id="${n.id}">${n.due ? 'Bring it back now' : 'Set aside until tomorrow'}</button>`}${meta.ag ? h`<button type="button" class="btn sm" data-a="nask" data-id="${n.id}">Have my agents dig in</button>` : ''}<button type="button" class="btn sm" data-a="ngoal" data-id="${n.id}">Make it a goal</button>${['done', 'away'].includes(n.status) ? h`<button type="button" class="btn sm" data-a="nstatus" data-id="${n.id}" data-v="">Open it again</button>` : h`<button type="button" class="btn sm" data-a="nstatus" data-id="${n.id}" data-v="done">Done with it</button><button type="button" class="btn sm" data-a="nstatus" data-id="${n.id}" data-v="away">Put it away</button>`}<button type="button" class="btn sm quiet" data-a="ndel" data-id="${n.id}">Delete</button></div></section></div></div>`;
}
/* what comes back today. A reading note asks first and shows the answer after, because trying to recall it is what makes it stick */
function notesCard(name) {
  const L = noteDue(), n = L[0]; if (!n) return ''; const more = L.length > 1 ? h`<span class="soft">1 of ${L.length}</span>` : '', shown = ui.nshow === n.id;
  if (n.type !== 'read') return h`<section aria-labelledby="h-nt"><div class="sh"><h2 id="h-nt">${name || 'You set this aside'}</h2>${more}</div><p class="nq">${noteName(n)}</p><div class="acts"><a class="btn sm go" href="#think/${encodeURIComponent(n.id)}">Think it through</a><button type="button" class="btn sm" data-a="nlater" data-id="${n.id}">Not today</button></div></section>`;
  return h`<section aria-labelledby="h-nt"><div class="sh"><h2 id="h-nt">${name || 'What do you remember?'}</h2>${more}</div><p class="nq">${n.cue || (n.src ? 'What did you take from ' + n.src + (n.page ? ', page ' + n.page : '') + '?' : 'What did you write down ' + inl(n.date) + '?')}</p>
  ${shown ? h`<p class="pre nans">${n.text}</p>${n.use ? h`<p class="soft">Use it: ${n.use}</p>` : ''}<div class="acts"><button type="button" class="btn sm go" data-a="nrev" data-id="${n.id}" data-v="1">I had it</button><button type="button" class="btn sm" data-a="nrev" data-id="${n.id}" data-v="0">Not yet</button><a class="btn sm quiet" href="#notes/${encodeURIComponent(n.id)}">Open</a></div>` : h`<p class="soft">Say it in your head first.</p><div class="acts"><button type="button" class="btn sm go" data-a="nshow" data-id="${n.id}">Show me</button></div>`}</section>`;
}
/* deep thought: one question, a dark page and nothing else */
const PUSH = ['What am I really trying to do here?', 'What would make this simple?', 'What am I assuming that might be wrong?', 'What would I tell an athlete who asked me this?', 'If I could only do one part of it, which part?', 'What happens if I do nothing?', 'Who has already done this well?'];
PAGES.think = r => {
  const n = r[1] && get(r[1]), t = meta.timer; if (!n || n.kind !== 'note') return h`<div class="lockpage"><header class="hometop"><a class="link" href="#notes">Leave</a><span></span></header><section class="lockin"><p class="ital">Deep thought</p><form class="fields thinkask" data-f="think"><label class="vh" for="tq">What do you want to think about?</label><textarea id="tq" name="q" rows="2" maxlength="300" placeholder="What do you want to think about?"></textarea><button class="btn big go">Begin</button></form>
  ${notes().some(x => x.type === 'thought' && !x.status) ? h`<div class="picks">${notes().filter(x => x.type === 'thought' && !x.status).sort((a, b) => b.at - a.at).slice(0, 4).map(x => h`<a class="pick" href="#think/${encodeURIComponent(x.id)}">${noteName(x)}</a>`)}</div>` : ''}</section></div>`;
  return h`<div class="lockpage"><header class="hometop"><a class="link" href="#notes/${encodeURIComponent(n.id)}">Leave</a><span>${t ? h`<b class="num" data-live="time">${T.face(t)}</b>` : h`<button type="button" class="link" data-a="nclock" data-id="${n.id}">Run a 20 min timer</button>`}</span></header>
  <section class="thinkin"><h1>${noteName(n)}</h1><textarea class="deep" data-auto="note" data-id="${n.id}" data-p="text" aria-label="Your thinking" placeholder="Start anywhere. It saves as you type.">${n.text}</textarea><div class="thinkfoot"><p class="ital">${PUSH[ui.push % PUSH.length]}</p><button type="button" class="link" data-a="npush">Another question</button></div>
  <p class="soft note" id="saved">Saves as you type.</p><div class="acts"><a class="btn go" href="#notes/${encodeURIComponent(n.id)}">Give it a next step</a><button type="button" class="btn" data-a="naside" data-id="${n.id}" data-v="go">Set aside until tomorrow</button></div></section></div>`;
};

/* ----- client numbers: written here first, then sent where Claude's agents read them ----- */
const stats = p => all('stat').filter(x => p.id && x.athId ? x.athId === p.id : exKey(x.name) === exKey(p.name)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0));
const statItem = t => t.split(/[\d@]/)[0].replace(/[\s:,=-]+$/, '').trim() || 'Number', statWhere = x => !meta.ag ? '' : meta.logAt && x.updatedAt <= meta.logAt ? 'Claude has it' : 'Saved, going up';
const addStat = (w, text, at) => ({ athId: w.id || '', name: w.name, text, item: statItem(text), date: today, at: at || Date.now() });
/* "Chase trap bar 155 x 5": a client on the roster, then something with a number in it. Times, money and phone numbers are left alone */
function statOf(line) {
  const p = read(line); if (p.time || p.spent || p.tag || !/\d/.test(line) || line.replace(/\D/g, '').length > 24 || /(?:\d[\s().-]?){7,}/.test(line.replace(/\d+(?:\.\d+)?\s*(?:x|lb|kg|mph|cm|s\b|in\b)/gi, ''))) return null;
  const w = line.trim().split(/\s+/); for (const n of [2, 1]) { const rest = w.slice(n).join(' ').replace(/^[:,\-\s]+/, ''), who = w.length > n && SB.find(w.slice(0, n).join(' ').replace(/[:,]$/, '')); if (who && who.id && /\d/.test(rest)) return { who, text: rest }; } return null;
}
function statBox(p) {
  const L = stats(p), by1 = new Map(); L.forEach(x => { const k = exKey(x.item); if (!by1.has(k)) by1.set(k, []); by1.get(k).push(x); });
  return h`<section class="cd c-paper"><div class="sh"><h2>Numbers</h2>${p.id ? h`<a class="link" href="../?open=form&amp;who=${encodeURIComponent(p.id)}">Check form</a>` : ''}</div><form class="inline" data-f="stat" data-id="${p.id}" data-v="${p.name}"><label class="vh" for="stin">What and the number</label><input id="stin" name="text" maxlength="200" autocomplete="off" placeholder="Trap bar 155 x 5"><button class="btn go">Save</button></form>
  ${by1.size ? h`<ul class="log stats">${[...by1.values()].slice(0, 30).map(l => h`<li><button type="button" data-a="sheet" data-v="stat" data-id="${l[0].id}"><span>${l[0].text}<small>${[shortDate(l[0].date), statWhere(l[0])].filter(Boolean).join('. ')}${l[1] ? h`<br>Before: ${l[1].text}, ${shortDate(l[1].date)}` : ''}</small></span>${ic('right')}</button></li>`)}</ul>` : ''}
  <p class="soft note">${meta.ag ? 'Saved on this device the moment you tap Save, then sent to your agents. Not added to Second Brain’s own charts.' : h`Saved on this device. <a class="link in" href="#agents">Connect your agents</a> so Claude sees them too.`}</p></section>`;
}

/* ----- agents: what the scheduled Claude tasks found, and a place to ask them for something ----- */
const TEAM = [['desk', 'Front Desk', 'Every hour, 6 AM to 10 PM', 11], ['brief', 'Morning Brief', 'Every day, 6:17 AM', 27], ['adjust', 'Program Adjuster', 'Every night, 9:12 PM', 27], ['week', 'Week Planner', 'Sundays, 4:47 PM', 171], ['content', 'Content', 'Mondays and Thursdays, 12:49 PM', 99], ['research', 'Research', 'Saturdays, 7:51 AM', 171]];
const agentName = id => { const t = TEAM.find(x => x[0] === id); return t ? t[1] : 'Agent'; };
const agFeed = () => meta.agFeed || { items: [], beats: {} }, agAsk = () => meta.agAsk || { asks: {}, seen: {} };
const agNew = () => meta.ag ? agFeed().items.filter(x => !agAsk().seen[x.id] && Date.now() - x.at < 3 * 864e5) : [];
const agWait = () => { const got = new Set(agFeed().items.map(x => x.ask).filter(Boolean)); return Object.values(agAsk().asks).filter(q => !q.gone && !got.has(q.id)).sort((a, b) => a.at - b.at); };
/* Second Brain's cloud copy going quiet means the agents are working from old notes, so say so */
const agStale = () => { const b = agFeed().brainAt; return b && Date.now() - b > 2 * 864e5 ? b : 0; };
const agPart = p => h`${p.h ? h`<h4>${p.h}</h4>` : ''}${p.text ? h`<p class="pre">${p.text}</p>` : ''}${p.list.length ? h`<ul class="aglist">${p.list.map(x => h`<li>${x}</li>`)}</ul>` : ''}${p.rows.length ? h`<div class="agtable" tabindex="0" role="region" aria-label="${p.h || 'Table'}"><table>${p.cols.length ? h`<thead><tr>${p.cols.map(c => h`<th scope="col">${c}</th>`)}</tr></thead>` : ''}<tbody>${p.rows.map(r => h`<tr>${r.map(c => h`<td>${c}</td>`)}</tr>`)}</tbody></table></div>` : ''}${p.links.map(l => h`<a class="link" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.t}</a>`)}`;
function agentsCard(name) {
  const n = agNew(), s = agStale(); if (!n.length && !(meta.ag && s)) return '';
  return h`<section class="agcard" aria-labelledby="h-ag"><div class="sh"><h2 id="h-ag">${name || 'From your agents'}</h2><a class="link" href="#agents">${n.length > 2 ? 'See all ' + n.length : 'Open'}</a></div>${n.slice(0, 2).map(x => h`<a class="agrow" href="#agents/${x.id}"><span>${x.title}<small>${agentName(x.agent)}, ${ago(x.at)}</small></span>${ic('right')}</a>`)}${s ? h`<p class="soft note">Second Brain last saved to the cloud ${ago(s)}. Open it on your iPad so the agents see your latest notes.</p>` : ''}</section>`;
}
PAGES.agents = r => {
  if (!meta.ag) return h`${head('Agents', 'Claude tasks that run on a schedule and report here.')}${AG.msg ? h`<p class="msg" role="status">${AG.msg}</p>` : ''}<form class="fields" data-f="aglink"><label>Agents link<input id="agin" name="link" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste it here"></label><button class="btn go">Connect</button></form>`;
  const f = agFeed(), L = f.items, wait = agWait(), pick = r[1] && L.some(x => x.id === r[1]) ? r[1] : '', s = agStale();
  /* what is open stays open when the page redraws; a link from Today opens its own report */
  if (!ui.agOpen && L.length) { ui.agOpen = new Set(!pick && L[0] && !agAsk().seen[L[0].id] ? [L[0].id] : []); } if (pick && ui.agPick !== pick) ui.agOpen = new Set([pick]); ui.agPick = pick; const open = x => !!ui.agOpen && ui.agOpen.has(x.id);
  const day = x => C.ymd(new Date(x.at)), show = pick || ui.agAll ? L : L.slice(0, 12);
  const card = x => h`<details class="agitem ${agAsk().seen[x.id] ? '' : 'is-new'}" data-ag="${x.id}" ${open(x) ? h`open` : ''}><summary><span>${x.title}<small>${agentName(x.agent)}, ${ago(x.at)}</small></span>${ic('down')}</summary><div class="agbody">${x.ask && agAsk().asks[x.ask] ? h`<p class="soft">You asked: ${agAsk().asks[x.ask].text}</p>` : ''}${x.lead ? h`<p class="aglead pre">${x.lead}</p>` : ''}${x.parts.map(agPart)}</div></details>`;
  return h`${head('Agents', meta.agAt ? 'Checked ' + ago(meta.agAt) + '.' : 'Not checked yet.', h`<button type="button" class="btn sm" data-a="agnow">${AG.busy ? 'Checking' : 'Check now'}</button>`)}
  ${AG.msg ? h`<p class="msg" role="status">${AG.msg}</p>` : ''}${s ? h`<p class="msg">Second Brain last saved to the cloud ${ago(s)}. Open it on your iPad so the agents see your latest notes.</p>` : ''}
  <div class="cols wideleft"><div class="col">
  <section><form class="fields agask" data-f="agask"><label>Ask your agents<textarea id="agq" name="q" rows="2" maxlength="2000" placeholder="Build Chase’s next session, find a paper, draft a parent text"></textarea></label><button class="btn go">Send</button></form>
  ${wait.length ? h`<h3>Waiting</h3><ul class="log agwait">${wait.map(q => h`<li><span>${q.text}<small>Sent ${ago(q.at)}${meta.agDirty ? ', not uploaded yet' : ''}</small></span><button type="button" class="btn sm quiet" data-a="agback" data-id="${q.id}">Take back</button></li>`)}</ul>` : h`<p class="soft note">The Front Desk picks these up every hour from 6 AM to 10 PM.</p>`}</section>
  <section><h2>Reports</h2>${show.length ? show.map((x, i) => h`${!i || day(show[i - 1]) !== day(x) ? h`<h3 class="agday">${dayName(day(x))}</h3>` : ''}${card(x)}`) : blank('No reports yet. The first one lands after the next run.')}${show.length < L.length ? h`<button type="button" class="btn sm" data-a="agall">Show older</button>` : ''}</section></div>
  <div class="col"><section><h2>The team</h2><ul class="log agteam">${TEAM.map(([id, n, w, hrs]) => { const b = f.beats[id], late = b && Date.now() - b.at > hrs * 36e5; return h`<li><span>${n}<small>${w}</small><small class="${late ? 'late' : ''}">${b ? (late ? 'Late. Last ran ' : 'Last ran ') + ago(b.at).replace('Yesterday', 'yesterday') + (b.note ? '. ' + b.note : '') : 'Has not run yet'}</small></span></li>`; })}</ul><p class="soft note">They read and suggest. They never change a program, message anyone or post.</p><button type="button" class="link" data-a="agoff">Disconnect on this device</button></section></div></div>`;
};

/* ----- studio: from an idea to a finished reel. Clips never pass through this app ----- */
const EDITOR = 'https://claude.ai/artifact/8Wqdc4TfXVfEJ9fsBSHt1G';
const stIdea = () => agFeed().items.find(x => x.agent === 'content' && x.parts.length) || null;
const stPart = (x, n) => { const p = x && x.parts.find(y => y.h.toLowerCase() === n); return p ? p.text || p.list.join('\n') : ''; };
const stBrief = () => { const x = stIdea(), mine = (LS.get('reel') || '').trim(), shots = stPart(x, 'film'), cap = stPart(x, 'caption'), on = stPart(x, 'on screen'); const use = !mine && x;
  return ['Edit a reel from the clips I am attaching and send me back the finished MP4.', 'What it is: ' + (mine || (x ? x.title.replace(/^Post idea:\s*/i, '') : 'pick the strongest moments')) + '.', use && shots ? 'Shots I planned:\n' + shots : '', use && on ? 'Text on screen: ' + on : '',
    'Format: 9:16, 1080 x 1920, 10 to 20 seconds. Keep the athlete in frame the whole time. Cut on the beat at about 120 BPM and leave the sound off so I can add a song in Instagram.', 'Look: my usual grade. Real blacks, true skin and turf color, not faded. Play at real speed unless a rep clearly needs slow motion.', 'Text: plain and short. No emoji, no hype. No athlete names, schools or commitments.', use && cap ? 'Caption to go with it:\n' + cap : 'Write a plain caption, how I would say it in person.', 'Check the frames yourself before you send it.'].filter(Boolean).join('\n\n'); };
PAGES.studio = () => { const x = stIdea(), cap = stPart(x, 'caption'), shots = x && x.parts.find(p => p.h.toLowerCase() === 'film');
  return h`${head('Studio', 'From an idea to a finished reel.')}<div class="cols"><div class="col">
  <section class="card"><h2>${x ? x.title.replace(/^Post idea:\s*/i, '') : 'Next post idea'}</h2>${x ? h`<p class="soft">${agentName('content')}, ${ago(x.at)}</p>${x.lead ? h`<p>${x.lead}</p>` : ''}${shots && shots.list.length ? h`<h3>Film</h3><ul class="aglist">${shots.list.map(s => h`<li>${s}</li>`)}</ul>` : ''}${cap ? h`<h3>Caption</h3><p class="pre">${cap}</p><button type="button" class="btn sm" data-a="stcopy" data-v="caption">Copy caption</button>` : ''}`
    : h`<p class="soft">${meta.ag ? 'The Content agent leaves one here on Mondays and Thursdays at 12:49 PM.' : 'Connect your agents and the Content agent leaves one here every Monday and Thursday.'}</p>${meta.ag ? '' : h`<a class="btn sm" href="#agents">Connect agents</a>`}`}</section></div>
  <div class="col"><section class="card"><h2>Have Claude edit it</h2><label class="f"><span>What is this reel?</span><textarea id="reel" rows="2" maxlength="600" placeholder="${x ? 'Leave empty to use the idea' : 'Off-season speed day, sled starts'}">${LS.get('reel') || ''}</textarea></label>
  <ol class="steps"><li>Copy the brief.</li><li>Start a new chat in Claude and paste it.</li><li>Attach 3 to 5 clips and send.</li></ol><div class="acts"><button type="button" class="btn go" data-a="stcopy" data-v="brief">Copy the brief</button><a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Open Claude</a></div></section>
  <section class="card"><h2>Edit it yourself</h2><p class="soft">FRAMECUT, your own editor. It cuts on the beat, follows the athlete and has your saved look.</p><a class="btn" href="${EDITOR}" target="_blank" rel="noopener noreferrer">Open FRAMECUT</a></section>
  <p class="soft note">Get a parent’s okay before you post anyone under 18.</p></div></div>`; };

/* ----- review ----- */
function weekStats(mon) {
  const end = C.add(mon, 6), inW = d => d >= mon && d <= end, T0 = all('task');
  const moved = T0.reduce((n, t) => n + (t.moves || []).filter(m => inW(m.from)).length, 0);
  const planned = T0.filter(t => (t.slot && t.date && inW(t.date)) || (t.moves || []).some(m => inW(m.from))), done = T0.filter(t => t.done && t.doneAt && inW(C.ymd(new Date(t.doneAt))));
  const doneP = planned.filter(t => t.done && t.date && inW(t.date)).length, foc = all('focus').filter(f => inW(f.date)).reduce((n, f) => n + f.minutes, 0), tr = new Set(all('lift').filter(l => inW(l.date)).map(l => l.date)).size;
  let rq = 0, rd = 0; for (let i = 0; i < 7; i++) { const d = C.add(mon, i); if (d > today) break; const rs = ritualsOn(d); rq += rs.length; rd += rs.filter(r => get('tick:' + d + ':' + r.id)).length; }
  return { planned: planned.length, doneP, done, moved, foc, tr, rq, rd, iv: all('vote').filter(v => inW(v.date) && get(v.identityId)).length, sp: soapDays().filter(x => inW(x.date)).length, jr: new Set([...all('journal').filter(j => j.text), ...all('jline')].filter(j => inW(j.date)).map(j => j.date)).size };
}
PAGES.review = r => {
  if (r[1] === 'trends') {
    let mons = Array.from({ length: 8 }, (_, i) => C.add(C.monday(today), -7 * (7 - i))), S = mons.map(weekStats); const from = Math.max(0, Math.min(6, S.findIndex(s => s.done.length || s.foc || s.tr || s.jr))); mons = mons.slice(from); S = S.slice(from);
    const block = (t, f, show) => { const v = S.map(f), mx = Math.max(...v, 1); return h`<section class="trend"><h2>${t}</h2><table>${mons.map((m, i) => h`<tr><th scope="row">${m === C.monday(today) ? 'This week' : fmt(m, { month: 'short', day: 'numeric' })}</th><td>${bar(v[i] / mx * 100)}</td><td>${show(v[i])}</td></tr>`)}</table></section>`; };
    return h`${head('Review')}${seg([['review', 'Week'], ['review/trends', 'Last 8 weeks']], 'review/trends', 'Review')}${S.some(s => s.done.length || s.foc || s.tr || s.jr) ? h`<div class="trends">${block('Focus', s => s.foc, hm)}${block('Things done', s => s.done.length, v => v)}${block('Training days', s => s.tr, v => v)}${block('Journal days', s => s.jr, v => v)}</div>` : blank('Trends appear once you have used a few days. Nothing here is estimated.')}`;
  }
  const mon = C.isDate(r[1]) ? C.monday(r[1]) : C.dow(today) === 1 && !(get('review:' + C.add(today, -7)) || {}).closed && weekStats(C.add(today, -7)).done.length ? C.add(today, -7) : C.monday(today);
  const s = weekStats(mon), next = C.add(mon, 7), rv = get('review:' + mon) || {}, line = (n, l, x) => h`<li><b>${n}</b><span>${l}</span>${x ? h`<small>${x}</small>` : ''}</li>`;
  return h`${head('Review')}${seg([['review', 'Week'], ['review/trends', 'Last 8 weeks']], 'review', 'Review')}${pager(fmt(mon, { month: 'short', day: 'numeric' }) + ' to ' + fmt(C.add(mon, 6), { month: 'short', day: 'numeric' }), 'review/' + C.add(mon, -7), 'review/' + next, mon !== C.monday(today) && 'review/' + C.monday(today))}
  <div class="cols"><div class="col"><ul class="facts">${line(s.planned ? s.doneP + ' of ' + s.planned : s.done.length, s.planned ? 'priorities done' : 'things done', s.moved ? s.moved + ' moved to another day' : '')}${line(hm(s.foc), 'focused')}${s.iv ? line(s.iv, s.iv === 1 ? 'identity check' : 'identity checks') : ''}${line(s.tr, s.tr === 1 ? 'training day' : 'training days')}${s.rq ? line(s.rd + ' of ' + s.rq, 'rituals checked') : ''}${s.sp ? line(s.sp, s.sp === 1 ? 'SOAP day' : 'SOAP days') : ''}${line(s.jr, s.jr === 1 ? 'journal day' : 'journal days')}</ul>
  ${s.done.length ? h`<section><h2>What got done</h2><ul class="donelist">${s.done.sort((a, b) => a.doneAt - b.doneAt).map(t => h`<li>${ic('check')}<span>${t.title}</span></li>`)}</ul></section>` : ''}</div>
  <div class="col"><section class="entry"><label><span>Wins worth remembering</span><textarea rows="3" data-auto="wins" data-date="${mon}">${rv.wins}</textarea></label></section>
  <section class="entry"><h2>Three for the week of ${fmt(next, { month: 'short', day: 'numeric' })}</h2>${[0, 1, 2].map(i => { const t = get('task:week:' + next + ':' + i); return h`<input type="text" data-auto="next" data-date="${next}" data-p="${i}" value="${t ? t.title : ''}" aria-label="Week priority ${i + 1}" placeholder="${['The one that matters most', 'Second', 'Third'][i]}">`; })}<p class="soft note">These wait in Plan and show up when you pick each day’s priorities.</p></section>
  ${rv.closed ? h`<p class="soft">This week is closed. <button type="button" class="link in" data-a="reopen" data-date="${mon}">Reopen</button></p>` : h`<button type="button" class="btn big go" data-a="closeweek" data-date="${mon}">Close the week</button>`}</div></div>`;
};

/* ----- money ----- */
const moneyHead = cur => h`${head('Money', '', h`<button type="button" class="btn sm" data-a="mhide" aria-pressed="${meta.moneyHide ? 'true' : 'false'}">${meta.moneyHide ? 'Show amounts' : 'Hide amounts'}</button>`)}${seg([['money', 'This paycheck'], ['money/month', 'Month'], ['money/savings', 'Savings']], cur, 'Money')}`;
const billRow = (o) => h`<li class="row ${o.on ? 'is-done' : ''}"><button type="button" class="chk ${o.on ? 'on' : ''}" role="checkbox" aria-checked="${o.on ? 'true' : 'false'}" aria-label="${o.title}, paid" data-a="billpaid" data-id="${o.id}" data-date="${o.date}">${ic('check')}</button><button type="button" class="rowt" data-a="sheet" data-v="bill" data-id="${o.id}"><span>${o.title}</span><small>${o.on ? 'Paid ' + inl(o.on) : o.date < today ? 'Was due ' + inl(o.date) : 'Due ' + inl(o.date)}</small></button><b class="amt">${usd(o.amount)}</b></li>`;
const spendRow = x => h`<li><button type="button" data-a="sheet" data-v="spend" data-id="${x.id}"><span>${x.note || x.cat || 'Spending'}<small>${dayName(x.date)}${x.note && x.cat ? ', ' + x.cat : ''}</small></span><b>${usd(x.amount)}</b></button></li>`;
const newest = (p, q) => p.date < q.date ? 1 : p.date > q.date ? -1 : (q.at || 0) - (p.at || 0);
PAGES.money = r => {
  const tab = r[1] === 'month' ? 'money/month' : r[1] === 'savings' ? 'money/savings' : 'money', w = moneyNow();
  if (tab === 'money/savings') {
    const P = all('pot').sort(ord), m = pay();
    return h`${moneyHead(tab)}${P.length ? h`<ul class="pots">${P.map(x => { const s = potSum(x.id), rest = (x.target || 0) - s, n = m && x.by && rest > 0 ? C.paydays(m, today, x.by).length : 0; return h`<li class="card"><div class="sh"><h2>${x.title}</h2><button type="button" class="link" data-a="sheet" data-v="pot" data-id="${x.id}" aria-label="Edit ${x.title}">Edit</button></div><p class="big">${usd(s)}${x.target ? h` <small>of ${usd(x.target)}</small>` : ''}</p>${x.target ? bar(s / x.target * 100) : ''}<p class="soft">${x.target && rest <= 0 ? 'You got there.' : n ? h`${usd(Math.ceil(rest / n))} from each of the next ${plural(n, 'paycheck')} gets you there by ${shortDate(x.by)}.` : x.by && x.target ? 'By ' + shortDate(x.by) + '.' : ''}</p><button type="button" class="btn sm" data-a="sheet" data-v="potadd" data-id="${x.id}">Add or take out</button></li>`; })}</ul>` : blank('Name something you are saving for, like a cushion or a big purchase. Add a date and it works out what each paycheck needs to put in.')}<button type="button" class="btn ${P.length ? '' : 'go'}" data-a="sheet" data-v="pot">${ic('plus')}Add a savings goal</button>`;
  }
  if (tab === 'money/month') {
    const f = C.isDate(r[2]) ? r[2].slice(0, 8) + '01' : today.slice(0, 8) + '01', inM = d => d.slice(0, 7) === f.slice(0, 7), sp = all('spend').filter(x => inM(x.date)).sort(newest), pd = all('paid').filter(x => inM(x.paidOn)), inc = all('income').filter(x => inM(x.date)).sort(newest), sv = sum(all('potlog').filter(x => inM(x.date)));
    const cats = {}; sp.forEach(x => { cats[x.cat || 'Other'] = (cats[x.cat || 'Other'] || 0) + x.amount; }); if (pd.length) cats.Bills = (cats.Bills || 0) + sum(pd); const L = Object.entries(cats).sort((p, q) => q[1] - p[1]), mx = L.length ? L[0][1] : 1, out = sum(sp) + sum(pd);
    return h`${moneyHead(tab)}${pager(fmt(f, { month: 'long', year: 'numeric' }), 'money/month/' + C.addMonths(f, -1), 'money/month/' + C.addMonths(f, 1), f.slice(0, 7) !== today.slice(0, 7) && 'money/month')}
    <div class="cols"><div class="col"><ul class="facts"><li><b>${usd(sum(inc))}</b><span>came in</span></li><li><b>${usd(out)}</b><span>went out</span></li><li><b>${usd(sv)}</b><span>set aside</span></li></ul>
    ${L.length ? h`<section><h2>Where it went</h2><ul class="cats">${L.map(([k, v]) => h`<li><p><span>${k}</span><b>${usd(v)}</b></p>${bar(v / mx * 100)}</li>`)}</ul></section>` : h`<p class="soft">Nothing logged for this month.</p>`}</div>
    <div class="col">${sp.length ? h`<section><h2>Spending</h2><ul class="log">${sp.map(spendRow)}</ul></section>` : ''}${inc.length ? h`<section><h2>Money in</h2><ul class="log">${inc.map(x => h`<li><button type="button" data-a="sheet" data-v="income" data-id="${x.id}"><span>${x.note || 'Money in'}<small>${dayName(x.date)}</small></span><b>${usd(x.amount)}</b></button></li>`)}</ul></section>` : ''}</div></div>`;
  }
  if (!w) return h`${moneyHead(tab)}<section class="card lead"><h2>How much is left until payday?</h2><p class="soft">Put in your paycheck once. Add your bills, log what you spend, and this page keeps the answer current. No bank login, and leave account numbers out.</p>${payForm(null)}</section>`;
  const open = w.due.sort((p, q) => p.date < q.date ? -1 : 1), row = (l, n, s) => h`<li><span>${l}</span><b>${s === '-' && n && !meta.moneyHide ? '−' : ''}${usd(n)}</b></li>`, recent = [...w.spend].sort(newest);
  return h`${moneyHead(tab)}<div class="cols"><div class="col"><section class="tape left" aria-label="Left until payday"><p>Left until payday, ${fmt(w.p.end, { weekday: 'long', month: 'short', day: 'numeric' })}</p><strong>${usd(w.left)}</strong><small>${w.left > 0 ? h`About ${usd(Math.floor(w.left / w.days / 100) * 100)} a day for ${plural(w.days, 'day')}` : w.left < 0 ? 'More is going out than came in this period.' : 'All of it is spoken for.'}</small></section>
  <div class="acts"><button type="button" class="btn go" data-a="sheet" data-v="spend">${ic('plus')}Add spending</button><button type="button" class="btn" data-a="sheet" data-v="income">Money in</button></div>
  <section class="card"><h2>How that adds up</h2><ul class="math">${row('Money in', sum(w.income))}${row('Bills, paid and still due', w.bills, '-')}${row('Spent', sum(w.spend), '-')}${row('Set aside', sum(w.saved), '-')}</ul><button type="button" class="link" data-a="sheet" data-v="pay">Change my paycheck</button></section></div>
  <div class="col"><section class="card"><div class="sh"><h2>Bills this period</h2><button type="button" class="link" data-a="sheet" data-v="bill">Add a bill</button></div>${open.length + w.paid.length ? h`<ul class="rows">${open.map(x => billRow({ id: x.bill.id, title: x.bill.title, amount: x.bill.amount, date: x.date }))}${w.paid.map(x => billRow({ id: x.billId, title: x.title, amount: x.amount, date: x.date, on: x.paidOn }))}</ul>` : h`<p class="soft">Nothing due before payday.</p>`}${all('bill').length ? h`<button type="button" class="link" data-a="sheet" data-v="bills">All bills, ${all('bill').length}</button>` : ''}</section>
  <section class="card"><h2>Spent this period</h2>${recent.length ? h`<ul class="log">${recent.slice(0, 8).map(spendRow)}</ul>${recent.length > 8 ? h`<a class="link" href="#money/month">See all</a>` : ''}` : h`<p class="soft">Nothing yet. You can also type “$14 lunch” in the box on Today.</p>`}</section></div></div>`;
};

/* ----- settings ----- */
PAGES.settings = r => {
  const c = cfg(), rit = all('ritual').sort(ord), y = meta.sync, sb = meta.sb, n = recs.size - [...recs.values()].filter(x => x.deleted).length;
  return h`${head('Settings')}<div class="cols"><div class="col">
  <section class="card"><h2>How it looks</h2><p class="soft">Move, hide, rename and recolor what is on Home and Today.</p><div class="acts"><button type="button" class="btn sm go" data-a="edit">Edit the layout</button><button type="button" class="btn sm" data-a="sheet" data-v="look">Colors, text and tabs</button></div></section>
  <section><h2>Day types</h2><ul class="log">${TYPES.map(t => { const d = typeInfo(t); return h`<li><button type="button" data-a="sheet" data-v="dt" data-id="${t}"><span>${d.name}<small>${d.n + (d.n === 1 ? ' priority' : ' priorities')}, ${d.focus ? d.focus + ' min focus' : 'no focus target'}, clients ${d.who ? 'shown' : 'hidden'}</small></span>${ic('right')}</button></li>`; })}</ul></section>
  <section><h2>Usual week</h2><div class="weekset">${[1, 2, 3, 4, 5, 6, 0].map(i => h`<label><span>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}</span><select data-ch="week" data-id="${i}">${TYPES.map(t => h`<option value="${t}" ${c.week[i] === t ? h`selected` : ''}>${TYPE[t].name}</option>`)}</select></label>`)}</div></section>
  <section><h2>Rituals</h2>${rit.length ? h`<ul class="log">${rit.map(x => h`<li><button type="button" data-a="sheet" data-v="ritual" data-id="${x.id}"><span>${x.name}<small>${!x.types || !x.types.length || x.types.length === 4 ? 'Every day type' : x.types.filter(t => TYPE[t]).map(t => TYPE[t].name).join(', ')}</small></span>${ic('right')}</button></li>`)}</ul>` : h`<p class="soft">Small things you want to do most days. They show as checks on Today.</p>`}<button type="button" class="btn sm" data-a="sheet" data-v="ritual">${ic('plus')}Add a ritual</button></section>
  <section><h2>Morning line</h2><p class="soft">Optional. Words you want to read when you start the day.</p><div class="entry"><textarea rows="2" data-ch="line" maxlength="500" aria-label="Morning line">${c.line}</textarea></div></section>
  <section><h2>Journal questions</h2><div class="entry">${c.prompts.map((p, i) => h`<input type="text" data-ch="prompt" data-id="${i}" value="${p}" aria-label="Question ${i + 1}" maxlength="80">`)}</div></section>
  <section><h2>Weights</h2><div class="lens two">${['lb', 'kg'].map(u => h`<button type="button" class="${c.units === u ? 'on' : ''}" aria-pressed="${c.units === u ? 'true' : 'false'}" data-a="units" data-v="${u}">${u}</button>`)}</div></section></div>
  <div class="col">
  <section id="sync" class="card"><h2>Cloud copy and sync</h2><p class="soft">Everything saves on this device the moment you type it, online or not. With this on, a copy also goes to your own sync address. It checks every minute while the app is open, and as soon as you open it or get signal back.</p>${Sync.msg ? h`<p class="msg" role="status">${Sync.msg}</p>` : ''}
  ${y && y.on ? h`<p data-sync>${Sync.status()}</p><div class="acts"><button type="button" class="btn sm go" data-a="syncnow">Sync now</button><button type="button" class="btn sm" data-a="pair">Set up my other device</button><button type="button" class="btn sm" data-a="showcode">${ui.code ? 'Hide code' : 'Show my code'}</button><button type="button" class="btn sm quiet" data-a="syncoff">Turn off</button></div>${ui.code ? h`<p class="code" tabindex="0">${y.code}</p><div class="acts"><button type="button" class="btn sm" data-a="copycode">Copy code</button></div>` : ''}<p class="soft note">Save the setup link in your password manager. It is how you get everything back on a new phone, and anyone who has it can read what is here, Money included.</p>`
    : h`<form class="fields" data-f="sync"><label>Setup link or sync address<input name="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste it here" value="${ui.con ? ui.con.url : y ? y.url : brainUrl()}"></label>${ui.con && ui.con.code ? h`<input type="hidden" name="code" value="${ui.con.code}"><p class="soft note">This joins First Light on your other device. What is on both is kept.</p>` : h`<label>Code from your other device<input name="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Leave empty on your first device"></label>`}<button class="btn go">Turn on sync</button></form>`}</section>
  <section id="brain"><h2>Second Brain</h2><p class="soft">Reads the schedule, who is in, their program day and last notes. It only ever reads. Kept on this device: the next 7 days, and the names on your roster. Never copied to First Light sync or backups.</p>
  ${SB.msg ? h`<p class="msg" role="status">${SB.msg}</p>` : ''}${sb ? h`<p>${sb.mode === 'local' ? 'Reading from Second Brain in this browser.' : 'Linked with its code.'} ${meta.sbCache ? 'Last read ' + ago(meta.sbCache.at) + '.' : 'Not read yet.'}</p><div class="acts"><button type="button" class="btn sm" data-a="sbrefresh">${SB.busy ? 'Reading' : 'Refresh now'}</button><button type="button" class="btn sm" data-a="sbforget">Forget Second Brain</button></div>` : ''}
  ${!sb || sb.needCode ? h`<form class="fields" data-f="brain"><label>Its web address<input name="url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://" value="${sb ? sb.url : ''}"></label><label>Second Brain code<input name="code" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="btn">${sb ? 'Use this code' : 'Link'}</button></form>${!sb && SB.local() ? h`<button type="button" class="btn sm" data-a="sblocal">Read it from this browser instead</button>` : ''}` : ''}</section>
  <section><h2>Backup</h2><p class="soft">${meta.lastBackup ? 'Last exported ' + inl(C.ymd(new Date(meta.lastBackup))) + '.' : 'Not exported yet.'} The file is not locked, so keep it somewhere private.</p><div class="acts"><button type="button" class="btn sm" data-a="export">Export backup</button><button type="button" class="btn sm" data-a="import">Import backup</button></div>${legacy() ? h`<p class="soft">${meta.idImport === 'done' ? 'Your Identity page was brought in. Its own copy is untouched.' : 'The older Identity page has entries on this device.'}</p><button type="button" class="btn sm" data-a="legacy">${meta.idImport === 'done' ? 'Check it again' : 'Bring them in'}</button>` : ''}</section>
  <section id="move"><h2>Move to a new address</h2><p class="soft">One locked file with everything here, Money included, plus your sync code and the Second Brain link. Open it in First Light at the new address or on a new device. Session notes and names read from Second Brain are not in it.</p><div class="acts"><button type="button" class="btn sm" data-a="sheet" data-v="moveout">Make a move file</button><button type="button" class="btn sm" data-a="import">Open a move file</button></div></section>
  <section><h2>Storage</h2><ul class="plain soft"><li>${plural(n, 'item')} on this device</li><li>${DB.bad ? 'Using backup storage. Export a backup, then restart the app.' : 'Saved in this device’s database'}</li><li>${meta.persisted ? 'Protected from automatic clean-up' : 'The browser may clear it if space runs out. Export a backup now and then.'}</li><li>${navigator.serviceWorker && navigator.serviceWorker.controller ? 'Ready to open offline' : 'Not ready offline yet'}</li><li>Version ${VERSION}</li></ul></section></div></div>`;
};

/* ================= sheets ================= */
let sheet = null;
const SH = {};
const field = (l, i) => h`<label class="f"><span>${l}</span>${i}</label>`;
/* ================= look: his own layout, names and colors. One record, so it syncs, backs up and can be undone ================= */
const CARDS = { one: ['The one thing', 'navy', 'l'], top: ['Top priorities', 'paper', 'l'], rituals: ['Rituals', 'paper', 'l'], schedule: ['Your day', 'paper', 'r'], soap: ['SOAP', 'green', 'r'], agents: ['From your agents', 'paper', 'r'], notes: ['From your notes', 'plum', 'r'], money: ['Money', 'amber', 'r'] };
const COLORS = [['paper', 'Paper'], ['navy', 'Sunrise'], ['green', 'Green'], ['amber', 'Amber'], ['red', 'Red'], ['black', 'Black'], ['blue', 'Blue'], ['plum', 'Plum']];
const TABS = { plan: 'Plan', notes: 'Notes', training: 'Training', clients: 'Clients', agents: 'Agents', studio: 'Studio', inbox: 'Inbox', focus: 'Focus', money: 'Money', goals: 'Goals', identity: 'Identity', soap: 'SOAP', journal: 'Journal', review: 'Review', settings: 'Settings' };
const ACCENTS = [['#14233f', 'Navy'], ['#12603c', 'Green'], ['#a3182b', 'FitClub red'], ['#b4531a', 'Sunrise'], ['#6b2f7a', 'Plum'], ['#1f5fae', 'Blue'], ['#17201b', 'Black']];
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, line1 = (v, n) => typeof v === 'string' ? v.trim().slice(0, n || 40) : '';
/* whatever is stored, what comes out is complete and safe to draw */
function look() {
  const s = obj((get('look:main') || {}).v), ids = Object.keys(CARDS), order = (Array.isArray(s.order) ? s.order : []).filter((x, i, l) => CARDS[x] && l.indexOf(x) === i), c = obj(s.cards), hm = obj(s.home), cards = {};
  ids.forEach(k => { const o = obj(c[k]); cards[k] = { name: line1(o.name), color: COLORS.some(x => x[0] === o.color) ? o.color : CARDS[k][1], side: o.side === 'l' || o.side === 'r' ? o.side : CARDS[k][2], off: o.off === true && k !== 'one' }; });
  const tabs = (Array.isArray(s.tabs) ? s.tabs : ['plan', 'notes', 'money']).filter((x, i, l) => TABS[x] && l.indexOf(x) === i).slice(0, 3);
  const door = (k, col) => { const o = obj(hm[k]); return { name: line1(o.name, 24), note: line1(o.note, 60), color: COLORS.some(x => x[0] === o.color) ? o.color : col }; };
  return { theme: ['light', 'dark', 'sun'].includes(s.theme) ? s.theme : 'light', accent: /^#[0-9a-f]{6}$/i.test(s.accent || '') ? s.accent : '', size: ['s', 'm', 'l'].includes(s.size) ? s.size : 'm', nums: s.nums === 'plain' ? 'plain' : 'dots', order: [...order, ...ids.filter(k => !order.includes(k))], cards, tabs, home: { line: line1(hm.line, 80), flip: hm.flip === true, fl: door('fl', 'navy'), sb: door('sb', 'green') } };
}
const setLook = o => { const s = look(); return put({ id: 'look:main', kind: 'look', v: { ...s, ...o } }); };
const setCard = (k, o) => { const s = look(); setLook({ cards: { ...s.cards, [k]: { ...s.cards[k], ...o } } }); };
const lum = x => { const f = i => { const v = parseInt(x.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(1) + .7152 * f(3) + .0722 * f(5); };
const ratio = (p, q) => { const a = lum(p), b = lum(q); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
/* a color he picks is nudged until buttons and lines made of it can be seen on the page */
function readable(x, bg) { const up = lum(bg) < .2, mix = v => Math.round(up ? v + (255 - v) * .1 : v * .9); for (let i = 0; i < 30 && ratio(x, bg) < 3.2; i++) x = '#' + [1, 3, 5].map(i2 => mix(parseInt(x.slice(i2, i2 + 2), 16)).toString(16).padStart(2, '0')).join(''); return x; }
function applyLook(p) {
  const s = look(), dark = s.theme === 'dark' || (s.theme === 'sun' && !C.sun(new Date()).up), r = document.documentElement, night = ['home', 'lock', 'think'].includes(p);
  r.dataset.theme = dark ? 'dark' : 'light'; r.dataset.size = s.size; r.dataset.nums = s.nums;
  if (s.accent && !night) { const a = readable(s.accent, dark ? '#131c30' : '#f1f3ef'); r.style.setProperty('--accent', a); r.style.setProperty('--accent-ink', ratio(a, '#ffffff') >= ratio(a, '#101828') ? '#ffffff' : '#101828'); } else { r.style.removeProperty('--accent'); r.style.removeProperty('--accent-ink'); }
  const m = $('meta[name=theme-color]'), c = night ? '#070b14' : dark ? '#0a101e' : '#e3e6e1'; if (m && m.content !== c) m.content = c;
  const nav = $('#nav'), on = ['home', 'today', ...s.tabs]; [...nav.querySelectorAll('[data-nav]')].forEach(a => { a.hidden = !on.includes(a.dataset.nav); }); const more = nav.querySelector('.morebtn');
  if ([...nav.querySelectorAll('[data-nav]:not([hidden])')].map(a => a.dataset.nav).join() !== on.join()) on.forEach(k => nav.insertBefore(nav.querySelector('[data-nav="' + k + '"]'), more));
  nav.dataset.n = on.length + 1;
}
const swatches = (cur, a, id) => h`<div class="swatches" role="group" aria-label="Color">${COLORS.map(([c, n]) => h`<button type="button" class="sw1 cd c-${c} ${c === cur ? 'on' : ''}" aria-pressed="${c === cur ? 'true' : 'false'}" data-a="${a}" data-id="${id}" data-v="${c}"><span>${n}</span></button>`)}</div>`;
SH.card = a => { const s = look(), c = s.cards[a.id]; if (!c) return null; return ['Change this card', h`${field('Name', h`<input type="text" data-lk="card" data-id="${a.id}" value="${c.name}" maxlength="40" placeholder="${CARDS[a.id][0]}" autocomplete="off">`)}<div class="f"><span>Color</span>${swatches(c.color, 'lkcard', a.id)}</div><div class="acts">${a.id === 'one' ? '' : h`<button type="button" class="btn sm" data-a="lkhide" data-id="${a.id}">${c.off ? 'Show this card' : 'Hide this card'}</button>`}<button type="button" class="btn sm go" data-a="closesheet">Done</button></div>`]; };
SH.door = a => { const s = look(), d = s.home[a.id]; if (!d || !d.color) return null; const first = a.id === 'fl'; return ['Change ' + (first ? 'First Light' : 'Second Brain'), h`${field('Name', h`<input type="text" data-lk="door" data-id="${a.id}" data-p="name" value="${d.name}" maxlength="24" placeholder="${first ? 'First Light' : 'Second Brain'}" autocomplete="off">`)}${field('Line under it', h`<input type="text" data-lk="door" data-id="${a.id}" data-p="note" value="${d.note}" maxlength="60" placeholder="${first ? 'Your day, SOAP and money' : 'Your athletes and programs'}" autocomplete="off">`)}<div class="f"><span>Color</span>${swatches(d.color, 'lkdoor', a.id)}</div><button type="button" class="btn sm go" data-a="closesheet">Done</button>`]; };
SH.look = () => { const s = look(), pick = (k, L) => h`<div class="lens">${L.map(([v, n]) => h`<button type="button" class="${s[k] === v ? 'on' : ''}" aria-pressed="${s[k] === v ? 'true' : 'false'}" data-a="lkset" data-id="${k}" data-v="${v}">${n}</button>`)}</div>`;
  return ['Colors, text and tabs', h`<div class="f"><span>Background</span>${pick('theme', [['light', 'Light'], ['dark', 'Dark'], ['sun', 'With the sun']])}</div>
  <div class="f"><span>Button color</span><div class="dots">${ACCENTS.map(([c, n], i) => h`<button type="button" class="ac ac${i} ${s.accent === c ? 'on' : ''}" aria-label="${n}" aria-pressed="${s.accent === c ? 'true' : 'false'}" data-a="lkset" data-id="accent" data-v="${c}"></button>`)}<label class="acpick">Any color<input type="color" data-lk="accent" value="${s.accent || '#14233f'}"></label></div></div>
  <div class="f"><span>Text size</span>${pick('size', [['s', 'Small'], ['m', 'Normal'], ['l', 'Large']])}</div><div class="f"><span>Big numbers</span>${pick('nums', [['dots', 'Dots'], ['plain', 'Plain']])}</div>
  <div class="f"><span>Tabs. Pick three. A fourth takes the last one’s place</span><div class="picks">${Object.keys(TABS).map(k => h`<button type="button" class="pick ${s.tabs.includes(k) ? 'on' : ''}" aria-pressed="${s.tabs.includes(k) ? 'true' : 'false'}" data-a="lktab" data-id="${k}">${TABS[k]}</button>`)}</div></div>
  <div class="acts"><button type="button" class="btn sm go" data-a="closesheet">Done</button><button type="button" class="btn sm quiet" data-a="lkreset">Put everything back</button></div>`]; };

/* one card on Today. While editing, what is inside cannot be tapped by accident */
function card(k, body, s) {
  const c = s.cards[k], n = c.name || CARDS[k][0], b = val(body).trim(); if (!ui.edit) return c.off || !b ? '' : h`<div class="cd c-${c.color}" data-card="${k}">${body}</div>`;
  return h`<div class="cd c-${c.color} is-edit ${c.off ? 'is-off' : ''}" data-card="${k}"><div class="edbar"><button type="button" class="ib" data-cardgrip="${k}" aria-label="Move ${n}. Drag it, or use the arrow keys.">${ic('grip')}</button><b>${n}${c.off ? ', hidden' : ''}</b><button type="button" class="btn sm" data-a="sheet" data-v="card" data-id="${k}">Change</button></div><div class="edin" inert>${b ? body : h`<p class="soft">Nothing to show here right now.</p>`}</div></div>`;
}
/* Home is safe to leave open: it shows counts and times, never a client's name */
const inToday = () => { const d = meta.sbCache && meta.sbCache.days && meta.sbCache.days[today]; if (!meta.sb || !d) return null; return new Set([...d.slots.flatMap(s => s.who), ...d.also].map(w => w.id || w.name)).size; };
function quiet() { const n = nowNext(), t = i => i.x.who ? 'Coaching' : i.x.title; return n.cur ? t(n.cur) + ' until ' + at(n.cur.e) : n.next ? 'Free until ' + at(n.next.s) : ''; }
PAGES.home = () => {
  const s = look(), H = s.home, one = oneOf(today), t = meta.timer, left = tasksOn(today).filter(x => x.slot && !x.done).length + ritualsOn(today).filter(r => !get('tick:' + today + ':' + r.id)).length, inn = inToday(), e = ui.edit;
  const door = (k, href, name, note, n, w) => { const d = H[k], inner = h`<span class="dl"><strong>${d.name || name}</strong><span>${d.note || note}</span></span>${n == null ? h`<span class="dr">${ic('right')}</span>` : h`<span class="dr"><b class="num">${n}</b><span>${w}</span></span>`}`; return e ? h`<button type="button" class="door cd c-${d.color} is-edit" data-a="sheet" data-v="door" data-id="${k}">${inner}<em>Change</em></button>` : h`<a class="door cd c-${d.color}" href="${href}">${inner}</a>`; };
  const doors = [door('fl', '#today', 'First Light', 'Your day, SOAP and money', left, 'left today'), door('sb', '../', 'Second Brain', 'Your athletes and programs', inn, 'in today')]; if (H.flip) doors.reverse();
  return h`<div class="homepage"><header class="hometop"><span>${fmt(today, { weekday: 'long', month: 'short', day: 'numeric' })}</span>${e ? '' : h`<span class="homer"><span>${quiet()}</span><button type="button" class="ib" data-a="edit" aria-label="Edit this page">${ic('edit')}</button></span>`}</header>
  <section class="homeone" aria-label="One thing today">${e ? h`<label class="edline"><span class="vh">Greeting line</span><input type="text" data-lk="line" value="${H.line}" maxlength="80" placeholder="${hello()}, Austin. One thing today." autocomplete="off"></label>` : h`<p class="ital">${H.line || hello() + ', Austin. ' + (one && one.done ? 'That one is done.' : 'One thing today.')}</p>`}
  <h1><button type="button" data-a="sheet" data-v="start" class="${one && one.done ? 'struck' : ''}">${one ? one.title : 'What is the one thing?'}</button></h1>
  ${t ? h`<a class="lockbtn" href="#lock">${t.brk ? 'On a break' : t.run ? 'Locked in' : 'Paused'}<b class="num" data-live="time">${T.face(t)}</b></a>` : h`<a class="lockbtn" href="#lock">Lock in<b class="num">${(ui.len || fits()) + ':00'}</b></a>`}</section>
  <nav class="doors" aria-label="Your apps">${doors}</nav>${e ? h`<button type="button" class="btn sm" data-a="lkflip">Swap the two</button>` : ''}</div>`;
};
PAGES.lock = () => {
  const t = meta.timer, o = oneOf(today), task = o && !o.done ? o : topsOf(today).find(x => !x.done) || null, len = t ? t.len : ui.len || fits(), n = nowNext(), nx = n.cur ? '' : n.next ? 'Next: ' + (n.next.x.who ? 'coaching' : n.next.x.title) + ', ' + at(n.next.s) : '';
  const msg = !t ? 'Just this. Nothing else.' : t.brk ? 'Get up. Drink some water.' : t.run ? 'Locked in.' : 'Paused.';
  return h`<div class="lockpage"><header class="hometop"><a class="link" href="#home">Leave</a><span>${nx}</span></header>
  <section class="lockin"><p class="ital" role="status">${msg}</p><p class="big num" data-live="time" role="timer">${t ? T.face(t) : len + ':00'}</p>
  ${len ? h`<div class="mins ${len > 45 ? 'many' : ''}" aria-hidden="true">${Array.from({ length: Math.min(len, 120) }, () => h`<i></i>`)}</div>` : ''}
  <h1>${t ? t.title : task ? task.title : 'Pick one thing first'}</h1>
  <div class="acts">${t ? h`<button type="button" class="btn big go" data-a="${t.run ? 'tpause' : 'tresume'}">${t.run ? 'Pause' : 'Keep going'}</button><button type="button" class="btn big" data-a="tfinish">${t.brk ? 'End break' : 'Finish'}</button>` : task ? h`<button type="button" class="btn big go" data-a="tstart" data-id="${task.id}" data-v="${len}">Start</button>` : h`<button type="button" class="btn big go" data-a="sheet" data-v="start">Set the one thing</button><button type="button" class="btn big" data-a="tstart" data-id="" data-v="${len}">Start without one</button>`}</div>
  ${t ? '' : h`<div class="picks" role="group" aria-label="Minutes">${[15, 25, 45, 60, 90].map(v => h`<button type="button" class="pick ${v === len ? 'on' : ''}" aria-pressed="${v === len ? 'true' : 'false'}" data-a="flen" data-v="${v}">${v}</button>`)}</div>`}</section></div>`;
};
/* one dot a minute, going out as he works */
function minuteDots(t) { const d = view.querySelectorAll('.mins i'); if (!d.length) return; const on = t && t.len ? Math.ceil(Math.max(0, t.len * 6e4 - T.elapsed(t)) / 6e4) : d.length; d.forEach((x, i) => x.classList.toggle('out', i >= on)); }
function moneyCard(s) {
  const w = moneyNow(), n = s.cards.money.name || 'Money', hide = h`<button type="button" class="btn sm" data-a="mhide" aria-pressed="${meta.moneyHide ? 'true' : 'false'}">${meta.moneyHide ? 'Show amounts' : 'Hide amounts'}</button>`;
  if (!w) return h`<section aria-labelledby="h-mon"><div class="sh"><h2 id="h-mon">${n}</h2></div><p>Put in your paycheck once and this counts down to the next one.</p><a class="btn sm" href="#money">Set it up</a></section>`;
  return h`<section aria-labelledby="h-mon"><div class="sh"><h2 id="h-mon">${n}</h2>${hide}</div><a class="moneyrow" href="#money"><span><b class="num">${w.days}</b> ${w.days === 1 ? 'day' : 'days'} to payday</span><span>${usd(w.left)} left<small>${w.due.length ? plural(w.due.length, 'bill') + ' still due' : 'No bills due before then'}</small></span></a></section>`;
}

SH.more = () => { const on = look().tabs, x = { notes: noteDue().length ? noteDue().length + ' back today' : '', agents: agNew().length ? agNew().length + ' new' : '', inbox: all('inbox').length ? all('inbox').length + ' to sort' : '', focus: minutesOn(today) ? hm(minutesOn(today)) : '', identity: idents().length ? idents().filter(g => voted(g.id, today)).length + ' of ' + idents().length : '', soap: soapDays().some(q => q.date === today) ? 'Done today' : '' };
  return ['Everything else', h`<nav class="moregrid" aria-label="More pages">${[...Object.keys(TABS).filter(k => !on.includes(k)).map(k => [k, TABS[k], x[k]]), ['review/trends', 'Stats']].map(([p, t, n]) => h`<a href="#${p}" data-a="closesheet">${ic(p === 'review/trends' ? 'stats' : p)}<span>${t}</span>${n ? h`<small>${n}</small>` : ''}</a>`)}</nav><button type="button" class="btn" data-a="edit">${ic('edit')}Edit how it looks</button>${meta.sync && meta.sync.on ? h`<p class="soft note">${Sync.status()}</p>` : ''}`]; };
SH.type = a => ['What kind of day is ' + (a.date === today ? 'today' : dayName(a.date, 1)) + '?', h`<ul class="types">${TYPES.map(t => { const d = typeInfo(t), on = typeOf(a.date).id === t; return h`<li><button type="button" class="${on ? 'on' : ''}" aria-pressed="${on ? 'true' : 'false'}" data-a="settype" data-id="${t}" data-date="${a.date}"><b>${d.name}</b><small>${d.about}</small></button></li>`; })}</ul><a class="link" href="#settings" data-a="closesheet">Edit what each one shows</a>${a.date === today ? h`<button type="button" class="link" data-a="sheet" data-v="reset">Hard day? Reset</button>` : ''}`];
SH.carry = () => { const l = leftovers(); return ['Left over', h`<p class="soft">Keep what still matters. The rest can go.</p><ul class="carry">${l.map(t => h`<li><p>${t.title}<small>${dayName(t.date)}</small></p><div class="acts"><button type="button" class="btn sm go" data-a="carry" data-v="today" data-id="${t.id}">Today</button><button type="button" class="btn sm" data-a="carry" data-v="later" data-id="${t.id}">Later</button><button type="button" class="btn sm" data-a="carry" data-v="done" data-id="${t.id}">Did it</button><button type="button" class="btn sm quiet" data-a="carry" data-v="drop" data-id="${t.id}">Drop</button></div></li>`)}</ul>`]; };
const planFields = d => { const p = planOf(d); return h`${field('What could get in the way', h`<input type="text" data-auto="plan" data-p="block" data-date="${d}" value="${p.block}" maxlength="300" placeholder="Optional" autocomplete="off">`)}${field('If so, I will', h`<input type="text" data-auto="plan" data-p="then" data-date="${d}" value="${p.then}" maxlength="300" placeholder="Optional" autocomplete="off">`)}`; };
SH.start = () => {
  const one = oneOf(today), L = idents(), s = SH.pick({ id: 'one' })[2], f = firstMove(today), early = new Date().getHours() < 12;
  return [early ? 'Start the day' : 'The one thing today', h`${cfg().line ? h`<p class="mline">${cfg().line}</p>` : ''}${L.length ? h`<ul class="iam">${L.map(g => h`<li>I am ${g.who}</li>`)}</ul>` : ''}<form class="fields" data-f="start">${one ? h`<div class="cur"><p><span class="soft">The one thing</span><b>${one.title}</b></p><button type="button" class="btn sm" data-a="sheet" data-v="pick" data-id="one">Change</button></div>` : field('The one thing', h`<input name="title" value="${f}" maxlength="300" required autocomplete="off" placeholder="Done by tonight">`)}${planFields(today)}<button class="btn go big">${one ? 'Save' : 'Set it'}</button></form>${one || !s.some(x => x.t !== f) ? '' : h`<h3>Or use one of these</h3><ul class="choose">${s.filter(x => x.t !== f).slice(0, 6).map(x => h`<li><button type="button" data-a="startpick" data-v="${x.t}"><span>${x.t}</span><small>${x.n}</small></button></li>`)}</ul>`}`];
};
SH.evening = a => { const d = C.isDate(a.date) ? a.date : today, P = cfg().prompts; return [d === today ? 'Close the day' : 'Close ' + fmt(d, { weekday: 'long' }), h`<div class="entry">${P.map((q, i) => { const e = get('journal:' + d + ':' + i); return h`<label><span>${e && e.text && e.q ? e.q : q}</span><textarea rows="2" data-auto="journal" data-date="${d}" data-p="${i}">${e ? e.text : ''}</textarea></label>`; })}${firstField(d)}</div><p class="soft note">Fill in what you want. It saves as you type and lives in your Journal.</p><button type="button" class="btn go big" data-a="closeday" data-date="${d}">Done</button>`]; };
SH.votes = () => ['Identity', h`<div class="rows">${idents().map(g => h`<p class="soft who">I am ${g.who}</p>${voteRow(g, today)}`)}</div><a class="link" href="#identity" data-a="closesheet">Open Identity</a>`];
SH.reset = () => ['Reset', h`<form class="fields" data-f="reset">${field('What happened?', h`<textarea name="what" rows="2" maxlength="2000"></textarea>`)}${field('What is it teaching me?', h`<textarea name="teach" rows="2" maxlength="2000" placeholder="Fine to leave blank for now"></textarea>`)}${field('One small step', h`<input name="step" required maxlength="300" autocomplete="off" placeholder="Small enough to do today">`)}<div class="acts"><button class="btn go">Save the step</button></div></form>`];
SH.ident = a => {
  const g = a.id ? get(a.id) : { who: '', auto: true, target: 0 }; if (!g) return null;
  return [a.id ? 'Edit identity' : 'New identity', h`<form class="fields" data-f="ident" data-id="${a.id || ''}">${field('I am', h`<textarea name="who" rows="2" required maxlength="160" placeholder="someone who finishes what I start">${g.who}</textarea>`)}${field('One small thing I do each day', h`<input name="proof" required maxlength="80" value="${g.proof}" placeholder="Ten minutes on the project" autocomplete="off">`)}${field('A goal that would prove it', h`<input name="goal" maxlength="160" value="${g.goal}" placeholder="Optional" autocomplete="off">`)}<div class="three even">${field('Number', h`<input name="target" type="number" inputmode="numeric" min="0" max="999999" value="${g.target || ''}">`)}${field('So far', h`<input name="count" type="number" inputmode="numeric" min="0" max="999999" value="${a.id ? countOf(g) : ''}">`)}${field('By', h`<input name="by" type="date" value="${g.by}">`)}</div><label class="sw"><input type="checkbox" name="auto" ${g.auto ? h`checked` : ''}><span>Each daily check adds 1 to my number</span></label>${field('When', h`<input name="when" maxlength="160" value="${g.when}" placeholder="my last session ends" autocomplete="off">`)}${field('I will', h`<input name="then" maxlength="160" value="${g.then}" placeholder="do ten minutes before I leave" autocomplete="off">`)}<div class="acts"><button class="btn go">Save</button>${a.id ? g.archived ? idents().length < MAXID ? h`<button type="button" class="btn" data-a="unaway" data-id="${g.id}">Bring it back</button>` : '' : h`<button type="button" class="btn" data-a="away" data-id="${g.id}">Finished, put it away</button>` : ''}${a.id ? h`<button type="button" class="btn quiet" data-a="delident" data-id="${g.id}">Delete</button>` : ''}</div></form>`];
};
SH.legacy = a => { const o = a.data, n = o.ids.length, b = [n ? n + (n === 1 ? ' identity' : ' identities') : '', o.days.length ? plural(o.days.length, 'day') + ' of check-ins' : '', o.resets.length ? plural(o.resets.length, 'reset') : '', o.line ? 'your morning line' : ''].filter(Boolean); return ['Bring in your Identity page', h`<p>Found ${b.length > 1 ? b.slice(0, -1).join(', ') + ' and ' + b[b.length - 1] : b[0]}.</p><p class="soft">Main things become each day’s one thing. Wins and gratitude go into your Journal. Anything already here stays as it is, and the original is not changed or removed.</p><div class="acts"><button type="button" class="btn go" data-a="legacyin">Bring it in</button><button type="button" class="btn" data-a="legacyno">Not now</button></div>`]; };
SH.pick = a => {
  const wk = C.monday(today), T0 = all('task').filter(t => !t.done && !(t.date === today && t.slot)), W = T0.filter(t => t.week === wk), G = all('goal').filter(g => !g.done && g.next && !all('task').some(t => t.goalId === g.id && t.date === today && t.title === g.next)), O = T0.filter(t => t.week !== wk && (!t.date || t.date <= today)).sort((x, y) => (y.updatedAt - x.updatedAt)).slice(0, 12), tops = a.id === 'one' ? topsOf(today).filter(t => !t.done) : [];
  const li = (t, n, act) => h`<li><button type="button" data-a="${act || 'choose'}" data-v="${a.id}" data-id="${t.id}"><span>${act ? t.next : t.title}</span>${n ? h`<small>${n}</small>` : ''}</button></li>`;
  const sug = [...tops.map(t => ({ t: t.title, n: 'On today’s list' })), ...W.map(t => ({ t: t.title, n: 'This week’s three' })), ...G.map(g => ({ t: g.next, n: g.title })), ...O.map(t => ({ t: t.title, n: t.goalId && get(t.goalId) ? get(t.goalId).title : 'Open task' }))];
  return [a.id === 'one' ? 'The one thing today' : 'Add a priority', h`<form class="inline" data-f="newtask" data-v="${a.id}"><input name="title" aria-label="Write it" placeholder="Write it" maxlength="300" autocomplete="off" enterkeyhint="done"><button class="btn go">Add</button></form>${tops.length ? h`<h3>From today’s list</h3><ul class="choose">${tops.map(t => li(t))}</ul>` : ''}${W.length ? h`<h3>This week’s three</h3><ul class="choose">${W.map(t => li(t))}</ul>` : ''}${G.length ? h`<h3>Next step on a goal</h3><ul class="choose">${G.map(g => li(g, g.title, 'choosegoal'))}</ul>` : ''}${O.length ? h`<h3>Open tasks</h3><ul class="choose">${O.map(t => li(t))}</ul>` : ''}`, sug];
};
SH.task = a => {
  const t = a.id ? get(a.id) : { title: '', date: a.date || '', slot: '' }; if (!t) return null; const G = all('goal').filter(g => !g.done || g.id === t.goalId).sort(ord), m = a.id ? all('focus').filter(f => f.taskId === t.id).reduce((n, f) => n + f.minutes, 0) : 0, l = t.date === today && t.slot === 'top' ? topsOf(today) : [], i = l.findIndex(x => x.id === t.id);
  const pl = a.id && t.slot === 'one' && C.isDate(t.date) ? planOf(t.date) : null;
  return [a.id ? t.slot === 'one' ? 'The one thing' : 'Task' : 'New task', h`${pl && ifThen(pl) ? h`<p class="ifthen">${ifThen(pl)}</p>` : ''}<form class="fields" data-f="task" data-id="${a.id || ''}">${field('What', h`<textarea name="title" rows="2" maxlength="300" required>${t.title}</textarea>`)}<div class="two">${field('Day', h`<input type="date" name="date" value="${t.date}">`)}${field('Goes under', h`<select name="slot"><option value="" ${!t.slot ? h`selected` : ''}>Tasks</option><option value="top" ${t.slot === 'top' ? h`selected` : ''}>Priorities</option><option value="one" ${t.slot === 'one' ? h`selected` : ''}>One thing</option></select>`)}</div>${G.length ? field('Goal', h`<select name="goalId"><option value="">None</option>${G.map(g => h`<option value="${g.id}" ${g.id === t.goalId ? h`selected` : ''}>${g.title}</option>`)}</select>`) : ''}${pl ? planFields(t.date) : ''}${m ? h`<p class="soft">${hm(m)} of focus logged.</p>` : ''}<div class="acts"><button class="btn go">Save</button>${a.id && !t.done && t.date && t.date <= today ? h`<button type="button" class="btn" data-a="tomorrow" data-id="${t.id}">Move to tomorrow</button>` : ''}${a.id && !t.done && t.date === today && t.slot !== 'one' ? h`<button type="button" class="btn" data-a="choose" data-v="one" data-id="${t.id}">Make it the one thing</button>` : ''}${l.length > 1 ? h`${i > 0 ? h`<button type="button" class="btn" data-a="shift" data-v="-1" data-id="${t.id}">Move up</button>` : ''}${i < l.length - 1 ? h`<button type="button" class="btn" data-a="shift" data-v="1" data-id="${t.id}">Move down</button>` : ''}` : ''}${a.id ? h`<button type="button" class="btn quiet" data-a="deltask" data-id="${t.id}">Delete</button>` : ''}</div></form>`];
};
SH.event = a => {
  const e = a.id ? get(a.id) : { title: a.title || '', date: a.date || today, time: a.time || '', end: a.end || '', repeat: '' }; if (!e) return null;
  return [a.id ? 'Event' : 'New event', h`<form class="fields" data-f="event" data-id="${a.id || ''}" data-v="${a.from || ''}">${field('What', h`<input name="title" required maxlength="200" value="${e.title}" autocomplete="off">`)}${field(e.repeat ? 'Starts on' : 'Day', h`<input type="date" name="date" required value="${e.date}">`)}<div class="two">${field('From', h`<input type="time" name="time" value="${e.time}">`)}${field('To', h`<input type="time" name="end" value="${e.end}">`)}</div><p class="soft note">Leave the times empty for all day.</p><div class="two">${field('Repeats', h`<select name="repeat">${Object.entries(C.REPEATS).map(([k, v]) => h`<option value="${k}" ${(e.repeat || '') === k ? h`selected` : ''}>${v}</option>`)}</select>`)}${field('Until', h`<input type="date" name="until" value="${e.until}">`)}</div>${field('Notes', h`<textarea name="notes" rows="2" maxlength="2000">${e.notes}</textarea>`)}<div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn" data-a="ics" data-id="${e.id}">Add to phone calendar</button>${e.repeat ? h`<button type="button" class="btn" data-a="skipday" data-id="${e.id}" data-date="${a.date}">Skip ${dayName(a.date)} only</button>` : ''}<button type="button" class="btn quiet" data-a="delev" data-id="${e.id}">${e.repeat ? 'Delete every one' : 'Delete'}</button>` : ''}</div></form>`];
};
SH.goal = a => {
  const g = a.id ? get(a.id) : { title: a.title || '', quarter: /Q/.test(a.date || '') ? a.date : C.quarter(today), next: '' }; if (!g) return null; const y = +today.slice(0, 4), qs = [...new Set([g.quarter, ...[y, y + 1].flatMap(v => [1, 2, 3, 4].map(q => v + '-Q' + q)).filter(q => q >= C.quarter(today))].filter(Boolean))].sort(), tk = a.id ? all('task').filter(t => t.goalId === g.id).sort((x, z) => !!x.done - !!z.done || ord(x, z)) : [];
  return [a.id ? 'Goal' : 'New goal', h`<form class="fields" data-f="goal" data-id="${a.id || ''}">${field('Goal', h`<input name="title" required maxlength="200" value="${g.title}" autocomplete="off">`)}${field('Quarter', h`<select name="quarter">${qs.map(q => h`<option value="${q}" ${q === g.quarter ? h`selected` : ''}>${Q(q)}</option>`)}</select>`)}${field('Next step', h`<input name="next" maxlength="200" value="${g.next}" placeholder="One thing you can do in a sitting" autocomplete="off">`)}<div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn" data-a="goaldone" data-id="${g.id}">${g.done ? 'Not reached yet' : 'Mark as reached'}</button><button type="button" class="btn quiet" data-a="delgoal" data-id="${g.id}">Delete</button>` : ''}</div></form>${tk.length ? h`<h3>Linked tasks</h3><ul class="rows">${tk.slice(0, 20).map(t => taskRow(t, { note: t.date ? dayName(t.date) : '' }))}</ul>` : ''}${a.id ? h`<form class="inline" data-f="goaltask" data-id="${g.id}"><input name="title" aria-label="Add a task to this goal" placeholder="Add a task to this goal" maxlength="300" autocomplete="off"><button class="btn">Add</button></form>` : ''}`];
};
SH.stat = a => { const x = get(a.id); if (!x) return null; return [x.name, h`<form class="fields" data-f="stat" data-id2="${x.id}">${field('What and the number', h`<input name="text" value="${x.text}" maxlength="200" required autocomplete="off">`)}${field('Day', h`<input type="date" name="date" value="${x.date}">`)}<div class="acts"><button class="btn go">Save</button><button type="button" class="btn quiet" data-a="statdel" data-id="${x.id}">Delete</button></div></form>`]; };
SH.slot = a => [a.title, h`<ul class="choose">${a.who.map(w => h`<li><a href="#clients/${encodeURIComponent(refOf(w))}" data-a="closesheet"><span>${w.name}</span></a></li>`)}</ul>`];
SH.also = a => ['In ' + inl(a.date), h`<ul class="choose">${alsoIn(a.date).map(w => h`<li><a href="#clients/${encodeURIComponent(refOf(w))}" data-a="closesheet"><span>${w.name}</span></a></li>`)}</ul>`];
SH.flog = a => { const f = a.id ? get(a.id) : { title: '', minutes: '', date: today }; if (!f) return null; return [a.id ? 'Focus time' : 'Add focus time', h`<form class="fields" data-f="flog" data-id="${a.id || ''}">${field('Worked on', h`<input name="title" maxlength="200" value="${f.title}" required autocomplete="off">`)}<div class="two">${field('Minutes', h`<input name="minutes" type="number" inputmode="numeric" min="1" max="1440" required value="${f.minutes}">`)}${field('Day', h`<input type="date" name="date" required max="${today}" value="${f.date}">`)}</div><div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${f.id}">Delete</button>` : ''}</div></form>`]; };
SH.after = a => { const t = a.id && get(a.id); return [hm(a.m) + ' of focus', h`<p>Logged to ${a.title}.</p><div class="stack">${t && !t.done ? h`<button type="button" class="btn go big" data-a="afterdone" data-id="${t.id}">It’s finished</button>` : ''}<button type="button" class="btn big" data-a="again" data-id="${a.id}" data-v="${a.len}">Go again, ${a.len} min</button><button type="button" class="btn big" data-a="rest" data-v="5">Take 5</button><button type="button" class="btn quiet" data-a="closesheet">That’s it for now</button></div>`]; };
SH.install = () => ['Put it on your Home Screen', h`<ol class="steps"><li>Open this page in Safari.</li><li>Tap Share, then Add to Home Screen.</li><li>Open First Light from its new icon, and use it from there.</li></ol><p class="soft">The Home Screen app keeps its own storage. Anything typed here in the browser stays here unless sync is on.</p><button type="button" class="btn" data-a="noinstall">Keep using the browser</button>`];
/* money */
const amount = (v, l, x) => field(l || 'Amount', h`<input name="amount" inputmode="decimal" required maxlength="12" autocomplete="off" placeholder="0.00" value="${inputUsd(v)}">`);
const payForm = m => h`<form class="fields" data-f="pay">${amount(m && m.amount, 'What each paycheck puts in the bank')}<div class="two">${field('I get paid', h`<select name="every">${Object.entries(C.EVERY).map(([k, v]) => h`<option value="${k}" ${(m ? m.every : 'biweekly') === k ? h`selected` : ''}>${v}</option>`)}</select>`)}${field('My last payday', h`<input type="date" name="anchor" required max="${today}" value="${m ? C.payPeriod(m, today).start : ''}">`)}</div>${m ? '' : field('Already spent since then', h`<input name="already" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="Optional">`)}<p class="err" data-err role="alert"></p><button class="btn go">Save</button></form>`;
SH.pay = () => ['My paycheck', payForm(pay())];
SH.spend = a => { const x = a.id ? get(a.id) : { date: today, cat: 'Food' }; if (!x) return null; const cs = [...new Set([...C.CATS, x.cat].filter(Boolean))]; return [a.id ? 'Spending' : 'Add spending', h`<form class="fields" data-f="spend" data-id="${a.id || ''}">${amount(x.amount)}<fieldset><legend>What kind</legend><div class="radios">${cs.map(c => h`<label><input type="radio" name="cat" value="${c}" ${c === x.cat ? h`checked` : ''}><span>${c}</span></label>`)}</div></fieldset><div class="two">${field('Note', h`<input name="note" maxlength="120" value="${x.note}" placeholder="Optional" autocomplete="off">`)}${field('Day', h`<input type="date" name="date" required max="${today}" value="${x.date}">`)}</div><p class="err" data-err role="alert"></p><div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${x.id}">Delete</button>` : ''}</div></form>`]; };
SH.income = a => { const x = a.id ? get(a.id) : { date: today }; if (!x) return null; return [x.pay ? 'Paycheck' : a.id ? 'Money in' : 'Add money in', h`${x.pay ? h`<p class="soft">Fix the amount if this one came in different.</p>` : ''}<form class="fields" data-f="income" data-id="${a.id || ''}">${amount(x.amount)}<div class="two">${field('From', h`<input name="note" maxlength="120" value="${x.note}" placeholder="Optional" autocomplete="off">`)}${field('Day', h`<input type="date" name="date" required max="${today}" value="${x.date}">`)}</div><p class="err" data-err role="alert"></p><div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${x.id}">Delete</button>` : ''}</div></form>`]; };
SH.bill = a => { const x = a.id ? get(a.id) : { repeat: 'monthly' }; if (!x) return null; return [a.id ? 'Bill' : 'Add a bill', h`<form class="fields" data-f="bill" data-id="${a.id || ''}">${field('Bill', h`<input name="title" required maxlength="80" value="${x.title}" placeholder="Rent" autocomplete="off">`)}${amount(x.amount)}<div class="two">${field(a.id ? 'First due' : 'Next due', h`<input type="date" name="date" required value="${x.date}">`)}${field('Repeats', h`<select name="repeat">${[['monthly', 'Every month'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['yearly', 'Every year'], ['', 'Just once']].map(([k, v]) => h`<option value="${k}" ${(x.repeat || '') === k ? h`selected` : ''}>${v}</option>`)}</select>`)}</div><p class="err" data-err role="alert"></p><div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${x.id}">Delete</button>` : ''}</div></form>`]; };
SH.bills = () => ['All bills', h`<ul class="log">${all('bill').sort((p, q) => p.title < q.title ? -1 : 1).map(x => h`<li><button type="button" data-a="sheet" data-v="bill" data-id="${x.id}"><span>${x.title}<small>${C.REPEATS[x.repeat || ''] === 'Never' ? 'Once, ' + shortDate(x.date) : C.REPEATS[x.repeat]}</small></span><b>${usd(x.amount)}</b></button></li>`)}</ul><button type="button" class="btn" data-a="sheet" data-v="bill">${ic('plus')}Add a bill</button>`];
SH.pot = a => { const x = a.id ? get(a.id) : {}; if (!x) return null; return [a.id ? 'Savings goal' : 'New savings goal', h`<form class="fields" data-f="pot" data-id="${a.id || ''}">${field('Saving for', h`<input name="title" required maxlength="80" value="${x.title}" placeholder="Emergency cushion" autocomplete="off">`)}<div class="two">${amount(x.target, 'How much')}${field('By', h`<input type="date" name="by" value="${x.by}">`)}</div><p class="err" data-err role="alert"></p><div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${x.id}">Delete</button>` : ''}</div></form>`]; };
SH.potadd = a => { const x = get(a.id); if (!x) return null; const L = all('potlog').filter(p => p.potId === x.id).sort(newest).slice(0, 12); return [x.title, h`<form class="fields" data-f="potadd" data-id="${x.id}">${amount(0)}<p class="err" data-err role="alert"></p><div class="acts"><button class="btn go" name="way" value="1">Put in</button><button class="btn" name="way" value="-1">Take out</button></div></form>${L.length ? h`<h3>Earlier</h3><ul class="log">${L.map(p => h`<li><button type="button" data-a="del" data-id="${p.id}" aria-label="Remove ${usd(p.amount)} from ${dayName(p.date)}"><span>${dayName(p.date)}<small>Tap to remove</small></span><b>${usd(p.amount)}</b></button></li>`)}</ul>` : ''}`]; };
SH.longrun = a => ['That ran a long time', h`<p>The timer was open for ${hm(a.m)}. How much of it was focus?</p><form class="fields" data-f="longrun">${field('Minutes', h`<input name="minutes" type="number" inputmode="numeric" min="1" max="1440" value="60" required>`)}<div class="acts"><button class="btn go">Log it</button><button type="button" class="btn quiet" data-a="tcancel">Discard</button></div></form>`];
SH.dt = a => { const d = typeInfo(a.id); return [d.name + ' day', h`<form class="fields" data-f="dt" data-id="${a.id}">${field('Priorities shown', h`<select name="n">${[1, 2, 3, 4, 5].map(n => h`<option ${n === d.n ? h`selected` : ''}>${n}</option>`)}</select>`)}${field('Focus target in minutes, 0 for none', h`<input name="focus" type="number" inputmode="numeric" min="0" max="600" value="${d.focus}" required>`)}<label class="sw"><input type="checkbox" name="who" ${d.who ? h`checked` : ''}><span>Show clients in the schedule</span></label><button class="btn go">Save</button></form>`]; };
SH.ritual = a => { const r = a.id ? get(a.id) : { name: '', types: TYPES }; if (!r) return null; const ts = r.types && r.types.length ? r.types : TYPES; return [a.id ? 'Ritual' : 'New ritual', h`<form class="fields" data-f="ritual" data-id="${a.id || ''}">${field('Name', h`<input name="name" required maxlength="24" value="${r.name}" placeholder="Read 10 pages" autocomplete="off">`)}<fieldset><legend>Show on</legend>${TYPES.map(t => h`<label class="sw"><input type="checkbox" name="types" value="${t}" ${ts.includes(t) ? h`checked` : ''}><span>${TYPE[t].name} days</span></label>`)}</fieldset><div class="acts"><button class="btn go">Save</button>${a.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${r.id}">Delete</button>` : ''}</div></form>`]; };
SH.cnedit = a => { const n = get(a.id); return n && ['Note about ' + n.name, h`<form class="fields" data-f="cnedit" data-id="${n.id}">${field('Note', h`<textarea name="text" rows="5" required>${n.text}</textarea>`)}<div class="acts"><button class="btn go">Save</button><button type="button" class="btn quiet" data-a="del" data-id="${n.id}">Delete</button></div></form>`]; };
SH.who = a => { const L = SB.names(); return ['Which client?', h`<form class="inline" data-f="who" data-id="${a.id}"><input name="name" aria-label="Client name" placeholder="Name" maxlength="80" value="${a.tag || ''}" autocomplete="off" required><button class="btn go">Save</button></form>${L.length ? h`<ul class="choose">${L.map(w => h`<li><button type="button" data-a="whopick" data-id="${a.id}" data-v="${w.id}"><span>${w.name}</span></button></li>`)}</ul>` : ''}`]; };
SH.ex = a => {
  const x = ui.ex, prev = x.name && exLog(x.name).find(l => l.id !== x.id), names = exNames().filter(n => !x.name || (exKey(n).includes(exKey(x.name)) && exKey(n) !== exKey(x.name))).slice(0, 6), u = cfg().units;
  return [x.id ? 'Edit exercise' : 'Log an exercise', h`<form class="fields" data-f="ex">${field('Exercise', h`<input name="name" id="exname" required maxlength="60" value="${x.name}" autocomplete="off" autocapitalize="sentences">`)}<div id="exnames" class="picks">${names.map(n => h`<button type="button" class="pick" data-a="exname" data-v="${n}">${n}</button>`)}</div>
  <p class="last" id="exlast">${prev ? h`Last time, ${shortDate(prev.date)}: <b>${liftText(prev)}</b>` : x.name ? 'First time logging this.' : ''}</p>
  <div class="lens two">${[['load', 'Sets and reps'], ['dist', 'Distance or time']].map(([k, t]) => h`<button type="button" class="${x.mode === k ? 'on' : ''}" aria-pressed="${x.mode === k ? 'true' : 'false'}" data-a="exmode" data-v="${k}">${t}</button>`)}</div>
  ${x.mode === 'load' ? h`<table class="sets"><thead><tr><th scope="col">Set</th><th scope="col">${u === 'kg' ? 'Kilograms' : 'Pounds'}</th><th scope="col">Reps</th><th scope="col"><span class="vh">Remove</span></th></tr></thead><tbody>${x.sets.map((s, i) => { const p = prev && prev.mode !== 'dist' && prev.sets && (prev.sets[i] || prev.sets[prev.sets.length - 1]); return h`<tr><th scope="row">${i + 1}</th><td><input inputmode="decimal" data-set="${i}" data-k="weight" value="${s.weight}" placeholder="${p && p.weight ? num(p.weight) : 'None'}" aria-label="Set ${i + 1} weight"></td><td><input inputmode="numeric" data-set="${i}" data-k="reps" value="${s.reps}" placeholder="${p ? p.reps : 'Reps'}" aria-label="Set ${i + 1} reps"></td><td>${x.sets.length > 1 ? h`<button type="button" class="ib" data-a="exdel" data-v="${i}" aria-label="Remove set ${i + 1}">${ic('close')}</button>` : ''}</td></tr>`; })}</tbody></table><button type="button" class="btn sm" data-a="exset">${ic('plus')}Add a set</button>`
    : h`<div class="three">${field('Distance', h`<input name="dist" inputmode="decimal" value="${x.dist}">`)}${field('Unit', h`<select name="unit">${['yd', 'm', 'mi', 'km'].map(k => h`<option ${k === x.unit ? h`selected` : ''}>${k}</option>`)}</select>`)}${field('Time', h`<input name="secs" value="${x.secs}" placeholder="7:30 or 1.72" autocomplete="off">`)}</div>`}
  ${field('Note', h`<input name="note" maxlength="200" value="${x.note}" autocomplete="off">`)}${field('Day', h`<input type="date" name="date" value="${x.date}" max="${today}" required>`)}<p class="err" id="exerr" role="alert"></p><div class="acts"><button class="btn go">Save</button>${x.id ? h`<button type="button" class="btn quiet" data-a="del" data-id="${x.id}">Delete</button>` : ''}</div></form>`];
};
SH.import = a => ['Import backup', h`<p>${plural(a.n, 'item')}${a.when ? ', exported ' + a.when : ''}.</p><ul class="types"><li><button type="button" data-a="impmerge"><b>Add to what is here</b><small>Newer versions win. Nothing on this device is lost.</small></button></li><li><button type="button" data-a="impreplace"><b>Replace what is here</b><small>Goes back to exactly what is in the file. You can undo it right after.</small></button></li></ul>`];

const passField = () => field('Passphrase', h`<input name="pass" type="text" maxlength="200" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required>`);
SH.moveout = () => ['Make a move file', ui.move ? h`<p>Locked and checked. Keep the passphrase apart from the file, and delete the file when you are done.</p><div class="acts"><button type="button" class="btn go" data-a="movesend">Save or share</button></div>`
  : h`<form class="fields" data-f="moveout"><p class="soft">Use 12 characters or more. You will type it on the other side. It is not saved anywhere, and the file cannot be opened without it.</p>${passField()}<p class="err" id="moveerr" role="alert"></p><div class="acts"><button class="btn go">Lock the file</button><button type="button" class="btn quiet" data-a="movepass">Make one for me</button></div></form>`];
SH.movein = () => ['Open a move file', h`<form class="fields" data-f="movein">${passField()}<p class="err" id="moveerr" role="alert"></p><div class="acts"><button class="btn go">Open</button></div></form>`];
SH.moveadd = a => ['Bring this in?', h`<p>${plural(a.live, 'item')}, saved ${shortDate(C.ymd(new Date(a.at)))}. ${plural(a.here, 'item')} here now.</p><p class="soft">Newer versions win and nothing here is lost. ${a.sync ? 'Your sync code comes with it. ' : ''}${a.sb ? 'So does the Second Brain link.' : ''}</p><div class="acts"><button type="button" class="btn go" data-a="movego">Bring it in</button></div>`];

let backTo = null;
function openSheet(name, args) {
  const r = SH[name](args || {}); if (!r) return; const was = dlg.open; if (!was) backTo = document.activeElement; sheet = { name, args: args || {} };
  dlg.innerHTML = val(h`<div class="sheetin"><header><h2 id="sheetTitle" tabindex="-1">${r[0]}</h2><button type="button" class="ib" data-a="closesheet" aria-label="Close">${ic('close')}</button></header>${r[1]}</div>`);
  if (!was) dlg.showModal(); dlg.scrollTop = 0;
  const f = dlg.querySelector('form.inline input'), empty = name === 'potadd' || ['pick', 'who'].includes(name) || (name === 'start' && !oneOf(today) && !firstMove(today)) || (name === 'ex' && !ui.ex.name) || (!(args && args.id) && ['task', 'goal', 'ritual', 'flog', 'ident', 'reset', 'spend', 'income', 'bill', 'pot'].includes(name)) || (name === 'event' && !(args && (args.id || args.title)));
  (empty && (f || dlg.querySelector('input,textarea')) || $('#sheetTitle')).focus({ preventScroll: true });
}
function reSheet() { if (!sheet || !dlg.open) return; const s = sheet, y = dlg.scrollTop; const r = SH[s.name](s.args); if (!r) return closeSheet(); const k = keyOf(document.activeElement); openSheet(s.name, s.args); dlg.scrollTop = y; refocus(dlg, k); }
function closeSheet() { if (dlg.open) dlg.close(); }
dlg.addEventListener('close', () => { flush(); sheet = null; dlg.textContent = ''; if (backTo && backTo.isConnected && document.activeElement === document.body) backTo.focus({ preventScroll: true }); });
let downOn = null; dlg.addEventListener('pointerdown', e => { downOn = e.target; }); dlg.addEventListener('click', e => { if (e.target === dlg && downOn === dlg) closeSheet(); });

/* ================= painting ================= */
const KEYS = ['a', 'id', 'v', 'date', 'grip', 'auto', 'p', 'ch', 'set', 'k'];
const keyOf = e => e && e.dataset && (e.dataset.a || e.dataset.grip || e.dataset.auto || e.dataset.ch || e.dataset.set) ? KEYS.map(k => e.dataset[k] || '').join('|') : e && e.id ? '#' + e.id : '';
const refocus = (root, k) => { if (!k) return; const e = k[0] === '#' ? document.getElementById(k.slice(1)) : [...root.querySelectorAll('[data-a],[data-grip],[data-auto],[data-ch],[data-set]')].find(x => keyOf(x) === k); if (e) e.focus({ preventScroll: true }); };
let lastPage = '', stale = false;
function paint() {
  const p = page(), key = location.hash, same = key === lastPage, k = same && view.contains(document.activeElement) ? keyOf(document.activeElement) : '';
  /* anything typed into a form but not saved yet survives a repaint */
  const fields = () => [...view.querySelectorAll('form [name]')].map(e => [e.form.dataset.f + '|' + e.name, e]), kept = same ? fields().filter(([, e]) => e.value !== e.defaultValue).map(([n, e]) => [n, e.value]) : [];
  applyLook(p); document.body.classList.toggle('focusing', (p === 'focus' || p === 'lock') && !!meta.timer && !meta.timer.brk); if (ui.edit && p !== 'home' && p !== 'today') ui.edit = false; document.body.classList.toggle('editing', ui.edit); $('#edbar').hidden = !ui.edit; cap.placeholder = p === 'focus' || p === 'lock' ? 'Park a thought' : 'Write it down'; document.body.dataset.page = p; view.innerHTML = val(PAGES[p](route())); stale = false;
  if (kept.length) { const now = new Map(fields()); kept.forEach(([n, v]) => { if (now.has(n)) now.get(n).value = v; }); }
  document.querySelectorAll('#nav [data-nav]').forEach(a => { const on = a.dataset.nav === (p === 'goals' && !wide.matches ? 'plan' : p); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const m = $('#nav .morebtn'), n = all('inbox').length; m.classList.toggle('on', !document.querySelector('#nav .on:not([hidden])'));
  document.querySelectorAll('.badge').forEach(b => b.remove()); if (n) [m, $('#nav [data-nav=inbox]')].forEach(x => { const b = document.createElement('i'); b.className = 'badge'; b.textContent = n > 99 ? '99+' : n; b.setAttribute('aria-label', n + ' to sort'); x.append(b); });
  $('#run').innerHTML = meta.timer ? val(h`<a href="#lock"><span>${meta.timer.title}</span><b data-live="time">${T.face(meta.timer)}</b></a>${meta.timer.run ? h`<button type="button" class="btn sm" data-a="tpause">Pause</button>` : h`<button type="button" class="btn sm" data-a="tresume">Resume</button>`}`) : '';
  document.title = p === 'today' || p === 'home' ? 'First Light' : p === 'lock' ? 'Locked in | First Light' : p === 'soap' ? 'SOAP | First Light' : p[0].toUpperCase() + p.slice(1) + ' | First Light';
  view.querySelectorAll('textarea').forEach(grow); refocus(view, k); T.tick();
  if (!same) { lastPage = key; }
}
const typing = () => { const e = document.activeElement; return e && view.contains(e) && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName); };
/* background changes wait until he is not typing */
function later() { if (typing() || dlg.open || dragging || moving) { stale = true; return; } paint(); }
view.addEventListener('focusout', () => setTimeout(() => { if (stale && !typing() && !dlg.open) paint(); }, 0));
dlg.addEventListener('close', () => { if (stale) paint(); });
function grow(t) { if (t.classList.contains('deep')) return; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, t.closest('.nbig') ? 4000 : 320) + 'px'; }
let toastT = 0, toastFn = null;
function toast(msg, act, fn) { const t = $('#toast'); toastFn = fn || null; t.innerHTML = val(h`<span>${msg}</span>${act ? h`<button type="button" class="link" data-a="toastact">${act}</button>` : ''}`); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, act ? 7000 : 3500); }
function connect() { if (/^#agents\/[^\/]+\/agents-/i.test(location.hash)) { AG.link(location.hash); history.replaceState(null, '', '#agents'); return true; } if (!/^#connect\//.test(location.hash)) return false; const c = C.setup(location.hash); if (c.url && !(meta.sync && meta.sync.on)) ui.con = c; else Sync.msg = c.url ? 'Sync is already on here. Turn it off first to use a different setup link.' : 'That setup link is not complete. Copy it again.'; history.replaceState(null, '', '#settings/sync'); return true; }
const toPart = () => { if (route()[1] && page() === 'settings') { const e = document.getElementById(route()[1]); if (e) e.scrollIntoView(); } };
window.addEventListener('hashchange', () => { connect(); flush(); closeSheet(); $('#filed').hidden = true; if (route()[0] !== 'settings') { ui.code = false; ui.con = null; Sync.msg = ''; } const old = lastPage; paint(); const month = /^#plan\/month/.test(location.hash) && /^#plan\/month/.test(old); if (!month) { scrollTo(0, 0); view.focus({ preventScroll: true }); } else refocus2(); toPart(); });
const refocus2 = () => { const e = view.querySelector('.month a.on'); if (e) e.focus({ preventScroll: true }); };
wide.addEventListener('change', later);

/* ================= actions ================= */
const A = {
  nkind(e) { ui.nk = e.dataset.v; paint(); const f = $('#nnew'); if (f) f.focus(); }, nfilter(e) { ui.nt = e.dataset.v; paint(); }, nmore() { ui.showN += 40; $('#nlist').innerHTML = val(nList()); }, npush() { ui.push++; view.querySelector('.thinkfoot .ital').textContent = PUSH[ui.push % PUSH.length]; },
  nshow(e) { ui.nshow = e.dataset.id; paint(); }, nlater(e) { undoable('Back tomorrow', [e.dataset.id], () => edit(e.dataset.id, { due: C.add(today, 1) })); },
  nrev(e) { const n = get(e.dataset.id); if (!n) return; const had = e.dataset.v === '1', lvl = had ? Math.min(GAPS.length, (n.lvl || 0) + 1) : 0, due = lvl < GAPS.length ? C.add(today, GAPS[lvl]) : ''; ui.nshow = ''; undoable(due ? (had ? 'Good. ' : 'It ') + (had ? 'Back ' : 'comes back ') + inl(due) : 'You know this one. It will not come back.', [n.id], () => edit(n.id, { lvl, due })); },
  nback(e) { const n = get(e.dataset.id); if (n) edit(n.id, n.due ? { due: '' } : { due: C.add(today, 1), lvl: 0 }); paint(); },
  naside(e) { flush(); const n = get(e.dataset.id); if (!n) return; edit(n.id, { due: n.due && e.dataset.v !== 'go' ? '' : C.add(today, 1) }); if (e.dataset.v === 'go') location.hash = 'notes'; else paint(); toast(n.due && e.dataset.v !== 'go' ? 'It is open again' : 'Set aside. It is back on Today tomorrow.'); },
  nstart(e) {
    flush(); const n = get(e.dataset.id); if (!n) return; const v = e.dataset.v, step = (n.step || '').trim() || (noteSteps(n.id).length ? '' : n.type === 'read' ? (n.use || '').trim() : ''); if (!step) { const i = view.querySelector('[data-p=step]'); i.focus(); return toast('Write the step first.'); }
    const date = v === '1' ? C.add(today, 1) : today, old = v === 'one' ? oneOf(today) : null, id = 'task:' + uid();
    undoable(v === 'one' ? 'Set as today’s one thing' : 'On ' + (v === '1' ? 'tomorrow’s' : 'today’s') + ' list', [n.id, id, ...(old ? [old.id] : [])], () => { if (old) edit(old.id, { slot: 'top' }); put({ id, kind: 'task', title: step.slice(0, 300), date, slot: v === 'one' ? 'one' : 'top', done: false, order: nextOrder(), noteId: n.id }); edit(n.id, { status: 'started', step: '', due: n.type === 'read' ? n.due : '' }); });
  },
  nstatus(e) { const n = get(e.dataset.id); if (n) undoable(e.dataset.v === 'done' ? 'Done' : e.dataset.v === 'away' ? 'Put away' : 'Open again', [n.id], () => edit(n.id, { status: e.dataset.v, due: e.dataset.v ? '' : n.due })); },
  ndel(e) { const n = get(e.dataset.id); if (!n) return; location.hash = 'notes'; undoable('Note deleted', [n.id], () => drop(n.id)); },
  ngoal(e) { flush(); const n = get(e.dataset.id), id = 'goal:' + uid(); if (n) undoable('Goal for ' + Q(C.quarter(today)), [id], () => put({ id, kind: 'goal', title: noteName(n), quarter: C.quarter(today), next: (n.step || '').trim(), done: false, order: Date.now() })); },
  nask(e) { flush(); const n = get(e.dataset.id); if (!n || !meta.ag) return; const o = agAsk(), id = uid().slice(0, 36); AG.save({ seen: o.seen, asks: { ...o.asks, [id]: { id, at: Date.now(), text: ('Dig into this ' + (NT[n.type] || 'note').toLowerCase() + ' of mine. Tell me what already exists, what the evidence says, what I am missing, and the best first step.\n\n' + noteName(n) + (n.text && n.text !== noteName(n) ? '\n' + n.text : '') + (n.src ? '\nFrom: ' + n.src : '')).slice(0, 2000) } } }); toast('Sent to your agents. The answer shows up in Agents.'); },
  nclock(e) { flush(); armSound(); const n = get(e.dataset.id); T.start(20, null, noteName(n)); },
  statdel(e) { closeSheet(); undoable('Number deleted', [e.dataset.id], () => drop(e.dataset.id)); AG.log(); },
  edit() { closeSheet(); ui.edit = true; if (page() !== 'home' && page() !== 'today') location.hash = 'today'; else { paint(); scrollTo(0, 0); } }, editdone() { flushLook(); ui.edit = false; paint(); toast('Saved'); },
  lkset(e) { setLook({ [e.dataset.id]: e.dataset.v }); paint(); reSheet(); }, lkcard(e) { setCard(e.dataset.id, { color: e.dataset.v }); paint(); reSheet(); }, lkhide(e) { const k = e.dataset.id; setCard(k, { off: !look().cards[k].off }); closeSheet(); paint(); },
  lkdoor(e) { const s = look(); setLook({ home: { ...s.home, [e.dataset.id]: { ...s.home[e.dataset.id], color: e.dataset.v } } }); paint(); reSheet(); }, lkflip() { const s = look(); setLook({ home: { ...s.home, flip: !s.home.flip } }); paint(); },
  lktab(e) { const s = look(), k = e.dataset.id; setLook({ tabs: s.tabs.includes(k) ? s.tabs.filter(x => x !== k) : [...s.tabs.slice(0, 2), k] }); paint(); reSheet(); },
  lkreset() { closeSheet(); undoable('Back to how it came', ['look:main'], () => drop('look:main')); },
  async stcopy(e) { const b = e.dataset.v === 'brief'; try { await navigator.clipboard.writeText(b ? stBrief() : stPart(stIdea(), 'caption')); toast(b ? 'Brief copied. Paste it in Claude with your clips.' : 'Caption copied.'); } catch (x) { toast('Copying was blocked. Try again.'); } },
  agnow() { AG.run(true); }, agall() { ui.agAll = true; paint(); }, agback(e) { const o = agAsk(), q = o.asks[e.dataset.id]; if (q) AG.save({ seen: o.seen, asks: { ...o.asks, [q.id]: { id: q.id, at: q.at, gone: true } } }); paint(); },
  agoff() { ['ag', 'agFeed', 'agAsk', 'agDirty', 'agAt', 'logAt', 'logDirty'].forEach(k => setMeta(k, null)); ui.agOpen = null; AG.msg = ''; paint(); toast('Disconnected here. The agents keep running.'); },
  skip(e, ev) { ev.preventDefault(); view.focus(); },
  more() { openSheet('more'); }, closesheet() { closeSheet(); }, toastact() { $('#toast').hidden = true; const f = toastFn; toastFn = null; if (f) f(); },
  sheet(e) { openSheet(e.dataset.v, { id: e.dataset.id || '', date: e.dataset.date || '' }); },
  done(e) {
    const t = get(e.dataset.id); if (!t) return; const on = !t.done, g = t.goalId && get(t.goalId); edit(t.id, { done: on, doneAt: on ? Date.now() : 0 });
    if (on && g && g.next && g.next === t.title) { edit(g.id, { next: '' }); toast('Done. What is next for ' + g.title + '?', 'Set it', () => openSheet('goal', { id: g.id })); }
    if (on && t.noteId && get(t.noteId) && !(g && g.next)) { const n = get(t.noteId); toast('Done. What is next for ' + noteName(n).slice(0, 40) + '?', 'Set it', () => { location.hash = 'notes/' + encodeURIComponent(n.id); }); }
    paint(); reSheet();
  },
  tick(e) { const id = 'tick:' + today + ':' + e.dataset.id; if (get(id)) drop(id); else put({ id, kind: 'tick', date: today, ritualId: e.dataset.id }); paint(); },
  vote(e) { toggleVote(e.dataset.id, e.dataset.date); paint(); reSheet(); },
  bump(e) { const g = get(e.dataset.id), n = +e.dataset.v; if (g && (n > 0 || countOf(g) > 0)) bump(g.id, n); paint(); },
  startpick(e) { const f = dlg.querySelector('form'); f.elements.title.value = e.dataset.v; f.requestSubmit(); }, closeday(e) { setMeta('closedDay', e.dataset.date); closeSheet(); paint(); toast('Day closed.'); },
  away(e) { closeSheet(); undoable('Put away. Its checks are kept.', [e.dataset.id], () => edit(e.dataset.id, { archived: true })); },
  unaway(e) { closeSheet(); if (idents().length < MAXID) edit(e.dataset.id, { archived: false }); paint(); },
  delident(e) { const id = e.dataset.id, l = [...votesOf(id), ...all('bump').filter(b => b.identityId === id)].map(r => r.id); closeSheet(); undoable('Identity deleted', [id, ...l], () => write([id, ...l].map(x => ({ id: x, kind: recs.get(x).kind, deleted: true })))); },
  legacy() { const d = legacy(); if (d) openSheet('legacy', { data: d }); else toast('Nothing to bring in.'); },
  legacyno() { closeSheet(); setMeta('idImport', meta.idImport || 'skipped'); paint(); toast('It stays in Settings, under Backup.'); },
  legacyin() { const d = sheet && sheet.args.data; closeSheet(); if (d) bringIn(d); },
  fullday() { ui.fullDay = !ui.fullDay; paint(); }, moretops() { ui.moreTops = true; paint(); },
  settype(e) { put({ id: 'day:' + e.dataset.date, kind: 'day', date: e.dataset.date, type: e.dataset.id }); ui.moreTops = false; closeSheet(); paint(); },
  carry(e) {
    const t = get(e.dataset.id), v = e.dataset.v; if (!t) return;
    if (v === 'drop') drop(t.id); else if (v === 'done') edit(t.id, { done: true, doneAt: C.toDate(t.date).getTime() });
    else move(t, v === 'today' ? today : '');
    paint(); if (leftovers().length) reSheet(); else closeSheet();
  },
  choose(e) { const t = get(e.dataset.id); if (t) toSlot(t, e.dataset.v); closeSheet(); paint(); },
  choosegoal(e) { const g = get(e.dataset.id); if (g) newTask(g.next, e.dataset.v, { goalId: g.id }); closeSheet(); paint(); },
  goalone(e) { const g = get(e.dataset.id); if (!g) return; if (!g.next) { openSheet('goal', { id: g.id }); const f = dlg.querySelector('[name=next]'); if (f) f.focus(); return; } const t = all('task').find(x => x.goalId === g.id && x.title === g.next && !x.done); if (t) toSlot(t, 'one'); else newTask(g.next, 'one', { goalId: g.id }); paint(); toast('Set as today’s one thing.', 'See today', () => { location.hash = 'today'; }); },
  goaldone(e) { const g = get(e.dataset.id); edit(g.id, { done: !g.done }); closeSheet(); paint(); },
  delgoal(e) { const id = e.dataset.id, l = all('task').filter(t => t.goalId === id); closeSheet(); undoable('Goal deleted. Its tasks are kept.', [id, ...l.map(t => t.id)], () => { drop(id); l.forEach(t => edit(t.id, { goalId: '' })); }); },
  tomorrow(e) { const t = get(e.dataset.id); closeSheet(); undoable('Moved to tomorrow', [t.id], () => move(t, C.add(today, 1))); },
  deltask(e) { closeSheet(); undoable('Task deleted', [e.dataset.id], () => drop(e.dataset.id)); },
  del(e) { closeSheet(); undoable('Deleted', [e.dataset.id], () => drop(e.dataset.id)); },
  delev(e) { closeSheet(); undoable('Event deleted', [e.dataset.id], () => drop(e.dataset.id)); },
  skipday(e) { const v = get(e.dataset.id), d = e.dataset.date; closeSheet(); undoable('Skipped ' + dayName(d), [v.id], () => edit(v.id, { skip: [...(v.skip || []), d] })); },
  ics(e) { const v = get(e.dataset.id); saveFile((v.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'event') + '.ics', 'text/calendar', C.ics(v)); },
  shift(e) { reorder(e.dataset.id, +e.dataset.v); closeSheet(); paint(); },
  slot(e) { const d = meta.sbCache && meta.sbCache.days[e.dataset.date], s = d && d.slots[+e.dataset.id]; if (!s) return; if (s.who.length === 1) location.hash = 'clients/' + encodeURIComponent(refOf(s.who[0])); else openSheet('slot', { title: C.clock(s.t) || 'Who is in', who: s.who }); },
  inopen(e) { ui.inbox = e.dataset.id; paint(); }, indrop(e) { $('#filed').hidden = true; undoable('Deleted', [e.dataset.id], () => drop(e.dataset.id)); },
  file(e) { fileAs(e.dataset.id, e.dataset.v); },
  whopick(e) { const w = SB.names().find(x => x.id === e.dataset.v); if (w) saveClientNote(e.dataset.id, w); },
  focusone(e) { armSound(); const o = oneOf(today); T.start(+e.dataset.v || 25, o && !o.done ? o : topsOf(today).find(t => !t.done) || null); location.hash = 'lock'; },
  ftask(e) { ui.focusTask = e.dataset.id; paint(); }, flen(e) { ui.len = +e.dataset.v; paint(); },
  tstart(e) { armSound(); T.start(+e.dataset.v, get(e.dataset.id)); }, tpause() { T.pause(); }, tresume() { armSound(); T.resume(); }, tfinish() { T.finish(); }, tcancel() { const t = meta.timer; closeSheet(); setMeta('timer', null); paint(); toast('Discarded', 'Undo', () => { setMeta('timer', t); paint(); }); },
  exopen(e) { const l = e.dataset.id && get(e.dataset.id); startEx(l, e.dataset.v); },
  exname(e) { readEx(); ui.ex.name = e.dataset.v; const p = exLog(ui.ex.name)[0]; if (p) { ui.ex.mode = p.mode === 'dist' ? 'dist' : 'load'; if (p.mode === 'dist') { ui.ex.unit = p.unit; ui.ex.dist = ui.ex.dist || (p.dist ? num(p.dist) : ''); } } openSheet('ex'); },
  exmode(e) { readEx(); ui.ex.mode = e.dataset.v; reSheet(); },
  exset() { readEx(); const l = ui.ex.sets[ui.ex.sets.length - 1]; ui.ex.sets.push({ reps: l.reps, weight: l.weight }); reSheet(); const f = dlg.querySelector('[data-set="' + (ui.ex.sets.length - 1) + '"][data-k=weight]'); if (f) { f.focus(); f.select(); } },
  exdel(e) { readEx(); ui.ex.sets.splice(+e.dataset.v, 1); reSheet(); },
  pt(e) { const r = $('#read'); r.innerHTML = val(h`${e.dataset.v}<b>${e.dataset.id}</b>`); view.querySelectorAll('.pt').forEach(p => p.classList.toggle('on', p === e)); },
  soapdone(e) { const x = get(e.dataset.id); if (x) edit(x.id, { done: !x.done }); paint(); }, smore() { ui.showSoap += 30; $('#slist').innerHTML = val(sList()); },
  jdrop(e) { undoable('Line deleted', [e.dataset.id], () => drop(e.dataset.id)); }, jmore() { ui.showPast += 30; $('#jlist').innerHTML = val(jList()); },
  closeweek(e) { flush(); const m = e.dataset.date; put({ kind: 'review', wins: '', ...get('review:' + m), id: 'review:' + m, week: m, closed: true }); paint(); toast('Week closed.'); }, reopen(e) { edit('review:' + e.dataset.date, { closed: false }); paint(); },
  units(e) { setCfg({ units: e.dataset.v }); paint(); },
  sbrefresh() { SB.refresh(true); }, sbforget() { SB.forget(); }, sblocal() { SB.link({ mode: 'local' }); },
  afterdone(e) { closeSheet(); if (get(e.dataset.id)) edit(e.dataset.id, { done: true, doneAt: Date.now() }); paint(); toast('Done. Nice work.', 'See today', () => { location.hash = 'today'; }); },
  again(e) { closeSheet(); armSound(); T.start(+e.dataset.v, get(e.dataset.id)); location.hash = 'lock'; }, rest(e) { closeSheet(); armSound(); T.rest(+e.dataset.v); location.hash = 'lock'; },
  noinstall() { setMeta('noInstall', true); closeSheet(); paint(); }, mhide() { setMeta('moneyHide', !meta.moneyHide); paint(); },
  billpaid(e) { const id = 'paid:' + e.dataset.date + ':' + e.dataset.id, b = get(e.dataset.id); if (get(id)) drop(id); else if (b) put({ id, kind: 'paid', date: e.dataset.date, paidOn: today, billId: b.id, title: b.title, amount: b.amount }); paint(); },
  async pair() { const y = meta.sync, link = location.origin + location.pathname + '#connect/' + encodeURIComponent(y.url.replace(/^https:\/\//, '')) + '/' + y.code; if (matchMedia('(pointer:coarse)').matches && navigator.share) { try { await navigator.share({ title: 'First Light setup link', text: link }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(link); toast('Setup link copied. Paste it under Sync on your other device.'); } catch (e) { ui.code = true; paint(); toast('Copy the code below instead.'); } },
  syncnow() { Sync.run(true); }, syncoff() { Sync.stop(''); paint(); toast('Sync is off. Everything stays on this device.'); }, showcode() { ui.code = !ui.code; paint(); },
  async copycode() { try { await navigator.clipboard.writeText(meta.sync.code); toast('Code copied'); } catch (e) { toast('Press and hold the code to copy it.'); } },
  export() { const live = [...recs.values()].filter(r => !r.deleted); saveFile('day-sheet-' + today + '.json', 'application/json', JSON.stringify({ app: 'daily', type: 'backup', v: 1, exported: new Date().toISOString(), records: live }, null, 1)).then(ok => { if (ok) { setMeta('lastBackup', Date.now()); later(); } }); },
  import() { $('#imp').click(); },
  movepass() { const f = dlg.querySelector('form'); f.elements.pass.value = C.newCode().slice(6, 26).match(/.{5}/g).join('-'); $('#moveerr').textContent = 'Write this down before you go on.'; },
  async movesend() { if (await saveFile('day-sheet-move-' + today + '.json', 'application/json', ui.move)) { setMeta('lastBackup', Date.now()); ui.move = ''; closeSheet(); toast('Check that you can see the file before you move on.'); } },
  async movego() { const d = ui.moveIn; ui.moveIn = null; closeSheet(); if (d) toast(await Move.bring(d)); paint(); },
  impmerge() { const l = ui.imp; closeSheet(); const w = l.filter(r => { const p = C.pick(recs.get(r.id), r); return p === r && !C.same(recs.get(r.id), r); }); mergeIn(w); setMeta('dirty', true); Sync.soon(); paint(); toast(w.length ? plural(w.length, 'item') + ' added or updated' : 'Everything in that file is already here.'); },
  impreplace() { const ids = new Set(ui.imp.map(r => r.id)), other = [...recs.values()].filter(r => !r.deleted && !ids.has(r.id)); closeSheet(); const l = ui.imp; undoable('Restored from the file', [...ids, ...other.map(r => r.id)], () => write([...l, ...other.map(r => ({ id: r.id, kind: r.kind, deleted: true }))])); },
  update() { flush(); if (waiting) { reloading = true; waiting.postMessage('use-new-version'); } else location.reload(); }
};
function startEx(l, name) { const p = !l && name ? exLog(name)[0] : null, m = l || p; ui.ex = { id: l ? l.id : '', name: l ? l.name : name || '', mode: m && m.mode === 'dist' ? 'dist' : 'load', sets: l && l.sets && l.sets.length ? l.sets.map(s => ({ reps: s.reps ? num(s.reps) : '', weight: s.weight ? num(s.weight) : '' })) : [{ reps: '', weight: '' }], dist: m && m.dist ? num(m.dist) : '', unit: m && m.mode === 'dist' && m.unit || 'yd', secs: l && l.secs ? time(l.secs).replace(' s', '') : '', note: l ? l.note || '' : '', date: l ? l.date : today, at: l ? l.at : 0, lunit: l ? l.unit : '' }; openSheet('ex'); }
function readEx() { const f = dlg.querySelector('form'), x = ui.ex; if (!f) return; ['name', 'note', 'date', 'dist', 'unit', 'secs'].forEach(k => { if (f.elements[k]) x[k] = f.elements[k].value; }); dlg.querySelectorAll('[data-set]').forEach(i => { if (x.sets[+i.dataset.set]) x.sets[+i.dataset.set][i.dataset.k] = i.value.replace(',', '.'); }); }

function newTask(title, slot, o) { title = String(title || '').trim(); if (!title) return null; const t = add('task', { title, date: today, slot: '', done: false, order: nextOrder(), ...o }); if (slot) toSlot(t, slot); return t; }
function toSlot(t, slot) { const old = slot === 'one' && oneOf(today); if (old && old.id !== t.id) edit(old.id, { slot: 'top' }); edit(t.id, { ...moveTo(t, today), slot }); }
const moveTo = (t, to) => t.date && t.slot && (!to || to > t.date) ? { date: to, moves: [...(t.moves || []), { from: t.date, to }] } : { date: to };
function move(t, to) { let slot = to ? t.slot : ''; if (to && slot === 'one' && oneOf(to) && oneOf(to).id !== t.id) slot = 'top'; if (to === today && !slot && t.date < today) slot = t.slot; edit(t.id, { ...moveTo(t, to), slot }); }
function reorder(id, by1) { const l = topsOf(today), i = l.findIndex(t => t.id === id), j = i + by1; if (i < 0 || j < 0 || j >= l.length) return; const ids = l.map(t => t.id); ids.splice(j, 0, ids.splice(i, 1)[0]); setOrder(ids); }
function setOrder(ids) { const o = ids.map(id => get(id).order || 0).sort((a, b) => a - b); for (let i = 1; i < o.length; i++) if (o[i] <= o[i - 1]) o[i] = o[i - 1] + 1; const ch = ids.map((id, i) => ({ ...get(id), order: o[i] })).filter(t => t.order !== get(t.id).order); if (ch.length) write(ch); }

/* bring in the older Identity page. Only fills gaps: nothing already here is overwritten */
function bringIn(o) {
  const { records, away } = C.identityRecords(o, today, MAXID - idents().length, PROMPTS), use = [];
  records.forEach(r => {
    if (get(r.id)) { if (r.kind === 'journal' && get(r.id).text && get(r.id).text !== r.text) { const id = 'jline:imp-' + r.date + '-' + r.p; if (!get(id)) use.push({ id, kind: 'jline', updatedAt: r.updatedAt, date: r.date, text: r.q + ': ' + r.text, at: C.toDate(r.date).getTime() }); else return; } if (r.kind !== 'journal' || !get(r.id).text) { if (r.kind === 'journal' || (r.kind === 'first' && !get(r.id).text) || (r.kind === 'plan' && !get(r.id).block && !get(r.id).then)) use.push(r); } return; }
    if (r.kind === 'task' && r.slot === 'one') { const cur = oneOf(r.date); if (cur) { if (cur.title.trim().toLowerCase() === r.title.toLowerCase()) return; r = { ...r, slot: 'top' }; } }
    use.push(r);
  });
  const line = o.line && !cfg().line, fresh = use.filter(r => !recs.has(r.id)), again = use.filter(r => recs.has(r.id)), ids = [...use.map(r => r.id), ...(line ? ['settings:main'] : [])];
  const kept = away ? ' ' + away + ' put away, since three is the limit.' : '';
  if (!ids.length) { setMeta('idImport', 'done'); paint(); return toast('Everything from it is already here.'); }
  undoable('Brought in ' + plural(use.length, 'item') + '.' + kept, ids, () => { mergeIn(fresh.map(C.clean).filter(Boolean)); if (again.length) write(again); if (line) setCfg({ line: o.line }); setMeta('dirty', true); Sync.soon(); });
  setMeta('idImport', 'done'); paint();
}

/* turn an inbox line into something */
function fileAs(id, as) {
  const x = get(id); if (!x) return; const p = read(x.text), title = (p.title || x.text) + (p.title && p.tag && p.tag.toLowerCase() !== 'client' ? ' (' + p.tag[0].toUpperCase() + p.tag.slice(1) + ')' : ''); $('#filed').hidden = true;
  if (as === 'cnote') { const w = p.tag && p.tag.toLowerCase() !== 'client' ? SB.find(p.tag) : null; if (!w) return openSheet('who', { id, tag: p.tag && p.tag.toLowerCase() !== 'client' ? p.tag[0].toUpperCase() + p.tag.slice(1) : '' }); return saveClientNote(id, w); }
  const kind = as === 'idea' || as === 'read' ? 'note' : as, made = kind + ':' + uid(); let msg = '', o = null;
  if (kind === 'note') { o = newNote(as, x.text); msg = as === 'idea' ? 'In Notes, under Ideas' : 'In Notes. You get asked about it tomorrow.'; }
  if (as === 'task') { o = { title, date: p.date, slot: '', done: false, order: nextOrder() }; msg = 'Task' + (p.date ? ' for ' + inl(p.date) : ' added, no date'); }
  if (as === 'event') { o = { title, date: p.date || today, time: p.time, end: p.end, repeat: '' }; msg = 'Event ' + inl(o.date) + (p.time ? ' at ' + C.clock(p.time) : ', all day'); }
  if (as === 'goal') { o = { title: x.text.trim(), quarter: C.quarter(today), next: '', done: false, order: Date.now() }; msg = 'Goal for ' + Q(o.quarter); }
  if (as === 'jline') { o = { text: x.text.trim(), date: today, at: Date.now() }; msg = 'Added to today’s journal'; }
  if (as === 'spend') { if (!p.spent) return; o = { ...p.spent, date: today, at: Date.now() }; msg = usd(o.amount, true) + ' under ' + o.cat; }
  undoable(msg, [id, made], () => { put({ id: made, kind, ...o }); drop(id); });
}
function saveClientNote(id, w) { const x = get(id); if (!x) return closeSheet(); const p = read(x.text), made = 'cnote:' + uid(), text = p.tag ? x.text.replace(/(^|\s)#[\p{L}][\p{L}\p{N}_'’-]*/u, ' ').replace(/\s+/g, ' ').trim() || x.text : x.text; closeSheet(); undoable('Note saved for ' + w.name, [id, made], () => { put({ id: made, kind: 'cnote', athId: w.id || '', name: w.name, text, date: today, at: Date.now() }); drop(id); }); }

const amt = (d, f) => { const v = C.cents(d.get('amount')); if (v > 0) return v; f.querySelector('[data-err]').textContent = 'Write the amount like 14 or 14.50.'; return 0; };
const F = {
  aglink(d, f) { const ok = AG.link(d.get('link')); if (ok) f.reset(); paint(); },
  agask(d, f) { const q = (d.get('q') || '').trim(); if (!q) return; const id = 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), o = agAsk(); f.reset(); AG.save({ seen: o.seen, asks: { ...o.asks, [id]: { id, at: Date.now(), text: q } } }); paint(); toast('Sent to the Front Desk.'); },
  start(d) {
    const title = (d.get('title') || '').trim(); flush();
    if (title && !oneOf(today)) { const k = title.toLowerCase(), t = openTasks().find(x => x.title.trim().toLowerCase() === k && (!x.date || x.date <= today)), g = all('goal').find(x => !x.done && (x.next || '').trim().toLowerCase() === k); if (t) toSlot(t, 'one'); else newTask(title, 'one', g ? { goalId: g.id } : {}); }
    if (!get('plan:' + today)) put({ id: 'plan:' + today, kind: 'plan', date: today, block: '', then: '' });
    closeSheet(); paint();
  },
  reset(d) {
    const step = d.get('step').trim(); if (!step) return; const o = topsOf(today).reduce((m, t) => Math.min(m, t.order || 0), nextOrder()) - 1, t = add('task', { title: step, date: today, slot: 'top', done: false, order: o });
    add('reset', { date: today, what: d.get('what').trim(), teach: d.get('teach').trim(), step, taskId: t.id }); closeSheet(); paint(); toast('Saved. Your step is first on today’s list.', page() === 'today' ? '' : 'See today', () => { location.hash = 'today'; });
  },
  ident(d, f) {
    const s = k => String(d.get(k) || '').replace(/\s+/g, ' ').trim(), o = { who: stop(s('who').replace(/^i\s*(?:am|['’]m)\s+/i, '')), proof: s('proof'), goal: s('goal'), target: Math.max(0, Math.round(+d.get('target') || 0)), by: C.isDate(d.get('by')) ? d.get('by') : '', when: s('when').replace(/^when\s+/i, '').replace(/[.,]+$/, ''), then: stop(s('then').replace(/^i\s*(?:will|['’]ll)\s+/i, '')), auto: !!d.get('auto') }, n = Math.max(0, Math.round(+d.get('count') || 0)); if (!o.who || !o.proof) return;
    if (f.dataset.id) { const g = get(f.dataset.id); if (!g) return closeSheet(); const c = countOf(g); edit(g.id, o); if (String(d.get('count')).trim() !== '' && n !== c) bump(g.id, n - c); }
    else { if (idents().length >= MAXID) { closeSheet(); return toast('Three is the limit. Put one away first.'); } add('identity', { ...o, base: n, archived: false, order: Date.now() }); }
    closeSheet(); paint();
  },
  newtask(d, f) { const t = d.get('title').trim(); if (!t) return; newTask(t, f.dataset.v); closeSheet(); paint(); },
  task(d, f) {
    const t = f.dataset.id && get(f.dataset.id), title = d.get('title').replace(/\s+/g, ' ').trim(); if (!title) return; let date = d.get('date') || '', slot = d.get('slot'); if (slot && !date) date = today; const goalId = d.get('goalId') || '';
    if (slot === 'one') { const o = oneOf(date); if (o && (!t || o.id !== t.id)) edit(o.id, { slot: 'top' }); }
    if (t) edit(t.id, { title, slot, goalId, ...moveTo(t, date) }); else add('task', { title, date, slot, goalId, done: false, order: nextOrder() }); closeSheet(); paint();
  },
  event(d, f) {
    const o = { title: d.get('title').trim(), date: d.get('date'), time: d.get('time') || '', end: d.get('time') ? d.get('end') || '' : '', repeat: d.get('repeat'), until: d.get('repeat') ? d.get('until') || '' : '', notes: d.get('notes').trim() }; if (!o.title || !C.isDate(o.date)) return; if (o.until && o.until < o.date) o.until = '';
    if (f.dataset.id) { const old = get(f.dataset.id); edit(f.dataset.id, { ...o, skip: old && old.date === o.date && old.repeat === o.repeat ? old.skip || [] : [] }); } else add('event', o); closeSheet(); paint();
  },
  goal(d, f) { const o = { title: d.get('title').trim(), quarter: d.get('quarter'), next: d.get('next').trim() }; if (!o.title) return; if (f.dataset.id) edit(f.dataset.id, o); else add('goal', { ...o, done: false, order: Date.now() }); closeSheet(); paint(); },
  goaltask(d, f) { if (newTask(d.get('title'), '', { date: '', goalId: f.dataset.id })) { reSheet(); paint(); } },
  flog(d, f) { const o = { title: d.get('title').trim(), minutes: Math.round(+d.get('minutes')), date: d.get('date') }; if (!(o.minutes > 0) || !C.isDate(o.date)) return; if (f.dataset.id) edit(f.dataset.id, o); else add('focus', { ...o, taskId: '', at: Date.now() }); closeSheet(); paint(); },
  longrun(d) { const m = Math.round(+d.get('minutes')); if (m > 0) { closeSheet(); T.finish(m); } },
  dt(d, f) { put({ id: 'daytype:' + f.dataset.id, kind: 'daytype', n: +d.get('n'), focus: Math.max(0, Math.min(600, Math.round(+d.get('focus') || 0))), who: !!d.get('who') }); closeSheet(); paint(); },
  ritual(d, f) { const o = { name: d.get('name').trim(), types: d.getAll('types') }; if (!o.name) return; if (!o.types.length) return toast('Pick at least one kind of day.'); if (f.dataset.id) edit(f.dataset.id, o); else add('ritual', { ...o, order: Date.now() }); closeSheet(); paint(); },
  note(d) { const text = d.get('text').trim(), k = ui.nk; if (!text) return $('#nnew').focus(); const n = add('note', newNote(k, text, k === 'read' ? { src: (d.get('src') || '').trim(), page: (d.get('page') || '').trim() } : {})); ui.nd = k === 'read' ? { text: '', src: n.src, page: '' } : { text: '' }; LS.set('note.new', JSON.stringify(ui.nd)); if (document.activeElement) document.activeElement.blur(); paint(); toast(k === 'read' ? 'Saved. You get asked about it tomorrow.' : 'Saved', 'Open', () => { location.hash = 'notes/' + encodeURIComponent(n.id); }); },
  think(d) { const q = d.get('q').trim(); if (!q) return $('#tq').focus(); const n = add('note', newNote('thought', q)); location.hash = 'think/' + encodeURIComponent(n.id); },
  stat(d, f) { const text = d.get('text').trim(); if (!text) return; if (!/\d/.test(text)) return toast('Add the number too.'); if (f.dataset.id2) { edit(f.dataset.id2, { text, item: statItem(text), date: C.isDate(d.get('date')) ? d.get('date') : today }); closeSheet(); } else { f.reset(); document.activeElement.blur(); add('stat', addStat({ id: f.dataset.id, name: f.dataset.v }, text)); toast('Saved for ' + f.dataset.v); } AG.log(); paint(); },
  cnote(d, f) { const text = d.get('text').trim(); if (!text) return; f.reset(); document.activeElement.blur(); add('cnote', { athId: f.dataset.id, name: f.dataset.v, text, date: today, at: Date.now() }); paint(); toast('Note saved'); },
  cnedit(d, f) { const text = d.get('text').trim(); if (text) edit(f.dataset.id, { text }); closeSheet(); paint(); },
  who(d, f) { const n = d.get('name').trim(); if (n) saveClientNote(f.dataset.id, SB.find(n) || { id: '', name: n }); },
  ex() {
    readEx(); const x = ui.ex, err = m => { $('#exerr').textContent = m; }, name = x.name.trim(); if (!name) return err('Name the exercise.'); if (!C.isDate(x.date) || x.date > today) return err('Pick today or an earlier day.');
    const o = { name: exNames().find(n => exKey(n) === exKey(name)) || name, date: x.date, note: x.note.trim(), mode: x.mode, at: x.at || Date.now(), sets: [], dist: 0, secs: 0, unit: '' };
    if (x.mode === 'load') { const s = x.sets.map(v => ({ reps: Math.round(+v.reps || 0), weight: Math.max(0, +v.weight || 0), bad: isNaN(+v.reps) || isNaN(+v.weight) })); if (s.some(v => v.bad)) return err('Use numbers for weight and reps.'); o.sets = s.filter(v => v.reps > 0).map(({ reps, weight }) => ({ reps, weight })); if (!o.sets.length) return err('Add the reps for at least one set.'); o.unit = x.lunit || cfg().units; }
    else { const t = secs(x.secs), d = +String(x.dist).replace(',', '.') || 0; if (isNaN(t)) return err('Write time like 7:30, or 1.72 for seconds.'); if (!t && !(d > 0)) return err('Add a distance, a time, or both.'); o.dist = Math.max(0, d); o.secs = t; o.unit = x.unit; }
    if (x.id) edit(x.id, o); else add('lift', o); closeSheet(); paint();
  },
  pay(d, f) {
    const v = C.cents(d.get('amount')), al = String(d.get('already') || '').trim() ? C.cents(d.get('already')) : 0, anchor = d.get('anchor'), bad = m => { f.querySelector('[data-err]').textContent = m; }; if (!(v > 0)) return bad('Write the amount like 1850 or 1850.25.'); if (isNaN(al)) return bad('Write what you spent like 240 or 240.50.'); if (!C.isDate(anchor) || anchor > today) return bad('Pick your last payday, today or earlier.');
    const m = { every: d.get('every'), anchor }, p = C.payPeriod(m, today), id = 'income:pay:' + p.start; if (!C.EVERY[m.every]) return;
    all('income').filter(x => x.pay && x.date >= p.start && x.id !== id).forEach(x => drop(x.id));
    put({ id: 'money:main', kind: 'money', amount: v, ...m, since: p.start }); put({ id, kind: 'income', date: p.start, amount: v, note: 'Paycheck', pay: true });
    if (al > 0) add('spend', { date: p.start, amount: al, cat: 'Other', note: 'Before I started logging', at: Date.now() }); closeSheet(); paint();
  },
  spend(d, f) { const o = amt(d, f); if (!o || !C.isDate(d.get('date'))) return; const x = { amount: o, cat: d.get('cat') || 'Other', note: d.get('note').trim(), date: d.get('date') }; if (f.dataset.id) edit(f.dataset.id, x); else add('spend', { ...x, at: Date.now() }); closeSheet(); paint(); },
  income(d, f) { const o = amt(d, f); if (!o || !C.isDate(d.get('date'))) return; const x = { amount: o, note: d.get('note').trim(), date: d.get('date') }; if (f.dataset.id) edit(f.dataset.id, x); else add('income', { ...x, pay: false, at: Date.now() }); closeSheet(); paint(); },
  bill(d, f) { const o = amt(d, f); if (!o || !C.isDate(d.get('date'))) return; const x = { title: d.get('title').trim(), amount: o, date: d.get('date'), repeat: d.get('repeat') }; if (!x.title) return; if (f.dataset.id) edit(f.dataset.id, x); else add('bill', x); closeSheet(); paint(); },
  pot(d, f) { const o = amt(d, f); if (!o) return; const x = { title: d.get('title').trim(), target: o, by: d.get('by') || '' }; if (!x.title) return; if (f.dataset.id) edit(f.dataset.id, x); else add('pot', { ...x, order: Date.now() }); closeSheet(); paint(); },
  potadd(d, f, way) { const o = amt(d, f); if (!o) return; const n = way === '-1' ? -o : o; if (n < 0 && potSum(f.dataset.id) + n < 0) { f.querySelector('[data-err]').textContent = 'There is only ' + usd(potSum(f.dataset.id), true) + ' in there.'; return; } add('potlog', { potId: f.dataset.id, amount: n, date: today, at: Date.now() }); closeSheet(); paint(); },
  brain(d) { const url = C.address(d.get('url')), code = d.get('code').trim(); if (!url) { SB.msg = 'The address needs to start with https://'; return paint(); } if (!code) { SB.msg = 'Enter the Second Brain code.'; return paint(); } SB.link({ mode: 'code', url, code }); },
  sync(d) { Sync.start(d.get('url'), d.get('code')); },
  async moveout(d, f) {
    const p = C.pass(d.get('pass')), say = m => { const e = $('#moveerr'); if (e) e.textContent = m; }; if (p.length < 12) return say('Use at least 12 characters.');
    const b = f.querySelector('.go'); if (b.disabled) return; b.disabled = true; say('Locking.');
    try { const t = await C.lock(Move.pack(), p); if (!await C.unlock(JSON.parse(t), p)) throw 0; ui.move = t; reSheet(); } catch (e) { say('The file could not be made on this device.'); b.disabled = false; }
  },
  async movein(d, f) {
    const b = f.querySelector('.go'), say = m => { const e = $('#moveerr'); if (e) e.textContent = m; }; if (b.disabled) return; b.disabled = true; say('Opening.');
    const x = await C.unlock(ui.moveFile, d.get('pass')); if (!x) { say('That passphrase does not open this file. Nothing was changed.'); b.disabled = false; return; }
    ui.moveIn = x; ui.moveFile = null; const y = x.meta || {}; openSheet('moveadd', { at: +x.at || Date.now(), live: x.records.filter(r => r && !r.deleted).length, here: [...recs.values()].filter(r => !r.deleted).length, sync: !!(y.sync && y.sync.on), sb: !!y.sb });
  }
};

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const f = A[b.dataset.a]; if (f) f(b, e); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (f.id === 'cap') return capture(); const d = new FormData(f); if (F[f.dataset.f]) F[f.dataset.f](d, f, e.submitter && e.submitter.value); });
document.addEventListener('keydown', e => {
  const g = e.target.closest && e.target.closest('[data-grip]');
  if (g && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); reorder(g.dataset.grip, e.key === 'ArrowUp' ? -1 : 1); paint(); }
  const p = e.target.closest && e.target.closest('.pt'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); A.pt(p); }
});
document.addEventListener('change', e => { const t = e.target;
  if (t.dataset.ch === 'week') { const w = [...cfg().week]; w[+t.dataset.id] = t.value; setCfg({ week: w }); }
  if (t.dataset.ch === 'prompt') { const p = [...cfg().prompts]; p[+t.dataset.id] = t.value.trim() || PROMPTS[+t.dataset.id]; setCfg({ prompts: p }); }
  if (t.dataset.ch === 'line') setCfg({ line: t.value.trim() });
  if (t.id === 'imp') readImport(t);
});

/* drag to reorder */
let dragging = null;
document.addEventListener('pointerdown', e => { const g = e.target.closest('[data-grip]'); if (!g || e.button > 0) return; const li = g.closest('.row'); dragging = { li, list: li.parentNode, moved: false }; try { g.setPointerCapture(e.pointerId); } catch (x) {} li.classList.add('drag'); });
document.addEventListener('pointermove', e => { if (!dragging) return; const { li, list } = dragging, over = [...list.querySelectorAll('.row')].find(r => { const b = r.getBoundingClientRect(); return e.clientY >= b.top && e.clientY <= b.bottom; }); if (over && over !== li) { const b = over.getBoundingClientRect(), down = li.compareDocumentPosition(over) & 4; if (down ? e.clientY > b.top + b.height / 2 : e.clientY < b.top + b.height / 2) { list.insertBefore(li, down ? over.nextSibling : over); dragging.moved = true; } } });
const endDrag = () => { if (!dragging) return; const d = dragging; dragging = null; d.li.classList.remove('drag'); if (d.moved) { const vis = [...d.list.querySelectorAll('[data-row]')].map(r => r.dataset.row), rest = topsOf(today).map(t => t.id).filter(i => !vis.includes(i)); setOrder([...vis, ...rest]); paint(); } };
document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);

/* moving whole cards while editing */
let moving = null;
document.addEventListener('pointerdown', e => { const g = e.target.closest('[data-cardgrip]'); if (!g || e.button > 0) return; e.preventDefault(); moving = { el: g.closest('.cd'), moved: false }; try { g.setPointerCapture(e.pointerId); } catch (x) {} moving.el.classList.add('drag'); });
document.addEventListener('pointermove', e => {
  if (!moving) return; const { el } = moving, cols = [...view.querySelectorAll('[data-side]')], col = cols.find(c => { const b = c.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right; }) || el.parentNode;
  const next = [...col.querySelectorAll('.cd')].filter(c => c !== el).find(c => { const b = c.getBoundingClientRect(); return e.clientY < b.top + Math.min(b.height / 2, 90); }) || null;
  if (el.parentNode !== col || el.nextElementSibling !== next) { col.insertBefore(el, next); moving.moved = true; }
  if (e.clientY < 90) scrollBy(0, -14); else if (e.clientY > innerHeight - 130) scrollBy(0, 14);
});
const saveOrder = () => { const s = look(), cards = { ...s.cards }, seen = []; view.querySelectorAll('[data-side]').forEach(c => c.querySelectorAll('.cd').forEach(x => { const k = x.dataset.card; seen.push(k); if (c.dataset.side) cards[k] = { ...cards[k], side: c.dataset.side }; })); setLook({ order: seen, cards }); };
const endMove = () => { if (!moving) return; const m = moving; moving = null; m.el.classList.remove('drag'); if (m.moved) { saveOrder(); paint(); } };
document.addEventListener('pointerup', endMove); document.addEventListener('pointercancel', endMove);
document.addEventListener('keydown', e => {
  const g = e.target.closest && e.target.closest('[data-cardgrip]'); if (!g || !/^Arrow/.test(e.key)) return; e.preventDefault(); const el = g.closest('.cd'), col = el.parentNode, k = g.dataset.cardgrip;
  if (e.key === 'ArrowUp' && el.previousElementSibling) col.insertBefore(el, el.previousElementSibling); else if (e.key === 'ArrowDown' && el.nextElementSibling) col.insertBefore(el.nextElementSibling, el);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const to = view.querySelector('[data-side=' + (e.key === 'ArrowLeft' ? 'l' : 'r') + ']'); if (!to || to === col) return; to.append(el); } else return;
  saveOrder(); paint(); const b = view.querySelector('[data-cardgrip="' + k + '"]'); if (b) b.focus();
});
/* names and colors typed while editing save as he types; the page behind catches up when he stops */
let lookT = 0, lookP = null;
function flushLook() { clearTimeout(lookT); const t = lookP; lookP = null; if (!t) return; const s = look(), v = t.value.trim(), { lk, id, p } = t.dataset; if (lk === 'card') { if (s.cards[id].name !== v) setCard(id, { name: v }); } else if (lk === 'accent') setLook({ accent: t.value }); else if (lk === 'line') setLook({ home: { ...s.home, line: v } }); else setLook({ home: { ...s.home, [id]: { ...s.home[id], [p]: v } } }); if (dlg.open) paint(); }
document.addEventListener('input', e => { const t = e.target; if (!t.dataset || !t.dataset.lk) return; if (lookP && lookP !== t) flushLook(); lookP = t; clearTimeout(lookT); lookT = setTimeout(flushLook, 350); });
document.addEventListener('focusout', e => { if (e.target === lookP) flushLook(); }); dlg.addEventListener('close', flushLook, true); window.addEventListener('pagehide', flushLook);

/* text that saves itself */
const pend = new Map(); let pendT = 0;
function autosave(el) {
  const { auto, date, p } = el.dataset, v = el.value;
  if (auto === 'journal') { const id = 'journal:' + date + ':' + p, o = get(id); if ((o ? o.text : '') === v) return; put({ id, kind: 'journal', date, p: +p, q: o && o.text ? o.q : cfg().prompts[+p], text: v }); }
  if (auto === 'soap') { const id = 'soap:' + date, o = get(id); if ((o && o[p] || '') === v) return; const n = { ref: '', s: '', o: '', a: '', p: '', done: false, ...o, id, kind: 'soap', date, [p]: v }; if (!['ref', 's', 'o', 'a', 'p'].some(k => n[k].trim())) drop(id); else put(n); }
  if (auto === 'first') { const id = 'first:' + date, o = get(id), t = v.trim(); if ((o ? o.text : '') !== t) put({ id, kind: 'first', date, text: t }); }
  if (auto === 'note') { const n = get(el.dataset.id); if (n && (n[p] || '') !== v) edit(n.id, { [p]: v }); }
  if (auto === 'plan') { const o = planOf(date), t = v.trim(); if ((o[p] || '') !== t) put({ block: '', then: '', ...o, id: 'plan:' + date, kind: 'plan', date, [p]: t }); }
  if (auto === 'wins') { const o = get('review:' + date); if ((o && o.wins || '') === v) return; put({ kind: 'review', closed: false, ...o, id: 'review:' + date, week: date, wins: v }); }
  if (auto === 'next') { const id = 'task:week:' + date + ':' + p, o = get(id), t = v.trim(); if ((o ? o.title : '') === t) return; if (!t) drop(id); else put({ date: '', slot: '', done: false, order: nextOrder(), ...o, id, kind: 'task', week: date, title: t }); }
}
const typed = () => { const l = [...pend.values()].map(t => ({ d: { ...t.dataset }, v: t.value })); if (l.length) LS.set('typing', JSON.stringify(l)); else LS.del('typing'); };
function replay() { let l = []; try { l = JSON.parse(LS.get('typing') || '[]'); } catch (e) {} if (Array.isArray(l)) l.forEach(x => { if (x && x.d && typeof x.v === 'string') try { autosave({ dataset: x.d, value: x.v }); } catch (e) {} }); LS.del('typing'); }
function flush() { clearTimeout(pendT); const l = [...pend.values()]; pend.clear(); l.forEach(autosave); if (l.length) LS.del('typing'); if (l.length) { if (dlg.open) stale = true; const s = $('#saved'); if (s) s.textContent = 'Saved.'; } }
document.addEventListener('input', e => { const t = e.target;
  if (t.tagName === 'TEXTAREA') grow(t);
  if (t.dataset.auto) { pend.set(keyOf(t), t); typed(); clearTimeout(pendT); pendT = setTimeout(flush, 400); }
  if (t.closest && t.closest('form[data-f=note]')) { const f = t.form; ui.nd = { text: f.elements.text.value, ...(f.elements.src ? { src: f.elements.src.value, page: f.elements.page.value } : {}) }; LS.set('note.new', JSON.stringify(ui.nd)); }
  if (t.id === 'nq') { ui.nq = t.value; $('#nlist').innerHTML = val(nList()); }
  if (t.id === 'sq') { ui.sq = t.value; $('#slist').innerHTML = val(sList()); }
  if (t.id === 'jq') { ui.q = t.value; $('#jlist').innerHTML = val(jList()); }
  if (t.id === 'exname') { ui.ex.name = t.value; const r = exLog(t.value).find(l => l.id !== ui.ex.id), n = exNames().filter(x => !t.value || (exKey(x).includes(exKey(t.value)) && exKey(x) !== exKey(t.value))).slice(0, 6); $('#exnames').innerHTML = val(n.map(x => h`<button type="button" class="pick" data-a="exname" data-v="${x}">${x}</button>`)); $('#exlast').innerHTML = val(r ? h`Last time, ${shortDate(r.date)}: <b>${liftText(r)}</b>` : t.value.trim() ? 'First time logging this.' : ''); }
});
document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.auto) flush(); });

/* ================= capture ================= */
const cap = $('#capText');
function capHint() { const p = read(cap.value), t = cap.value.trim() && !cap.value.includes('\n') ? hint(p) : '', e = $('#capHint'); e.hidden = !t; if (e.textContent !== t) e.textContent = t; }
function capture() {
  const lines = cap.value.split('\n').map(s => s.trim()).filter(Boolean); if (!lines.length) { cap.focus(); return; }
  const now = Date.now(), l = write(lines.map((text, i) => ({ id: 'inbox:' + uid(), kind: 'inbox', text: text.slice(0, 2000), at: now + lines.length - i })));
  const filed = l.map(x => { const m = /^(idea|read|reading|thought)\s*[:\-]\s*(.+)$/is.exec(x.text), s = m ? null : statOf(x.text); if (!m && !s) return null; const id = (m ? 'note:' : 'stat:') + uid(); return { x, id, rec: m ? { kind: 'note', ...newNote({ i: 'idea', r: 'read', t: 'thought' }[m[1][0].toLowerCase()], m[2]) } : { kind: 'stat', ...addStat(s.who, s.text) } }; }).filter(Boolean);
  cap.value = ''; LS.del('draft'); grow(cap); capHint(); cap.blur(); document.body.classList.remove('capping'); ui.inbox = 0;
  const f = $('#filed');
  if (filed.length) {
    f.hidden = true; const one1 = filed[0].rec; undoable(filed.length > 1 ? plural(filed.length, 'line') + ' filed' : one1.kind === 'stat' ? 'Saved for ' + one1.name : 'Saved as ' + (one1.type === 'read' ? 'a reading note' : one1.type === 'idea' ? 'an idea' : 'a thought'), filed.flatMap(y => [y.x.id, y.id]), () => filed.forEach(y => { put({ id: y.id, ...y.rec }); drop(y.x.id); }));
    if (filed.some(y => y.rec.kind === 'stat')) AG.log(); return;
  }
  if (page() === 'focus' || page() === 'lock') toast('Parked in your Inbox. Back to it.');
  else if (l.length === 1 && page() !== 'inbox') { const p = read(l[0].text); f.innerHTML = val(h`<div class="filedtop"><span>In your Inbox. Turn it into</span><button type="button" class="ib" data-a="filedx" aria-label="Leave it in the Inbox">${ic('close')}</button></div>${fileButtons(l[0].id, p)}`); f.hidden = false; clearTimeout(capture.t); capture.t = setTimeout(() => { if (!f.contains(document.activeElement)) f.hidden = true; }, 12000); }
  else if (l.length > 1) toast(l.length + ' lines saved to your Inbox');
  paint();
}
A.filedx = () => { $('#filed').hidden = true; };
document.addEventListener('input', e => { if (e.target.id === 'reel') LS.set('reel', e.target.value); });
cap.addEventListener('input', () => { LS.set('draft', cap.value); capHint(); });
cap.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); capture(); } if (e.key === 'Escape') cap.blur(); });
cap.addEventListener('focus', () => { document.body.classList.add('capping'); T.tick(); }); cap.addEventListener('blur', () => setTimeout(() => { document.body.classList.remove('capping'); T.tick(); }, 250));
(() => { const SR = window.SpeechRecognition || window.webkitSpeechRecognition, b = $('#capMic'); if (!SR) return; let r = null; b.hidden = false;
  b.addEventListener('click', () => { if (r) return r.stop(); try { r = new SR(); } catch (e) { b.hidden = true; return; } r.lang = navigator.language || 'en-US'; r.interimResults = true; const was = cap.value ? cap.value + ' ' : ''; b.classList.add('on'); b.setAttribute('aria-label', 'Stop dictating');
    r.onresult = e => { cap.value = was + [...e.results].map(x => x[0].transcript).join(''); LS.set('draft', cap.value); grow(cap); capHint(); }; r.onerror = e => { if (e.error !== 'aborted' && e.error !== 'no-speech') { b.hidden = true; toast('Dictation is not available here. Use the mic on your keyboard.'); } }; r.onend = () => { r = null; b.classList.remove('on'); b.setAttribute('aria-label', 'Dictate'); }; try { r.start(); } catch (e) { r = null; b.classList.remove('on'); } }); })();
/* keep the box above the phone keyboard */
if (window.visualViewport) { const f = () => { const k = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop); document.documentElement.style.setProperty('--kb', (k > 80 ? k : 0) + 'px'); }; visualViewport.addEventListener('resize', f); visualViewport.addEventListener('scroll', f); }

/* ================= files ================= */
async function saveFile(name, type, text) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
async function readImport(inp) {
  const f = inp.files[0]; inp.value = ''; if (!f) return; let d; try { d = JSON.parse(await f.text()); } catch (e) { return toast('That file could not be read as a backup.'); }
  if (d && (d.athletes || d.programs || d.sessions || (d.state && d.state.athletes))) return toast('That is a Second Brain file, not a First Light backup. Nothing was changed.');
  if (d && d.app === 'coachos-move') return toast('That is a Second Brain move file. Open it in Second Brain.');
  if (d && d.app === 'daily-move') { if (!await C.whole(d)) return toast('That file is damaged. Make a new one. Nothing was changed.'); ui.moveFile = d; return openSheet('movein'); }
  if (d && d.app !== 'daily') { const o = C.identityData(d); if (o) return openSheet('legacy', { data: o }); }
  if (!d || d.app !== 'daily' || !Array.isArray(d.records)) return toast('That is not a First Light backup. Nothing was changed.');
  const m = new Map(); d.records.map(C.clean).filter(r => r && !r.deleted).forEach(r => m.set(r.id, C.pick(m.get(r.id), r))); ui.imp = [...m.values()]; if (!ui.imp.length) return toast('That backup is empty.');
  openSheet('import', { n: ui.imp.length, when: typeof d.exported === 'string' && C.isDate(d.exported.slice(0, 10)) ? shortDate(d.exported.slice(0, 10)) : '' });
}
function mergeIn(list) { const ch = []; list.forEach(r => { const o = recs.get(r.id), w = C.pick(o, r); if (w !== o) { index(w); ch.push(w); } }); if (ch.length) { persist(ch); if (channel) channel.postMessage({ recs: ch }); } return ch.length; }

/* ================= move file: every record, deletions too, plus the settings a backup leaves out ================= */
const Move = {
  pack() { const m = {}; ['sync', 'sb', 'idImport', 'closedDay', 'moneyHide'].forEach(k => { if (meta[k]) m[k] = meta[k]; }); let page = null; try { if (meta.idImport !== 'done') page = localStorage.getItem(LEGACY); } catch (e) {} return { at: Date.now(), records: [...recs.values()], meta: m, draft: LS.get('draft') || '', page }; },
  async bring(d) {
    const list = d.records.map(C.clean).filter(Boolean), m = d.meta && typeof d.meta === 'object' ? d.meta : {}; mergeIn(list); paychecks();
    const y = m.sync, s = m.sb, sbCode = (meta.sb && meta.sb.code) || (s && s.code) || ''; let note = '';
    if (s && !meta.sb && (s.mode === 'local' || (s.mode === 'code' && C.address(s.url) && s.code && !C.CODE.test(String(s.code).trim().toLowerCase())))) await setMeta('sb', { mode: s.mode, url: C.address(s.url), code: s.mode === 'code' ? String(s.code) : '', ...(s.needCode ? { needCode: true } : {}) });
    if (y && C.CODE.test(y.code || '') && C.address(y.url) && !sameCode(y.code, sbCode) && !sameCode(y.code, localBrainCode())) {
      if (!meta.sync || (!meta.sync.on && !C.CODE.test(meta.sync.code || ''))) await setMeta('sync', { url: C.address(y.url), code: y.code, on: !!y.on, at: 0 }); else if (meta.sync.code !== y.code) note = ' This device kept its own sync code.';
    }
    if (m.moneyHide === true && meta.moneyHide === undefined) await setMeta('moneyHide', true);
    if (m.idImport && !meta.idImport) await setMeta('idImport', m.idImport); if (C.isDate(m.closedDay) && !meta.closedDay) await setMeta('closedDay', m.closedDay);
    if (d.draft && !cap.value && typeof d.draft === 'string') { cap.value = d.draft; LS.set('draft', d.draft); grow(cap); }
    try { if (typeof d.page === 'string' && !localStorage.getItem(LEGACY)) localStorage.setItem(LEGACY, d.page); } catch (e) {}
    setMeta('dirty', true);
    /* read it back from the database before saying it worked */
    let have = new Map(); try { (await DB.tx('records', 'readonly', q => q.getAll())).forEach(r => have.set(r.id, r)); } catch (e) {}
    const short = list.filter(r => { const h = have.get(r.id); return !h || h.updatedAt < r.updatedAt; }).length;
    Sync.run(); SB.maybe();
    return short ? plural(short, 'item') + ' did not save. Keep the file and try again.' : plural(list.filter(r => !r.deleted).length, 'item') + ' from the file are here.' + note;
  }
};

/* ================= sync: its own code, merge by record, never writes over anything that is not a First Light ================= */
const localBrainCode = () => { try { return (localStorage.getItem('fctsb_fct_sync_code') || '').trim(); } catch (e) { return ''; } };
const brainUrl = () => { try { return C.address(localStorage.getItem('fctsb_fct_sync_url') || ''); } catch (e) { return ''; } };
const sameCode = (a, b) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
async function fetchState(url, code) {     // GET only
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 25000);
  try { const r = await fetch(url + '/state?code=' + encodeURIComponent(code), { method: 'GET', cache: 'no-store', credentials: 'omit', signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
/* a big year is squeezed before it is sent, so it keeps fitting in one record on the server */
const PACK = 9e5, bytesOf = async s => new Uint8Array(await new Response(s).arrayBuffer());
async function pack(records) {
  const o = { app: 'daily', v: 1, records }, s = JSON.stringify(o); if (s.length < PACK || !window.CompressionStream) return s;
  const b = await bytesOf(new Blob([JSON.stringify(records)]).stream().pipeThrough(new CompressionStream('gzip'))); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return JSON.stringify({ app: 'daily', v: 2, z: btoa(t) });
}
async function unpack(d) {
  const st = d && typeof d === 'object' && d.state && typeof d.state === 'object' ? d.state : d; if (!st || st.app !== 'daily' || typeof st.z !== 'string') return d;
  const b = Uint8Array.from(atob(st.z), c => c.charCodeAt(0)); return { app: 'daily', v: 1, records: JSON.parse(new TextDecoder().decode(await bytesOf(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))))) };
}
const Sync = {
  msg: '', busy: false, again: false, t: 0, fails: 0, down: false,
  status() { const y = meta.sync; if (!y || !y.on) return 'Sync is off.'; if (!navigator.onLine) return meta.dirty ? 'Offline. Changes are waiting to sync.' : 'Offline. Everything is synced.'; if (Sync.down) return 'Could not reach the sync address. Changes are waiting.'; if (meta.dirty) return Sync.busy ? 'Syncing.' : 'Changes are waiting to sync.'; return y.at ? 'Synced ' + ago(y.at) + '.' : 'Not synced yet.'; },
  start(url, code) {
    const z = C.setup(url), k = C.setup(String(code || '').includes('#connect/') ? code : ''); url = z.url || k.url; code = z.code || k.code || String(code || '').trim().toLowerCase(); Sync.msg = '';
    if (!url) Sync.msg = 'That address did not work. Paste the whole setup link, or an address that starts with https://';
    else if (code && (sameCode(code, meta.sb && meta.sb.code) || sameCode(code, localBrainCode()))) Sync.msg = 'That is your Second Brain code. First Light needs its own, so nothing was connected.';
    else if (code && !C.CODE.test(code)) Sync.msg = 'That is not a First Light code. Copy it from Settings on your other device, or leave it empty to make a new one.';
    if (Sync.msg) return paint();
    const old = meta.sync && C.CODE.test(meta.sync.code || '') ? meta.sync.code : ''; setMeta('sync', { url, code: code || old || C.newCode(), on: true, at: 0 }); setMeta('dirty', true); ui.con = null; paint(); Sync.run(true);
  },
  short() { const y = meta.sync; return !y || !y.on ? ['only', 'Saved on this device only'] : !navigator.onLine ? ['off', 'Offline, saved here'] : Sync.down ? ['off', 'Saved here, still trying to sync'] : meta.dirty || Sync.busy ? ['wait', 'Saving to the cloud'] : y.at ? ['ok', 'Saved and synced'] : ['wait', 'Connecting']; },
  stop(why) { if (meta.sync) setMeta('sync', { ...meta.sync, on: false }); Sync.msg = why; clearTimeout(Sync.t); later(); },
  soon() { if (!meta.sync || !meta.sync.on) return; clearTimeout(Sync.t); Sync.t = setTimeout(() => Sync.run(), 1500); },
  async run(loud) {
    const y = meta.sync; if (!y || !y.on) return; if (Sync.busy) { Sync.again = true; return; } if (!navigator.onLine) { if (loud) { toast('You are offline. It will sync when you are back.'); } return later(); }
    if (!C.CODE.test(y.code) || sameCode(y.code, meta.sb && meta.sb.code) || sameCode(y.code, localBrainCode())) return Sync.stop('Sync stopped: the code matches Second Brain. Nothing was written.');
    Sync.busy = true; if (loud) later(); chip();
    try {
      const c = C.classify(await unpack(await fetchState(y.url, y.code)));                 // always look first
      if (c.type === 'coaching') return Sync.stop('Sync stopped: that code holds coaching data. Nothing was written to it.');
      if (c.type === 'foreign') return Sync.stop('Sync stopped: that code holds something that is not from First Light. Nothing was written to it.');
      if (c.type === 'moved') return Sync.stop('Sync stopped: that address says this code has moved. Nothing was written.');
      if (c.type !== 'ok' && c.type !== 'empty') throw new Error('unexpected reply');
      const got = mergeIn(c.records), rem = new Map(c.records.map(r => [r.id, r])), at = seq;
      if (recs.size !== rem.size || [...recs.values()].some(r => !C.same(rem.get(r.id), r))) await Sync.push(y, c.type);
      if (seq === at) { if (meta.dirty) await setMeta('dirty', false); } else Sync.again = true;
      Sync.fails = 0; Sync.down = false; Sync.msg = ''; if (meta.sync && meta.sync.on && meta.sync.code === y.code) setMeta('sync', { ...meta.sync, at: Date.now() }); if (got || page() === 'settings') later(); if (loud) toast('Synced');
    } catch (e) {
      Sync.down = true; Sync.fails++; clearTimeout(Sync.t); Sync.t = setTimeout(() => { if (!document.hidden) Sync.run(); }, Math.min(3e5, 15000 * 2 ** Math.min(Sync.fails, 5))); if (loud) toast('Could not reach the sync address. Your changes are safe here.'); if (page() === 'settings') later();
    } finally { Sync.busy = false; setTimeout(chip, 0); if (Sync.again) { Sync.again = false; Sync.soon(); } }
  },
  /* the only place this app writes to a server. It runs straight after a read that came back empty or as a First Light. */
  async push(y, seen) {
    if ((seen !== 'ok' && seen !== 'empty') || !C.CODE.test(y.code) || sameCode(y.code, meta.sb && meta.sb.code)) throw new Error('refused');
    const records = {}; recs.forEach((r, id) => { records[id] = r; });
    const r = await fetch(y.url + '/state?code=' + encodeURIComponent(y.code), { method: 'POST', signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined, credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: await pack(records) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
  }
};

const chipIn = () => { const [k, t] = Sync.short(); return h`<i class="dot ${k}"></i>${t}`; };
function chip() { document.querySelectorAll('[data-chip]').forEach(e => { const s = val(chipIn()); if (e.innerHTML !== s) e.innerHTML = s; }); const s = $('[data-sync]'); if (s && s.textContent !== Sync.status()) s.textContent = Sync.status(); }

/* ================= Second Brain: reads only ================= */
const LOCAL_BRAIN = 'fctsb_fct_brain_v1';
const SB = {
  msg: '', busy: false, roster: [],
  local() { try { return !!localStorage.getItem(LOCAL_BRAIN); } catch (e) { return false; } },
  names() { const m = new Map(); const c = meta.sbCache; (SB.roster.length ? SB.roster : c && c.roster || []).forEach(p => m.set(p.id, p)); if (c) Object.values(c.people).forEach(p => m.set(p.id, { id: p.id, name: p.name })); return [...m.values()].sort((a, b) => a.name < b.name ? -1 : 1); },
  find(n) { const L = SB.names().map(p => { const x = p.name.split(' '); return { first: x[0], last: x.slice(1).join(' '), p }; }), a = C.matchAthlete(L, n); if (a) return a.p; const k = all('cnote').find(x => exKey(x.name) === exKey(n)); return k ? { id: k.athId || '', name: k.name } : null; },
  link(o) {
    SB.msg = ''; if (o.mode === 'code' && (sameCode(o.code, meta.sync && meta.sync.code) || C.CODE.test(o.code.toLowerCase()))) { SB.msg = 'That is a First Light sync code. Enter the code from Second Brain instead.'; return paint(); }
    setMeta('sb', { mode: o.mode, url: o.url || '', code: o.code || '' }); SB.refresh(true, true);
  },
  forget() { setMeta('sb', null); setMeta('sbCache', null); SB.roster = []; SB.msg = ''; paint(); toast('Second Brain forgotten on this device.'); },
  async refresh(loud, first) {
    const s = meta.sb; if (!s || SB.busy || (s.needCode && !first)) return; if (s.mode === 'code' && !navigator.onLine) { if (loud) toast('You are offline. Showing what was last read.'); return; }
    SB.busy = true; if (loud) later(); let msg = '';
    try {
      let d; if (s.mode === 'local') { const v = localStorage.getItem(LOCAL_BRAIN); d = v ? JSON.parse(v) : {}; } else d = await fetchState(s.url, s.code);
      const c = C.classify(d); if (!meta.sb || meta.sb.code !== s.code) return;
      if (c.type === 'moved') { setMeta('sb', { ...s, needCode: true }); msg = 'Second Brain has a new code. Enter it in Settings to keep reading.'; }
      else if (c.type === 'coaching' && Array.isArray(c.state.athletes)) { const x = C.fromBrain(c.state, today); SB.roster = c.state.athletes.filter(a => a && a.id).map(a => ({ id: String(a.id), name: ((a.first || '') + ' ' + (a.last || '')).trim() })); setMeta('sbCache', { at: Date.now(), days: x.days, people: x.people, roster: SB.roster }); if (loud) toast('Second Brain is up to date'); }
      else if (c.type === 'ok') msg = 'That code belongs to First Light, not Second Brain.'; else msg = 'No coaching data was found there. Check the code.';
      if (msg && first && c.type !== 'moved') setMeta('sb', null);
    } catch (e) { msg = meta.sbCache ? 'Could not reach Second Brain. Showing what was last read.' : 'Could not reach Second Brain. Check the address and try again.'; if (first && !meta.sbCache) setMeta('sb', null); }
    finally { SB.busy = false; SB.msg = msg; later(); }
  },
  maybe() { const c = meta.sbCache; if (meta.sb && (!c || Date.now() - c.at > 6e5 || C.ymd(new Date(c.at)) !== today || !SB.roster.length)) SB.refresh(); }
};
window.addEventListener('storage', e => { if (e.key === LOCAL_BRAIN && meta.sb && meta.sb.mode === 'local') SB.refresh(); });

/* ================= agents: reads their feed, writes only this app's own list of requests ================= */
const AG = {
  msg: '', busy: false, again: false,
  link(t) { const l = C.agentLink(t); if (!l) { AG.msg = 'That is not an agents link. Copy the whole thing and paste it again.'; return false; } AG.msg = ''; setMeta('ag', l); AG.run(true); return true; },
  save(o) { setMeta('agAsk', o); setMeta('agDirty', true); AG.run(); },
  see(id) { const o = agAsk(); if (o.seen[id] || !agFeed().items.some(x => x.id === id)) return false; AG.save({ asks: o.asks, seen: { ...o.seen, [id]: Date.now() } }); return true; },
  /* client numbers: joined record by record with what is up there, so two devices never erase each other */
  log() { setMeta('logDirty', true); AG.run(); },
  async sendLog(l) {
    const far = C.logFeed(await fetchState(l.url, l.code + '-log')); if (!far) throw new Error('log'); const old = C.add(today, -400), at = Date.now(), here = [...recs.values()].filter(r => r.kind === 'stat' && (r.deleted || r.date >= old));
    if (mergeIn(far)) { setMeta('dirty', true); Sync.soon(); later(); } const m = new Map(far.map(r => [r.id, r])); let need = false; here.forEach(r => { const w = C.pick(m.get(r.id), r); if (!C.same(w, m.get(r.id))) { need = true; m.set(r.id, w); } });
    if (need) { const p = await fetch(l.url + '/state?code=' + encodeURIComponent(l.code + '-log'), { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined, body: JSON.stringify({ app: 'agents-log', v: 1, stats: Object.fromEntries(m) }) }); if (!p.ok) throw new Error('HTTP ' + p.status); }
    const more = all('stat').some(r => r.updatedAt > at); setMeta('logAt', at); setMeta('logDirty', more); if (need && page() === 'clients') later();
  },
  async run(loud) {
    const l = meta.ag; if (!l) return; if (AG.busy) { AG.again = true; return; } if (!navigator.onLine) { if (loud) toast('You are offline. Showing the last reports.'); return; }
    AG.busy = true; if (loud) later();
    try {
      const f = C.agentFeed(await fetchState(l.url, l.code)); if (!f) throw new Error('feed'); if (!meta.ag || meta.ag.code !== l.code) return;
      const news = JSON.stringify(f) !== JSON.stringify(meta.agFeed || null); if (news) setMeta('agFeed', f); setMeta('agAt', Date.now());
      const far = C.agentAsk(await fetchState(l.url, l.code + '-ask')); if (!far) throw new Error('asks'); if (!meta.ag || meta.ag.code !== l.code) return;
      const o = C.agentJoin(far, agAsk(), Date.now()), moved = !C.agentSame(o, agAsk()); if (moved) setMeta('agAsk', o);
      if (!C.agentSame(o, far)) { const p = await fetch(l.url + '/state?code=' + encodeURIComponent(l.code + '-ask'), { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined, body: JSON.stringify({ app: 'agents-ask', v: 1, asks: o.asks, seen: o.seen }) }); if (!p.ok) throw new Error('HTTP ' + p.status); }
      const was = meta.agDirty; if (was && C.agentSame(o, agAsk())) setMeta('agDirty', false);
      if (meta.logDirty || !meta.logAt || Date.now() - meta.logAt > 6e5) await AG.sendLog(l);
      AG.msg = ''; if (loud) toast('Agents checked'); if (news || moved || was || page() === 'agents') later();
    } catch (e) { if (loud) AG.msg = 'Could not reach the agents. Showing the last reports. Anything you asked is saved here.'; }
    finally { AG.busy = false; if (loud) later(); if (AG.again) { AG.again = false; AG.run(); } }
  },
  maybe() { if (meta.ag && (meta.agDirty || meta.logDirty || Date.now() - (meta.agAt || 0) > 3e5)) AG.run(); }
};
/* opening a report marks it read */
view.addEventListener('toggle', e => { const d = e.target; if (!d.dataset || !d.dataset.ag || !d.isConnected) return; if (ui.agOpen) ui.agOpen[d.open ? 'add' : 'delete'](d.dataset.ag); if (d.open && AG.see(d.dataset.ag)) d.classList.remove('is-new'); }, true);

/* ================= clock, wake-ups, updates ================= */
function wake() { const d = C.today(); if (d !== today) { today = d; ui.fullDay = ui.moreTops = false; flush(); paychecks(); if (typing() || dlg.open) stale = true; else paint(); SB.maybe(); } T.tick(); }
let minute = '';
setInterval(() => { wake(); const m = C.nowTime(); if (m !== minute) { minute = m; if (['home', 'today', 'lock'].includes(page()) && !document.hidden) later(); if (!document.hidden) { Sync.run(); if (+m.slice(3) % 5 === 0 || meta.logDirty || meta.agDirty) { SB.maybe(); AG.maybe(); } } } }, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else { wake(); Sync.run(); SB.maybe(); AG.maybe(); checkUpdate(); } });
window.addEventListener('pagehide', flush); window.addEventListener('pageshow', e => { if (e.persisted) { wake(); paint(); } });
window.addEventListener('focus', () => { if (!meta.sync || Date.now() - (meta.sync.at || 0) > 15000) Sync.run(); });
window.addEventListener('online', () => { Sync.fails = 0; Sync.run(); SB.maybe(); AG.maybe(); later(); }); window.addEventListener('offline', later);
let waiting = null, reloading = false, reg = null, checked = 0;
function checkUpdate() { if (reg && navigator.onLine && Date.now() - checked > 6e5) { checked = Date.now(); reg.update().catch(() => {}); } }
async function worker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); else if (page() === 'settings') later(); });
  try {
    reg = await navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }); checked = Date.now();
    const ready = w => { waiting = w; $('#update').hidden = false; };
    if (reg.waiting && reg.active) ready(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && reg.active) ready(w); }); });
  } catch (e) {}
}
(async function () {
  try { await load(); } catch (e) { DB.bad = true; }
  today = C.today(); minute = C.nowTime(); connect(); cap.value = LS.get('draft') || ''; replay(); paychecks(); paint(); grow(cap); capHint(); toPart();
  document.body.dataset.ready = '1'; await worker(); if (recs.size) askPersist(); Sync.run(); SB.maybe(); AG.maybe();
})();
})();
