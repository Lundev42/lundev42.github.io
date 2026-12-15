#!/usr/bin/env python3
"""Draw the star tile for the sky over the About picture.

Writes assets/img/about/stars.svg: one tile (W x H px) of stars, scattered
at random but evenly (no clumps, no empty holes: each new star is the best
of a few tries, the one farthest from the others). As in the owner's
picture of the scene at dusk, they are few and clear: small bright points,
a few bigger ones with a soft glow, and SPARKLES of them with four thin
rays, like a star seen through the eye. Their colours run from a warm white
to a cool white, as real stars do. The page lays the tile twice, at two
sizes and offsets, so no pattern shows.

Run from the repo root:  python3 tools/about-stars.py
"""
import random

W, H = 1100, 700
N = 28
SPARKLES = 2
SPARKLE_ROWS = 480         # sparkles lie between rows 60 and this
OUT = "assets/img/about/stars.svg"
TINTS = ["#ffffff", "#fff6e6", "#ffefd6", "#eef3ff", "#e2ebff"]


def sparkle(x, y, r, tint):
    """Four thin rays (r px long) round a bright point, and a glow."""
    w = r * 0.13
    d = (f"M{x:.1f} {y - r:.1f} L{x + w:.2f} {y - w:.2f} L{x + r:.1f} {y:.1f} L{x + w:.2f} {y + w:.2f} "
         f"L{x:.1f} {y + r:.1f} L{x - w:.2f} {y + w:.2f} L{x - r:.1f} {y:.1f} L{x - w:.2f} {y - w:.2f} Z")
    return [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r * 0.9:.1f}" fill="url(#g)" opacity="0.85"/>',
            f'<path d="{d}" fill="{tint}" opacity="0.9"/>',
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r * 0.16:.2f}" fill="#fff"/>']


def main():
    rnd = random.Random(1215)
    pts = []
    for _ in range(N + SPARKLES):
        best, dist = None, -1
        for _ in range(16):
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
    for i, (x, y) in enumerate(pts):
        tint = rnd.choice(TINTS)
        if i < SPARKLES:          # the sparkles: well inside the tile, so no ray is cut at its edge,
            # and in rows that neither of the page's two layers puts at the top of the section
            x, y = 40 + x * (W - 80) / W, 60 + y * (SPARKLE_ROWS - 60) / H
            out += sparkle(x, y, rnd.uniform(6.5, 8.5), tint)
            continue
        u = rnd.random()
        if u < 0.14:              # a few bigger stars, with a soft glow round them
            r, a = rnd.uniform(1.2, 1.5), rnd.uniform(0.9, 1)
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r * 4:.1f}" fill="url(#g)" opacity="{a * 0.75:.2f}"/>')
        elif u < 0.5:
            r, a = rnd.uniform(0.9, 1.15), rnd.uniform(0.75, 0.95)
        else:                     # most are small clear points
            r, a = rnd.uniform(0.65, 0.9), rnd.uniform(0.55, 0.85)
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="{tint}" opacity="{a:.2f}"/>')
    out.append("</svg>")
    open(OUT, "w").write("\n".join(out) + "\n")
    print(f"{OUT}: {N} stars and {SPARKLES} sparkles")


if __name__ == "__main__":
    main()
