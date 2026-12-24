"""Made-up sprinter with known answers, for testing the grader without footage of a real person.

Units are leg lengths (hip-ankle, straight) and seconds; x is the direction of travel, y is up.
A stance foot is fixed on the ground while the hip travels over it, so every touchdown, toe-off and
angle is known exactly. `keypoints()` turns that into the same per-frame data the pose model returns;
`draw()` / `write_video()` render a simple figure so the real pose model can be run too.
"""
import math
import numpy as np

THIGH, SHANK, TRUNK = 0.52, 0.52, 0.62
HIP_H = 0.93

class Sprint:
    def __init__(self, trunks=(45, 40, 35, 30, 25), land=0.0, tc=0.16, tf=0.09, still=0.5, speed=None, heel=0.0):
        """trunks: lean per step (deg). land: ankle ahead of the hip at touchdown. tc/tf: contact/flight seconds."""
        self.trunks, self.still, self.heel = list(trunks), still, heel
        self.v = speed or 0.55 / tc
        first = 0.22
        self.steps, t = [], still + first
        for i in range(len(self.trunks)):
            hip = self.hip(t)
            self.steps.append(dict(foot='R' if i % 2 == 0 else 'L', td=t, to=t + tc, x=hip + land)); t += tc + tf
        self.end = self.steps[-1]['to']
        self.start = {'L': 0.05, 'R': -0.45}
        self.push = still + first * 0.6              # the front foot leaves the start position

    def hip(self, t): return max(0.0, t - self.still) * self.v

    def ankle(self, foot, t):
        mine = [s for s in self.steps if s['foot'] == foot]
        for s in mine:
            if s['td'] <= t <= s['to']:
                late = max(0.0, (t - s['td']) / (s['to'] - s['td']) - 0.6) / 0.4
                return s['x'], self.heel * late ** 2
        prev = [s for s in mine if s['to'] < t]; nxt = [s for s in mine if s['td'] > t]
        x0, t0, h0 = (prev[-1]['x'], prev[-1]['to'], self.heel) if prev else (self.start[foot], self.still if foot == 'R' else self.push, 0)
        if t <= t0: return x0, 0.0
        if not nxt: return x0 + (t - t0) * self.v, 0.4 * min(1, (t - t0) / 0.1)
        u = (t - t0) / (nxt[0]['td'] - t0)
        return x0 + (nxt[0]['x'] - x0) * (u * u * (3 - 2 * u)), h0 * (1 - u) + 0.45 * math.sin(math.pi * u)

    def trunk(self, t):
        td = [s['td'] for s in self.steps]
        if t <= self.still: return 20.0
        return float(np.interp(t, [self.still] + td, [20.0] + self.trunks))

    def pose(self, t):
        hip = np.array([self.hip(t), HIP_H]); a = math.radians(self.trunk(t))
        sho = hip + TRUNK * np.array([math.sin(a), math.cos(a)])
        J = dict(lh=hip, rh=hip, ls=sho, rs=sho, nose=sho + np.array([0.14, 0.20]))
        for f, l in (('L', 'l'), ('R', 'r')):
            an = np.array(self.ankle(f, t)); d = an - hip; n = np.linalg.norm(d)
            if n > (THIGH + SHANK) * 0.999: n = (THIGH + SHANK) * 0.999
            u = d / np.linalg.norm(d); h = math.sqrt(max(0, THIGH ** 2 - (n / 2) ** 2))
            J[l + 'k'] = hip + u * n / 2 + h * np.array([-u[1], u[0]]); J[l + 'a'] = hip + u * n
            s = math.sin(2 * math.pi * t / 0.5) * (1 if l == 'l' else -1) if t > self.still else 0
            J[l + 'e'] = sho + 0.30 * np.array([0.8 * s, -0.7]); J[l + 'w'] = J[l + 'e'] + 0.27 * np.array([0.8, 0.5 * s])
        return J

    def true_angles(self, step):
        """What a perfect camera would read at this step's touchdown."""
        s = self.steps[step]; J = self.pose(s['td']); l = s['foot'].lower(); d = J[l + 'k'] - J[l + 'a']
        return dict(trunk=self.trunks[step], shin=math.degrees(math.atan2(d[0], d[1])), off=float(J[l + 'a'][0] - J[l + 'h'][0]))

    def keypoints(self, fps, leg_px=150, noise=0.0, left=False, yaw=0.0, roll=0.0, pan=False, seed=0):
        """Per-frame [person] lists as film_tool.run_pose returns them. yaw = degrees off side-on, roll = phone tilt."""
        import film_tool as F
        rng = np.random.default_rng(seed); out = []
        for i in range(int(self.end * fps)):
            J = self.pose(i / fps); xy = np.zeros((17, 2)); cf = np.ones(17)
            for k, j in F.KP.items():
                x, y = J[k]
                x = (x - (self.hip(i / fps) if pan else 0)) * math.cos(math.radians(yaw)); c, s = math.cos(math.radians(roll)), math.sin(math.radians(roll))
                x, y = x * c + y * s, -x * s + y * c
                xy[j] = (x * leg_px + 200, 700 - y * leg_px)
            if left:
                xy[:, 0] = 1900 - xy[:, 0]
            xy += rng.normal(0, noise, xy.shape)
            use = xy[list(F.KP.values())]
            out.append([dict(xy=xy, conf=cf, box=np.array([*use.min(0) - 15, *use.max(0) + 15]))])
        return out

