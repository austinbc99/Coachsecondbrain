"""Does the app's letter grade match the coach's? A blind go/no-go test.

  python3 match_test.py add FOLDER --set holdout --move accel   grade every clip, seal the drafts, show no grades
  python3 match_test.py next     --set holdout                  which clip the coach grades next
  python3 match_test.py grade C03 B [--note ..] [--checks shin_td=2,trunk_s1=3]   coach's grade, before any reveal
  python3 match_test.py redo C03 FILE --capture-fps 240         re-read a slow-mo clip, only before it is graded
  python3 match_test.py status   --set holdout                  progress only
  python3 match_test.py report   --set holdout                  opens the seals and compares

Two sets. `tuning`: look as often as you like, adjust the rubric, never a pass. `holdout`: graded blind, opened once,
the only set that can say GO. A clip can never be in both, and an opened holdout takes no more clips.
Clips are C01, C02 ... and athletes A1, A2 ...; names and file names stay in private_map.json. Everything lives in
--work, which must be outside any git repo (this repo is public).
"""
import argparse, base64, contextlib, csv, datetime, hashlib, io, json, math, os, secrets, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ORDER = 'ABCDF'
SPRINTS = ('accel', 'maxv')
VIDEO = ('.mp4', '.mov', '.m4v', '.avi', '.webm', '.mkv', '.3gp', '.hevc')
MIN_CLIPS, PASS_SHARE = 10, 0.8
PTS_WORD = {1: 'poor', 2: 'ok', 3: 'good'}

# ---------------------------------------------------------------- state
def in_git(path):
    p = os.path.realpath(path)
    while True:
        if os.path.exists(os.path.join(p, '.git')): return True
        if os.path.dirname(p) == p: return False
        p = os.path.dirname(p)

class State:
    def __init__(self, work):
        if in_git(work): sys.exit('--work is inside a git repo, and this repo is public. Use a folder outside it.')
        self.work = work; os.makedirs(work, exist_ok=True)
        self.p, self.pm = os.path.join(work, 'state.json'), os.path.join(work, 'private_map.json')
        self.d = self._load(self.p, dict(version=1, sets={}, clips=[]))
        self.priv = self._load(self.pm, dict(clips={}, athletes={}))
    @staticmethod
    def _load(p, default):
        if not os.path.exists(p): return default
        with open(p) as f: return json.load(f)
    def save(self):
        for p, d in ((self.p, self.d), (self.pm, self.priv)):
            with open(p + '.tmp', 'w') as f: json.dump(d, f, indent=1)
            os.replace(p + '.tmp', p)
    def set(self, name): return self.d['sets'].setdefault(name, dict(kind=kind_of(name), opened=None))
    def clips(self, name): return [c for c in self.d['clips'] if c['set'] == name]

def kind_of(name):
    for k in ('tuning', 'holdout'):
        if name == k or name.startswith(k + '-'): return k
    sys.exit('--set must be tuning, holdout, or a numbered one such as holdout-2')

# ---------------------------------------------------------------- sealing
def seal(draft):
    """Keeps the draft out of casual sight and fixes it: the printed code changes if the draft is altered later.
    This is a sealed envelope, not encryption: anyone set on opening it can."""
    raw = json.dumps(dict(draft=draft, salt=secrets.token_hex(8)), sort_keys=True).encode()
    return base64.b85encode(raw).decode(), hashlib.sha256(raw).hexdigest()

def unseal(c):
    raw = base64.b85decode(c['sealed'])
    if hashlib.sha256(raw).hexdigest() != c['commit']: sys.exit(f"{c['id']}: the sealed draft was altered. This test is void.")
    return json.loads(raw)['draft']

def fingerprint():
    """Changes when the grader does, so one holdout can't mix two versions of the rubric."""
    with open(os.path.join(HERE, 'film_tool.py'), 'rb') as f: return hashlib.sha256(f.read()).hexdigest()[:12]

def run_tool(path, move, view, capture_fps, steps, cache_dir):
    import film_tool
    _, _, _, _, res, _, q = film_tool.analyse(path, move, view, steps, capture_fps, cache_dir)
    return dict(grade=res.get('grade'), score=res.get('score'), checks=res['checks'], reason=res.get('reason'), quality=q)

