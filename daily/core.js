/* First Light core: dates, text parsing, repeats, merge, sync safety, Second Brain reading.
   No DOM in this file. daily-version: 2027.10.0 */
(function (root) {
'use strict';
const C = {};
const pad = n => String(n).padStart(2, '0');

/* ---------- dates: plain local YYYY-MM-DD strings, noon-based maths so daylight saving never shifts a day ---------- */
C.ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
C.isDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d, 12);
  return t.getMonth() === m - 1 && t.getDate() === d;
};
C.toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
C.today = now => C.ymd(now || new Date());
C.add = (s, n) => { const [y, m, d] = s.split('-').map(Number); return C.ymd(new Date(y, m - 1, d + n, 12)); };
C.dow = s => C.toDate(s).getDay();
C.diff = (a, b) => { const u = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((u(b) - u(a)) / 864e5); };
C.monday = s => C.add(s, -((C.dow(s) + 6) % 7));
C.lastDay = (y, m) => new Date(y, m, 0, 12).getDate();
C.addMonths = (s, n) => { const [y, m] = s.split('-').map(Number); return C.ymd(new Date(y, m - 1 + n, 1, 12)); };
C.quarter = s => s.slice(0, 4) + '-Q' + (Math.floor((+s.slice(5, 7) - 1) / 3) + 1);
C.isTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
C.mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
C.nowTime = d => { d = d || new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
C.clock = t => { if (!C.isTime(t)) return ''; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + ':' + pad(m) + (h < 12 ? ' AM' : ' PM'); };

/* ---------- light parsing of captured text ---------- */
const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAYW = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|wed|thurs?|thu|fri)';
C.parse = function (text, today) {
  let s = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
  const out = { title: '', date: '', time: '', end: '', tag: '' };
  const take = (re, fn) => { const m = re.exec(s); if (!m) return false; if (fn(m) === false) return false; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return true; };
  take(/\s#([\p{L}][\p{L}\p{N}_'’-]*)/u, m => { out.tag = m[1].replace(/[_-]+/g, ' ').trim(); });
  const T = (h, m, ap) => {
    h = +h; m = m ? +m : 0; if (h < 1 || h > 12 || m > 59) return '';
    ap = (ap || '').trim().toLowerCase()[0];
    if (ap === 'p') h = h % 12 + 12; else if (ap === 'a') h = h % 12;
    else if (h < 7) h += 12;                      // 1 to 6 with no am/pm means afternoon
    return pad(h) + ':' + pad(m);
  };
  // time, when am/pm or "at" makes it certain
  const early = () =>
    take(/\s(?:at |from )?(\d{1,2})(?::(\d\d))?(\s?(?:am|pm)|[ap])?\s?(?:-|–|to)\s?(\d{1,2})(?::(\d\d))?(\s?(?:am|pm)|[ap])(?=[\s,.!?])/i, m => {
      const e = T(m[4], m[5], m[6]); let b = T(m[1], m[2], m[3] || m[6]);
      if (!e || !b) return false; if (!m[3] && b > e) b = T(m[1], m[2], 'a');
      out.time = b; out.end = e;
    }) ||
    take(/\s(?:at |by |@ ?)?(\d{1,2})(?::(\d\d))?(\s?(?:am|pm)|[ap])(?=[\s,.!?])/i, m => { const t = T(m[1], m[2], m[3]); if (!t) return false; out.time = t; }) ||
    take(/\s(?:at |@ ?)(\d{1,2})(?::(\d\d))?(?=[\s,.!?])(?!\s(?:reps?|lbs?|kg|x|sets?|percent|%))/i, m => { const t = T(m[1], m[2]); if (!t) return false; out.time = t; }) ||
    take(/\s(?:at )?(noon|midday)(?=[\s,.!?])/i, () => { out.time = '12:00'; });
  early();
  const upcoming = (idx, next) => {
    let n = (idx - C.dow(today) + 7) % 7 || 7;
    if (next) return C.add(C.add(C.monday(today), 7), (idx + 6) % 7);
    return C.add(today, n);
  };
  let after = '';                                 // what a bare "friday 5" leaves behind
  const bare = '(?:\\s(?:at )?(\\d{1,2})(?::(\\d\\d))?(?=\\s*$))?';
  const setBare = (h, m) => { if (h && !out.time) after = T(h, m); };
  const R = p => new RegExp('\\s(?:on |by |this )?' + p + bare + '(?=[\\s,.!?])', 'i');
  take(R('(today|tonight|tomorrow|tmrw|tmw)'), m => { out.date = /^to(day|night)/i.test(m[1]) ? today : C.add(today, 1); setBare(m[2], m[3]); }) ||
  take(R('in (\\d{1,2}) (days?|weeks?)'), m => { out.date = C.add(today, m[1] * (/^w/i.test(m[2]) ? 7 : 1)); setBare(m[3], m[4]); }) ||
  take(R('(next )?' + DAYW), m => { out.date = upcoming(WD.findIndex(w => w.startsWith(m[2].toLowerCase().slice(0, 3))), !!m[1]); setBare(m[3], m[4]); }) ||
  take(new RegExp('\\s(?:on |this )(sat|sun)' + bare + '(?=[\\s,.!?])', 'i'), m => { out.date = upcoming(/^sa/i.test(m[1]) ? 6 : 0); setBare(m[2], m[3]); }) ||
  take(/\s(sat|sun)(?=\s*$)/i, m => { out.date = upcoming(/^sa/i.test(m[1]) ? 6 : 0); }) ||
  take(R(MONTH + '\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?'), m => {
    const mo = MO.indexOf(m[1].toLowerCase().slice(0, 3)) + 1, y = m[3] ? +m[3] : +today.slice(0, 4);
    let d = y + '-' + pad(mo) + '-' + pad(m[2]); if (!C.isDate(d)) return false;
    if (!m[3] && d < today) d = (y + 1) + d.slice(4); if (!C.isDate(d)) return false;
    out.date = d; setBare(m[4], m[5]);
  }) ||
  take(/\s(?:on |by )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s*$|\s\d{1,2}:\d\d)/, m => {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +today.slice(0, 4);
    let d = y + '-' + pad(m[1]) + '-' + pad(m[2]); if (!C.isDate(d)) return false;
    if (!m[3] && d < today) d = (y + 1) + d.slice(4); if (!C.isDate(d)) return false; out.date = d;
  }) ||
  take(R('(next week)'), m => { out.date = C.add(today, 7); setBare(m[2], m[3]); });
  if (after) out.time = after;
  if (!out.time) {
    if (out.date) take(/\s(\d{1,2}):(\d\d)(?=[\s,.!?])/, m => { const t = T(m[1], m[2]); if (!t) return false; out.time = t; });
    else take(/^\s(\d{1,2}):(\d\d)(?=\s)/, m => { const t = T(m[1], m[2]); if (!t) return false; out.time = t; });
  }
  out.title = s.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim().replace(/^[,.\-–\s]+|[,\-–\s]+$/g, '').replace(/\s(?:at|on|by|from)$/i, '').trim();
  if (out.title) out.title = out.title[0].toUpperCase() + out.title.slice(1);
  return out;
};

