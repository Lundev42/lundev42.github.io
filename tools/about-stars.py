#!/usr/bin/env python3
"""Draw the star tile for the sky over the About picture.

Writes assets/img/about/stars.svg: one tile (W x H px) of small stars,
scattered at random but evenly (no clumps, no empty holes: each new star is
the best of a few tries, the one farthest from the others). Most are tiny
points; a few are a little bigger with a soft glow. Their colours run from a
warm white to a cool white, as real stars do. The page lays the tile twice,
at two sizes and offsets, so no pattern shows.

Run from the repo root:  python3 tools/about-stars.py
"""
import random

W, H = 1100, 700
N = 70
OUT = "assets/img/about/stars.svg"
TINTS = ["#ffffff", "#fff6e6", "#ffefd6", "#eef3ff", "#e2ebff"]


def main():
    rnd = random.Random(1213)
    pts = []
    for _ in range(N):
        best, dist = None, -1
        for _ in range(12):
            p = (rnd.uniform(0, W), rnd.uniform(0, H))
            # distance on the torus, so the tile repeats without seams
            d = min((min(abs(p[0] - q[0]), W - abs(p[0] - q[0])) ** 2 +
                     min(abs(p[1] - q[1]), H - abs(p[1] - q[1])) ** 2 for q in pts), default=1e9)
            if d > dist:
                best, dist = p, d
        pts.append(best)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
           '<defs><radialGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/>'
           '<stop offset="0.35" stop-color="#fff" stop-opacity="0.16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>'
           '</radialGradient></defs>']
    for x, y in pts:
        u = rnd.random()
        tint = rnd.choice(TINTS)
        if u < 0.08:            # a few brighter stars, with a soft glow round them
            r, a = rnd.uniform(1.2, 1.6), rnd.uniform(0.85, 1)
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r * 4.5:.1f}" fill="url(#g)" opacity="{a * 0.8:.2f}"/>')
        elif u < 0.35:
            r, a = rnd.uniform(0.8, 1.1), rnd.uniform(0.6, 0.9)
        else:                   # most are faint points
            r, a = rnd.uniform(0.5, 0.8), rnd.uniform(0.3, 0.7)
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="{tint}" opacity="{a:.2f}"/>')
    out.append("</svg>")
    open(OUT, "w").write("\n".join(out) + "\n")
    print(f"{OUT}: {N} stars")


if __name__ == "__main__":
    main()