def draft_for(path, **kw):
    """Any failure becomes an unreadable clip, which is kept and counted."""
    try:
        with contextlib.redirect_stdout(io.StringIO()): return run_tool(path, **kw)
    except (Exception, SystemExit) as e:
        return dict(grade=None, score=None, checks=[], reason=f'{type(e).__name__}: {e}'.replace(path, 'clip'), quality={})

def sha(path):
    with open(path, 'rb') as f: return hashlib.sha1(f.read()).hexdigest()

# ---------------------------------------------------------------- commands
def add(st, folder, set_name, move=None, view='side', capture_fps=None, repo=os.path.join(HERE, '..', '..'), out=print):
    """FOLDER may hold clips.csv with columns file, move, view, athlete, capture_fps, steps to set these per clip."""
    s = st.set(set_name)
    if s['opened'] and s['kind'] == 'holdout':
        sys.exit(f'{set_name} has been opened and is used up. Start a new one, such as holdout-2.')
    meta = {}
    mp = os.path.join(folder, 'clips.csv')
    if os.path.exists(mp):
        with open(mp, newline='', encoding='utf-8-sig') as f:
            for r in csv.DictReader(f): meta[r['file'].strip()] = {k: (v or '').strip() for k, v in r.items() if k}
    files = sorted(f for f in os.listdir(folder) if f != 'clips.csv' and not f.startswith('.') and os.path.isfile(os.path.join(folder, f)))
    missing = sorted(set(meta) - set(files))
    if missing: sys.exit(f'clips.csv lists files that are not in the folder: {", ".join(missing)}')
    skipped = [f for f in files if not f.lower().endswith(VIDEO) and f not in meta]
    files = [f for f in files if f not in skipped]
    if not files: sys.exit('no clips in that folder')
    jobs = []
    for f in files:                                   # check everything first, so a bad row adds nothing
        m = meta.get(f, {}); mv = m.get('move') or move
        if mv not in SPRINTS + ('cod', 'lift'): sys.exit(f'{f}: say which movement (--move accel or maxv)')
        if s['kind'] == 'holdout' and mv not in SPRINTS: sys.exit(f'{f}: the holdout is for sprint clips only (accel or maxv)')
        jobs.append((f, m, mv))
    seen = {c['sha']: c for c in st.d['clips']}; library = set()
    ip = os.path.join(repo, 'film', 'index.json')
    if os.path.exists(ip):
        with open(ip) as fh: library = {c['id'].rsplit('-', 1)[-1] for c in json.load(fh)['clips']}
    fp, new = fingerprint(), []
    for f, m, mv in jobs:
        path = os.path.join(folder, f); h = sha(path)
        if h in seen:
            out(f'{seen[h]["id"]}: already in {seen[h]["set"]}, not added again'); continue
        if s['kind'] == 'holdout' and h[:10] in library:
            out('one clip is already in the film library with its draft showing, so it cannot be used blind: not added'); continue
        cid = f'C{len(st.d["clips"]) + 1:02d}'
        ath = m.get('athlete'); alias = None
        if ath: alias = st.priv['athletes'].setdefault(ath.lower(), f'A{len(st.priv["athletes"]) + 1}')
        fps = float(m['capture_fps']) if m.get('capture_fps') else capture_fps
        d = draft_for(path, move=mv, view=m.get('view') or view, capture_fps=fps, steps=m.get('steps') or None,
                      cache_dir=os.path.join(st.work, 'pose-cache'))
        blob, code = seal(d)
        c = dict(id=cid, set=set_name, sha=h, move=mv, athlete=alias, sealed=blob, commit=code, rubric=fp,
                 steps_by_hand=bool(m.get('steps')), coach=None, added=datetime.date.today().isoformat())
        st.d['clips'].append(c); st.priv['clips'][cid] = f; seen[h] = c; new.append(cid); st.save()
        # Read / not read is shown so film problems surface early. The clip still counts either way.
        w = (d['quality'] or {}).get('warnings') or []
        out(f'{cid}: ' + ('sealed' if d['grade'] else 'sealed; the tool could not read it, and it counts as a miss') + (f' [{"; ".join(w)}]' if w else ''))
    if skipped: out(f'{len(skipped)} file(s) that are not videos were left out')
    return new