/* ---------- repeating events ---------- */
C.REPEATS = { '': 'Never', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Every month', yearly: 'Every year' };
C.occurs = function (ev, date) {
  if (!C.isDate(ev.date) || date < ev.date) return false;
  if (!ev.repeat) return date === ev.date;
  if (C.isDate(ev.until) && date > ev.until) return false;
  if (Array.isArray(ev.skip) && ev.skip.includes(date)) return false;
  const [y, m, d] = date.split('-').map(Number), n = C.diff(ev.date, date);
  const sd = +ev.date.slice(8), sm = +ev.date.slice(5, 7), day = Math.min(sd, C.lastDay(y, m));
  switch (ev.repeat) {
    case 'daily': return true;
    case 'weekdays': { const w = C.dow(date); return w > 0 && w < 6; }
    case 'weekly': return n % 7 === 0;
    case 'biweekly': return n % 14 === 0;
    case 'monthly': return d === day;             // the 31st falls on the last day of short months
    case 'yearly': return m === sm && d === day;
    default: return false;
  }
};

/* ---------- calendar file ---------- */
C.ics = function (ev, now) {
  const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const fold = line => {                          // 75 bytes a line, never splitting a character
    const enc = new TextEncoder(); let out = '', n = 0;
    for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += ch; n += b; }
    return out;
  };
  let first = ev.date; if (ev.repeat) for (let i = 0; i < 8 && !C.occurs({ ...ev, skip: [] }, first); i++) first = C.add(first, 1);
  const dt = (d, t) => d.replace(/-/g, '') + (t ? 'T' + t.replace(':', '') + '00' : '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//First Light//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:' + String(ev.id).replace(/[^\w-]/g, '') + '@daysheet', 'DTSTAMP:' + (now || new Date()).toISOString().replace(/[-:]|\.\d+/g, '')];
  if (C.isTime(ev.time)) {
    let end = C.isTime(ev.end) ? ev.end : '', ed = first;
    if (!end) { const m = C.mins(ev.time) + 60; end = pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60); }
    if (end <= ev.time) ed = C.add(first, 1);
    L.push('DTSTART:' + dt(first, ev.time), 'DTEND:' + dt(ed, end));
  } else L.push('DTSTART;VALUE=DATE:' + dt(first), 'DTEND;VALUE=DATE:' + dt(C.add(first, 1)));
  if (ev.repeat) {
    const d = +first.slice(8), m = +first.slice(5, 7);
    const last = top => { const a = []; for (let i = 28; i <= top; i++) a.push(i); return 'BYMONTHDAY=' + a.join(',') + ';BYSETPOS=-1'; };
    let r = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', biweekly: 'FREQ=WEEKLY;INTERVAL=2',
      monthly: 'FREQ=MONTHLY' + (d > 28 ? ';' + last(d) : ''), yearly: 'FREQ=YEARLY' + (m === 2 && d === 29 ? ';BYMONTH=2;' + last(29) : '') }[ev.repeat];
    if (C.isDate(ev.until)) r += ';UNTIL=' + dt(ev.until, C.isTime(ev.time) ? '23:59' : '');
    L.push('RRULE:' + r);
    (ev.skip || []).filter(C.isDate).forEach(s => L.push(C.isTime(ev.time) ? 'EXDATE:' + dt(s, ev.time) : 'EXDATE;VALUE=DATE:' + dt(s)));
  }
  L.push('SUMMARY:' + e(ev.title)); if (ev.notes) L.push('DESCRIPTION:' + e(ev.notes));
  L.push('END:VEVENT', 'END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
};

