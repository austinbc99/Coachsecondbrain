"""Film tool — grade one clip for the Second Brain film library + speed-app dataset.

usage: python3 film_tool.py VIDEO --athlete "First Last" --athlete-id ID --move accel|maxv|cod|lift
                            [--view side|front] [--date YYYY-MM-DD] [--out DIR] [--note "..."]

Pipeline: frames (cv2) → YOLOv8 pose (COCO 17 keypoints) → track the athlete → foot contacts
(touchdown / toe-off) → angles at the moments that matter for the movement → rubric v1 →
key frames with skeleton + angle labels → clip JSON (draft grade; Austin confirms or overrides).
"""
import argparse, json, math, os, sys, hashlib, datetime
import numpy as np, cv2

RUBRIC_VERSION = 'v1'
KP = dict(nose=0, ls=5, rs=6, le=7, re=8, lw=9, rw=10, lh=11, rh=12, lk=13, rk=14, la=15, ra=16)
SKEL = [(5, 6), (5, 7), (7, 9), (6, 8), (8, 10), (5, 11), (6, 12), (11, 12), (11, 13), (13, 15), (12, 14), (14, 16)]

# ---------------------------------------------------------------- pose
def load_frames(path, max_frames=360):
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames = []
    while len(frames) < max_frames:
        ok, f = cap.read()
        if not ok: break
        h, w = f.shape[:2]
        if max(h, w) > 1280:
            s = 1280 / max(h, w); f = cv2.resize(f, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
        frames.append(f)
    cap.release()
    return frames, float(fps)

def run_pose(frames):
    from ultralytics import YOLO
    model = YOLO(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'yolov8m-pose.pt'))
    out = []
    for f in frames:
        r = model(f, verbose=False)[0]
        if r.keypoints is None or len(r.keypoints) == 0:
            out.append([]); continue
        xy = r.keypoints.xy.cpu().numpy(); cf = r.keypoints.conf.cpu().numpy() if r.keypoints.conf is not None else np.ones(xy.shape[:2])
        bx = r.boxes.xyxy.cpu().numpy()
        out.append([dict(xy=xy[i], conf=cf[i], box=bx[i]) for i in range(len(xy))])
    return out

def track(dets):
    """Follow one athlete. Seed = the person with the best mix of size, keypoint confidence and
    distance from the frame edge in the first frames that have people; then nearest box each frame."""
    seed_i = next((i for i, p in enumerate(dets) if p), None)
    if seed_i is None: return [None] * len(dets)
    W = max((p['box'][2] for ppl in dets for p in ppl), default=1)
    def quality(p):
        x0, y0, x1, y1 = p['box']; area = (x1 - x0) * (y1 - y0)
        edge = min(x0, W - x1) / max(1.0, W)
        return area * float(np.mean(p['conf'])) * (0.3 if edge < 0.01 else 1.0)
    cands = [p for ppl in dets[seed_i: seed_i + 10] for p in ppl]
    seed = max(cands, key=quality)
    seq, prev = [], seed
    for ppl in dets:
        if not ppl: seq.append(None); continue
        pc = np.array([(prev['box'][0] + prev['box'][2]) / 2, (prev['box'][1] + prev['box'][3]) / 2])
        size = max(prev['box'][2] - prev['box'][0], prev['box'][3] - prev['box'][1])
        pick = min(ppl, key=lambda p: np.linalg.norm(np.array([(p['box'][0] + p['box'][2]) / 2, (p['box'][1] + p['box'][3]) / 2]) - pc))
        d = np.linalg.norm(np.array([(pick['box'][0] + pick['box'][2]) / 2, (pick['box'][1] + pick['box'][3]) / 2]) - pc)
        if d > max(size * 3, W * 0.08): seq.append(None); continue          # lost them this frame: don't jump to someone else
        seq.append(pick); prev = pick
    return seq

# ---------------------------------------------------------------- geometry
def pt(p, k, min_conf=0.3):
    if p is None: return None
    i = KP[k]
    return p['xy'][i] if p['conf'][i] >= min_conf else None

def mid(a, b):
    return None if a is None or b is None else (a + b) / 2

def ang_from_vertical(top, bottom, direction):
    """Lean of the segment bottom→top from vertical, + = leaning toward the direction of travel (deg)."""
    if top is None or bottom is None: return None
    dx, dy = top[0] - bottom[0], bottom[1] - top[1]
    return math.degrees(math.atan2(dx * direction, dy))