def redo(st, cid, path, capture_fps=None, steps=None, view='side', out=print):
    """Re-read a clip with the right film speed or hand-picked steps. Only before the coach grades it; kept on record."""
    c = next((c for c in st.d['clips'] if c['id'] == cid.upper()), None)
    if not c: sys.exit(f'no clip {cid}')
    if c['coach'] or (kind_of(c['set']) == 'holdout' and st.set(c['set'])['opened']): sys.exit(f'{c["id"]}: already graded or shown, so its draft is fixed')
    if sha(path) != c['sha']: sys.exit(f'that file is not {c["id"]}')
    d = draft_for(path, move=c['move'], view=view, capture_fps=capture_fps, steps=steps, cache_dir=os.path.join(st.work, 'pose-cache'))
    c['sealed'], c['commit'] = seal(d)
    c.update(rubric=fingerprint(), steps_by_hand=bool(steps), redone=c.get('redone', 0) + 1); st.save()
    out(f'{c["id"]}: ' + ('sealed again' if d['grade'] else 'sealed again; still could not read it'))

def clean_grade(g):
    g = g.strip().upper()
    if len(g) == 2 and g[1] in '+-': g = g[0]
    if len(g) != 1 or g not in 'ABCD': sys.exit('grade must be A, B, C or D')
    return g

def grade(st, cid, g, note='', checks=None, out=print):
    c = next((c for c in st.d['clips'] if c['id'] == cid.upper()), None)
    if not c: sys.exit(f'no clip {cid}')
    if st.set(c['set'])['opened'] and (c['coach'] or kind_of(c['set']) == 'holdout'):
        sys.exit(f'{c["id"]}: its draft has been shown, so this grade is locked')
    per = {}
    for part in filter(None, (checks or '').split(',')):
        k, _, v = part.partition('=')
        if v.strip() not in ('1', '2', '3'): sys.exit('--checks looks like shin_td=2,trunk_s1=3 (1 poor, 2 ok, 3 good)')
        per[k.strip()] = int(v)
    known = {'accel': ('trunk_s1', 'shin_td', 'td_under', 'hip_ext', 'rise'), 'maxv': ('trunk', 'td_dist', 'knee_td', 'front_side')}
    bad = [k for k in per if c['move'] in known and k not in known[c['move']]]
    if bad: sys.exit(f'{", ".join(bad)}: not a check for {c["move"]}. Checks: {", ".join(known[c["move"]])}')
    if c['coach']: c.setdefault('changed', []).append(c['coach']['grade'])       # typo fix before the reveal, kept on record
    c['coach'] = dict(grade=clean_grade(g), given=g.strip(), note=note, checks=per, date=datetime.date.today().isoformat())
    st.save(); out(f'{c["id"]}: your grade is saved. The app\'s stays sealed until the report.')

def progress(st, name):
    cs = st.clips(name)
    return dict(set=name, clips=len(cs), graded=sum(bool(c['coach']) for c in cs), waiting=[c['id'] for c in cs if not c['coach']],
                athletes=len({c['athlete'] for c in cs if c['athlete']}), need=max(0, MIN_CLIPS - len(cs)))

# ---------------------------------------------------------------- comparing
def distance(a, b): return abs(ORDER.index(a) - ORDER.index(b))

def tally(rows):
    read = [r for r in rows if r['app']]
    d = [ORDER.index(r['coach']) - ORDER.index(r['app']) for r in read]           # + = app gave the higher grade
    return dict(n=len(rows), read=len(read), unread=len(rows) - len(read), exact=sum(x == 0 for x in d),
                within1=sum(abs(x) <= 1 for x in d), bias=round(sum(d) / len(d), 2) if d else None)