/* ---------- records: checking and merging ---------- */
const S = 's', D = 'd', N = 'n', B = 'b', A = 'a';
C.KINDS = {
  task: { title: S, date: D, slot: S, order: N, done: B, doneAt: N, goalId: S, week: D, moves: A, past: B, noteId: S },
  event: { title: S, date: D, time: S, end: S, repeat: S, until: D, notes: S, skip: A },
  inbox: { text: S, at: N }, goal: { title: S, quarter: S, next: S, done: B, order: N },
  day: { date: D, type: S }, daytype: { n: N, focus: N, who: B }, ritual: { name: S, types: A, order: N }, tick: { date: D, ritualId: S },
  focus: { date: D, minutes: N, taskId: S, title: S, at: N }, lift: { date: D, name: S, mode: S, sets: A, dist: N, unit: S, secs: N, note: S, at: N },
  journal: { date: D, p: N, q: S, text: S }, jline: { date: D, text: S, at: N }, cnote: { athId: S, name: S, text: S, date: D, at: N },
  soap: { date: D, ref: S, s: S, o: S, a: S, p: S, done: B },
  review: { week: D, wins: S, closed: B }, settings: { week: A, prompts: A, units: S, line: S },
  identity: { who: S, goal: S, target: N, by: D, proof: S, when: S, then: S, auto: B, archived: B, base: N, order: N },
  vote: { date: D, identityId: S, inc: N }, bump: { date: D, identityId: S, n: N },
  plan: { date: D, block: S, then: S },
  money: { amount: N, every: S, anchor: D, since: D }, income: { date: D, amount: N, note: S, pay: B }, spend: { date: D, amount: N, cat: S, note: S, at: N },
  bill: { title: S, date: D, amount: N, repeat: S }, paid: { date: D, paidOn: D, billId: S, title: S, amount: N }, pot: { title: S, target: N, by: D, order: N }, potlog: { date: D, potId: S, amount: N, at: N }, look: {}, note: { type: S, title: S, text: S, src: S, page: S, cue: S, use: S, step: S, status: S, date: D, at: N, due: D, lvl: N }, stat: { athId: S, name: S, text: S, item: S, date: D, at: N }, first: { date: D, text: S }, reset: { date: D, what: S, teach: S, step: S, taskId: S }
};
const okType = (t, v) => t === S ? typeof v === 'string' : t === N ? typeof v === 'number' && isFinite(v) : t === B ? typeof v === 'boolean' : t === A ? Array.isArray(v) : v === '' || C.isDate(v);
C.known = k => Object.prototype.hasOwnProperty.call(C.KINDS, k);
/* every record that comes from a file or the network passes through here */
C.clean = function (r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.id !== 'string' || !r.id || r.id.length > 200 || typeof r.kind !== 'string' || !/^[a-z]{1,24}$/.test(r.kind)) return null;
  if (typeof r.updatedAt !== 'number' || !isFinite(r.updatedAt) || r.updatedAt < 0) return null;
  if (r.deleted) return { id: r.id, kind: r.kind, updatedAt: r.updatedAt, deleted: true };
  const o = {}, sc = C.known(r.kind) ? C.KINDS[r.kind] : {};     // a kind from a newer version is carried along untouched, never dropped
  Object.keys(r).forEach(k => { if (k === '__proto__' || k === 'constructor') return; if (sc[k] && !okType(sc[k], r[k])) return; o[k] = r[k]; });
  delete o.deleted;
  if (sc.date && r.kind !== 'task' && !C.isDate(o.date)) return null;
  if (r.kind === 'lift') o.sets = (o.sets || []).filter(x => x && typeof x === 'object').map(x => ({ reps: +x.reps || 0, weight: +x.weight || 0 }));
  if (o.moves) o.moves = o.moves.filter(m => m && C.isDate(m.from)).map(m => ({ from: m.from, to: C.isDate(m.to) ? m.to : '' }));
  ['types', 'week', 'prompts', 'skip'].forEach(k => { if (Array.isArray(o[k])) o[k] = o[k].filter(x => typeof x === 'string'); });
  if ((r.kind === 'event' || r.kind === 'bill') && !Object.prototype.hasOwnProperty.call(C.REPEATS, o.repeat || '')) o.repeat = '';
  if (o.time && !C.isTime(o.time)) o.time = ''; if (o.end && !C.isTime(o.end)) o.end = '';
  return o;
};
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v) || 'null';
/* the newer record wins; a tie has one fixed answer so every device lands on the same thing */
C.pick = function (a, b) {
  if (!a) return b; if (!b) return a;
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b;
  const x = canon(a), y = canon(b); return x === y ? a : x > y ? a : b;
};
C.same = (a, b) => !!a && !!b && a.updatedAt === b.updatedAt && canon(a) === canon(b);

