"""Film library in the Coachsecondbrain repo.

  python3 library.py add OUT_DIR/ATH/CLIP.json --repo REPO     copy clip + key frames into REPO/film/, update index
  python3 library.py confirm CLIP_ID GRADE --repo REPO [--note "..."] [--date YYYY-MM-DD]
        Austin's call. GRADE = A|B|C|D|F (or 'ok' to accept the draft). Writes coach{}, appends a
        labelled row to film/dataset.jsonl (speed-app training data) and logs disagreements to
        film/calibration.jsonl.
  python3 library.py stats --repo REPO                         agreement between draft and Austin, per movement

Nothing is ever deleted: re-adding a clip keeps Austin's grade.
"""
import argparse, json, os, shutil, datetime, sys

ORDER = 'ABCDF'

def paths(repo):
    base = os.path.join(repo, 'film'); os.makedirs(base, exist_ok=True)
    return base, os.path.join(base, 'index.json'), os.path.join(base, 'dataset.jsonl'), os.path.join(base, 'calibration.jsonl')

def load_index(p):
    if os.path.exists(p):
        with open(p) as f: return json.load(f)
    return dict(version=1, updated=None, clips=[])

def save_index(p, idx):
    idx['updated'] = datetime.datetime.now().isoformat(timespec='seconds')
    idx['clips'].sort(key=lambda c: (c['date'], c['id']), reverse=True)
    with open(p, 'w') as f: json.dump(idx, f, indent=1)

def summary(clip):
    return dict(id=clip['id'], athId=clip['athId'], athName=clip['athName'], date=clip['date'], move=clip['move'],
                view=clip['view'], rubric=clip['rubric'], auto=clip['auto'], coach=clip.get('coach'),
                quality=clip['quality'], note=clip.get('note', ''),
                frames=[dict(src=f"film/{clip['athId']}/{f['file']}", label=f['label'], t=f['t']) for f in clip['frames']])

def add(clip_json, repo):
    base, ip, _, _ = paths(repo)
    with open(clip_json) as f: clip = json.load(f)
    src_dir = os.path.dirname(clip_json); dst = os.path.join(base, clip['athId']); os.makedirs(dst, exist_ok=True)
    idx = load_index(ip)
    old = next((c for c in idx['clips'] if c['id'] == clip['id']), None)
    if old and old.get('coach'): clip['coach'] = old['coach']          # never lose Austin's grade
    for fr in clip['frames']: shutil.copy(os.path.join(src_dir, fr['file']), os.path.join(dst, fr['file']))
    with open(os.path.join(dst, clip['id'] + '.json'), 'w') as f: json.dump(clip, f, indent=1)
    idx['clips'] = [c for c in idx['clips'] if c['id'] != clip['id']] + [summary(clip)]
    save_index(ip, idx)
    return clip

def confirm(cid, grade, repo, note='', date=None):
    base, ip, dp, cp = paths(repo)
    idx = load_index(ip)
    s = next((c for c in idx['clips'] if c['id'] == cid), None)
    if not s: sys.exit(f'no clip {cid}')
    auto = s['auto'] or {}
    g = (auto.get('grade') if grade.lower() == 'ok' else grade.upper())
    if g not in list(ORDER): sys.exit('grade must be A-F or ok')
    coach = dict(grade=g, note=note, date=date or datetime.date.today().isoformat(), agreed=(g == auto.get('grade')))
    full_p = os.path.join(base, s['athId'], cid + '.json')
    with open(full_p) as f: clip = json.load(f)
    clip['coach'] = coach; s['coach'] = coach
    with open(full_p, 'w') as f: json.dump(clip, f, indent=1)
    save_index(ip, idx)
    row = dict(clip=cid, athId=s['athId'], date=s['date'], move=s['move'], view=s['view'], rubric=s['rubric'],
               features={c['key']: c['value'] for c in (auto.get('checks') or [])},
               auto_score=auto.get('score'), auto_grade=auto.get('grade'), label=g, note=note)
    rows = []
    if os.path.exists(dp):
        rows = [json.loads(l) for l in open(dp) if l.strip()]
    rows = [r for r in rows if r['clip'] != cid] + [row]                 # one row per clip; latest call wins
    with open(dp, 'w') as f:
        for r in rows: f.write(json.dumps(r) + '\n')
    if not coach['agreed']:
        with open(cp, 'a') as f:
            f.write(json.dumps(dict(clip=cid, move=s['move'], draft=auto.get('grade'), coach=g,
                                    steps=(ORDER.index(g) - ORDER.index(auto['grade'])) if auto.get('grade') else None,
                                    note=note, date=coach['date'])) + '\n')
    return coach

def stats(repo):
    _, ip, _, _ = paths(repo)
    idx = load_index(ip); out = {}
    for c in idx['clips']:
        if not c.get('coach'): continue
        m = out.setdefault(c['move'], dict(n=0, exact=0, within1=0, unread=0))
        m['n'] += 1
        if not (c.get('auto') or {}).get('grade'): m['unread'] += 1; continue      # no draft counts as a miss
        d = abs(ORDER.index(c['coach']['grade']) - ORDER.index(c['auto']['grade']))
        m['exact'] += d == 0; m['within1'] += d <= 1
    return out

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest='cmd', required=True)
    a = sp.add_parser('add'); a.add_argument('clip'); a.add_argument('--repo', required=True)
    c = sp.add_parser('confirm'); c.add_argument('id'); c.add_argument('grade'); c.add_argument('--repo', required=True)
    c.add_argument('--note', default=''); c.add_argument('--date')
    s = sp.add_parser('stats'); s.add_argument('--repo', required=True)
    x = ap.parse_args()
    if x.cmd == 'add': print(add(x.clip, x.repo)['id'])
    elif x.cmd == 'confirm': print(confirm(x.id, x.grade, x.repo, x.note, x.date))
    else: print(json.dumps(stats(x.repo), indent=1))