def compare(st, name, early=False):
    s = st.set(name); cs = st.clips(name); hold = s['kind'] == 'holdout'
    if not cs: sys.exit(f'no clips in {name}')
    waiting = [c['id'] for c in cs if not c['coach']]
    if hold and not s['opened'] and not early:
        if waiting: sys.exit(f'still sealed: waiting for your grade on {", ".join(waiting)}')
        if len(cs) < MIN_CLIPS: sys.exit(f'still sealed: {len(cs)} of {MIN_CLIPS} clips. Opening now uses this set up (--early does it anyway, with no verdict).')
    graded = [c for c in cs if c['coach']]
    if not graded: sys.exit('no coach grades yet')
    rows, per = [], {}
    for c in graded:
        d = unseal(c); app, co = d['grade'], c['coach']['grade']
        rows.append(dict(id=c['id'], move=c['move'], athlete=c['athlete'], coach=co, app=app, score=d['score'],
                         off=distance(app, co) if app else None, reason=d['reason'], by_hand=c['steps_by_hand'],
                         confidence=(d['quality'] or {}).get('confidence'), changed=c.get('changed'), redone=c.get('redone', 0),
                         low=[k['label'] for k in d['checks'] if k['pts'] == 1] if app else []))
        for k in d['checks']:
            p = per.setdefault(f"{c['move']}:{k['key']}", dict(label=k['label'], unread=0, compared=0, differ=0, app_harsher=0, app_easier=0, poor=0, poor_and_app_low=0))
            if k['pts'] is None: p['unread'] += 1; continue
            if k['pts'] == 1:
                p['poor'] += 1; p['poor_and_app_low'] += bool(app) and ORDER.index(app) > ORDER.index(co)
            mine = c['coach']['checks'].get(k['key'])
            if mine:
                p['compared'] += 1; p['differ'] += mine != k['pts']; p['app_harsher'] += k['pts'] < mine; p['app_easier'] += k['pts'] > mine
    t = tally(rows)
    guess = max(((sum(distance(g, r['coach']) <= 1 for r in rows), g) for g in 'BC'), key=lambda x: x[0])
    need = math.ceil(PASS_SHARE * len(rows)); versions = {c['rubric'] for c in cs}
    if not hold: verdict, why = 'NO VERDICT', 'this is the tuning set. Only fresh holdout clips can pass the app.'
    elif waiting: verdict, why = 'NO VERDICT', f'opened before every clip was graded ({", ".join(waiting)} left).'
    elif s['opened'] and s['opened'].get('n') != len(cs): verdict, why = 'NO VERDICT', 'the set changed after it was opened.'
    elif len(rows) < MIN_CLIPS: verdict, why = 'NO VERDICT', f'{len(rows)} graded clips; it takes {MIN_CLIPS}.'
    elif len(versions) > 1: verdict, why = 'NO VERDICT', 'the grader was changed partway through this set. Start a new holdout.'
    else:
        verdict = 'GO' if t['within1'] >= need else 'NO-GO'
        why = f"{t['within1']} of {t['n']} within one letter; needed {need}."
    if hold and not s['opened']:
        s['opened'] = dict(date=datetime.datetime.now().isoformat(timespec='seconds'), n=len(cs), early=bool(early)); st.save()
    if not hold: s['opened'] = s['opened'] or dict(date=datetime.date.today().isoformat(), n=len(cs))
    st.save()
    return dict(set=name, kind=s['kind'], verdict=verdict, why=why, total=t, need=need, rows=rows, checks=per,
                by_move={m: tally([r for r in rows if r['move'] == m]) for m in sorted({r['move'] for r in rows})},
                always_guess=dict(grade=guess[1], within1=guess[0]), waiting=waiting,
                earlier_holdouts=[n for n, v in st.d['sets'].items() if v['kind'] == 'holdout' and v['opened'] and n != name] if hold else [],
                athletes=len({r['athlete'] for r in rows if r['athlete']}))

def lucky(n, need, p=0.6): return sum(math.comb(n, k) * p ** k * (1 - p) ** (n - k) for k in range(need, n + 1))