/* ---------- the older standalone Identity page: rebuild its data to a known shape, then to records ---------- */
C.identityData = function (x) {
  const obj = v => v && typeof v === 'object' && !Array.isArray(v), s = v => typeof v === 'string' ? v.trim().slice(0, 2000) : '', n = v => { v = Math.round(+v); return v > 0 && v < 1e9 ? v : 0; };
  if (!obj(x) || !Array.isArray(x.ids) || !obj(x.days)) return null;
  const key = v => s(v).replace(/[^\w-]/g, '').slice(0, 60), seen = new Set();
  const uniq = (v, i, p) => { let k = key(v) || p + i; while (seen.has(p + k)) k += 'x'; seen.add(p + k); return k; };
  const out = { line: s(x.line), ids: [], days: [], resets: [] };
  x.ids.filter(obj).slice(0, 200).forEach((g, i) => { if (!s(g.who) && !s(g.proof)) return; out.ids.push({ key: uniq(g.id, i, 'i'), who: s(g.who), goal: s(g.goal), target: n(g.target), by: C.isDate(g.by) ? g.by : '', count: n(g.count), proof: s(g.proof), when: s(g.when), then: s(g.then), auto: !!g.auto, archived: !!g.archived, votes: Object.keys(obj(g.votes) ? g.votes : {}).filter(d => C.isDate(d) && g.votes[d]) }); });
  Object.keys(x.days).filter(d => C.isDate(d) && obj(x.days[d])).sort().forEach(d => { const a = x.days[d], b = { date: d, main: s(a.main), done: !!a.mainDone, block: s(a.block), plan: s(a.plan), win: s(a.win), thanks: s(a.thanks), next: s(a.next) }; if (b.main || b.block || b.plan || b.win || b.thanks || b.next) out.days.push(b); });
  (Array.isArray(x.resets) ? x.resets : []).filter(r => obj(r) && C.isDate(r.date)).slice(0, 2000).forEach((r, i) => { if (s(r.what) || s(r.teach) || s(r.step)) out.resets.push({ key: uniq(r.id, i, 'r'), date: r.date, what: s(r.what), teach: s(r.teach), step: s(r.step), done: !!r.done }); });
  return out.ids.length || out.days.length || out.resets.length || out.line ? out : null;
};
/* fixed ids, so the same data brought in twice, or on two devices, lands on the same records */
C.identityRecords = function (o, today, slots, q) {
  const R = [], at = 1000, put = (id, kind, v) => R.push({ id, kind, updatedAt: at, ...v }); let away = 0;
  o.ids.forEach((g, i) => { const id = 'identity:imp-' + g.key; let arch = g.archived; if (!arch && --slots < 0) { arch = true; away++; }
    put(id, 'identity', { who: g.who, goal: g.goal, target: g.target, by: g.by, proof: g.proof, when: g.when, then: g.then, auto: g.auto, archived: arch, base: g.count, order: i + 1 });
    g.votes.forEach(d => put('vote:' + d + ':' + id, 'vote', { date: d, identityId: id, inc: 0 })); });     // the count already includes these
  o.days.forEach(d => {
    if (d.main) put('task:imp-' + d.date, 'task', { title: d.main, date: d.date, slot: 'one', done: d.done, doneAt: d.done ? C.toDate(d.date).getTime() : 0, order: 0, past: d.date < today });
    if (d.block || d.plan) put('plan:' + d.date, 'plan', { date: d.date, block: d.block, then: d.plan });
    [d.win, d.thanks].forEach((t, p) => { if (t) put('journal:' + d.date + ':' + p, 'journal', { date: d.date, p, q: q[p], text: t }); });
    if (d.next) put('first:' + C.add(d.date, 1), 'first', { date: C.add(d.date, 1), text: d.next });
  });
  o.resets.forEach(r => { const id = 'reset:imp-' + r.key, t = r.step && !r.done ? 'task:imp-r-' + r.key : ''; put(id, 'reset', { date: r.date, what: r.what, teach: r.teach, step: r.step, taskId: t }); if (t) put(t, 'task', { title: r.step, date: '', slot: '', done: false, order: 0 }); });
  return { records: R, away };
};

/* ---------- where the sun is: close enough for a picture, worked out from the date and clock, no location needed ---------- */
C.sun = function (d) {
  const doy = C.diff(d.getFullYear() + '-01-01', C.ymd(d)), jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), jul = new Date(d.getFullYear(), 6, 1).getTimezoneOffset();
  const noon = 12 + (jan !== jul && d.getTimezoneOffset() === Math.min(jan, jul) ? 1 : 0), half = 6 + 1.5 * Math.cos(2 * Math.PI * (doy - 172) / 365), rise = noon - half, set = noon + half, t = d.getHours() + d.getMinutes() / 60;
  const up = t >= rise && t < set, x = up ? (t - rise) / (set - rise) : ((t - set + 24) % 24) / (24 - set + rise);
  return { phase: t >= rise - .8 && t < rise + 1.6 ? 'dawn' : t >= set - 1.6 && t < set + .8 ? 'dusk' : up ? 'day' : 'night', up, x: Math.max(0, Math.min(1, x)) };
};

