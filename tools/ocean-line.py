"""Draw the sea surface across "Jobberfaring" on the front page.

A cross-section of the sea, like a 2-D illustration: the water line, a soft
glow along it, a few glints just under it and a faint body of water that
fades out with depth. It is one tile, TILE px wide, that repeats along the
line without a seam: every wave in it fits a whole number of times into the
tile. The colours come from the page (CSS classes), so they follow the theme.

Usage:  python3 tools/ocean-line.py > snippet.html
"""
import math
import random

TILE = 2400          # px; the pattern repeats after this many pixels
HEIGHT = 180         # px; the tile's height: the water fades out above this
SURFACE = 44         # px; the calm water line, from the top of the tile
STEP = 20            # px between the points the curves are drawn through

# (times the wave fits in the tile, height in px, phase): a slow swell with
# smaller waves and ripples riding on it
WAVES = [
    (2, 5.6, 0.7),
    (3, 2.9, 2.1),
    (5, 3.4, 4.0),
    (8, 1.8, 1.2),
    (13, 1.3, 5.3),
    (21, 0.8, 2.8),
    (34, 0.45, 0.4),
    (55, 0.25, 3.9),
]


def surface(x):
    """y of the water line at x (y grows downwards, crests are up)."""
    y = SURFACE
    for k, a, phase in WAVES:
        t = 2 * math.pi * k * x / TILE + phase
        # a little sharper at the crests and flatter in the troughs, like
        # real waves (a touch of the second harmonic)
        y -= a * (math.sin(t) - 0.18 * math.cos(2 * t))
    return y


def num(v, digits=2):
    """A short number for a path: no trailing zeros, no leading zero."""
    t = f"{v:.{digits}f}".rstrip("0").rstrip(".")
    if t in ("-0", ""):
        t = "0"
    return t.replace("0.", ".", 1) if t.startswith("0.") else t.replace("-0.", "-.", 1)


def pair(x, y):
    return num(x, 1) + ("," if not num(y).startswith("-") else "") + num(y)


def smooth_path(points):
    """A Catmull-Rom spline through the points, as relative cubic Beziers."""
    out = ["M" + pair(*points[0]) + "c"]
    for i in range(len(points) - 1):
        p0 = points[max(i - 1, 0)]
        p1, p2 = points[i], points[i + 1]
        p3 = points[min(i + 2, len(points) - 1)]
        c1 = ((p2[0] - p0[0]) / 6, (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - p1[0] - (p3[0] - p1[0]) / 6, p2[1] - p1[1] - (p3[1] - p1[1]) / 6)
        end = (p2[0] - p1[0], p2[1] - p1[1])
        seg = " ".join(pair(*q) for q in (c1, c2, end))
        out.append(seg if i == 0 else (" " if not seg.startswith("-") else "") + seg)
    return "".join(out)


def line_points(x0, x1, dy=0.0):
    xs = [x0 + i * STEP for i in range(int((x1 - x0) / STEP) + 1)]
    if xs[-1] < x1:
        xs.append(x1)
    return [(x, surface(x) + dy) for x in xs]


def main():
    # the line runs a little past both ends of the tile, so its round ends
    # are cut off by the tile and the next tile carries on without a seam
    line = smooth_path(line_points(-2 * STEP, TILE + 2 * STEP))
    water = smooth_path(line_points(-2 * STEP, TILE + 2 * STEP)) + f"V{HEIGHT}H{-2 * STEP}Z"

    # glints: little groups of two or three short strokes of light just under
    # the surface, following it, like the ripples in a drawing of the sea
    rnd = random.Random(11)
    glints = []
    x = 60
    while x < TILE - 160:
        for row in range(rnd.choice((2, 2, 3))):
            length = rnd.uniform(16, 42) * (1 - 0.28 * row)
            gx0 = x + rnd.uniform(-6, 14) + row * rnd.uniform(8, 22)
            depth = 7 + row * 5.5 + rnd.uniform(-1, 1)
            pts = [(gx, surface(gx) + depth) for gx in [gx0 + length * i / 4 for i in range(5)]]
            glints.append("M" + " ".join(pair(px, py) for px, py in pts))
        x += rnd.uniform(210, 420)
    glint_path = "".join(glints)

    # two layers: the water (which may show faintly behind the text) and the
    # line with its glow and glints (which fades out before the text)
    print(f'''<svg class="ocean-svg ocean-water-layer" width="100%" height="{HEIGHT}" focusable="false">
<defs>
<path id="ocean-surface" d="{line}"/>
<linearGradient id="ocean-depth" gradientUnits="userSpaceOnUse" x1="0" y1="{SURFACE - 14}" x2="0" y2="{HEIGHT}">
<stop class="ocean-depth-0" offset="0"/><stop class="ocean-depth-1" offset="0.16"/><stop class="ocean-depth-2" offset="1"/>
</linearGradient>
<filter id="ocean-blur" x="-1%" y="-100%" width="102%" height="300%"><feGaussianBlur stdDeviation="3.5"/></filter>
<pattern id="ocean-water-tile" patternUnits="userSpaceOnUse" width="{TILE}" height="{HEIGHT}">
<path class="ocean-water" d="{water}"/>
</pattern>
<pattern id="ocean-line-tile" patternUnits="userSpaceOnUse" width="{TILE}" height="{HEIGHT}">
<path class="ocean-glints" d="{glint_path}"/>
<use href="#ocean-surface" class="ocean-glow" filter="url(#ocean-blur)"/>
<use href="#ocean-surface" class="ocean-line"/>
</pattern>
</defs>
<rect width="100%" height="{HEIGHT}" fill="url(#ocean-water-tile)"/>
</svg>
<svg class="ocean-svg ocean-line-layer" width="100%" height="{HEIGHT}" focusable="false">
<rect width="100%" height="{HEIGHT}" fill="url(#ocean-line-tile)"/>
</svg>''')


if __name__ == "__main__":
    main()
