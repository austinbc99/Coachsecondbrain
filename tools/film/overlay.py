"""Key-frame look: tall crop on the athlete, one measured segment in red against a dashed reference,
shaded angle wedge, yellow joint dot, tag pills top-left, bold caption bottom with the number in yellow."""
import math
import numpy as np, cv2, cairocffi as cairo

RED = (0.91, 0.33, 0.24); YEL = (0.98, 0.82, 0.18); INK = (0.08, 0.08, 0.09); WHITE = (1, 1, 1)
FONT = 'Montserrat'
OUT_W, OUT_H = 720, 1280

def crop_box(frame, box, hip):
    H, W = frame.shape[:2]
    x0, y0, x1, y1 = box
    ch = min(H, max((y1 - y0) * 1.45, H * 0.45))
    cw = ch * OUT_W / OUT_H
    if cw > W: cw = W; ch = cw * OUT_H / OUT_W
    cx = hip[0] if hip is not None else (x0 + x1) / 2
    cy = (y0 + y1) / 2
    a = min(max(0, cx - cw / 2), W - cw); b = min(max(0, cy - ch / 2), H - ch)
    return a, b, cw, ch

def _pill(cr, x, y, text, bg, fg, size):
    cr.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); cr.set_font_size(size)
    e = cr.text_extents(text); pad = size * 0.45; h = size * 1.55; w = e[4] + pad * 2
    r = 6
    cr.new_sub_path(); cr.arc(x + w - r, y + r, r, -math.pi / 2, 0); cr.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    cr.arc(x + r, y + h - r, r, math.pi / 2, math.pi); cr.arc(x + r, y + r, r, math.pi, 1.5 * math.pi); cr.close_path()
    cr.set_source_rgba(*bg, 0.92); cr.fill()
    cr.set_source_rgb(*fg); cr.move_to(x + pad, y + h / 2 + size * 0.36); cr.show_text(text)
    return w

def _line(cr, a, b, color, width, dash=None, outline=True):
    if outline:
        cr.set_source_rgba(0, 0, 0, 0.55); cr.set_line_width(width + 3); cr.set_dash(dash or [])
        cr.move_to(*a); cr.line_to(*b); cr.stroke()
    cr.set_source_rgb(*color); cr.set_line_width(width); cr.set_dash(dash or [])
    cr.set_line_cap(cairo.LINE_CAP_ROUND); cr.move_to(*a); cr.line_to(*b); cr.stroke(); cr.set_dash([])

def _caption(cr, parts, sub):
    """parts: [(text, highlight_bool), ...] on one line; auto-fits; sub = small line under it."""
    size = 64
    cr.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    while True:
        cr.set_font_size(size); w = sum(cr.text_extents(t)[4] for t, _ in parts)
        if w <= OUT_W - 70 or size <= 30: break
        size -= 2
    bh = size * 1.5 + (size * 0.75 if sub else 0) + 20
    y0 = OUT_H - bh - 60
    cr.set_source_rgba(*INK, 0.86); cr.rectangle(0, y0, OUT_W, bh); cr.fill()
    x = (OUT_W - w) / 2; base = y0 + size * 1.12
    for t, hi in parts:
        cr.set_font_size(size); cr.move_to(x, base); cr.set_source_rgb(*(YEL if hi else WHITE)); cr.show_text(t)
        x += cr.text_extents(t)[4]
    if sub:
        cr.set_font_size(size * 0.42); e = cr.text_extents(sub)
        cr.set_source_rgba(1, 1, 1, 0.8); cr.move_to((OUT_W - e[4]) / 2, base + size * 0.75); cr.show_text(sub)

def render(frame, person, mark, tags, moment, caption, sub=None):
    """mark = dict(joint=(x,y), solid=(x,y), ref=(x,y), label='L'|'R'|None, deg=float) in frame pixels."""
    hip = None
    if mark and mark.get('joint') is not None: hip = mark['joint']
    box = person['box'] if person is not None else (0, 0, frame.shape[1], frame.shape[0])
    a, b, cw, ch = crop_box(frame, box, hip)
    s = OUT_W / cw
    img = cv2.resize(frame[int(b):int(b + ch), int(a):int(a + cw)], (OUT_W, OUT_H), interpolation=cv2.INTER_AREA)
    bgra = np.ascontiguousarray(cv2.cvtColor(img, cv2.COLOR_BGR2BGRA))
    surf = cairo.ImageSurface.create_for_data(memoryview(bgra).cast('B'), cairo.FORMAT_ARGB32, OUT_W, OUT_H, OUT_W * 4)
    cr = cairo.Context(surf)
    T = lambda p: ((p[0] - a) * s, (p[1] - b) * s)
    if mark and mark.get('joint') is not None and mark.get('solid') is not None and mark.get('ref') is not None:
        j, sd, rf = T(mark['joint']), T(mark['solid']), T(mark['ref'])
        # wedge between the reference and the segment, out to 55% of the segment length
        L = math.hypot(sd[0] - j[0], sd[1] - j[1]) * 0.55
        a1 = math.atan2(rf[1] - j[1], rf[0] - j[0]); a2 = math.atan2(sd[1] - j[1], sd[0] - j[0])
        d = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        cr.move_to(*j)
        if d >= 0: cr.arc(j[0], j[1], L, a1, a1 + d)
        else: cr.arc_negative(j[0], j[1], L, a1, a1 + d)
        cr.close_path()
        g = cairo.RadialGradient(j[0], j[1], 0, j[0], j[1], L)
        g.add_color_stop_rgba(0, *RED, 0.15); g.add_color_stop_rgba(1, *RED, 0.55)
        cr.set_source(g); cr.fill()
        _line(cr, j, rf, WHITE, 4, dash=[14, 9])
        _line(cr, j, sd, RED, 7)
        cr.arc(j[0], j[1], 11, 0, 2 * math.pi); cr.set_source_rgb(*YEL); cr.fill_preserve()
        cr.set_source_rgba(0, 0, 0, 0.6); cr.set_line_width(2); cr.stroke()
        if mark.get('deg') is not None:
            mx = j[0] + math.cos(a1 + d / 2) * (L + 34); my = j[1] + math.sin(a1 + d / 2) * (L + 34)
            txt = f"{mark['deg']:.0f}°"
            cr.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); cr.set_font_size(30)
            e = cr.text_extents(txt)
            _pill(cr, min(OUT_W - e[4] - 30, max(8, mx - e[4] / 2 - 12)), min(OUT_H - 300, max(150, my - 22)), txt, INK, YEL, 30)
        if mark.get('label'):
            _pill(cr, min(OUT_W - 110, sd[0] + 14), min(OUT_H - 300, sd[1] - 10), 'LEFT' if mark['label'] == 'L' else 'RIGHT', INK, RED if True else WHITE, 26)
    x = 24
    for i, t in enumerate(tags):
        x += _pill(cr, x, 40, t.upper(), YEL if i == 0 else INK, INK if i == 0 else WHITE, 30) + 10
    if moment: _pill(cr, 24, 104, moment.upper(), INK, YEL, 30)
    if caption: _caption(cr, caption, sub)
    surf.flush()
    return cv2.cvtColor(bgra, cv2.COLOR_BGRA2BGR)
