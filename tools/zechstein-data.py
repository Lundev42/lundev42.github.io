"""Turn the owner's Zechstein vector drawing into assets/js/zechstein.js.

The salt dome under the North Sea drawing on the front page is the owner's
own vector drawing of it (tools/zechstein-source.svg, saved from Inkscape as
zechstein_vector_wrongcolor.svg). This script reads it and writes compact data
for assets/js/subsurface.js, which draws it into the scene:

  * its shapes, without the names traced into it ("Salt", "ZECHSTEIN GP") and
    without the limestone band and the dark bands under its foot (the scene
    draws those itself). Where the names were cut out, three plain patches in
    the colours round them fill the holes, drawn first;
  * recoloured to the palette of the owner's colour picture: every colour is
    placed on that picture's ramp of mauve greys by its brightness. The
    picture's oil colour (#755546) is left out of the ramp, as it is not a
    colour of salt; the dark purple fault marks get one deep mauve; the
    core keeps the picture's own salt colour;
  * its outline over the top, which the scene uses as the top of the salt
    (the layers above bend over it).

How it lies in the scene: fitted by eye and by measurement to the dome the
scene drew before (1834 px wide: x = A/3 (rx - 2) + B, height = A/3 (F - ry)),
with the drawing's first and last few px stretched out past the page's
edges, so its thin tail runs on to both edges at any width.

Usage:  python3 tools/zechstein-data.py [source.svg] [out.js]
        (defaults: tools/zechstein-source.svg, assets/js/zechstein.js)
Needs:  shapely (pip install shapely)
"""
import json
import math
import os
import re
import sys

from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "zechstein-source.svg")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "..", "assets", "js", "zechstein.js")

TOL = 0.6       # how far a simplified outline may stray (raw px)
MINA = 30       # specks smaller than this are dropped (raw px^2)
A, B, F = 0.835, 302.0, 730.3   # the fit at 1834 px (see above)

# --- reading SVG paths: each one a list of subpaths of (x, y) points ---------

TOK = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


def flatten_cubic(p0, p1, p2, p3, tol):
    d = math.dist(p0, p1) + math.dist(p1, p2) + math.dist(p2, p3)
    n = max(1, int(math.ceil(math.sqrt(d / tol) * 0.6)))
    out = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1 - t
        out.append((mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0],
                    mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]))
    return out


def flatten_quad(p0, p1, p2, tol):
    c1 = (p0[0] + 2 / 3 * (p1[0] - p0[0]), p0[1] + 2 / 3 * (p1[1] - p0[1]))
    c2 = (p2[0] + 2 / 3 * (p1[0] - p2[0]), p2[1] + 2 / 3 * (p1[1] - p2[1]))
    return flatten_cubic(p0, c1, c2, p2, tol)


def parse(d, tol=0.35):
    toks = TOK.findall(d)
    i = 0
    cmd = None
    subs, cur = [], []
    pos = start = (0.0, 0.0)
    lastc = lastq = None

    def num():
        nonlocal i
        v = float(toks[i])
        i += 1
        return v

    while i < len(toks):
        t = toks[i]
        if re.match(r"[A-Za-z]", t):
            cmd = t
            i += 1
            if cmd in "Zz":
                if cur:
                    subs.append(cur)
                    cur = []
                pos = start
                lastc = lastq = None
                continue
        elif cmd == "M":
            cmd = "L"
        elif cmd == "m":
            cmd = "l"
        rel = cmd.islower()
        C = cmd.upper()
        if C == "M":
            x, y = num(), num()
            if rel:
                x, y = x + pos[0], y + pos[1]
            if cur:
                subs.append(cur)
            cur = [(x, y)]
            pos = start = (x, y)
            lastc = lastq = None
            cmd = "l" if rel else "L"
        elif C == "L":
            x, y = num(), num()
            if rel:
                x, y = x + pos[0], y + pos[1]
            cur.append((x, y))
            pos = (x, y)
            lastc = lastq = None
        elif C == "H":
            x = num() + (pos[0] if rel else 0)
            cur.append((x, pos[1]))
            pos = (x, pos[1])
            lastc = lastq = None
        elif C == "V":
            y = num() + (pos[1] if rel else 0)
            cur.append((pos[0], y))
            pos = (pos[0], y)
            lastc = lastq = None
        elif C == "C":
            x1, y1, x2, y2, x, y = [num() for _ in range(6)]
            if rel:
                x1, y1, x2, y2, x, y = x1 + pos[0], y1 + pos[1], x2 + pos[0], y2 + pos[1], x + pos[0], y + pos[1]
            cur += flatten_cubic(pos, (x1, y1), (x2, y2), (x, y), tol)
            lastc, pos, lastq = (x2, y2), (x, y), None
        elif C == "S":
            x2, y2, x, y = [num() for _ in range(4)]
            if rel:
                x2, y2, x, y = x2 + pos[0], y2 + pos[1], x + pos[0], y + pos[1]
            x1, y1 = (2 * pos[0] - lastc[0], 2 * pos[1] - lastc[1]) if lastc else pos
            cur += flatten_cubic(pos, (x1, y1), (x2, y2), (x, y), tol)
            lastc, pos, lastq = (x2, y2), (x, y), None
        elif C == "Q":
            x1, y1, x, y = [num() for _ in range(4)]
            if rel:
                x1, y1, x, y = x1 + pos[0], y1 + pos[1], x + pos[0], y + pos[1]
            cur += flatten_quad(pos, (x1, y1), (x, y), tol)
            lastq, pos, lastc = (x1, y1), (x, y), None
        elif C == "T":
            x, y = num(), num()
            if rel:
                x, y = x + pos[0], y + pos[1]
            x1, y1 = (2 * pos[0] - lastq[0], 2 * pos[1] - lastq[1]) if lastq else pos
            cur += flatten_quad(pos, (x1, y1), (x, y), tol)
            lastq, pos, lastc = (x1, y1), (x, y), None
        elif C == "A":   # none in the drawing; an arc is taken as a line
            x, y = [num() for _ in range(7)][5:]
            if rel:
                x, y = x + pos[0], y + pos[1]
            cur.append((x, y))
            pos = (x, y)
            lastc = lastq = None
        else:
            raise ValueError("path command " + cmd)
    if cur:
        subs.append(cur)
    return subs