/* ---------- money: whole cents, so nothing is ever lost to rounding ---------- */
C.cents = s => { s = String(s == null ? '' : s).replace(/[$,\s]/g, ''); if (!/^\d{1,8}(\.\d{0,2})?$|^\.\d{1,2}$/.test(s)) return NaN; return Math.round(+s * 100); };
C.CATS = ['Food', 'Gas and car', 'Home', 'Health', 'Fun', 'Shopping', 'Work', 'Other'];
/* "$14.50 lunch" or "spent 20 on gas" */
C.spent = function (text) {
  const s = ' ' + String(text || '').replace(/\s+/g, ' ').trim(), m = /\s(?:(?:i )?(?:spent|paid) \$?|\$)(\d[\d,]*(?:\.\d{1,2})?)(?![\d.]|\s?(?:min|mins|minutes|hours?|hrs?|reps?|lbs?|days?)\b)/i.exec(s); if (!m) return null;
  const amount = C.cents(m[1]); if (!(amount > 0)) return null;
  let note = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim().replace(/^(?:dollars |bucks )?(?:on|for|at) /i, '').trim(); if (note) note = note[0].toUpperCase() + note.slice(1);
  const g = [['Food', /lunch|dinner|breakfast|coffee|grocer|food|snack|restaurant|pizza|matcha|takeout/i], ['Gas and car', /\bgas\b|fuel|parking|\bcar\b|\btoll|uber|lyft|train/i], ['Home', /rent|electric|internet|furniture|laundry|clean/i], ['Health', /doctor|dentist|pharmacy|medicine|supplement|copay/i], ['Fun', /movie|concert|game|bar\b|drinks|trip|music/i], ['Shopping', /cloth|shoe|sneaker|amazon|gift/i], ['Work', /equipment|certif|course|software|work/i]].find(x => x[1].test(note));
  return { amount, note, cat: g ? g[0] : 'Other' };
};
/* the pay period a date falls in: from payday up to, not including, the next one */
C.EVERY = { weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Once a month' };
C.payPeriod = function (m, d) {
  if (m.every === 'monthly') {
    const on = k => { const f = C.addMonths(d, k); return f.slice(0, 8) + pad(Math.min(+m.anchor.slice(8), C.lastDay(+f.slice(0, 4), +f.slice(5, 7)))); };
    return on(0) <= d ? { start: on(0), end: on(1) } : { start: on(-1), end: on(0) };
  }
  const n = m.every === 'weekly' ? 7 : 14, start = C.add(m.anchor, Math.floor(C.diff(m.anchor, d) / n) * n); return { start, end: C.add(start, n) };
};
C.paydays = function (m, after, to) { const out = []; let p = C.payPeriod(m, after); while (p.end <= to && out.length < 600) { out.push(p.end); p = C.payPeriod(m, p.end); } return out; };
C.billsDue = function (bills, from, end) { const out = []; for (let d = from; d < end; d = C.add(d, 1)) bills.forEach(b => { if (C.occurs(b, d)) out.push({ bill: b, date: d }); }); return out; };

/* ---------- sync safety ---------- */
/* reads a pasted setup link, a full address, or just the server name */
C.setup = function (t) {
  t = String(t || '').trim(); const m = /#connect\/([^\/\s]+)(?:\/([^\/\s]+))?/.exec(t); let u = t, code = '';
  if (m) { try { u = decodeURIComponent(m[1]); code = m[2] ? decodeURIComponent(m[2]) : ''; } catch (e) { u = ''; } }
  if (u && !/^[a-z]+:/i.test(u)) u = 'https://' + u; return { url: C.address(u), code: code.trim().toLowerCase() };
};
C.CODE = /^daily-[a-z2-9]{24}$/;
C.newCode = function () {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', out = [];
  while (out.length < 24) { const b = new Uint8Array(32); crypto.getRandomValues(b); for (const x of b) if (x < 248 && out.length < 24) out.push(abc[x % 31]); }
  return 'daily-' + out.join('');
};
const COACH = ['athletes', 'programs', 'sessions', 'groups', 'dayPlan', 'schedule', 'filmAnalyses'];
/* decides what a GET returned: ok | empty | coaching | foreign | moved | bad. Only ok and empty may ever be written to. */
C.classify = function (d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { type: 'bad' };
  if (d.moved === true) return { type: 'moved' };
  if (d.error) return { type: 'bad' };
  let st = 'state' in d ? d.state : d;
  if (typeof st === 'string') { try { st = st ? JSON.parse(st) : null; } catch (e) { return { type: 'foreign' }; } }
  if (st == null) st = {};
  if (typeof st !== 'object' || Array.isArray(st)) return { type: 'foreign' };
  if (st.moved === true) return { type: 'moved' };
  if (COACH.some(k => k in st || k in d)) return { type: 'coaching', state: st };
  if (!Object.keys(st).length) return { type: 'empty', records: [] };
  if (st.app !== 'daily' || !st.records || typeof st.records !== 'object') return { type: 'foreign' };
  return { type: 'ok', records: Object.values(st.records).map(C.clean).filter(Boolean) };
};
C.address = function (u) {
  try { const x = new URL(String(u || '').trim()); if (x.protocol !== 'https:' || x.username || x.search || x.hash) return ''; return (x.origin + x.pathname).replace(/\/+$/, '').replace(/\/state$/, ''); } catch (e) { return ''; }
};

/* ---------- agents: the scheduled Claude tasks write one feed, this app writes one list of requests ----------
   Two slots on the sync server, so the two sides never overwrite each other:
   <code> is written only by the agents, <code>-ask only by this app. */
C.AGENT = /^agents-[a-z2-9]{26}$/;
C.agentLink = function (t) {
  const m = /#agents\/([^\/\s]+)\/([^\/\s]+)/.exec(String(t || '').trim()); if (!m) return null;
  let u = '', c = ''; try { u = C.address('https://' + decodeURIComponent(m[1])); c = decodeURIComponent(m[2]).toLowerCase(); } catch (e) { return null; }
  return u && C.AGENT.test(c) ? { url: u, code: c } : null;
};
const agTxt = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' && isFinite(v) ? String(v) : '';
const time0 = v => typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
/* null when the reply is not an agents feed, so a bad reply never replaces the saved copy */
C.agentFeed = function (d) {
  const s = d && typeof d === 'object' && d.state && typeof d.state === 'object' ? d.state : d;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null; if (!Object.keys(s).length) return { items: [], beats: {} };
  if (s.app !== 'agents') return null;
  const items = (Array.isArray(s.items) ? s.items : []).filter(x => x && typeof x === 'object' && agTxt(x.id, 80) && agTxt(x.title, 160) && time0(x.at)).map(x => ({
    id: agTxt(x.id, 80), agent: agTxt(x.agent, 24), title: agTxt(x.title, 160), lead: agTxt(x.lead, 900), at: x.at, ask: agTxt(x.ask, 40),
    parts: (Array.isArray(x.parts) ? x.parts : []).slice(0, 40).filter(p => p && typeof p === 'object').map(p => ({
      h: agTxt(p.h, 160), text: agTxt(p.text, 4000), list: (Array.isArray(p.list) ? p.list : []).slice(0, 60).map(v => agTxt(v, 900)).filter(Boolean),
      cols: (Array.isArray(p.cols) ? p.cols : []).slice(0, 8).map(v => agTxt(v, 40)), rows: (Array.isArray(p.rows) ? p.rows : []).slice(0, 60).filter(Array.isArray).map(r => r.slice(0, 8).map(v => agTxt(v, 240))),
      links: (Array.isArray(p.links) ? p.links : []).slice(0, 12).filter(l => l && /^https:\/\/[^\s"'<>]+$/.test(l.url || '')).map(l => ({ url: l.url, t: agTxt(l.t, 160) || 'Open' })) }))
  })).sort((a, b) => b.at - a.at).slice(0, 80);
  const beats = {}, b = s.beats && typeof s.beats === 'object' ? s.beats : {};
  Object.keys(b).slice(0, 20).forEach(k => { if (/^[a-z]{1,24}$/.test(k) && b[k] && time0(b[k].at)) beats[k] = { at: b[k].at, note: agTxt(b[k].note, 200) }; });
  return { items, beats, brainAt: time0(s.brainAt) };
};
C.agentAsk = function (d) {
  const s = d && typeof d === 'object' && d.state && typeof d.state === 'object' ? d.state : d;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null; if (Object.keys(s).length && s.app !== 'agents-ask') return null;
  const asks = {}, seen = {};
  Object.values(s.asks || {}).forEach(a => { if (a && agTxt(a.id, 40) && time0(a.at)) asks[a.id] = a.gone ? { id: a.id, at: a.at, gone: true } : { id: a.id, at: a.at, text: agTxt(a.text, 2000) }; });
  Object.keys(s.seen || {}).forEach(k => { if (time0(s.seen[k])) seen[k.slice(0, 80)] = s.seen[k]; });
  return { asks, seen };
};
/* both devices' lists joined: nothing is lost, and taken back stays taken back */
C.agentJoin = function (a, b, now) {
  const o = { asks: {}, seen: {} }, old = now - 45 * 864e5;
  [a, b].forEach(x => { if (!x) return; Object.values(x.asks).forEach(q => { if (q.at > old && !(o.asks[q.id] && o.asks[q.id].gone)) o.asks[q.id] = q; }); Object.keys(x.seen).forEach(k => { if (x.seen[k] > old) o.seen[k] = Math.max(o.seen[k] || 0, x.seen[k]); }); });
  return o;
};
/* client numbers waiting for the agents: null unless it is empty or really that list */
C.logFeed = function (d) {
  const s = d && typeof d === 'object' && d.state && typeof d.state === 'object' ? d.state : d; if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  if (!Object.keys(s).length) return []; if (s.app !== 'agents-log' || !s.stats || typeof s.stats !== 'object') return null;
  return Object.values(s.stats).map(C.clean).filter(r => r && r.kind === 'stat' && r.id.startsWith('stat:'));
};
C.agentSame = (a, b) => !!a && !!b && canon(a.asks) === canon(b.asks) && canon(a.seen) === canon(b.seen);

/* ---------- move file: locked with a passphrase, because it carries the sync code and the Second Brain link ---------- */
C.ITER = 600000;
const te = new TextEncoder(), bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
C.pass = p => String(p || '').normalize('NFKC').trim().replace(/\s+/g, ' ');
const lockKey = async (pass, salt, iterations) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, await crypto.subtle.importKey('raw', te.encode(C.pass(pass)), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const head = e => te.encode([e.app, e.v, e.iter, e.salt, e.iv].join('|')), sum = async u => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', u)));
C.lock = async function (data, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), e = { app: 'daily-move', v: 1, iter: C.ITER, salt: b64(salt), iv: b64(iv) };
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head(e) }, await lockKey(pass, salt, e.iter), te.encode(JSON.stringify(data))));
  return JSON.stringify({ ...e, sum: await sum(c), data: b64(c) });
};
/* true only when the outside of the file is whole, so a wrong passphrase and a damaged file are told apart */
C.whole = async function (e) { try { return e.v === 1 && e.iter >= 1e5 && e.iter <= 5e6 && bytes(e.salt).length === 16 && bytes(e.iv).length === 12 && e.sum === await sum(bytes(e.data)); } catch (x) { return false; } };
C.unlock = async function (e, pass) {
  try { const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(e.iv), additionalData: head(e) }, await lockKey(pass, bytes(e.salt), e.iter), bytes(e.data)))); return d && Array.isArray(d.records) ? d : null; } catch (x) { return null; }
};