def joint(a, b, c):
    if a is None or b is None or c is None: return None
    v1, v2 = a - b, c - b
    n = np.linalg.norm(v1) * np.linalg.norm(v2)
    if n == 0: return None
    return math.degrees(math.acos(max(-1, min(1, float(np.dot(v1, v2) / n)))))

def smooth(x, k=3):
    x = np.array([np.nan if v is None else v for v in x], dtype=float)
    out = x.copy()
    for i in range(len(x)):
        w = x[max(0, i - k // 2): i + k // 2 + 1]; w = w[~np.isnan(w)]
        out[i] = w.mean() if len(w) else np.nan
    return out

# ---------------------------------------------------------------- events
def per_frame(seq):
    rows = []
    for p in seq:
        r = {}
        for k in KP: r[k] = pt(p, k)
        r['hip'] = mid(r['lh'], r['rh']); r['sho'] = mid(r['ls'], r['rs'])
        rows.append(r)
    return rows

def direction_of_travel(rows):
    """Which way she faces: nose ahead of the shoulders (works when the phone pans)."""
    v = [r['nose'][0] - r['sho'][0] for r in rows if r['nose'] is not None and r['sho'] is not None]
    if v: return 1 if np.median(v) >= 0 else -1
    xs = [r['hip'][0] for r in rows if r['hip'] is not None]
    return 1 if len(xs) < 2 or xs[-1] >= xs[0] else -1

def leg_length(rows):
    vals = []
    for r in rows:
        for h, k, a in (('lh', 'lk', 'la'), ('rh', 'rk', 'ra')):
            if r[h] is not None and r[k] is not None and r[a] is not None:
                vals.append(np.linalg.norm(r[h] - r[k]) + np.linalg.norm(r[k] - r[a]))
    return float(np.median(vals)) if vals else None

def contacts_all(rows, fps, L):
    """Foot contacts that survive a panning phone: a foot is down when its ankle is level with the lower
    ankle and not moving up/down. Returns (contacts after the start, onset frame)."""
    L = L or 100
    yl = smooth([r['la'][1] if r['la'] is not None else None for r in rows], 3)
    yr = smooth([r['ra'][1] if r['ra'] is not None else None for r in rows], 3)
    n = len(rows)
    low = np.fmax(yl, yr)
    # onset: first frame a foot is lifted well clear of the other (the first step leaves the ground)
    hx = smooth([r['hip'][0] if r['hip'] is not None else None for r in rows], 3)
    vx = np.abs(np.diff(hx, prepend=hx[0]))
    thr = 0.02 * L * 30 / fps
    onset = next((i for i in range(2, n - 4) if np.all(np.nan_to_num(vx[i:i + 4]) > thr)), None)
    if onset is None:   # phone panned with her: fall back to the first foot clearly lifted
        gap = np.abs(yl - yr)
        onset = next((i for i in range(2, n - 2) if np.all(np.nan_to_num(gap[i:i + 3]) > 0.3 * L)), 0)
    out = []
    for side, y in (('L', yl), ('R', yr)):
        vy = np.abs(np.gradient(np.nan_to_num(y, nan=np.nanmean(y) if not np.all(np.isnan(y)) else 0)))
        down = [(not np.isnan(y[i])) and y[i] >= low[i] - 0.07 * L and vy[i] <= 0.04 * L * 30 / fps for i in range(n)]
        i = 0
        while i < n:
            if down[i]:
                j = i
                while j + 1 < n and down[j + 1]: j += 1
                out.append(dict(foot=side, td=i, to=j)); i = j + 1
            else: i += 1
    ys = {'L': yl, 'R': yr}
    def flew(c, since):   # the foot rose clear of where it last stood before this touchdown
        y = ys[c['foot']]
        ref = y[since] if not np.isnan(y[since]) else np.nanmax(y[max(0, since - 3): since + 1])
        return any((not np.isnan(y[k])) and y[k] < ref - 0.15 * L for k in range(max(0, since), c['td']))
    steps = []
    for c in sorted([c for c in out if c['td'] > onset], key=lambda c: c['td']):
        prev = [d for d in steps if d['foot'] == c['foot']]
        if flew(c, prev[-1]['to'] if prev else onset): steps.append(c)
    # merge: alternate feet, drop a contact that starts inside the previous one of the same foot
    clean = []
    for c in steps:
        if clean and clean[-1]['foot'] == c['foot'] and c['td'] - clean[-1]['to'] <= 2:
            clean[-1]['to'] = c['to']; continue
        clean.append(c)
    return clean, onset

# ---------------------------------------------------------------- rubric v1
def band(v, good, ok):
    """3 = inside good, 2 = inside ok, 1 = outside ok, None = not measurable. good/ok are (lo, hi)."""
    if v is None or (isinstance(v, float) and math.isnan(v)): return None
    if good[0] <= v <= good[1]: return 3
    if ok[0] <= v <= ok[1]: return 2
    return 1

def letter(score):
    return 'A' if score >= 90 else 'B' if score >= 80 else 'C' if score >= 70 else 'D' if score >= 60 else 'F'

def finish(checks):
    got = [c for c in checks if c['pts'] is not None]
    if not got: return dict(score=None, grade=None, checks=checks)
    w = sum(c['w'] for c in got)
    score = round(100 * sum(c['w'] * c['pts'] / 3 for c in got) / w)
    return dict(score=score, grade=letter(score), checks=checks, measured=len(got), total=len(checks))

def chk(key, label, value, unit, pts, w, target):
    return dict(key=key, label=label, value=None if value is None else round(float(value), 1), unit=unit, pts=pts, w=w, target=target)

def grade_accel(rows, cts, direction, L):
    first = cts[:3]
    checks, keyframes = [], []
    trunk_td, shin_td, td_off, hipext = [], [], [], []
    for n, c in enumerate(first, 1):
        r = rows[c['td']]; leg = c['foot'].lower()
        tr = ang_from_vertical(r['sho'], r['hip'], direction)
        sh = ang_from_vertical(r[leg + 'k'], r[leg + 'a'], direction)
        off = None if (r['hip'] is None or r[leg + 'a'] is None or not L) else (r[leg + 'a'][0] - r['hip'][0]) * direction / L
        ro = rows[c['to']]
        he = joint(ro['sho'], ro[leg + 'h'], ro[leg + 'k'])
        trunk_td.append(tr); shin_td.append(sh); td_off.append(off); hipext.append(he)
    f = lambda xs: (float(np.mean([v for v in xs if v is not None])) if any(v is not None for v in xs) else None)
    t1 = trunk_td[0] if trunk_td else None
    checks.append(chk('trunk_s1', 'Trunk lean, step 1', t1, '° fwd', band(t1, (40, 60), (30, 68)), 2, '40–60°'))
    s1 = f(shin_td)
    checks.append(chk('shin_td', 'Shin angle at touchdown, steps 1–3', s1, '° fwd', band(s1, (35, 60), (20, 70)), 3, '35–60° forward'))
    o = f(td_off)
    checks.append(chk('td_under', 'Foot lands under / behind hips', o, '× leg', band(o, (-0.35, 0.05), (-0.5, 0.15)), 3, 'at or behind the hip'))
    he = f(hipext)
    checks.append(chk('hip_ext', 'Hip extension at toe-off', he, '°', band(he, (160, 200), (145, 200)), 2, '≥160°'))
    rise = None
    tt = [t for t in trunk_td if t is not None]
    if len(tt) >= 2: rise = max(abs(tt[i + 1] - tt[i]) for i in range(len(tt) - 1))
    checks.append(chk('rise', 'Gradual rise (biggest jump in trunk angle step to step)', rise, '°', band(rise, (0, 10), (0, 18)), 2, '≤10° per step'))
    if first:
        c = first[0]; leg = c['foot']
        keyframes.append(dict(frame=c['td'], label='Step 1 touchdown', kind='shin', leg=leg))
        keyframes.append(dict(frame=c['to'], label='Step 1 toe-off', kind='hip_ext', leg=leg))
    if len(first) >= 2:
        c = first[1]; keyframes.append(dict(frame=c['td'], label='Step 2 touchdown', kind='shin', leg=c['foot']))
    if len(first) >= 3:
        c = first[2]; keyframes.append(dict(frame=c['td'], label='Step 3 trunk', kind='trunk', leg=c['foot']))
    elif first:
        keyframes.append(dict(frame=first[0]['td'], label='Step 1 trunk', kind='trunk', leg=first[0]['foot']))
    return finish(checks), keyframes

def grade_maxv(rows, cts, direction, L):
    cs = sorted(cts, key=lambda c: c['td'])
    checks, keyframes = [], []
    tr, offs, knees = [], [], []
    for c in cs:
        r = rows[c['td']]; leg = c['foot'].lower()
        tr.append(ang_from_vertical(r['sho'], r['hip'], direction))
        if r['hip'] is not None and r[leg + 'a'] is not None and L: offs.append((r[leg + 'a'][0] - r['hip'][0]) * direction / L)
        knees.append(joint(r[leg + 'h'], r[leg + 'k'], r[leg + 'a']))
    f = lambda xs: (float(np.nanmean([x for x in xs if x is not None])) if any(x is not None for x in xs) else None)
    t = f(tr); o = f(offs); k = f(knees)
    checks.append(chk('trunk', 'Tall trunk', t, '° fwd', band(t, (-2, 10), (-6, 16)), 2, '0–10° forward'))
    checks.append(chk('td_dist', 'Touchdown close to the hips (no overstride)', o, '× leg', band(o, (0, 0.22), (-0.05, 0.32)), 3, '≤0.22 leg lengths ahead'))
    checks.append(chk('knee_td', 'Knee at touchdown (soft, not locked)', k, '°', band(k, (150, 168), (140, 174)), 2, '150–168°'))
    # front side: swing-leg thigh height at the stance leg's toe-off
    fs = []
    for c in cs:
        r = rows[c['to']]; sw = 'r' if c['foot'] == 'L' else 'l'
        th = joint(r['sho'], r[sw + 'h'], r[sw + 'k'])     # trunk-thigh angle; smaller = knee higher
        if th is not None: fs.append(180 - th)
    fsv = f(fs)
    checks.append(chk('front_side', 'Front-side: swing thigh lift at toe-off', fsv, '° hip flexion', band(fsv, (65, 110), (50, 120)), 3, '≥65°'))
    if cs:
        keyframes = [dict(frame=cs[0]['td'], label='Touchdown'), dict(frame=cs[0]['to'], label='Toe-off')]
        if len(cs) > 1: keyframes.append(dict(frame=cs[1]['td'], label='Next touchdown'))
    return finish(checks), keyframes

def grade_cod(rows, cts, direction, L, view):
    hip_y = smooth([r['hip'][1] if r['hip'] is not None else None for r in rows], 5)
    checks, keyframes = [], []
    if np.all(np.isnan(hip_y)): return finish(checks), keyframes
    low = int(np.nanargmax(hip_y))                 # lowest hips = the plant
    stand = np.nanpercentile(hip_y, 10)
    r = rows[low]
    drop = (hip_y[low] - stand) / L if L else None
    checks.append(chk('com_drop', 'Hips lowered into the plant', drop, '× leg', band(drop, (0.18, 0.6), (0.1, 0.7)), 3, '≥0.18 leg lengths'))
    knees = [joint(r[s + 'h'], r[s + 'k'], r[s + 'a']) for s in 'lr']
    kmin = min([k for k in knees if k is not None], default=None)
    checks.append(chk('knee_plant', 'Knee bend on the plant leg', kmin, '°', band(kmin, (100, 140), (85, 155)), 2, '100–140°'))
    tr = ang_from_vertical(r['sho'], r['hip'], direction)
    checks.append(chk('trunk_plant', 'Trunk stays over the plant (not leaning back)', tr, '°', band(tr, (-5, 30), (-15, 40)), 2, '−5 to 30°'))
    if view == 'front':
        vv = []
        for s in 'lr':
            h, k, a = r[s + 'h'], r[s + 'k'], r[s + 'a']
            if h is None or k is None or a is None: continue
            # knee distance from the hip–ankle line, + = medial (valgus)
            line = a - h; n = np.linalg.norm(line)
            if n == 0 or not L: continue
            cross = (line[0] * (k[1] - h[1]) - line[1] * (k[0] - h[0])) / n
            medial = cross * (1 if s == 'l' else -1)
            vv.append(medial / L)
        v = max(vv) if vv else None
        checks.append(chk('valgus', 'Knee stays over the foot (no cave)', v, '× leg', band(v, (-1, 0.06), (-1, 0.12)), 3, '≤0.06'))
    keyframes = [dict(frame=max(0, low - int(len(rows) * 0.08)), label='Entry'), dict(frame=low, label='Plant'),
                 dict(frame=min(len(rows) - 1, low + int(len(rows) * 0.08)), label='Exit')]
    return finish(checks), keyframes

def grade_lift(rows, direction, L, view):
    hip_y = smooth([r['hip'][1] if r['hip'] is not None else None for r in rows], 5)
    checks, keyframes = [], []
    if np.all(np.isnan(hip_y)): return finish(checks), keyframes
    # reps: local maxima of hip y (bottoms)
    thr = np.nanpercentile(hip_y, 70); bottoms = []
    for i in range(2, len(hip_y) - 2):
        if not np.isnan(hip_y[i]) and hip_y[i] >= thr and hip_y[i] == np.nanmax(hip_y[max(0, i - 8): i + 9]): bottoms.append(i)
    depths, gaps, valg = [], [], []
    for b in bottoms:
        r = rows[b]
        for s in 'lr':
            if r[s + 'h'] is not None and r[s + 'k'] is not None and L:
                depths.append((r[s + 'h'][1] - r[s + 'k'][1]) / L)      # + = hip below knee
        t = ang_from_vertical(r['sho'], r['hip'], direction); sh = None
        for s in 'lr':
            v = ang_from_vertical(r[s + 'k'], r[s + 'a'], direction)
            if v is not None: sh = v
        if t is not None and sh is not None: gaps.append(abs(abs(t) - abs(sh)))
        keyframes.append(dict(frame=b, label=f'Rep {len(keyframes) + 1} bottom'))
    f = lambda xs: float(np.mean(xs)) if xs else None
    d = f(depths); g = f(gaps)
    checks.append(chk('depth', 'Depth (hip crease vs knee)', d, '× leg', band(d, (-0.02, 0.4), (-0.08, 0.5)), 3, 'hip at or below knee'))
    checks.append(chk('trunk_shin', 'Trunk and shin angles match', g, '° apart', band(g, (0, 12), (0, 20)), 2, '≤12°'))
    cv = None
    if len(depths) >= 2 and L: cv = float(np.std(depths))
    checks.append(chk('consistency', 'Same depth every rep', cv, '× leg', band(cv, (0, 0.04), (0, 0.08)), 1, 'within 0.04'))
    return finish(checks), keyframes[:4]

# ---------------------------------------------------------------- frames
def draw(frame, p, label, metrics):
    img = frame.copy()
    if p is not None:
        xy, cf = p['xy'], p['conf']
        for a, b in SKEL:
            if cf[a] > 0.3 and cf[b] > 0.3:
                cv2.line(img, tuple(int(v) for v in xy[a]), tuple(int(v) for v in xy[b]), (40, 40, 220), 2, cv2.LINE_AA)
        for i in range(5, 17):
            if cf[i] > 0.3: cv2.circle(img, tuple(int(v) for v in xy[i]), 3, (255, 255, 255), -1, cv2.LINE_AA)
    if p is not None:
        x0, y0, x1, y1 = p['box']; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        half = max(x1 - x0, y1 - y0) * 0.85
        H, Wd = img.shape[:2]
        a0, b0 = int(max(0, cx - half * 1.25)), int(max(0, cy - half))
        a1, b1 = int(min(Wd, cx + half * 1.25)), int(min(H, cy + half))
        if a1 - a0 > 40 and b1 - b0 > 40: img = img[b0:b1, a0:a1]
        if max(img.shape[:2]) < 640:
            s0 = 640 / max(img.shape[:2]); img = cv2.resize(img, (int(img.shape[1] * s0), int(img.shape[0] * s0)), interpolation=cv2.INTER_CUBIC)
    h, w = img.shape[:2]
    lines = [label] + metrics
    pad = 8; lh = 24
    cv2.rectangle(img, (0, 0), (min(w, 330), pad * 2 + lh * len(lines)), (17, 17, 17), -1)
    for i, t in enumerate(lines):
        cv2.putText(img, t, (pad, pad + lh * (i + 1) - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5 if i else 0.6, (255, 255, 255), 1 if i else 2, cv2.LINE_AA)
    s = 640 / max(h, w)
    return cv2.resize(img, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA) if s < 1 else img

def full_frame(path, i):
    cap = cv2.VideoCapture(path); cap.set(cv2.CAP_PROP_POS_FRAMES, i); ok, f = cap.read(); cap.release()
    return f if ok else None

def make_mark(r, kind, leg, direction):
    l = (leg or 'L').lower()
    unit = lambda v: v / (np.linalg.norm(v) or 1)
    if kind == 'shin' and r[l + 'a'] is not None and r[l + 'k'] is not None:
        ln = np.linalg.norm(r[l + 'k'] - r[l + 'a'])
        return dict(joint=r[l + 'a'], solid=r[l + 'k'], ref=r[l + 'a'] + np.array([0, -ln]), label=leg,
                    deg=ang_from_vertical(r[l + 'k'], r[l + 'a'], direction))
    if kind == 'trunk' and r['hip'] is not None and r['sho'] is not None:
        ln = np.linalg.norm(r['sho'] - r['hip'])
        return dict(joint=r['hip'], solid=r['sho'], ref=r['hip'] + np.array([0, -ln]), label=None,
                    deg=ang_from_vertical(r['sho'], r['hip'], direction))
    if kind == 'hip_ext' and r[l + 'h'] is not None and r[l + 'k'] is not None and r['sho'] is not None:
        h = r[l + 'h']; ln = np.linalg.norm(r[l + 'k'] - h)
        return dict(joint=h, solid=r[l + 'k'], ref=h + unit(h - r['sho']) * ln, label=leg,
                    deg=joint(r['sho'], h, r[l + 'k']))
    if kind == 'knee' and r[l + 'k'] is not None and r[l + 'h'] is not None and r[l + 'a'] is not None:
        k = r[l + 'k']; ln = np.linalg.norm(r[l + 'a'] - k)
        return dict(joint=k, solid=r[l + 'a'], ref=k + unit(k - r[l + 'h']) * ln, label=leg,
                    deg=joint(r[l + 'h'], k, r[l + 'a']))
    return None

CAPTION = {
    'shin': (lambda d: [('Shin ', False), (f'{d:.0f}°', True), (' at touchdown', False)], 'Target 35–60° forward'),
    'trunk': (lambda d: [('Trunk lean ', False), (f'{d:.0f}°', True)], 'Rising gradually: 10° or less per step'),
    'hip_ext': (lambda d: [('Hip extension ', False), (f'{d:.0f}°', True)], 'Target 160° or more at toe-off'),
    'knee': (lambda d: [('Knee ', False), (f'{d:.0f}°', True)], None),
}

def frame_metrics(r, direction):
    out = []
    t = ang_from_vertical(r['sho'], r['hip'], direction)
    if t is not None: out.append(f'Trunk {t:.0f} deg fwd')
    for s, nm in (('l', 'L'), ('r', 'R')):
        k = joint(r[s + 'h'], r[s + 'k'], r[s + 'a'])
        sh = ang_from_vertical(r[s + 'k'], r[s + 'a'], direction)
        if k is not None and sh is not None: out.append(f'{nm} knee {k:.0f}  shin {sh:.0f} fwd')
    return out

# ---------------------------------------------------------------- main
def analyse(video, move, view='side', steps_override=None):
    frames, fps = load_frames(video)
    if not frames: raise SystemExit('no frames read')
    import pickle
    cache = video + '.pose.pkl' if os.access(os.path.dirname(os.path.abspath(video)), os.W_OK) else None
    if cache and os.path.exists(cache):
        with open(cache, 'rb') as f: dets = pickle.load(f)
    else:
        dets = run_pose(frames)
        if cache:
            with open(cache, 'wb') as f: pickle.dump(dets, f)
    seq = track(dets)
    rows = per_frame(seq)
    seen = sum(1 for p in seq if p is not None)
    direction = direction_of_travel(rows)
    L = leg_length(rows)
    cts, onset = contacts_all(rows, fps, L)
    if steps_override:   # coach-checked contacts: "td:to,td:to,..." (frames); foot = the lower ankle at touchdown
        cts = []
        for part in steps_override.split(','):
            td, to = (int(x) for x in part.split(':'))
            r = rows[td]
            dirn = direction_of_travel(rows)   # landing foot = the ankle farther forward
            foot = 'L' if (r['la'] is not None and (r['ra'] is None or (r['la'][0] - r['ra'][0]) * dirn >= 0)) else 'R'
            cts.append(dict(foot=foot, td=td, to=to))
    W = frames[0].shape[1]
    def visible(c):
        p = seq[c['td']]
        return p is not None and p['box'][0] > 0.01 * W and p['box'][2] < 0.99 * W
    if not steps_override: cts = [c for c in cts if visible(c)]
    if move == 'accel': res, kfs = grade_accel(rows, cts, direction, L)
    elif move == 'maxv': res, kfs = grade_maxv(rows, cts, direction, L)
    elif move == 'cod': res, kfs = grade_cod(rows, cts, direction, L, view)
    else: res, kfs = grade_lift(rows, direction, L, view)
    quality = dict(frames=len(frames), fps=round(fps, 1), tracked=seen, tracked_pct=round(100 * seen / len(frames)),
                   contacts=len(cts), onset=onset, leg_px=None if L is None else round(L))
    meas = (res.get('measured') or 0) / max(1, res.get('total') or 1)
    quality['confidence'] = 'low' if (quality['tracked_pct'] < 70 or meas < 0.6 or (L or 0) < 60 or fps < 50 and move in ('accel', 'maxv')) else 'ok'
    return frames, seq, rows, direction, res, kfs, quality

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video'); ap.add_argument('--athlete', required=True); ap.add_argument('--athlete-id', required=True)
    ap.add_argument('--move', required=True, choices=['accel', 'maxv', 'cod', 'lift']); ap.add_argument('--view', default='side', choices=['side', 'front'])
    ap.add_argument('--date', default=datetime.date.today().isoformat()); ap.add_argument('--out', default='out'); ap.add_argument('--note', default=''); ap.add_argument('--steps', default=None)
    a = ap.parse_args()
    frames, seq, rows, direction, res, kfs, q = analyse(a.video, a.move, a.view, a.steps)
    if a.steps: q['steps_checked'] = True
    h = hashlib.sha1(open(a.video, 'rb').read()).hexdigest()[:10]
    cid = f"{a.date}-{a.move}-{h}"
    odir = os.path.join(a.out, a.athlete_id); os.makedirs(odir, exist_ok=True)
    kf_out = []
    for i, k in enumerate(kfs[:4]):
        fi = max(0, min(len(frames) - 1, k['frame']))
        mk = make_mark(rows[fi], k.get('kind'), k.get('leg'), direction) if k.get('kind') else None
        if mk is not None and mk.get('deg') is not None:
            from overlay import render
            big = full_frame(a.video, fi)
            if big is not None:
                sc = big.shape[1] / frames[fi].shape[1]
                mk = {kk: (vv * sc if isinstance(vv, np.ndarray) else vv) for kk, vv in mk.items()}
                per = dict(seq[fi], box=seq[fi]['box'] * sc) if seq[fi] is not None else None
            else:
                big, per = frames[fi], seq[fi]
            fn_cap, sub = CAPTION[k['kind']]
            img = render(big, per, mk, [a.athlete.split()[0] + ' ' + (a.athlete.split()[-1][0] + '.' if len(a.athlete.split()) > 1 else ''), 'Side on' if a.view == 'side' else 'Front on'],
                         k['label'], fn_cap(mk['deg']), sub)
        else:
            img = draw(frames[fi], seq[fi], k['label'], frame_metrics(rows[fi], direction))
        fn = f'{cid}-{i + 1}.jpg'
        cv2.imwrite(os.path.join(odir, fn), img, [cv2.IMWRITE_JPEG_QUALITY, 72])
        kf_out.append(dict(file=fn, label=k['label'], t=round(fi / q['fps'], 2)))
    clip = dict(id=cid, athId=a.athlete_id, athName=a.athlete, date=a.date, move=a.move, view=a.view, rubric=RUBRIC_VERSION,
                source=os.path.basename(a.video), sha=h, quality=q, auto=res, frames=kf_out, note=a.note,
                coach=None)   # Austin's confirm / override goes here: {grade, score?, note, date}
    with open(os.path.join(odir, cid + '.json'), 'w') as f: json.dump(clip, f, indent=1)
    print(json.dumps(clip, indent=1))

if __name__ == '__main__':
    main()