def draw(J, W, H, cam_x, S, ground):
    import cv2
    img = np.full((H, W, 3), (150, 140, 130), np.uint8); img[ground:] = (70, 120, 70)
    for k in range(-5, 60):                                             # background marks, so a pan is visible
        x = int(k * 300 - cam_x * S); cv2.rectangle(img, (x, ground - 260), (x + 40, ground), (120, 112, 105), -1)
    P = lambda p: (int((p[0] - cam_x) * S), int(ground - 12 - p[1] * S))
    skin, dark, shirt, shoe = (140, 170, 215), (110, 140, 185), (150, 60, 30), (240, 240, 240)
    w = lambda f: max(2, int(f * S))
    def limb(a, b, c, t0, t1):
        a, b = np.array(P(a), float), np.array(P(b), float); n = np.array([-(b - a)[1], (b - a)[0]]); n = n / (np.linalg.norm(n) or 1)
        cv2.fillPoly(img, [np.array([a + n * w(t0), b + n * w(t1), b - n * w(t1), a - n * w(t0)], np.int32)], c, cv2.LINE_AA)
        cv2.circle(img, tuple(a.astype(int)), w(t0), c, -1, cv2.LINE_AA); cv2.circle(img, tuple(b.astype(int)), w(t1), c, -1, cv2.LINE_AA)
    def leg(l, c):
        limb(J[l + 'h'], J[l + 'k'], c, .10, .065); limb(J[l + 'k'], J[l + 'a'], c, .065, .035)
        limb(J[l + 'h'], J[l + 'h'] + (J[l + 'k'] - J[l + 'h']) * .55, (40, 40, 40), .115, .095)
        limb(J[l + 'a'] + [-.04, -.03], J[l + 'a'] + [.16, -.04], shoe, .04, .03)
    def arm(l, c): limb(J[l + 's'], J[l + 'e'], c, .055, .042); limb(J[l + 'e'], J[l + 'w'], c, .042, .03)
    arm('l', dark); leg('l', dark)
    limb(J['lh'] + [0, .02], J['ls'], shirt, .115, .125); limb(J['ls'], J['ls'] + (J['nose'] - J['ls']) * .6, skin, .05, .05)
    head = J['nose'] + np.array([-.07, .05]); cv2.ellipse(img, P(head), (w(.095), w(.12)), 0, 0, 360, skin, -1, cv2.LINE_AA)
    cv2.ellipse(img, P(head + [-.03, .04]), (w(.10), w(.10)), 0, 90, 300, (30, 40, 60), -1, cv2.LINE_AA)
    cv2.circle(img, P(J['nose']), w(.02), skin, -1); cv2.circle(img, P(J['nose'] + [-.03, .04]), w(.012), (20, 20, 20), -1)
    leg('r', skin); arm('r', skin)
    return img

def write_video(path, sprint, fps, left=False, W=1280, H=720, S=250):
    import cv2
    vw = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*'mp4v'), fps, (W, H)); assert vw.isOpened()
    for i in range(int(sprint.end * fps)):
        img = draw(sprint.pose(i / fps), W, H, -0.8, S, 640)
        vw.write(img[:, ::-1] if left else img)
    vw.release()