/* ---------- reading Second Brain (never writes) ---------- */
const low = s => String(s || '').trim().toLowerCase();
const full = a => ((a.first || '') + ' ' + (a.last || '')).trim();
const txt = (v, n) => v == null || typeof v === 'object' ? '' : String(v).slice(0, n || 200);
C.matchAthlete = function (list, name) {
  const p = low(name).replace(/[.,]/g, '').split(/\s+/).filter(Boolean); if (!p.length) return null;
  const l = p.slice(1).join(' ');
  const hits = list.filter(a => low(a.first) === p[0] && (!l || low(a.last).replace(/\./g, '').startsWith(l)));
  if (hits.length === 1) return hits[0];
  if (!l) { const ex = hits.filter(a => !low(a.last)); if (ex.length === 1) return ex[0]; }
  return null;
};
/* bookings are stored as "2:45" with no am/pm; read the day in order to work it out */
C.slotTimes = function (list) {
  const raw = list.map(t => { const m = /^(\d{1,2})(?::(\d\d))?\s*([ap])?/i.exec(String(t || '').trim()); return m && +m[1] < 24 && +(m[2] || 0) < 60 ? { h: +m[1], m: +(m[2] || 0), ap: (m[3] || '').toLowerCase() } : null; });
  let wrap = -1, prev = -1;
  raw.forEach((x, i) => { if (!x || x.h > 12 || x.ap) return; const v = (x.h % 12) * 60 + x.m; if (prev > v && wrap < 0) wrap = i; prev = v; });
  const am = wrap > 0 && raw.slice(0, wrap).some(x => x && x.h >= 7 && x.h <= 11);
  const starts = raw.find(x => x && !x.ap && x.h <= 12), pm = starts && (starts.h % 12) < 7;
  return raw.map((x, i) => {
    if (!x) return ''; let h = x.h;
    if (h <= 12) h = x.ap === 'a' ? h % 12 : x.ap === 'p' ? h % 12 + 12 : am ? (i < wrap ? h % 12 : h % 12 + 12) : pm ? h % 12 + 12 : (h % 12) < 7 ? h % 12 + 12 : h;
    return pad(h) + ':' + pad(x.m);
  });
};
/* the program day an athlete is on: same order of rules as Second Brain (picked day, flex weeks, weekday names, next unlogged) */
C.nextDay = function (p, date) {
  if (!p || !Array.isArray(p.weeks_data) || !p.weeks_data.length) return null;
  const W = p.weeks_data, raw = Array.isArray(p.sessionLog) ? p.sessionLog.filter(Boolean) : [];
  const q = p.weekFrom, pin = q && q.week && q.date && date >= q.date ? { week: +q.week, date: q.date, day: q.day || null } : null;
  const days = w => Array.isArray(w && w.days) ? w.days : [];
  let log = raw;
  if (pin) {
    if (pin.day && date === pin.date) { const w = W.find(x => +x.week === pin.week), d = days(w).find(x => x.day === pin.day); if (d) return { w, d, done: raw.some(e => e.date === date && +e.week === pin.week && e.day === pin.day) }; }
    log = raw.filter(e => e.date && !(e.date < pin.date && +e.week >= pin.week));
    if (pin.day && date > pin.date) { const w = W.find(x => +x.week === pin.week), k = days(w).findIndex(d => d.day === pin.day); days(w).slice(0, Math.max(0, k)).forEach(d => log.push({ date: pin.date, week: w.week, day: d.day })); }
  }
  const on = (w, d) => log.filter(x => String(x.week) === String(w.week) && x.day === d.day).map(x => x.date || '');
  const start = Math.max(0, Math.min(W.length - 1, (p.currentWeek || 1) - 1));
  const pick = (w, d) => ({ w, d, done: on(w, d).includes(date) });
  if (p.flex) {
    for (let i = start; i < W.length; i++) {
      const w = W[i], ds = days(w); if (!ds.length) continue;
      const all = ds.map(d => on(w, d)), t = all.findIndex(x => x.includes(date)); if (t >= 0) return pick(w, ds[t]);
      const before = all.map(x => x.filter(y => y < date)); if (before.every(x => x.length)) continue;
      const any = before.flat().filter(C.isDate).sort()[0]; if (any && C.monday(any) < C.monday(date)) continue;
      return pick(w, ds[Math.max(0, before.findIndex(x => !x.length))]);
    }
    return null;
  }
  const names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], key = d => low(d && d.day).slice(0, 3);
  const w0 = days(W[start]);
  if (w0.length && w0.every(d => names.includes(key(d)))) {
    for (let i = start; i < W.length; i++) { const d = days(W[i]).find(x => key(x) === names[C.dow(date)]); if (!d) continue; const l = on(W[i], d); if (l.includes(date) || !l.length) return pick(W[i], d); }
    return null;
  }
  for (let i = start; i < W.length; i++) for (const d of days(W[i])) { if (on(W[i], d).some(x => x < date)) continue; return pick(W[i], d); }
  return null;
};
/* boil the whole coaching state down to the next 7 days: names, times, the program day, the last two notes */
C.fromBrain = function (S, today) {
  const ath = (Array.isArray(S.athletes) ? S.athletes : []).filter(a => a && a.id), byId = {}; ath.forEach(a => { byId[a.id] = a; });
  const out = { days: {}, people: {} };
  const need = (a, date) => {
    if (out.people[a.id]) return;
    const n = C.nextDay(S.programs && S.programs[a.id], date), sess = S.sessions && S.sessions[a.id];
    const o = { id: String(a.id), name: txt(full(a)), sport: txt(a.sport, 40), next: null, notes: [] };
    if (n) o.next = {
      for: date, week: txt(n.w.week, 10), of: S.programs[a.id].weeks_data.length, day: txt(n.d.day, 40), done: n.done,
      title: (Array.isArray(n.d.sessions) ? n.d.sessions : []).map(s => txt(s && s.type, 80)).filter(Boolean).join(' / '),
      warmup: txt(((n.d.sessions || [])[0] || {}).warmup, 600),
      rows: (Array.isArray(n.d.sessions) ? n.d.sessions : []).flatMap(s => Array.isArray(s && s.exercises) ? s.exercises : []).filter(e => e && !e.skip).slice(0, 40)
        .map(e => ({ pair: txt(e.pair, 6), name: txt(e.name, 120), block: txt(e.block, 40), sets: txt(e.sets, 20), reps: txt(e.reps, 40), load: [txt(e.weight, 40), e.rpe ? 'RPE ' + txt(e.rpe, 10) : ''].filter(Boolean).join(', '), rest: txt(e.rest, 20) }))
    };
    if (Array.isArray(sess)) o.notes = sess.filter(x => x && x.notes && C.isDate(x.date)).sort((x, y) => x.date < y.date ? 1 : -1).slice(0, 2).map(x => ({ date: x.date, text: txt(x.notes, 600) }));
    out.people[a.id] = o;
  };
  for (let i = 0; i < 7; i++) {
    const date = C.add(today, i), sc = S.schedule && S.schedule[date], pl = S.dayPlan && S.dayPlan[date];
    const slots = sc && Array.isArray(sc.slots) ? sc.slots.filter(Boolean) : [], times = C.slotTimes(slots.map(s => s.t)), seen = new Set();
    const day = { slots: slots.map((s, k) => ({ t: times[k], who: (Array.isArray(s.who) ? s.who : []).map(n => { const a = C.matchAthlete(ath, n); if (a) { seen.add(a.id); need(a, date); } return { id: a ? String(a.id) : '', name: a ? full(a) : txt(n, 80) }; }) })), also: [] };
    ((pl && Array.isArray(pl.ids)) ? pl.ids : []).forEach(id => { const a = byId[id]; if (a && !seen.has(id)) { seen.add(id); need(a, date); day.also.push({ id: String(id), name: full(a) }); } });
    if (day.slots.length || day.also.length) out.days[date] = day;
  }
  return out;
};

root.Core = C;
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Core;