def area(poly):
    a = 0
    for k in range(len(poly)):
        x0, y0 = poly[k]
        x1, y1 = poly[(k + 1) % len(poly)]
        a += x0 * y1 - x1 * y0
    return a / 2


def fill_of(p):
    f = re.search(r'\bfill="([^"]*)"', p)
    st = re.search(r'style="([^"]*)"', p)
    c = f.group(1) if f else None
    if st and "fill:" in st.group(1):
        c = re.search(r"fill:([^;]*)", st.group(1)).group(1)
    return c.lower()


# --- the palette of the owner's colour picture ---------------------------------

# its colours from dark to light, by brightness (the mean of r, g and b)
RAMP = [(60.0, "#413b38"), (75.5, "#504b47"), (88.8, "#5e5854"), (99.1, "#6a625d"), (106.2, "#736963"),
        (121.1, "#85786e"), (129.0, "#8c7f77"), (132.9, "#90837b"), (145.0, "#9c8f88"), (163.5, "#b4a196"),
        (199.3, "#cfc7c1")]
CORE = "#8a796c"      # the picture's own salt colour, kept as it is
FAULT = "#3b2530"     # the dark purple fault marks


def hx(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def tohex(t):
    return "#%02x%02x%02x" % tuple(max(0, min(255, int(round(v)))) for v in t)


def lum(c):
    r, g, b = hx(c)
    return (r + g + b) / 3


def on_ramp(L):
    if L <= RAMP[0][0]:
        f = L / RAMP[0][0]
        return tohex(tuple(v * f for v in hx(RAMP[0][1])))
    for (l0, c0), (l1, c1) in zip(RAMP, RAMP[1:]):
        if L <= l1:
            t = (L - l0) / (l1 - l0)
            a, b = hx(c0), hx(c1)
            return tohex(tuple(a[i] + (b[i] - a[i]) * t for i in range(3)))
    l0, c0 = RAMP[-1]
    t = min(1, (L - l0) / (255 - l0))
    return tohex(tuple(v + (255 - v) * t for v in hx(c0)))


def is_fault(c):
    r, g, b = hx(c)
    return r - g > 6 and b - g > 6 and lum(c) < 70


def recolour(c):
    if c == CORE:
        return CORE
    if is_fault(c):
        return FAULT
    # the drawing's range of brightness squeezed onto the picture's: its
    # lightest (the cap) lands on the picture's light mauve, not on white
    return on_ramp(60 + 0.64 * (lum(c) - 61))


# --- which shapes to keep --------------------------------------------------------

def left_out(fill, x0, x1, y0, y1):
    if y0 >= 744:                                   # under the foot
        return True
    if fill in ("#32312f", "#2e2c2d"):              # the limestone band
        return True
    if y0 >= 726 and fill in ("#3e3e3c", "#393836"):
        return True
    if x0 >= 5100 and x1 <= 5200 and y0 >= 650 and y1 <= 700:   # "Salt"
        return True
    if x0 >= 5240 and y0 >= 700:                    # "ZECHSTEIN GP"
        return True
    return False


def main():
    s = open(SRC, encoding="utf-8").read()
    paths = re.findall(r"<path\b.*?/>", s, re.S)
    shapes = [   # patches where the names were cut out, under everything
        ("#aba8a1", [[(5095, 645), (5215, 645), (5215, 697), (5095, 688)]]),
        ("#8c8984", [[(5095, 688), (5215, 697), (5215, 736), (5095, 736)]]),
        ("#8c8984", [[(5228, 694), (5545, 699), (5545, 740), (5228, 740)]]),
    ]
    for p in paths:
        d = re.search(r'\bd="([^"]*)"', p).group(1)
        pts = [q for sp in parse(d) for q in sp]
        xs, ys = [q[0] for q in pts], [q[1] for q in pts]
        fill = fill_of(p)
        if left_out(fill, min(xs), max(xs), min(ys), max(ys)):
            continue
        shapes.append((fill, parse(d, tol=0.25)))

    def simplify(sp):
        if len(sp) < 4:
            return sp
        q = list(LineString(sp + [sp[0]]).simplify(TOL, preserve_topology=False).coords)[:-1]
        return q if len(q) >= 3 else sp

    kept = []
    for c, subs in shapes:
        ss = [[(round(x), round(y)) for x, y in simplify(sp)] for sp in subs if len(sp) >= 3 and abs(area(sp)) >= MINA]
        if ss:
            kept.append((c, ss))

    # the outline: every shape together, small gaps closed, and its top from
    # the top of its left edge to the top of its right edge
    polys = []
    for c, subs in shapes:
        for sp in subs:
            if len(sp) >= 3 and abs(area(sp)) > 4:
                pg = Polygon(sp)
                polys.append(pg if pg.is_valid else pg.buffer(0))
    U = unary_union(polys).buffer(2.5, join_style="mitre").buffer(-2.5, join_style="mitre")
    if U.geom_type == "MultiPolygon":
        U = max(U.geoms, key=lambda g: g.area)
    ring = list(U.exterior.coords)[:-1]
    n = len(ring)

    def corner(sel):
        return min([i for i, (x, y) in enumerate(ring) if sel(x)], key=lambda i: ring[i][1])

    iL, iR = corner(lambda x: x <= 4), corner(lambda x: x >= 5536)
    arc1 = [ring[(iL + j) % n] for j in range(((iR - iL) % n) + 1)]
    arc2 = [ring[(iR + j) % n] for j in range(((iL - iR) % n) + 1)][::-1]
    top = arc1 if sum(p[1] for p in arc1) / len(arc1) < sum(p[1] for p in arc2) / len(arc2) else arc2
    top = [(round(x, 1), round(y, 1)) for x, y in LineString(top).simplify(0.8).coords]

    # the data, each shape as "colour:x,y,dx,dy,...;..." (first point, then steps)
    def share(rx):
        return (B + A / 3 * (rx - 2)) / 1834

    xmap = [[2, -0.03], [40, round(share(40), 6)], [5510, round(share(5510), 6)], [5540, 1.02]]
    ky = A / 3 / (1834 / 1600)
    cols, idx, enc = [], {}, []
    for c, subs in kept:
        key = recolour(c) + ("f" if is_fault(c) else "")
        if key not in idx:
            idx[key] = len(cols)
            cols.append(key)
        parts = []
        for sp in subs:
            o = list(sp[0])
            for (px, py), (x, y) in zip(sp, sp[1:]):
                o += [x - px, y - py]
            parts.append(",".join(str(v) for v in o))
        enc.append(str(idx[key]) + ":" + ";".join(parts))
    flat = []
    for x, y in top:
        flat += [x, y]
    js = """/* The Zechstein salt under the North Sea drawing: the owner's own vector
   drawing of it (zechstein_vector_wrongcolor.svg), without the names traced
   into it and the limestone band under it, in the colours of their colour
   picture (its oil colour left out). Made by tools/zechstein-data.py; read
   by subsurface.js.
   xmap: raw x -> share of the page's width (piecewise linear: the drawing at
   its own scale in the middle, its first and last few px stretched out past
   the page's edges); foot: the raw y of the salt's foot; ky: u (1/1600 of
   the width) per raw px. colours: by index, "f" marking the fault marks.
   shapes: "colour:x,y,dx,dy,...;x,y,..." per shape, "|" between shapes,
   drawn in this order. top: its outline over the top, raw x,y pairs. */
window.GEO_ZECHSTEIN = {
  xmap: %s,
  foot: %s, ky: %s,
  colours: %s,
  shapes: "%s",
  top: %s
};
""" % (json.dumps(xmap), F, round(ky, 6), json.dumps(cols), "|".join(enc), json.dumps(flat))
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(js)
    print("%d shapes, %d points, %d colours, outline %d points, %d bytes -> %s"
          % (len(kept), sum(len(q) for _, ss in kept for q in ss), len(cols), len(top), len(js), OUT), file=sys.stderr)


if __name__ == "__main__":
    main()