def text(r):
    t = r['total']; L = [f"{r['verdict']}: {r['why']}", '']
    L += [f"Exact match: {t['exact']} of {t['n']}", f"Within one letter: {t['within1']} of {t['n']}",
          f"Could not read: {t['unread']} of {t['n']} (counted as misses)"]
    b = t['bias']
    if b is not None:
        L.append('Average lean: none' if b == 0 else f"Average lean: app is too {'easy' if b > 0 else 'harsh'} by {abs(b):.1f} letters" + ('' if t['unread'] == 0 else ' (clips it could read)'))
    L += ['', 'By movement:'] + [f"  {m}: {x['within1']} of {x['n']} within one, {x['exact']} exact, {x['unread']} unread" +
                               (f", lean {x['bias']:+.1f}" if x['bias'] is not None else '') for m, x in r['by_move'].items()]
    L += ['', 'Clip by clip (yours / app):']
    for x in r['rows']:
        tail = f"unread: {x['reason']}" if not x['app'] else ('match' if x['off'] == 0 else f"{x['off']} off" + (f"; app marked down: {', '.join(x['low'])}" if x['low'] and ORDER.index(x['app']) > ORDER.index(x['coach']) else ''))
        flags = [f for f, on in (('low confidence', x['confidence'] == 'low' and x['app']), ('steps picked by hand', x['by_hand']), (f"re-read {x['redone']}x before grading", x['redone']), (f"your grade was changed from {', '.join(x['changed'] or [])}", x['changed'])) if on]
        L.append(f"  {x['id']} {x['move']}: {x['coach']} / {x['app'] or '-'}  {tail}" + (f" [{'; '.join(flags)}]" if flags else ''))
    L += ['', 'Check by check:']
    for k, p in r['checks'].items():
        s = f"  {k.split(':')[0]}, {p['label']}: "
        s += f"differs from you on {p['differ']} of {p['compared']} (app harsher {p['app_harsher']}, easier {p['app_easier']})" if p['compared'] else 'no check-level calls from you'
        s += f"; marked poor {p['poor']} times, {p['poor_and_app_low']} of them where the app graded below you"
        L.append(s + (f"; not measured {p['unread']}" if p['unread'] else ''))
    L += ['', 'Reading this honestly:']
    g = r['always_guess']; L.append(f"  Handing out {g['grade']} every time would land within one letter on {g['within1']} of {t['n']}." + (' The app did no better than that.' if g['within1'] >= t['within1'] else ''))
    if r['verdict'] in ('GO', 'NO-GO'): L.append(f"  {t['n']} clips is a small test: an app that is really right 6 times in 10 would still pass about {100 * lucky(t['n'], r['need']):.0f}% of the time.")
    hand = sum(x['by_hand'] for x in r['rows'])
    if hand: L.append(f'  {hand} clip(s) needed a person to pick the steps, so this is not fully automatic.')
    if r['earlier_holdouts']: L.append(f"  Not the first try: {', '.join(r['earlier_holdouts'])} was opened too. Repeated tries make a lucky pass more likely.")
    if r['athletes'] == 1: L.append('  All clips with an athlete listed are the same athlete.')
    if r['kind'] == 'holdout': L.append('  This set is now used up. Tune on it if you like, but test the next version on new clips.')
    return '\n'.join(L)

def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--work', default=os.path.expanduser('~/film-match-test'))
    sp = ap.add_subparsers(dest='cmd', required=True)
    a = sp.add_parser('add'); a.add_argument('folder'); a.add_argument('--set', required=True); a.add_argument('--move', choices=['accel', 'maxv', 'cod', 'lift'])
    a.add_argument('--view', default='side', choices=['side', 'front']); a.add_argument('--capture-fps', type=float)
    g = sp.add_parser('grade'); g.add_argument('clip'); g.add_argument('grade'); g.add_argument('--note', default=''); g.add_argument('--checks')
    d = sp.add_parser('redo'); d.add_argument('clip'); d.add_argument('file'); d.add_argument('--capture-fps', type=float); d.add_argument('--steps'); d.add_argument('--view', default='side')
    for n in ('next', 'status', 'report'):
        x = sp.add_parser(n); x.add_argument('--set', required=True)
        if n == 'report': x.add_argument('--early', action='store_true'); x.add_argument('--json', action='store_true')
    x = ap.parse_args(argv); st = State(x.work)
    if x.cmd == 'add': add(st, x.folder, x.set, x.move, x.view, x.capture_fps)
    elif x.cmd == 'grade': grade(st, x.clip, x.grade, x.note, x.checks)
    elif x.cmd == 'redo': redo(st, x.clip, x.file, x.capture_fps, x.steps, x.view)
    elif x.cmd == 'status': print(json.dumps(progress(st, x.set)))
    elif x.cmd == 'next':
        w = progress(st, x.set)['waiting']
        print(f'{w[0]}: {st.priv["clips"][w[0]]}  ({len(w)} left)' if w else 'every clip has your grade')
    else:
        r = compare(st, x.set, x.early); print(json.dumps(r, indent=1) if x.json else text(r))

if __name__ == '__main__':
    main()
