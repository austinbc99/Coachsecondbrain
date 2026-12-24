"""python3 -m pytest tools/film/tests   (the end-to-end test needs the pose weights and is skipped without them)"""
import itertools, json, os, sys
import numpy as np, pytest
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import film_tool as F, library, match_test as M
from synth import Sprint, write_video

# ---------------------------------------------------------------- scoring and measurement
def run(sprint, file_fps, move='accel', capture_fps=None, monkeypatch=None, **kw):
    """The whole of analyse() on made-up keypoints: only video decoding and the pose model are replaced."""
    people = sprint.keypoints(file_fps, **kw)
    fps = capture_fps or file_fps; stride = max(1, int(fps // F.TARGET_FPS)); people = people[::stride]
    monkeypatch.setattr(F, 'load_frames', lambda v, capture_fps=None: ([np.zeros((720, 1920, 3), np.uint8)] * len(people), fps / stride, stride, False))
    monkeypatch.setattr(F, 'run_pose', lambda fr: people)
    _, _, _, d, res, _, q = F.analyse('x', move, capture_fps=capture_fps)
    return res, q, d, {c['key']: c['value'] for c in res['checks']}

def test_letter_edges():
    assert [F.letter(s) for s in (100, 90, 89, 80, 79, 70, 69, 60, 59, 33)] == list('AABBCCDDFF')

def test_band():
    assert [F.band(v, (0, 10), (-5, 20)) for v in (0, 10, 10.1, -5, 20.1, None, float('nan'))] == [3, 3, 2, 2, 1, None, None]

def test_score_is_weighted():
    c = [F.chk('a', '', 1, '', 3, 3, ''), F.chk('b', '', 1, '', 1, 1, '')]
    assert F.finish(c)['score'] == 83

def test_one_good_check_is_not_an_A():
    c = [F.chk('a', '', 1, '', 3, 2, '')] + [F.chk(k, '', None, '', None, 3, '') for k in 'bcd']
    r = F.finish(c); assert r['grade'] is None and r['reason']

@pytest.mark.parametrize('fps', [30, 60, 120, 240])
@pytest.mark.parametrize('noise', [0, 1.5, 3])
def test_known_sprint_reads_the_same_at_any_frame_rate(fps, noise, monkeypatch):
    s = Sprint(); res, q, _, v = run(s, fps, monkeypatch=monkeypatch, noise=noise)
    assert res['grade'] == 'A' and q['contacts'] == 5 and not q['warnings']
    assert abs(v['trunk_s1'] - 45) < 5 and abs(v['shin_td'] - s.true_angles(0)['shin']) < 4 and abs(v['td_under']) < 0.11

def test_grade_drops_for_known_faults(monkeypatch):
    good = run(Sprint(), 60, monkeypatch=monkeypatch)[0]['score']
    upright = run(Sprint(trunks=(12, 11, 10, 9, 8)), 60, monkeypatch=monkeypatch)[0]
    reach = run(Sprint(land=0.3), 60, monkeypatch=monkeypatch)[0]
    popup = run(Sprint(trunks=(48, 25, 20, 15, 10)), 60, monkeypatch=monkeypatch)[0]
    assert max(upright['score'], reach['score'], popup['score']) < good
    pts = lambda r: {c['key']: c['pts'] for c in r['checks']}
    assert pts(upright)['trunk_s1'] == 1 and pts(reach)['td_under'] == 1 and pts(popup)['rise'] == 1

def test_left_and_right_match(monkeypatch):
    a = run(Sprint(), 60, monkeypatch=monkeypatch); b = run(Sprint(), 60, left=True, monkeypatch=monkeypatch)
    assert (a[2], b[2]) == (1, -1) and a[0]['checks'] == b[0]['checks']

def test_panning_phone_keeps_every_step(monkeypatch):
    assert run(Sprint(), 60, pan=True, noise=1, monkeypatch=monkeypatch)[1]['contacts'] == 5

def test_heel_rise_does_not_hide_hip_extension(monkeypatch):
    s = Sprint(heel=0.18); v = run(s, 60, monkeypatch=monkeypatch)[3]; J = s.pose(s.steps[0]['to'] - 1e-6)
    assert abs(v['hip_ext'] - F.joint(J['rs'], J['rh'], J['rk'])) < 8

def test_slow_motion_is_flagged_then_fixed(monkeypatch):
    s = Sprint()
    q = run(s, 240, capture_fps=30, monkeypatch=monkeypatch)[1]          # 240 filmed, file says 30
    assert any('slow motion' in w for w in q['warnings']) and q['confidence'] == 'low'
    res, q, _, _ = run(s, 240, capture_fps=240, monkeypatch=monkeypatch)
    assert res['grade'] == 'A' and not q['warnings']

def test_phone_tilt_moves_angles_one_for_one(monkeypatch):              # documents a limit, not a feature
    a, b = (run(Sprint(), 60, roll=r, monkeypatch=monkeypatch)[3]['trunk_s1'] for r in (-5, 5))
    assert 8 < b - a < 12

def test_steps_must_alternate():
    c = lambda f, a, b: dict(foot=f, td=a, to=b)
    assert not F.steps_look_wrong([c('L', 0, 5), c('R', 8, 13), c('L', 16, 20)])
    assert F.steps_look_wrong([c('L', 0, 5), c('L', 8, 13)]) and F.steps_look_wrong([c('L', 0, 5), c('R', 4, 9)])

def test_front_view_sprint_is_refused():
    with pytest.raises(SystemExit): F.analyse('x', 'accel', view='front')

def test_maxv_overstride_scores_lower(monkeypatch):
    up = dict(trunks=(5,) * 6, tc=0.11, tf=0.12)
    a = run(Sprint(land=0.18, **up), 60, 'maxv', monkeypatch=monkeypatch); b = run(Sprint(land=0.45, **up), 60, 'maxv', monkeypatch=monkeypatch)
    pa, pb = ({c['key']: c['pts'] for c in r[0]['checks']} for r in (a, b))
    assert pa['trunk'] == 3 and pa['td_dist'] == 3 and pb['td_dist'] == 1 and a[0]['score'] > b[0]['score']

def test_rise_ignores_a_missing_step():
    f = lambda t: None if t is None else dict(sho=np.array([np.sin(np.radians(t)), -np.cos(np.radians(t))]), hip=np.zeros(2))
    base = {k: None for k in F.KP}
    rows = [dict(base, **(f(t) or dict(sho=None, hip=None))) for t in (50, None, 30)]
    r, _ = F.grade_accel(rows, [dict(foot='L', td=i, to=i) for i in range(3)], 1, 100)
    assert next(c for c in r['checks'] if c['key'] == 'rise')['value'] is None

def person(x, w=100, h=300): return dict(xy=np.zeros((17, 2)), conf=np.ones(17), box=np.array([x, 100., x + w, 100 + h]))
def test_tracker_does_not_jump_to_a_bystander():
    dets = [[person(100 + 30 * i, 120, 330), person(900, 80, 250)] for i in range(5)] + [[person(900, 80, 250)]] * 2
    assert F.track(dets)[-1] is None

def test_knee_cave_sign_from_behind():
    P = lambda x, y: np.array([x, y], float)
    def rows(flip):
        s = -1 if flip else 1; r = {k: None for k in F.KP}
        r.update(lh=P(20 * s, 0), rh=P(-20 * s, 0), lk=P(0, 50), la=P(20 * s, 100), rk=P(-20 * s, 50), ra=P(-20 * s, 100), hip=P(0, 0), sho=P(0, -60))
        return [r] * 5
    val = lambda f: next(c['value'] for c in F.grade_cod(rows(f), [], 1, 100, 'front')[0]['checks'] if c['key'] == 'valgus')
    assert val(False) == val(True) == 0.2

def test_pose_cache_follows_contents_not_name(tmp_path, monkeypatch):
    calls = []; monkeypatch.setattr(F, 'run_pose', lambda fr: calls.append(1) or [[person(1)]])
    v = tmp_path / 'video.mp4'; c = str(tmp_path / 'c')
    v.write_bytes(b'one'); F.cached_pose(str(v), [0], 1, c); F.cached_pose(str(v), [0], 1, c); assert len(calls) == 1
    v.write_bytes(b'two'); F.cached_pose(str(v), [0], 1, c); assert len(calls) == 2

def test_fast_video_is_thinned_and_long_video_is_flagged(tmp_path):
    import cv2
    p = str(tmp_path / 'a.mp4'); w = cv2.VideoWriter(p, cv2.VideoWriter_fourcc(*'mp4v'), 240, (64, 48))
    for i in range(80): w.write(np.full((48, 64, 3), i * 3, np.uint8))
    w.release()
    fr, fps, stride, cut = F.load_frames(p); assert (len(fr), round(fps), stride, cut) == (20, 60, 4, False)
    assert F.load_frames(p, max_frames=5)[3] and F.load_frames(p, capture_fps=60)[1:3] == (60, 1)
    assert abs(float(F.full_frame(p, 40).mean()) - 120) < 6 and F.full_frame(p, 500) is None

def test_library_stats_counts_unread_and_rejects_AB(tmp_path):
    (tmp_path / 'film' / 'a').mkdir(parents=True)
    c = dict(id='x', athId='a', athName='n', date='d', move='accel', view='side', rubric='v', auto=dict(grade=None, checks=[]), coach=None)
    (tmp_path / 'film' / 'index.json').write_text(json.dumps(dict(version=1, clips=[c]))); (tmp_path / 'film' / 'a' / 'x.json').write_text(json.dumps(c))
    with pytest.raises(SystemExit): library.confirm('x', 'AB', str(tmp_path))
    library.confirm('x', 'B', str(tmp_path)); assert library.stats(str(tmp_path))['accel'] == dict(n=1, exact=0, within1=0, unread=1)

# ---------------------------------------------------------------- the match test
SECRET = 77
def setup(tmp_path, monkeypatch, apps, name='holdout', coach=None, sub='clips', start=0):
    """Clips whose drafts are `apps` ('-' = crash, None = unreadable)."""
    d = tmp_path / sub; d.mkdir()
    for i, a in enumerate(apps): (d / f'Jane Doe {i + start:02d}.mp4').write_bytes(f'{sub}{i}'.encode())
    order = {f'Jane Doe {i + start:02d}.mp4': a for i, a in enumerate(apps)}
    def fake(path, move, **kw):
        a = order[os.path.basename(path)]
        if a == '-': raise RuntimeError('boom ' + path)
        print('DRAFT GRADE', a)                                             # a chatty tool must not leak
        return dict(grade=a, score=SECRET, reason=None if a else 'no checks', quality={},
                    checks=[F.chk('shin_td', 'Shin', 1, '', 1 if a in ('D', 'F') else 3, 3, '')])
    monkeypatch.setattr(M, 'run_tool', fake)
    st = M.State(str(tmp_path / 'work')); said = []
    ids = M.add(st, str(d), name, 'accel', out=said.append)
    if coach:
        for i, g in zip(ids, coach): M.grade(st, i, g, out=said.append)
    return st, ids, said

def test_letter_distance():
    assert [M.distance(*p) for p in ('AA', 'AB', 'AD', 'DF', 'FA')] == [0, 1, 3, 1, 4]

def test_nothing_shows_the_draft_before_the_report(tmp_path, monkeypatch, capsys):
    st, ids, said = setup(tmp_path, monkeypatch, 'ABCDFABCDA')
    M.main(['--work', st.work, 'status', '--set', 'holdout']); M.main(['--work', st.work, 'next', '--set', 'holdout']); M.main(['--work', st.work, 'grade', 'C01', 'B'])
    shown = ' '.join(said) + capsys.readouterr().out + open(st.p).read()
    assert 'DRAFT' not in shown and str(SECRET) not in ' '.join(said) and '"score"' not in shown and '"app"' not in shown
    st = M.State(st.work)
    with pytest.raises(SystemExit, match='waiting for your grade'): M.compare(st, 'holdout')
    assert st.set('holdout')['opened'] is None

def test_names_stay_out_of_state_and_report(tmp_path, monkeypatch):
    st, _, said = setup(tmp_path, monkeypatch, ['B'] * 9 + ['-'], coach='B' * 10)
    t = M.text(M.compare(st, 'holdout')); assert 'Jane' not in open(st.p).read() + t + ' '.join(said) and 'C10' in t and 'boom clip' in t

@pytest.mark.parametrize('apps,coach,want', [('BBBBBBBBDD', 'A', 'GO'), ('BBBBBBBDDD', 'A', 'NO-GO'), ('BBBBBBBBBB', 'B', 'GO')])
def test_verdict_needs_eight_of_ten(tmp_path, monkeypatch, apps, coach, want):
    st, _, _ = setup(tmp_path, monkeypatch, apps, coach=coach * 10); assert M.compare(st, 'holdout')['verdict'] == want

def test_unreadable_clips_are_misses_not_dropped(tmp_path, monkeypatch):
    st, _, said = setup(tmp_path, monkeypatch, ['B'] * 7 + [None, None, '-'], coach='B' * 10); r = M.compare(st, 'holdout')
    assert r['total'] == dict(n=10, read=7, unread=3, exact=7, within1=7, bias=0.0) and r['verdict'] == 'NO-GO'
    assert 'Could not read: 3 of 10' in M.text(r) and sum('could not read' in s for s in said) == 3

def test_under_ten_never_gives_a_verdict(tmp_path, monkeypatch):
    st, _, _ = setup(tmp_path, monkeypatch, 'B' * 9, coach='B' * 9)
    with pytest.raises(SystemExit, match='9 of 10'): M.compare(st, 'holdout')
    assert M.compare(st, 'holdout', early=True)['verdict'] == 'NO VERDICT'

def test_opened_holdout_is_closed(tmp_path, monkeypatch):
    st, ids, _ = setup(tmp_path, monkeypatch, 'B' * 10, coach='B' * 10); M.compare(st, 'holdout')
    with pytest.raises(SystemExit, match='locked'): M.grade(st, ids[0], 'A')
    with pytest.raises(SystemExit, match='used up'): M.add(st, str(tmp_path / 'clips'), 'holdout', 'accel')
    M.add(st, str(tmp_path / 'clips'), 'holdout-2', 'accel', out=lambda s: None); assert not st.clips('holdout-2')      # known clips can't be reused

def test_tuning_clips_cannot_pass_or_become_holdout(tmp_path, monkeypatch):
    st, _, _ = setup(tmp_path, monkeypatch, 'B' * 12, 'tuning', 'B' * 12); assert M.compare(st, 'tuning')['verdict'] == 'NO VERDICT'
    said = []; assert M.add(st, str(tmp_path / 'clips'), 'holdout', 'accel', out=said.append) == [] and all('already in tuning' in s for s in said)

def test_rubric_change_midway_voids_the_set(tmp_path, monkeypatch):
    st, _, _ = setup(tmp_path, monkeypatch, 'B' * 6, coach='B' * 6)
    monkeypatch.setattr(M, 'fingerprint', lambda: 'other'); st, _, _ = setup(tmp_path, monkeypatch, 'B' * 6, coach='B' * 6, sub='more')
    r = M.compare(st, 'holdout'); assert r['verdict'] == 'NO VERDICT' and 'changed partway' in r['why']

def test_altered_draft_voids_the_test(tmp_path, monkeypatch):
    st, _, _ = setup(tmp_path, monkeypatch, 'D' * 10, coach='A' * 10)
    st.d['clips'][0]['sealed'] = M.seal(dict(grade='A', checks=[], score=1, reason=None, quality={}))[0]
    with pytest.raises(SystemExit, match='altered'): M.compare(st, 'holdout')

def test_bias_checks_and_moves(tmp_path, monkeypatch):
    st, ids, _ = setup(tmp_path, monkeypatch, 'AAAAADDDDD')
    for c in st.d['clips'][5:]: c['move'] = 'maxv'
    for i in ids[:5]: M.grade(st, i, 'B', checks='shin_td=2', out=lambda s: None)
    for i in ids[5:]: M.grade(st, i, 'C', out=lambda s: None)
    r = M.compare(st, 'holdout'); assert r['total']['bias'] == 0 and r['by_move']['accel']['bias'] == 1 and r['by_move']['maxv']['bias'] == -1
    c = r['checks']['accel:shin_td']; assert (c['compared'], c['differ'], c['app_easier']) == (5, 5, 5)
    assert r['checks']['maxv:shin_td']['poor_and_app_low'] == 5
    assert r['always_guess'] == dict(grade='B', within1=10) and 'did no better' in M.text(r)

def test_grade_input(tmp_path, monkeypatch):
    st, ids, _ = setup(tmp_path, monkeypatch, 'BB'); q = lambda s: None
    M.grade(st, 'c01', 'b+', out=q); assert st.d['clips'][0]['coach']['grade'] == 'B'
    M.grade(st, 'C01', 'C', out=q); assert st.d['clips'][0]['changed'] == ['B']
    for g in ('E', 'F', 'AB', ''):
        with pytest.raises(SystemExit): M.grade(st, 'C02', g, out=q)
    with pytest.raises(SystemExit, match='not a check'): M.grade(st, 'C02', 'A', checks='nope=2', out=q)

def test_redo_only_before_grading(tmp_path, monkeypatch):
    st, ids, _ = setup(tmp_path, monkeypatch, 'BB'); f = str(tmp_path / 'clips' / 'Jane Doe 00.mp4'); q = lambda s: None
    M.redo(st, 'C01', f, 240, out=q); assert st.d['clips'][0]['redone'] == 1
    with pytest.raises(SystemExit, match='not C02'): M.redo(st, 'C02', f, out=q)
    M.grade(st, 'C01', 'B', out=q)
    with pytest.raises(SystemExit, match='already graded'): M.redo(st, 'C01', f, out=q)

def test_csv_athletes_and_holdout_moves(tmp_path, monkeypatch):
    monkeypatch.setattr(M, 'run_tool', lambda p, **k: dict(grade='B', score=80, checks=[], reason=None, quality={}))
    d = tmp_path / 'k'; d.mkdir(); [(d / f'{n}.mov').write_bytes(n.encode()) for n in 'abc']; (d / 'notes.txt').write_text('x')
    (d / 'clips.csv').write_text('file,move,athlete\na.mov,accel,Jane\nb.mov,maxv,jane\nc.mov,accel,Sue\n')
    st = M.State(str(tmp_path / 'w')); said = []; M.add(st, str(d), 'holdout', out=said.append)
    assert [c['athlete'] for c in st.d['clips']] == ['A1', 'A1', 'A2'] and [c['move'] for c in st.d['clips']] == ['accel', 'maxv', 'accel'] and '1 file(s)' in said[-1]
    (d / 'clips.csv').write_text('file,move\na.mov,cod\n')
    with pytest.raises(SystemExit, match='sprint clips only'): M.add(M.State(str(tmp_path / 'w2')), str(d), 'holdout')

def test_library_clip_cannot_be_blind(tmp_path, monkeypatch):
    monkeypatch.setattr(M, 'run_tool', lambda p, **k: dict(grade='B', score=80, checks=[], reason=None, quality={}))
    d = tmp_path / 'k'; d.mkdir(); (d / 'a.mov').write_bytes(b'a'); (tmp_path / 'r' / 'film').mkdir(parents=True)
    (tmp_path / 'r' / 'film' / 'index.json').write_text(json.dumps(dict(clips=[dict(id='2026-01-01-accel-' + M.sha(str(d / 'a.mov'))[:10])])))
    assert M.add(M.State(str(tmp_path / 'w')), str(d), 'holdout', 'accel', repo=str(tmp_path / 'r'), out=lambda s: None) == []

def test_work_folder_must_be_outside_a_repo(tmp_path):
    (tmp_path / '.git').mkdir()
    with pytest.raises(SystemExit): M.State(str(tmp_path / 'work'))

# ---------------------------------------------------------------- real pose model on a drawn figure
@pytest.mark.skipif(not os.path.exists(os.path.join(os.path.dirname(HERE), F.WEIGHTS)), reason='pose weights not downloaded')
def test_end_to_end_on_drawn_figure(tmp_path):
    d = tmp_path / 'k'; d.mkdir(); write_video(str(d / 'a.mp4'), Sprint(trunks=(45, 40, 35), still=0.3), 30); (d / 'b.mp4').write_bytes(b'not a video')
    st = M.State(str(tmp_path / 'w')); M.add(st, str(d), 'tuning', 'accel', out=lambda s: None)
    a, b = (M.unseal(c) for c in st.d['clips']); assert a['quality']['tracked_pct'] > 80 and b['grade'] is None and 'no frames' in b['reason']
