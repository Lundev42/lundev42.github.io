#!/usr/bin/env python3
"""Draws the three rock samples on Geologi (granite, sandstone, gneiss) as
flat vector pictures, in the manner of the About picture: no photographs,
no gradients, only shapes. Same seed, same pictures.

    python3 tools/rock-swatches.py assets/img/rocks     (numpy scipy shapely contourpy)
"""
import sys
from pathlib import Path

import numpy as np
from contourpy import FillType, contour_generator
from scipy.ndimage import gaussian_filter
from scipy.spatial import Voronoi, cKDTree
from shapely import affinity
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

W, H = 720, 300
FRAME = box(0, 0, W, H)


def polys(geom):
    if geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom]
    return [g for g in getattr(geom, "geoms", []) if isinstance(g, Polygon)]


def ring(coords, nd=0):
    pts = [(round(x, nd), round(y, nd)) for x, y in coords]
    out, last = [], None
    for p in pts:
        if p != last:
            out.append(p)
        last = p
    if out[0] == out[-1]:
        out.pop()
    if len(out) < 3:
        return ""
    fmt = (lambda v: f"{v:.0f}") if nd == 0 else (lambda v: f"{v:.{nd}f}".rstrip("0").rstrip("."))
    d = f"M{fmt(out[0][0])} {fmt(out[0][1])}"
    prev = out[0]
    for p in out[1:]:
        d += f"l{fmt(p[0] - prev[0])} {fmt(p[1] - prev[1])}"
        prev = p
    return d + "z"


def path(geoms, nd=0):
    d = ""
    for g in geoms:
        for p in polys(g):
            d += ring(p.exterior.coords, nd) + "".join(ring(i.coords, nd) for i in p.interiors)
    return d


def svg(layers, name, out):
    body = "".join(layers)
    text = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">{body}</svg>\n'
    (out / f"{name}.svg").write_text(text)
    print(name, len(text))


def poisson(rng, r, w, h, pad):
    """evenly scattered points at least r apart"""
    pts = []
    tree = None
    for _ in range(9000):
        p = rng.uniform((-pad, -pad), (w + pad, h + pad))
        if pts:
            if len(pts) % 40 == 0 or tree is None:
                tree = cKDTree(pts)
                fresh = []
            if tree.query(p)[0] < r or any(np.hypot(*(p - q)) < r for q in fresh):
                continue
            fresh.append(p)
        pts.append(p)
    return np.array(pts)


def cells(pts):
    v = Voronoi(pts)
    for i, reg in enumerate(v.point_region):
        idx = v.regions[reg]
        if idx and -1 not in idx:
            yield i, Polygon(v.vertices[idx])


# ── granite: crystals grown into each other, some of the feldspars large ──
def granite(out):
    rng = np.random.default_rng(5)
    pts = poisson(rng, 11.5, W, H, 40)
    tree = cKDTree(pts)
    tones = {
        "quartz": ["#8d8a86", "#9a9793", "#807d79"],
        "plag": ["#d9cfc0", "#cdc2b2", "#e3dacb"],
        "kfsp": ["#b98371", "#c08d7b", "#b27b69"],
        "bio": ["#302b28", "#3c3531"],
    }
    kind = rng.choice(["quartz", "plag", "kfsp", "bio"], size=len(pts), p=[0.33, 0.33, 0.17, 0.17])
    # crystals of uneven size: many cells grow on into a neighbour's place
    owner = np.arange(len(pts))
    for i in rng.permutation(len(pts)):
        if rng.random() < 0.62:
            near = tree.query(pts[i], k=5)[1][1:]
            owner[i] = owner[near[rng.integers(4)]]
    groups = {}
    for i, poly in cells(pts):
        groups.setdefault(owner[i], []).append(poly)
    # the large feldspars: rough-edged tablets, the two halves of the twin
    # only a shade apart
    laths, tries = [], 0
    while len(laths) < 15 and tries < 900:
        tries += 1
        c = rng.uniform((0, 0), (W, H))
        L, B = rng.uniform(40, 88), rng.uniform(24, 40)
        a = rng.normal(20, 38)
        t = np.array([(-L / 2, -B * 0.2), (-L * 0.36, -B / 2), (L * 0.1, -B * 0.46), (L * 0.42, -B / 2), (L / 2, -B * 0.1),
                      (L * 0.4, B / 2), (-L * 0.05, B * 0.45), (-L * 0.44, B / 2)])
        t += rng.normal(0, 1.7, t.shape)
        turn = lambda g: affinity.translate(affinity.rotate(g, a, origin=(0, 0)), *c)
        g = turn(Polygon(t))
        if any(g.distance(o) < 16 for o, _ in laths):
            continue
        k = rng.uniform(-0.12, 0.2) * B
        laths.append((g, g.intersection(turn(Polygon([(-L, k), (L, k + 2), (L, B), (-L, B)])))))
    large = unary_union([g for g, _ in laths])
    layers = [f'<path fill="#75706b" d="M0 0h{W}v{H}H0z"/>']
    by = {}
    for o, ps in groups.items():
        g = unary_union(ps).intersection(FRAME).difference(large).buffer(-0.45)
        t = tones[kind[o]]
        base = int(rng.integers(len(t)))
        for p in polys(g):
            if p.area < 5:
                continue
            by.setdefault(t[base], []).append(p)
            # part of a crystal catches the light on its cleavage
            if kind[o] != "bio" and rng.random() < 0.5:
                c = np.array(p.representative_point().coords[0])
                a = rng.uniform(0, np.pi)
                d = np.array([np.cos(a), np.sin(a)]) * 90
                n = np.array([-d[1], d[0]])
                by.setdefault(t[(base + 1) % len(t)], []).append(p.intersection(Polygon([c - d, c + d, c + d + n, c - d + n])))
    for col, gs in by.items():
        layers.append(f'<path fill="{col}" d="{path(gs)}"/>')
    layers.append(f'<path fill="#c99784" d="{path([g.intersection(FRAME).buffer(-0.4) for g, _ in laths])}"/>')
    layers.append(f'<path fill="#c28d7a" d="{path([h.intersection(FRAME).buffer(-0.4) for _, h in laths])}"/>')
    svg(layers, "granite", out)


# ── sandstone: dunes and river bars, one set of slanting beds on another ──
def sandstone(out):
    rng = np.random.default_rng(11)
    xs = np.linspace(-20, W + 20, 60)
    # the surfaces between the sets
    ys = [-14, 58, 104, 178, 236, 318]
    amp = [0, 5, 4, 7, 5, 0]
    surf = []
    for y, a in zip(ys, amp):
        ph, wl = rng.uniform(0, 6.28), rng.uniform(420, 760)
        slope = rng.uniform(-0.03, 0.03)
        surf.append(y + a * np.sin(2 * np.pi * xs / wl + ph) + slope * (xs - W / 2))
    tones = ["#c69a5c", "#b98a4e", "#d3ab70", "#aa7b43", "#cda264", "#bf9156", "#dbb782"]
    layers = [f'<path fill="#c0935a" d="M0 0h{W}v{H}H0z"/>']
    by, lines = {}, []
    dirs = [1, 0, 1, -1, 1]
    for k in range(5):
        top, bot = surf[k], surf[k + 1]
        body = Polygon(list(zip(xs, top)) + list(zip(xs[::-1], bot[::-1]))).buffer(0)
        yt, yb = top.min() - 6, bot.max() + 6
        h = yb - yt
        if dirs[k] == 0:
            # flat beds
            y = yt
            while y < yb:
                t = rng.uniform(3, 9)
                col = tones[rng.integers(len(tones))]
                wob = 1.1 * np.sin(xs / rng.uniform(60, 110) + rng.uniform(0, 6))
                yy = np.interp(xs, xs, top) * 0.5 + bot * 0.5 - (top.mean() + bot.mean()) / 2
                g = Polygon(list(zip(xs, y + wob + yy)) + list(zip(xs[::-1], (y + t + wob + yy)[::-1])))
                by.setdefault(col, []).append(g.intersection(body).intersection(FRAME))
                y += t
            continue
        # slanting beds: steep at the top, flattening out along the floor
        u = np.linspace(0, 1, 16)
        reach = h * rng.uniform(2.1, 2.7)
        x = -reach - 40
        while x < W + reach + 40:
            t = rng.uniform(7, 19)
            col = tones[rng.integers(len(tones))]
            cx = (u ** 1.9) * reach
            cy = yt + u ** 0.72 * h
            cy = yt + (1 - (1 - u) ** 1.75) * h
            a = np.column_stack([x + dirs[k] * cx, cy])
            b = np.column_stack([x + dirs[k] * cx + t, cy])
            g = Polygon(np.vstack([a, b[::-1]])).buffer(0)
            by.setdefault(col, []).append(g.intersection(body).intersection(FRAME))
            if rng.random() < 0.3:
                lines.append(LineString(a).intersection(body).intersection(FRAME))
            x += t
    for col, gs in by.items():
        layers.append(f'<path fill="{col}" d="{path(gs)}"/>')

    def linepath(ls):
        d = ""
        for l in ls:
            for q in getattr(l, "geoms", [l]):
                if q.geom_type != "LineString" or q.length < 8:
                    continue
                c = np.round(np.array(q.coords)).astype(int)
                d += f"M{c[0][0]} {c[0][1]}" + "".join(f"l{b[0]} {b[1]}" for b in np.diff(c, axis=0) if b.any())
        return d
    layers.append(f'<path fill="none" stroke="#7d5227" stroke-opacity=".55" d="{linepath(lines)}"/>')
    # the surfaces themselves, stained by iron
    s = []
    for k in range(1, 5):
        s.append(LineString(np.column_stack([xs, surf[k]])).intersection(FRAME))
    layers.append(f'<path fill="none" stroke="#8a4a26" stroke-width="2.2" stroke-opacity=".8" d="{linepath(s)}"/>')
    # grains
    for col, n, w in (("#6f4a22", 420, 1.7), ("#f0d7a8", 380, 1.9), ("#8f5a35", 150, 2.4)):
        p = rng.uniform((0, 0), (W, H), (n, 2)).round().astype(int)
        p = p[np.lexsort((p[:, 0], p[:, 1] // 12))]
        d = "".join(f"M{a} {b}h0" for a, b in p)
        layers.append(f'<path fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-opacity=".7" d="{d}"/>')
    svg(layers, "sandstone", out)


# ── gneiss: light and dark bands, folded while the rock was hot ──
def gneiss(out):
    rng = np.random.default_rng(23)
    step = 4
    gx, gy = np.meshgrid(np.arange(-8, W + 9, step), np.arange(-8, H + 9, step))
    noise = gaussian_filter(rng.normal(size=gx.shape), (14, 26))
    noise /= noise.std()
    fine = gaussian_filter(rng.normal(size=gx.shape), (4, 11))
    fine /= fine.std()
    tight = 0.45 + 0.55 / (1 + np.exp(-(gx - 250) / 70)) * (1 / (1 + np.exp((gx - 610) / 50)))
    f = (gy
         + 46 * tight * np.sin(gx / 47 + 0.9 * np.sin(gy / 88) + 0.4)
         + 15 * tight * np.sin(gx / 21 + gy / 60 + 1.4)
         + 0.16 * gx + 7 * noise + 1.6 * fine)
    lo, hi = f.min() - 2, f.max() + 2
    levels = [lo]
    light = True
    cols = []
    L = ["#cfc3b3", "#c2b5a4", "#d9cebf", "#c9a894", "#b9ab9b"]
    D = ["#4a4540", "#3a3632", "#5d5751", "#332f2c", "#6f675f"]
    while levels[-1] < hi:
        t = rng.gamma(2.2, 5.2) + 3 if light else rng.gamma(2.0, 3.6) + 2.2
        levels.append(levels[-1] + t)
        cols.append((L if light else D)[rng.integers(5)])
        light = not light
    gen = contour_generator(x=gx, y=gy, z=f, fill_type=FillType.OuterOffset)
    by = {}
    for a, b, col in zip(levels[:-1], levels[1:], cols):
        pts_list, offs = gen.filled(a, b)
        for pts, off in zip(pts_list, offs):
            rings = [pts[off[i]:off[i + 1]] for i in range(len(off) - 1)]
            g = Polygon(rings[0], [r for r in rings[1:] if len(r) > 3]).buffer(0)
            by.setdefault(col, []).append(g.simplify(0.45).intersection(FRAME))
    layers = [f'<path fill="#8f867b" d="M0 0h{W}v{H}H0z"/>']
    for col, gs in by.items():
        layers.append(f'<path fill="{col}" d="{path(gs)}"/>')
    svg(layers, "gneiss", out)


if __name__ == "__main__":
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/img/rocks")
    target.mkdir(parents=True, exist_ok=True)
    granite(target)
    sandstone(target)
    gneiss(target)
