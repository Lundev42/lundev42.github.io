#!/usr/bin/env python3
"""Build the About-me background scene from the hand-off pictures.

The scene is one wide picture made of two traced pictures, side by side:

  * tools/about-scene.svg, the Dolomites sunset we were given (file2.svg,
    1709 flat-coloured shapes on a 2912 x 1440 canvas, drawn back to front):
    Tre Cime and Cinque Torri. It is the right part of the scene and keeps
    its own units, so nothing in it moves or changes size.
  * tools/about-scene-seceda.svg, the wide version made from it (Seceda on the
    left, a valley, then Tre Cime again). Only its left part is used: Seceda
    and the valley over to Tre Cime. It is scaled and placed (LEFT_M) so its
    Tre Cime lie exactly on the towers of the first picture, and it hands
    over to that picture along SEAM, a line that runs down the left edge of
    the towers' picture, bends round behind the foot of the first tower and,
    near the bottom, follows the edge of the dark foreground hill.

The scene ends with the pictures: nothing is added beyond Seceda on the left
or beyond Cinque Torri on the right.

  1. The shapes of the banded sky are dropped (SKY_PATHS, LEFT_SKY) together
     with the shapes nothing shows of. A smooth sky image takes the sky's
     place: the sky of the owner's picture of their scene at dusk (SKY_REF),
     falling slowly from the glow over the horizon into the night, and
     running on far above the picture so the atmosphere fills the whole
     section up to its top edge.
  2. Small blob-like trees (TREES, none in the current picture) can be
     redrawn as narrow spruces: a wedge, wide at the foot and pointed at
     the top, with a few short branch tips along its sides.
  3. Every other shape keeps its outline. Its colour becomes a CSS custom
     property per colour theme: Devon takes the colours of the owner's
     picture of the scene at dusk (DUSK_LAND), the other periods map the
     picture's own colours in OKLCH (keeping light and shadow), so every
     theme repaints the scene.
  4. The light of the dusk lies behind and over the land (atmosphere()):
     a glow and soft beams behind the Tre Cime, the ridges lit from
     behind, haze, mist and the lit huts of two villages.

Run from the repo root:  python3 tools/about-scene.py
Needs numpy, scipy, opencv and Pillow. It rewrites the <svg class="about-scene">
element and the generated CSS between the scene-tones markers in index.html.
Use --debug DIR to write a preview page per theme.
"""
import argparse
import base64
import json
import os
import re
import sys

import cv2
import numpy as np
from scipy.signal import find_peaks

SRC = "tools/about-scene.svg"              # Tre Cime and Cinque Torri: the right part
SRC_LEFT = "tools/about-scene-seceda.svg"  # Seceda and the valley: the left part
HTML = "index.html"
# The user's own finishing touches: the scene as exported by this script
# (Devon colours), with shapes and colours changed by hand in Inkscape. When
# it is there, its land is what the page draws (each fill becoming a theme
# colour as usual); this script still makes the sky.
EDITED = "tools/about-scene-edited.svg"

W, H = 2912, 1440          # canvas of the right picture; the scene uses its units
TOP = -67                  # first row drawn (above the canvas: only sky there), so the
                           # towers start 14 % down the scene
X0 = -2553                 # the scene's left edge: the left edge of the Seceda picture
# The left picture's units to the scene's (found by matching its Tre Cime to
# the right picture's: scale 1.334, turned 0.54 degrees)
LEFT_M = ((1.33369471, -0.01248107, -2553.27521),
          (0.01248107, 1.33369471, -64.8051486))
# Where the left picture hands over to the right one, top to bottom (scene
# units), along edges both pictures share, so the hand-over does not show:
# the right picture's left edge through the sky, round the foot of the
# first tower (the left picture's mountain slopes down behind it), down the
# edge of the light stripe of scree below the towers, across the meadow in
# a slope that tapers the right picture's ochre band out, along the top of
# its dark foreground hill, which then slopes down to the bottom edge.
SEAM = [(2, TOP), (2, 718), (14, 724), (50, 736), (86, 748), (100, 754), (115, 775), (130, 792),
        (141, 800), (136, 820), (135, 840), (146, 860), (158, 880), (170, 900), (183, 920),
        (195, 940), (207, 960), (219, 980), (231, 1000), (243, 1020), (256, 1040), (275, 1060),
        (288, 1080), (292, 1100), (294, 1118), (200, 1142), (120, 1160), (42, 1184), (56, 1192),
        (69, 1200), (82, 1208), (94, 1216), (106, 1224), (114, 1232), (121, 1240), (126, 1248),
        (129, 1256), (132, 1264), (136, 1272), (144, 1282), (152, 1290), (159, 1297), (115, 1326),
        (78, 1358), (48, 1392), (26, 1420), (16, H)]
OVERLAP = 3                # the left picture reaches this far under the right one

# The towers' picture sits SHIFT units left of where its Tre Cime match the
# left picture's, so its first tower stands in front of the left picture's
# mountains where they slope down towards it. SEAM above is in the towers'
# own units. The left picture's valley narrows too: from WARP[0] to WARP[1]
# (scene units) it is drawn in a little, more and more, and from WARP[1] on
# it moves WARP_SHIFT. In the sky the left picture reaches REACH (towers'
# units) behind the first tower, so its mountains run on behind it.
SHIFT = 215
WARP = (-1100, -150)
WARP_SHIFT = 80
REACH = 140

# The towers' picture's dark foreground hill no longer rises to the left: its
# top edge (towers' units) slopes down from DARK_FROM and runs out into the
# bottom edge at DARK_TO; above it the brown band (DARK_BAND) carries on.
# The bush on the old hill top (TUFT box) is kept where it is.
DARK_FROM, DARK_TO = (700, 1378), (60, H)
DARK_SHAPE, DARK_BAND = 2, "#5A452A"
TUFT = (183, 266, 1250, 1340)

# The hazy, layered far mountains between Tre Cime and Cinque Torri (towers'
# picture, 1-based) keep their outlines, but each mountain is one flat brown
# (from the farthest, lightest, to the nearest, darkest), not bands of haze;
# the ones behind Cinque Torri stay clearly lighter than its rock.
HAZE_GROUPS = {
    "#BD977F": [(1603, 1606), 1648, 1642, 1641, 1638, 1513],    # the big two-peaked one at the back
    "#B9937C": [1303, 1304, (1477, 1482)],                     # the peak by Cinque Torri
    "#A58069": [1476, 1474, (1343, 1347)],                     # the pointed one in the middle
    "#967360": [1475],                                         # the hump in front of it
    "#BA957F": [1312, 1313, 1306, 1004],                       # behind Cinque Torri's towers
    "#86685A": [1302],                                         # the long slope in front
    "#7A604F": [1059],                                         # the lowest, nearest one
}
# The hazy slope at the right edge (5) goes; a copy of the left picture's
# mountains (RIDGE_SRC, a box in its scene units, without RIDGE_DROP, a
# sunlit glow) stands there instead (RIDGES: x scale, y scale, x, y).
HAZE_DROP = [5]
RIDGE_SRC = (-1250, -60, 430, 1020)
RIDGE_DROP = [974, 1017]
RIDGES = [(0.6, 0.6, 3210 - SHIFT, 422)]
# The scene ends at the towers' picture's right edge (W - SHIFT): nothing is
# added beyond it.

# Left picture: shapes repainted in the colour of the ground around them (the
# trodden path in the valley, the spikes along the bottom edge), and its
# small blob-like trees, redrawn as copies of the towers' picture's spruces
# (TREE_SRC, the pair of spruces by the lake, towers' units; TREE_AXES: the
# trunk's column and the tip of each), about as tall as the spruces at the
# same depth there: (shape, trees, height in units).
LEFT_FILL = [383, 96, 97, 98, 39]
LEFT_TREES = [(599, 1, 96), (600, 1, 74), (604, 1, 88), (605, 1, 80), (795, 1, 66),
              (685, 3, 72), (686, 1, 56), (855, 2, 50), (698, 4, 52)]
TREE_SRC = (950, 1060, 1050, 1200)
TREE_AXES = ((984, 1096), (1017, 1067))
# The left picture's light slope (FAN_SHAPE) rises as a scree fan to the
# foot of the first tower, along FAN (scene units, from the foot down to
# where it meets the slope's own top edge), so tower, scree and slope join.
FAN_SHAPE = 608
FAN = [(-117, 764), (-123, 782), (-132, 800), (-145, 820), (-161, 842), (-182, 865), (-207, 887),
       (-238, 908), (-272, 932)]
# Specks: shapes of the towers' picture of at most SPECK_AREA pixels lying on
# the far mountains, and the left picture's small (under SPECK_SIZE units)
# sunlit orange shapes right of SPECK_FROM (scene units), off Seceda.
SPECK_AREA = 150
SPECK_SIZE = 45
SPECK_FROM = -1300
EXT = 10000                # the sky runs on this far above the picture
SKY_PX = 24                # one pixel of the sky image covers 24 x 24 units

THEMES = ["hadean", "cambrian", "devonian", "cretaceous", "quaternary"]
DEFAULT = "cretaceous"

# The sky's shapes of the right picture (1-based, in source order), picked once: every shape
# mostly above the skyline (found from the colour edges of the rendered
# picture), the glow seen between and beside the towers (checked by eye),
# and the specks of colour left floating in the sky. Check them again if
# the source picture changes.
SKY_PATHS = [1, 7, 9, (11, 24), (27, 58), (61, 66), (69, 80), (102, 103), (105, 129), (131, 132),
             (137, 153), (158, 159), (161, 166), 169, (171, 183), (185, 188), 190, 192, (194, 207),
             (211, 215), (217, 234), (239, 249), (276, 281), (283, 284), (287, 289), (291, 292), (294, 300),
             (302, 305), 309, 313, (316, 320), (322, 328), 330, (332, 353), (355, 356), (361, 368), 370,
             (375, 376), (382, 389), (391, 392), (395, 401), (403, 413), (415, 419), (421, 424), (430, 436),
             521, (523, 530), 532, (534, 535), (537, 545), (547, 548), (550, 558), (564, 568), 570, 573,
             575, (583, 590), 613, (627, 631), (633, 635), (640, 644), (646, 652), (654, 657), 661, 664,
             (671, 676), 679, (682, 683), (685, 687), 689, 691, 694, 697, (699, 700), (702, 703), 705,
             (707, 715), (717, 719), 722, 841, 846, 850, (852, 853), 855, 857, (859, 865), 867, 874, 876,
             (878, 882), (884, 887), (890, 896), 898, (900, 902), 910, 942, (944, 948), (952, 955),
             (957, 962), (1122, 1126), 1130, 1134, 1137, (1140, 1141), 1146, (1148, 1149), (1151, 1154),
             (1156, 1157), (1164, 1165), 1180, 1189, 1198, (1200, 1201), (1203, 1204), (1207, 1221),
             (1223, 1246), (1248, 1251), 1254, (1256, 1267), (1270, 1271), (1275, 1276), (1314, 1315),
             (1364, 1365), (1367, 1386), (1388, 1389), (1391, 1393), (1396, 1410), 1413, 1417, (1419, 1422),
             (1425, 1432), (1435, 1436), (1438, 1439), (1441, 1442), (1447, 1448), (1450, 1454),
             (1456, 1459), 1461, (1463, 1464), (1468, 1470), 1472, (1488, 1495), 1498, (1504, 1508),
             (1516, 1549), 1554, 1556, 1558, (1561, 1565), 1567, (1569, 1571), (1573, 1575), (1579, 1583),
             (1586, 1597), 1599, (1607, 1623), (1625, 1627), (1631, 1636), (1644, 1647), (1649, 1666),
             (1670, 1671), 1673, 1675, (1678, 1679), (1681, 1685), 1687, 1689, (1693, 1694), (1697, 1698),
             1700, (1702, 1703), (1705, 1709)]

# The sky's shapes of the left picture (1-based), picked once: grown from
# the top edge through neighbouring shapes of nearly the same colour, then
# checked by eye (the sunlit faces of Seceda and a dark notch between its
# peaks are rock, not sky).
LEFT_SKY = [2, (4, 7), (9, 10), (12, 16), (18, 31), (33, 37), (41, 44), (47, 48), (50, 52), (55, 56),
            (63, 64), (66, 68), (70, 73), (76, 80), (101, 102), (110, 112), (115, 116), (119, 120),
            122, (126, 127), 132, (135, 136), 151, (169, 172), 178, (187, 192), (196, 199),
            (235, 236), (250, 251), (253, 254), (264, 266), 287, (319, 320), 335, 339, (352, 364),
            (366, 368), (480, 482), 484, (488, 491), 498, 500, 507, (519, 520), (533, 537),
            (539, 540), 555, (572, 575), 702, (706, 709), (713, 715), 739, 744, 749, (758, 760),
            762, (787, 790), 873, 876, 900, 902, (904, 906), 910, 912, (937, 938), 940, (943, 950),
            955, 1000, 1003, (1007, 1008), 1012, 1016]

# Small trees to redraw as spruces (1-based; a shape may hold two trees side
# by side). The current picture draws its spruces well already: none.
TREES = []

# The sky, after the owner's picture 5 of 2026-12-14 (their scene at dusk,
# which they asked to have "recreated entirely"): its own sky, smoothed into
# a field of colour (SKY_REF, made from that picture: the land and the words
# left out and filled in from the sky round them). Its colours fall slowly
# from the glow over the horizon up through dusky brown and slate into the
# night, with no band of a colour of their own between them ("the transition
# is very sudden, from orange to blue in a very short time"): rose towards
# the right-hand edge, a dim red-brown towards the left. The picture is laid
# on the scene as its land lies on ours: across, edge to edge; down, so that
# two of its rows (SKY_ROWS, of SKY_REF_H) fall at two of our heights
# (SKY_AT): the tops of the far mountains beyond the Tre Cime and the top of
# the highest tower. Above the picture's top the night runs on.
SKY_REF = "tools/about-sky-dusk.png"
SKY_REF_H = 922
SKY_ROWS = (645, 437)
SKY_AT = (617, 96)
# Devon has the picture's own sky. The other periods take its light (how far
# each point lies between its night and its glow, by lightness) in their own
# colours: their night, the dusk between, and their glow over the horizon;
# where the picture's sky turns rose or gold, their glow turns a little the
# same way round their own hue (by HUE_FOLLOW of the turn).
SKY_TONES = {
    "cretaceous": ("#0f121a", "#262f47", "#8494c6", 1.35),   # moonlight, kept low over the horizon
    "hadean": ("#170b08", "#4a1a10", "#d8682e"),       # the glow of molten rock
    "cambrian": ("#0a1619", "#143838", "#52b294"),     # a green-gold glow
    "quaternary": ("#c9d2de", "#d3d8e0", "#f4e9d6"),   # a pale winter sun
}
HUE_FOLLOW = 0.45

# Devon's land: the colours of the owner's picture of their scene at dusk,
# shape by shape (DUSK_LAND: each shape's colour in the hand-edited scene ->
# its colour at dusk). They were taken from that picture laid exactly over
# the scene (a smooth warp matched the two pictures' edges), as the median
# of each colour's shapes, then set so that with the light over the land
# (rim, haze, mist, the foot's fade) each shape comes out as in the picture.
# A few colours are painted differently in two places in that picture (a
# shadow on Seceda and a slope in the far mountains, say): the shapes of
# such a colour right of the given x (scene units) get a class of their own
# (SPLITS), so Devon can colour the two apart; the other periods colour
# both alike.
DUSK_LAND = "tools/about-dusk-land.json"
SPLITS = {"#4D4844": 1043, "#4F3E20": 1421, "#534021": 1574, "#544C49": 1027, "#604D25": 1517,
          "#644D27": 1542, "#644F25": 1468, "#665126": 1442, "#6C4F28": 1597, "#6D5F5A": 416,
          "#716144": -741, "#79655C": 756, "#7D6257": 1134, "#7D6B40": -277, "#7E683F": -420,
          "#7F6758": -1261, "#827068": 838, "#907465": 381, "#996F5B": 819, "#A09085": 976,
          "#A28571": 574, "#B7906B": -172, "#C69B80": -26, "#D9A37C": 330, "#DDA67C": 328}

# The light of the dusk, as in the owner's picture of their scene (2026-12-13,
# "make the about me section lighting more dynamic ... recreate it entirely
# like the image"). The sun has just gone down behind the Tre Cime (SUN,
# scene units). Behind the land: a broad, soft glow round it (no disc) and a
# few long, soft beams fanning out from behind the towers, low across the sky
# to both sides (RAYS: angle in degrees from straight up, positive to the
# right, width in degrees, length in units, strength). Over the land: the
# ridges lit from behind (a soft rim along the skyline, RIM units wide,
# strongest near the sun), a haze of its light over the far mountains, mist
# lying in the valleys and on the lake below the towers (MIST: centre, half
# width, half height, strength), and the lit huts of two little villages in
# the meadows (HUTS: foot of the hut, width, which way it faces). Each colour
# and strength is set per period in the page's CSS (--atmo-*), so the light
# takes every period's own tint.
SUN = (300, 380)
RAYS = [(-76, 6.0, 1800, 0.7), (-67, 8.0, 1900, 0.85), (-58, 6.0, 1700, 0.55),
        (52, 6.0, 2600, 0.55), (61, 8.0, 3100, 0.95), (69, 5.0, 3200, 0.8), (77, 7.0, 3200, 0.9),
        (84, 5.0, 3000, 0.6)]
RIM = 7
MIST = [(800, 1092, 560, 40, 1.0), (-470, 870, 380, 110, 0.9), (1250, 862, 380, 45, 0.8)]
HUTS = [(-78, 1141, 27, 1), (-28, 1130, 20, -1), (14, 1156, 27, 1), (54, 1150, 21, 1), (128, 1151, 25, -1),
        (832, 1200, 26, 1), (873, 1198, 21, -1), (1002, 1167, 23, 1), (1066, 1157, 20, -1)]


# ── colour ────────────────────────────────────────────────────────────────

def srgb_to_oklab(rgb):
    c = np.asarray(rgb, float) / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    m1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929],
                   [0.2119034982, 0.6806995451, 0.1073969566],
                   [0.0883024619, 0.2817188376, 0.6299787005]])
    m2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468],
                   [1.9779984951, -2.4285922050, 0.4505937099],
                   [0.0259040371, 0.7827717662, -0.8086757660]])
    return np.cbrt(c @ m1.T) @ m2.T


def oklab_to_srgb(lab):
    lab = np.asarray(lab, float)
    m2i = np.array([[1.0, 0.3963377774, 0.2158037573],
                    [1.0, -0.1055613458, -0.0638541728],
                    [1.0, -0.0894841775, -1.2914855480]])
    m1i = np.array([[4.0767416621, -3.3077115913, 0.2309699292],
                    [-1.2684380046, 2.6097574011, -0.3413193965],
                    [-0.0041960863, -0.7034186147, 1.7076147010]])
    lin = (lab @ m2i.T) ** 3 @ m1i.T
    c = np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * np.abs(lin) ** (1 / 2.4) - 0.055)
    return c * 255


def in_gamut(lab):
    c = oklab_to_srgb(lab)
    return bool(np.all(c > -0.5) and np.all(c < 255.5))


def lch_hex(L, C, h):
    """OKLCH to a hex colour, lowering the chroma until it fits sRGB."""
    L = float(np.clip(L, 0, 1))
    for _ in range(40):
        lab = np.array([L, C * np.cos(np.radians(h)), C * np.sin(np.radians(h))])
        if in_gamut(lab):
            break
        C *= 0.92
    rgb = np.clip(np.round(oklab_to_srgb(lab)), 0, 255).astype(int)
    return "#%02x%02x%02x" % tuple(rgb)


def hex_rgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def hex_lab(h):
    return srgb_to_oklab(hex_rgb(h))


def dusk_land():
    if not hasattr(dusk_land, "table"):
        dusk_land.table = json.load(open(DUSK_LAND)) if os.path.exists(DUSK_LAND) else {}
    return dusk_land.table


def theme_colour(theme, hexcol):
    """Map one colour of the picture into a period's palette (hexcol: the
    colour, with "/2" after it for the part of a SPLITS colour right of its
    split). Devon takes DUSK_LAND's colour for it.

    The picture is a sunset: rock is orange-brown (hue about 55), grass is
    olive (about 85). Each rule keeps the lightness order and the difference
    between rock and grass, and moves them to the period's hues."""
    key, hexcol = hexcol.upper(), hexcol.split("/")[0]
    if theme == "devonian":
        return dusk_land().get(key, hexcol).lower()
    L, a, b = hex_lab(hexcol)
    C = float(np.hypot(a, b))
    h = float(np.degrees(np.arctan2(b, a)) % 360)
    # 0 = sunlit rock, 30 = grass; greys (little chroma, unreliable hue) count as rock
    warm = float(np.clip((C - 0.02) / 0.03, 0, 1)) if 25 <= h <= 115 else 0.0
    hh = (float(np.clip(h, 45, 95)) - 55) * warm
    if theme == "cretaceous":                 # moonlit night, blue rock, teal grass; deep foreground shadows
        return lch_hex(0.13 + 0.61 * L ** 1.35, min(0.014 + 0.42 * C, 0.06), 262 - 2.3 * hh)
    if theme == "hadean":                     # dark rock, the light parts glow like magma
        g = float(np.clip((L - 0.7) / 0.22, 0, 1))
        # the deepest shadows are lifted a little and turn plum, so they keep
        # their planes instead of sinking into one red-black
        s = float(np.clip((0.5 - L) / 0.3, 0, 1))
        return lch_hex(0.16 + 0.47 * L ** 1.7 + 0.2 * g, 0.03 + 0.75 * C + 0.13 * g,
                       30 + 0.5 * hh + 30 * g - 42 * s)
    if theme == "cambrian":                   # green life; sunlit faces turn yellow-green
        g = float(np.clip((L - 0.68) / 0.2, 0, 1))
        return lch_hex(0.15 + 0.6 * L ** 1.25, min(0.016 + 0.72 * C, 0.075) + 0.025 * g,
                       170 - 1.2 * hh - 48 * g)
    if theme == "quaternary":                 # ice age: blue-grey rock and snow, sage steppe
        return lch_hex(0.29 + 0.65 * L, 0.008 + 0.3 * C, 245 - 3.2 * hh)   # darker shadows anchor the foreground
    raise ValueError(theme)


# ── paths ─────────────────────────────────────────────────────────────────

def expand(spec):
    out = set()
    for s in spec:
        if isinstance(s, tuple):
            out.update(range(s[0], s[1] + 1))
        else:
            out.add(s)
    return out


def read_paths(src):
    svg = open(src, encoding="utf-8").read()
    found = re.findall(r'<path fill="(#[0-9A-Fa-f]{6})"[^>]*?d="([^"]*)"', svg)
    paths = []
    for fill, d in found:
        nums = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", d)]
        pts = np.array(nums).reshape(-1, 2)
        paths.append((fill.upper(), pts))      # M x y, then C in threes, closed
    return paths


def flatten(pts, steps=8):
    """Cubic Bézier chain (M + C...) to a polygon."""
    out = [pts[0]]
    t = np.linspace(0, 1, steps + 1)[1:, None]
    for i in range(1, len(pts) - 2, 3):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        out.extend((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3)
    return np.array(out)


def id_map(paths):
    """Which shape shows at each pixel of the scene, from X0 to W and from 0
    to H (1-based, 0 = none)."""
    ids = np.zeros((H, W - X0), np.int32)
    for k, (_, pts) in enumerate(paths, 1):
        if pts is None:                                    # a dropped shape
            continue
        poly = np.round((flatten(pts) - [X0, 0]) * 4).astype(np.int32)   # 2 bits of sub-pixel precision
        cv2.fillPoly(ids, [poly], int(k), lineType=cv2.LINE_8, shift=2)
    return ids


def num(v):
    s = str(int(round(v)))
    return s


def path_d(pts):
    """Compact path data: integer units, relative curves."""
    q = np.round(pts).astype(int)
    out = [f"M{q[0][0]} {q[0][1]}c"]
    cur = q[0]
    parts = []
    for i in range(1, len(q) - 2, 3):
        seg = [q[i] - cur, q[i + 1] - cur, q[i + 2] - cur]
        parts.append(" ".join(f"{x} {y}" for x, y in seg))
        cur = q[i + 2]
    s = out[0] + " ".join(parts) + "z"
    return re.sub(r" -", "-", s)


# ── trees ─────────────────────────────────────────────────────────────────

def path_points(d):
    """The points of an SVG path's data (ends and control points), absolute:
    enough for its bounding box. Knows M L H V C Z, absolute and relative."""
    toks = re.findall(r"[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?", d)
    pts, i, cmd = [], 0, "M"
    x = y = sx = sy = 0.0

    def num():
        nonlocal i
        i += 1
        return float(toks[i - 1])
    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                x, y = sx, sy
                continue
        rel, c = cmd.islower(), cmd.upper()
        if c in "ML":
            nx, ny = num(), num()
            x, y = (x + nx, y + ny) if rel else (nx, ny)
            if c == "M":
                sx, sy = x, y
                cmd = "l" if rel else "L"            # pairs after a moveto are linetos
        elif c == "H":
            x = num() + (x if rel else 0)
        elif c == "V":
            y = num() + (y if rel else 0)
        elif c == "C":
            v = [num() for _ in range(6)]
            if rel:
                v = [v[k] + (x if k % 2 == 0 else y) for k in range(6)]
            pts += [(v[0], v[1]), (v[2], v[3])]
            x, y = v[4], v[5]
        else:
            sys.exit(f"path command {cmd} not handled")
        pts.append((x, y))
    return np.array(pts)


def spruce(cx, top, w, h):
    """A narrow spruce: a wedge, wide at the foot and pointed at the top,
    with a few short branch tips along each side and a stub of trunk."""
    tiers = int(np.clip(round(h / 13), 3, 6))
    foot = top + h * 0.93
    half = w / 2
    right = [(cx, top)]
    for i in range(1, tiers + 1):
        y_tip = top + (foot - top) * i / tiers
        hw = half * (0.32 + 0.68 * i / tiers)            # wedge: thin at the top
        right.append((cx + hw, y_tip))                    # branch tip
        if i < tiers:
            right.append((cx + hw * 0.76, y_tip - h * 0.01))    # a little back in towards the stem
    trunk = max(w * 0.07, 1.5)
    right += [(cx + trunk, foot), (cx + trunk, top + h)]
    left = [(2 * cx - x, y) for x, y in reversed(right[1:])]
    pts = right + left
    return "M" + " ".join(f"{x:.1f} {y:.1f}" for x, y in pts) + "z"


def trees_of(k, pts):
    """Split one tree shape into its trees (peaks of its top edge)."""
    poly = flatten(pts)
    x0, y0 = poly.min(0)
    x1, y1 = poly.max(0)
    mask = np.zeros((int(y1 - y0) + 3, int(x1 - x0) + 3), np.uint8)
    cv2.fillPoly(mask, [np.round(poly - [x0 - 1, y0 - 1]).astype(np.int32)], 1)
    cols = np.where(mask.any(0), mask.argmax(0), mask.shape[0])
    peaks, _ = find_peaks(-np.concatenate([[mask.shape[0]], cols, [mask.shape[0]]]), prominence=8)
    peaks = peaks - 1
    out = []
    bounds = [0] + [int((a + b) / 2) for a, b in zip(peaks[:-1], peaks[1:])] + [mask.shape[1]]
    for p, a, b in zip(peaks, bounds[:-1], bounds[1:]):
        sub = mask[:, a:b]
        rows = np.nonzero(sub.any(1))[0]
        tp, bt = rows.min(), rows.max()
        width = sub.sum(1)[int(tp + 0.8 * (bt - tp))]
        cx = x0 - 1 + p
        out.append((cx, y0 - 1 + tp, max(width * 1.05, 8.0), bt - tp))
    return out


# ── sky ───────────────────────────────────────────────────────────────────

def smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def dusk_sky(xs, ys):
    """The sky of the owner's picture 5 (OKLab) at the scene's points xs
    (across) and ys (down)."""
    ref = cv2.cvtColor(cv2.imread(SKY_REF), cv2.COLOR_BGR2RGB).astype(float)
    rh, rw = ref.shape[:2]
    lab = srgb_to_oklab(ref.reshape(-1, 3)).reshape(rh, rw, 3)
    k = (SKY_AT[0] - SKY_AT[1]) / (SKY_ROWS[0] - SKY_ROWS[1])
    u = np.clip((xs - X0) / (W - SHIFT - X0) * rw - 0.5, 0, rw - 1)
    v = np.clip((SKY_ROWS[0] + (ys - SKY_AT[0]) / k) / SKY_REF_H * rh - 0.5, 0, rh - 1)
    U, V = np.meshgrid(u, v)
    return np.stack([cv2.remap(lab[..., c].astype(np.float32), U.astype(np.float32), V.astype(np.float32),
                               cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for c in range(3)], -1).astype(float)


def period_sky(theme, dev):
    """A period's sky from Devon's (OKLab): the same light, in its colours."""
    tones = SKY_TONES[theme]
    night, dusk, glow = (np.array(hex_lab(t)) for t in tones[:3])
    lo, hi = np.percentile(dev[..., 0], 1), np.percentile(dev[..., 0], 99.5)
    # (a fourth number holds the glow lower down: the light's share to that power)
    w = np.clip((dev[..., 0] - lo) / (hi - lo), 0, 1)[..., None] ** (tones[3] if len(tones) > 3 else 1)
    # night to glow along a gentle curve through the dusk
    out = (1 - w) ** 2 * night + 2 * (1 - w) * w * dusk + w ** 2 * glow
    # the picture's turns of hue, away from its gold, where it has colour
    C = np.hypot(dev[..., 1], dev[..., 2])
    turn = (np.degrees(np.arctan2(dev[..., 2], dev[..., 1])) - 62 + 180) % 360 - 180
    turn = np.radians(np.clip(turn, -70, 70) * HUE_FOLLOW * np.clip((C - 0.02) / 0.05, 0, 1))
    ca, sa = np.cos(turn), np.sin(turn)
    a, b = out[..., 1].copy(), out[..., 2].copy()
    out[..., 1], out[..., 2] = a * ca - b * sa, a * sa + b * ca
    return out


def sky_images():
    x0, x1 = X0, W - SHIFT
    y0, y1 = TOP - EXT, H
    fw, fh = (x1 - x0) // SKY_PX, (y1 - y0) // SKY_PX
    xs = x0 + (np.arange(fw) + 0.5) * SKY_PX
    ys = y0 + (np.arange(fh) + 0.5) * SKY_PX
    dev = dusk_sky(xs, ys)
    out = {}
    for th in THEMES:
        img = dev if th == "devonian" else period_sky(th, dev)
        rgb = np.clip(np.round(oklab_to_srgb(img.reshape(-1, 3))), 0, 255).reshape(fh, fw, 3).astype(np.uint8)
        _, png = cv2.imencode(".png", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_PNG_COMPRESSION, 9])
        out[th] = base64.b64encode(png.tobytes()).decode()
    return out, (x0, y0, x1 - x0, y1 - y0)


# ── output ────────────────────────────────────────────────────────────────

def clip_line(side):
    """The seam as each side's clip sees it, top to bottom (scene units)."""
    right = [(x - SHIFT, y) for x, y in SEAM]
    if side == "right":
        return right
    join = 760
    return ([(REACH - SHIFT, TOP), (REACH - SHIFT, join)]
            + [(x + OVERLAP, y) for x, y in right if y > join])


def line_x(line, ys):
    sx, sy = np.array(line, float).T
    return np.interp(ys, sy, sx)


def seam_clip(side):
    """Clip path data for one side of the seam, down to the bottom edge: the
    left picture stops at X0, its own edge, and reaches OVERLAP under the
    right one, so no hairline shows; the right one
    stops at its own right edge."""
    pts = clip_line(side)
    pts = pts + ([(X0, H), (X0, TOP)] if side == "left" else [(W - SHIFT, H), (W - SHIFT, TOP)])
    return poly_d(pts)


def poly_d(pts):
    return "M" + "L".join(f"{x:.1f} {y:.1f}".replace(".0 ", " ").replace(".0L", "L") for x, y in pts) + "z"


def mask_polys(mask, x0, y0, up=4, eps=0.35):
    """Outlines of a pixel mask (one pixel = one unit, its corner at x0, y0),
    smoothed: upsampled, softened and traced again."""
    big = cv2.resize(mask.astype(np.float32), None, fx=up, fy=up, interpolation=cv2.INTER_LINEAR)
    big = cv2.GaussianBlur(big, (0, 0), up * 0.5)
    cs, _ = cv2.findContours((big > 0.5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < 4 * up * up:
            continue
        c = cv2.approxPolyDP(c, eps * up, True)[:, 0, :].astype(float)
        out.append(c / up + [x0, y0])
    return out


def tree_stamps(right_raw, ids_t):
    """The pair of spruces by the lake in the towers' picture, as outlines per
    colour, relative to the foot of the trunk: [(layers, height)], layers =
    [(fill, [polygon])]. The two trees overlap: the small one in front is
    taken whole from its left half, mirrored; the tall one behind keeps its
    own outline and gets the part the small one hides from its right half,
    mirrored, so neither has a piece missing."""
    x0, x1, y0, y1 = TREE_SRC
    sub = ids_t[y0:y1, x0 - X0:x1 - X0]
    fills = np.array(["#000000"] + [f for f, _ in right_raw])
    dark, lit = "#4F3E20", "#604D25"
    m = np.isin(fills[sub], [dark, lit])
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    m &= np.isin(lab, [i for i in range(1, n) if st[i][4] > 200])
    is_lit = m & (fills[sub] == lit)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    def mirror(a, cx):
        out = np.zeros_like(a)
        src = 2 * cx - np.arange(x0, x1)                  # the column each one mirrors
        ok = (src >= x0) & (src < x1)
        out[:, ok] = a[:, src[ok] - x0]
        return out
    (lx, ly), (rx, ry) = TREE_AXES
    cone = lambda cx, cy: np.abs(xx + 0.5 - cx - 0.5) / np.maximum(yy + 0.5 - cy, 1)
    front = m & (cone(lx, ly) < 0.3) & (xx <= lx)
    small = front | mirror(front, lx)
    back = m & ~small & (cone(rx, ry) < 0.4)
    tall = back | mirror(m & (xx >= rx) & (cone(rx, ry) < 0.4), rx)
    stamps = []
    for tree, cx, lit_part in ((small, lx, None), (tall, rx, tall & is_lit)):
        rows = np.nonzero(tree.any(1))[0]
        foot_x, foot_y = cx + 0.5, y0 + rows.max() + 1
        layers = []
        for fill, layer in ((dark, tree), (lit, lit_part)):
            if layer is None:
                continue
            polys = [p - [foot_x, foot_y] for p in mask_polys(layer, x0, y0)]
            if polys:
                layers.append((fill, polys))
        stamps.append((layers, rows.max() + 1 - rows.min()))
    return stamps


def place_trees(left, stamps):
    """New spruces for LEFT_TREES: [(fill, path data)]."""
    out = []
    for i, (k, count, h) in enumerate(LEFT_TREES):
        pts = left[k - 1][1]
        (bx0, by0), (bx1, by1) = pts.min(0), pts.max(0)
        for j in range(count):
            t = (j + 0.5) / count
            cx = bx0 + (bx1 - bx0) * t
            hh = h * (1.0 if count == 1 else (0.8 + 0.4 * ((j * 7 + i) % 3) / 2))
            layers, sh = stamps[(i + j) % 2]
            sc = hh / sh
            flip = -1 if (i + j) % 3 == 1 else 1
            for fill, polys in layers:
                for poly in polys:
                    q = poly * [sc * flip, sc] + [cx, by1]
                    out.append((fill, poly_d(q)))
    return out


def dark_foreground(right_raw, ids_t):
    """Item for the towers' picture's bottom-left: the brown band carried down
    over the old dark hill top, the new sloping top edge of the dark ground
    below it, and the bush redrawn where it stood (towers' units)."""
    xs = np.arange(2, DARK_FROM[0] + 1, 2)
    def top(x):
        col = ids_t[1150:H, x - X0]
        hit = np.nonzero(col == DARK_SHAPE)[0]
        return 1150 + hit[0] if len(hit) else H
    tx0, tx1 = TUFT[0] - 1, TUFT[1] + 1
    t0, t1 = top(tx0), top(tx1)
    def old(x):
        if tx0 < x < tx1:
            return t0 + (t1 - t0) * (x - tx0) / (tx1 - tx0)
        return top(x)
    (fx, fy), (ex, ey) = (DARK_FROM[0], old(DARK_FROM[0])), DARK_TO
    def new(x):
        u = np.clip((fx - x) / (fx - ex), 0, 1)
        return fy + (ey - fy) * u ** 1.5
    upper = [(x, old(x) - 4) for x in xs]
    lower = [(x, new(x) if x >= ex else H) for x in xs[::-1]]
    filler = poly_d(upper + lower)
    # the bush: the dark shape inside TUFT, above the old ground line
    bx0, bx1, by0, by1 = TUFT
    sub = ids_t[by0:by1, bx0 - X0:bx1 - X0] == DARK_SHAPE
    yy = np.arange(by0, by1)[:, None]
    base = np.array([old(x) for x in range(bx0, bx1)])[None, :]
    bush = sub & (yy < base + 2)
    bush_d = [poly_d(p) for p in mask_polys(bush, bx0, by0, eps=0.25)]
    return filler, bush_d


def warp(pts):
    """The left picture's valley drawn in towards Seceda (see WARP)."""
    u = np.clip((pts[:, 0] - WARP[0]) / (WARP[1] - WARP[0]), 0, 1)
    return pts - np.stack([WARP_SHIFT * u * u * (3 - 2 * u), 0 * u], -1)


def build():
    m = np.array(LEFT_M)
    left_src = [(f, pts @ m[:, :2].T + m[:, 2]) for f, pts in read_paths(SRC_LEFT)]
    left = [(f, warp(pts)) for f, pts in left_src]
    right_raw = read_paths(SRC)
    haze = {k: fill for fill, spec in HAZE_GROUPS.items() for k in expand(spec)}
    drop_r = set(HAZE_DROP)
    ids_t = id_map(right_raw)                     # the towers' picture in its own units
    # specks of snow on the far mountains take their mountain's colour
    sizes = np.bincount(ids_t.ravel(), minlength=len(right_raw) + 1)
    for k in range(1, len(right_raw) + 1):
        if k in haze or not 0 < sizes[k] <= SPECK_AREA:
            continue
        own = (ids_t == k).astype(np.uint8)
        ring = cv2.dilate(own, np.ones((5, 5), np.uint8)).astype(bool) & ~own.astype(bool)
        around = [i for i in ids_t[ring] if i > 0]
        near = [haze[i] for i in around if i in haze]
        if around and len(near) >= 0.6 * len(around):
            haze[k] = max(set(near), key=near.count)
    right = [(haze.get(k, f), None if k in drop_r else pts - [SHIFT, 0])
             for k, (f, pts) in enumerate(right_raw, 1)]
    ids_r, ids_l = id_map(right), id_map(left)
    sky_r, sky_l = expand(SKY_PATHS), expand(LEFT_SKY)
    xs = X0 + np.arange(W - X0)[None, :] + 0.5
    ys = np.arange(H) + 0.5
    in_r = (xs >= line_x(clip_line("right"), ys)[:, None]) & (xs < W - SHIFT)
    in_l = xs < line_x(clip_line("left"), ys)[:, None]
    land_r = np.isin(ids_r, list(sky_r), invert=True) & (ids_r > 0) & in_r
    # shapes nothing (or only a speck of a few pixels) shows of are dropped
    def shown(ids, where):
        counts = np.bincount(ids[where].ravel(), minlength=ids.max() + 1)
        return set(np.nonzero(counts >= 8)[0].tolist()) - {0}
    shown_r = shown(ids_r, in_r)
    shown_l = shown(ids_l, in_l & ~land_r)
    rx0, rx1, ry0, ry1 = RIDGE_SRC
    in_src = (xs >= rx0) & (xs < rx1) & (ys[:, None] >= ry0) & (ys[:, None] < ry1)
    shown_src = shown(id_map(left_src), in_src) - set(RIDGE_DROP)
    skies, box = sky_images()

    classes = {}                                   # fill -> class
    cls = lambda fill: classes.setdefault(fill.upper(), f"c{len(classes)}")
    patches = {k for k, _, _ in LEFT_TREES} | set(LEFT_FILL)
    # small specks of sunlit orange on the far mountains (they read as holes
    # showing the sky) take the colour around them too
    for k, (fill, pts) in enumerate(left, 1):
        (bx0, by0), (bx1, by1) = pts.min(0), pts.max(0)
        L, a, b = hex_lab(fill)
        if (k not in sky_l and bx0 > SPECK_FROM and max(bx1 - bx0, by1 - by0) < SPECK_SIZE
                and np.hypot(a, b) > 0.09):
            patches.add(k)
    parts = {"left": [], "ridge": [], "right": []}
    # the old trees, the path and the spikes become patches of the ground
    # around them (they cannot simply go: the shapes below have holes there)
    fills_l = [f for f, _ in left]
    recolour = {}
    for k in sorted(patches):
        own = (ids_l == k).astype(np.uint8)
        ring = cv2.dilate(own, np.ones((7, 7), np.uint8)).astype(bool) & ~own.astype(bool)
        around = [fills_l[i - 1] for i in ids_l[ring] if i > 0 and i not in patches and i not in sky_l]
        if around:
            recolour[k] = max(set(around), key=around.count)
        else:                                      # a speck floating in the sky: goes
            sky_l = sky_l | {k}
    for k, (fill, pts) in enumerate(left, 1):
        if k in sky_l and k not in recolour:
            continue
        fill = recolour.get(k, fill)
        if k in shown_l:
            parts["left"].append((cls(fill), path_d(pts)))
        if k in shown_src:
            parts["ridge"].append((cls(fill), path_d(left_src[k - 1][1])))
    # the light slope rises to the foot of the first tower
    def fan_top(x):
        hit = np.nonzero(ids_l[:, int(x) - X0] == FAN_SHAPE)[0]
        return hit[0] + 2
    right_x = FAN[0][0] + 60                      # under the towers' picture from here
    edge = [(x, fan_top(x)) for x in np.arange(FAN[-1][0], right_x + 1, 5)]
    parts["left"].append((cls(fills_l[FAN_SHAPE - 1]), poly_d(FAN + edge + [(right_x, FAN[0][1])])))
    stamps = tree_stamps(right_raw, ids_t)
    parts["left"] += [(cls(f), d) for f, d in place_trees(left, stamps)]
    for k, (fill, pts) in enumerate(right, 1):
        if pts is None or k in sky_r:
            continue
        if k in shown_r:
            parts["right"].append((cls(fill), path_d(pts)))
    filler, bush = dark_foreground(right_raw, ids_t)
    parts["fore"] = [(cls(DARK_BAND), filler)] + [(cls(right_raw[DARK_SHAPE - 1][0]), d) for d in bush]
    colours = {c: {th: theme_colour(th, fill) for th in THEMES} for fill, c in classes.items()}
    return parts, colours, skies, box


def atmosphere():
    """The dusk's light (SUN, RAYS, RIM, MIST, HUTS): its gradients and
    filters, the layers drawn behind the land, and the layers drawn over it."""
    sx, sy = SUN
    stops = lambda name, n: "".join(f'<stop class="{name}-{i}" offset="{o}"/>' for i, o in enumerate(n))
    defs = [
        # the glow round the sun: broad and soft, with no disc in it
        f'<radialGradient id="about-sun" gradientUnits="userSpaceOnUse" cx="{sx}" cy="{sy}" r="1700" '
        f'gradientTransform="translate({sx} {sy}) scale(1 0.5) translate({-sx} {-sy})">'
        + stops("sun", (0, 0.15, 0.32, 0.5, 0.75, 1)) + "</radialGradient>",
        # the beams fade out away from the sun
        f'<radialGradient id="about-ray" gradientUnits="userSpaceOnUse" cx="{sx}" cy="{sy}" r="3200">'
        + stops("ray", (0, 0.2, 0.55, 1)) + "</radialGradient>",
        # how strongly the land takes the light from behind: most near the
        # sun, less out at Seceda and Cinque Torri, nothing down in the
        # foreground
        f'<radialGradient id="about-near" gradientUnits="userSpaceOnUse" cx="{sx}" cy="{sy}" r="3300" '
        f'gradientTransform="translate({sx} {sy}) scale(1 0.3) translate({-sx} {-sy})">'
        '<stop offset="0" stop-color="#fff"/><stop offset="0.3" stop-color="#fff" stop-opacity="0.75"/>'
        '<stop offset="0.65" stop-color="#fff" stop-opacity="0.35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>'
        "</radialGradient>",
        f'<mask id="about-near-mask" maskUnits="userSpaceOnUse" x="{X0}" y="{TOP - 600}" width="{W - SHIFT - X0}" height="{H - TOP + 600}">'
        f'<rect x="{X0}" y="{TOP - 600}" width="{W - SHIFT - X0}" height="{H - TOP + 600}" fill="url(#about-near)"/></mask>',
        # the haze of the sun's light over the far mountains
        f'<radialGradient id="about-haze" gradientUnits="userSpaceOnUse" cx="{sx}" cy="{sy + 250}" r="1900" '
        f'gradientTransform="translate({sx} {sy + 250}) scale(1 0.3) translate({-sx} {-sy - 250})">'
        + stops("haze", (0, 0.35, 1)) + "</radialGradient>",
        # mist: a soft band, densest in its middle
        '<radialGradient id="about-mist">' + stops("mist", (0, 0.5, 1)) + "</radialGradient>",
        # the light round a hut's window
        '<radialGradient id="about-lamp">' + stops("lamp", (0, 0.3, 1)) + "</radialGradient>",
        # soft edges for the beams
        '<filter id="about-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="48"/></filter>',
        # the land lit from behind: a soft band just inside its skyline and
        # a glow just outside it, in the light's colour
        f'<filter id="about-rim" filterUnits="userSpaceOnUse" x="{X0 - 50}" y="{TOP - 600}" width="{W - SHIFT - X0 + 100}" '
        f'height="{H - TOP + 800}" color-interpolation-filters="sRGB">'
        f'<feGaussianBlur in="SourceAlpha" stdDeviation="{RIM}" result="b"/>'
        '<feComposite in="SourceAlpha" in2="b" operator="out" result="inner"/>'
        '<feComposite in="b" in2="SourceAlpha" operator="out" result="outer"/>'
        '<feComponentTransfer in="outer" result="halo"><feFuncA type="linear" slope="0.45"/></feComponentTransfer>'
        '<feMerge result="edge"><feMergeNode in="inner"/><feMergeNode in="inner"/><feMergeNode in="halo"/></feMerge>'
        '<feFlood class="rim-flood"/><feComposite in2="edge" operator="in"/></filter>',
    ]
    back = ['<g class="atmo atmo-back">',
            f'<rect class="sun" x="{X0}" y="{TOP - 1500}" width="{W - SHIFT - X0}" height="{H - TOP + 1500}" fill="url(#about-sun)"/>',
            '<g class="rays" filter="url(#about-soft)">']
    for ang, wid, ln, a in RAYS:
        a0, a1 = np.radians(ang - wid / 2), np.radians(ang + wid / 2)
        p0 = (sx + ln * np.sin(a0), sy - ln * np.cos(a0))
        p1 = (sx + ln * np.sin(a1), sy - ln * np.cos(a1))
        back.append(f'<path d="M{sx},{sy} L{p0[0]:.0f},{p0[1]:.0f} L{p1[0]:.0f},{p1[1]:.0f} Z" fill="url(#about-ray)" opacity="{a}"/>')
    back += ["</g>", "</g>"]
    front = ['<g class="atmo atmo-front">',
             '<use class="rim" href="#about-land" filter="url(#about-rim)" mask="url(#about-near-mask)"/>',
             f'<rect class="haze" x="{X0}" y="{TOP}" width="{W - SHIFT - X0}" height="{H - TOP}" fill="url(#about-haze)"/>']
    for k, (mx, my, rx, ry, a) in enumerate(MIST):
        front.append(f'<ellipse class="mist" cx="{mx}" cy="{my}" rx="{rx}" ry="{ry}" fill="url(#about-mist)" opacity="{a}"/>')
    # the huts: a little cabin seen from the side, its gable end (on the
    # side it faces) lit from inside, and that light round it
    front.append('<g class="huts">')
    for x, y, w, f in HUTS:
        pt = lambda u, v: f"{x + f * u * w:.1f},{y + v * w:.1f}"
        gable = [(0.12, 0), (0.12, -0.34), (0.31, -0.62), (0.5, -0.34), (0.5, 0)]
        side = [(-0.5, 0), (-0.5, -0.34), (-0.31, -0.62), (0.31, -0.62), (0.12, -0.34), (0.12, 0)]
        gx, gy = x + f * 0.31 * w, y - 0.25 * w
        front.append(f'<circle class="lamp" cx="{gx:.1f}" cy="{gy:.1f}" r="{1.3 * w:.1f}" fill="url(#about-lamp)"/>')
        front.append('<path class="hut" d="M' + " L".join(pt(u, v) for u, v in side) + ' Z"/>')
        front.append('<path class="hut-lit" d="M' + " L".join(pt(u, v) for u, v in gable) + ' Z"/>')
    front += ["</g>", "</g>"]
    return defs, back, front


def svg_markup(parts, skies, box):
    vb = f"{X0} {TOP} {W - SHIFT - X0} {H - TOP}"
    bx, by, bw, bh = box
    rx0, rx1, ry0, ry1 = RIDGE_SRC
    lines = [f'<svg class="about-scene" viewBox="{vb}" preserveAspectRatio="xMidYMax slice" '
             'aria-hidden="true" focusable="false">',
             "<defs>"]
    for side in ("left", "right"):
        lines.append(f'<clipPath id="about-{side}"><path d="{seam_clip(side)}"/></clipPath>')
    for i, (a, d, e, f) in enumerate(RIDGES):
        # the source box, and no further than the scene's edges
        lo, hi = sorted(((X0 - e) / a, (W - SHIFT - e) / a))
        x0, x1 = max(rx0, lo), min(rx1, hi)
        lines.append(f'<clipPath id="about-ridge-{i}"><rect x="{x0:.0f}" y="{ry0}" '
                     f'width="{x1 - x0:.0f}" height="{ry1 - ry0}"/></clipPath>')
    lines.append("</defs>")
    for th in THEMES:
        lines.append(f'<image class="sky sky-{th}" x="{bx}" y="{by}" width="{bw}" height="{bh}" '
                     f'preserveAspectRatio="none" href="data:image/png;base64,{skies[th]}"/>')
    lines.append('<g class="land">')
    path = lambda c, d: f'<path class="{c}" d="{d}"/>'
    # Seceda and the valley first, then the far mountains at the right edge,
    # then the towers' picture over the seam
    lines.append('<g class="seceda" clip-path="url(#about-left)">')
    lines.extend(path(c, d) for c, d in parts["left"])
    lines.append("</g>")
    for i, (a, d, e, f) in enumerate(RIDGES):
        # copies, not <use>: CSS colours do not reach into <use> clones everywhere
        lines.append(f'<g class="ridge" transform="matrix({a} 0 0 {d} {e} {f})">'
                     f'<g clip-path="url(#about-ridge-{i})">')
        lines.extend(path(c, dd) for c, dd in parts["ridge"])
        lines.append("</g></g>")
    lines.append('<g class="tre-cime" clip-path="url(#about-right)">')
    lines.extend(path(c, d) for c, d in parts["right"])
    lines.append(f'<g transform="translate({-SHIFT} 0)">')
    lines.extend(path(c, d) for c, d in parts["fore"])
    lines.append("</g></g>")
    lines.append("</g>")
    lines.append("</svg>")
    return "\n".join(lines)


def edited_markup(skies, box):
    """The page's <svg> from the hand-edited scene (EDITED): its clip paths
    and its land group (groups, transforms and clips as they are), every
    fill turned into a class, and the generated skies."""
    import xml.etree.ElementTree as ET
    ns = "{http://www.w3.org/2000/svg}"
    root = ET.parse(EDITED).getroot()
    land = next(g for g in root.iter(ns + "g") if g.get("class") == "land")
    classes, split = {}, {}

    def cls(fill, e):
        key = fill.upper()
        name = classes.setdefault(key, f"c{len(classes)}")
        if key in SPLITS and centre_x[e] >= SPLITS[key]:
            return split.setdefault(key + "/2", f"cS{len(split)}")     # numbered after the others
        return name
    squeeze = lambda d: re.sub(r"\s+", " ", d.strip())

    def fill_of(e):
        m = re.search(r"(?:^|;)\s*fill:\s*(#[0-9a-fA-F]{6})", e.get("style") or "")
        f = m.group(1) if m else e.get("fill")
        if not f or not re.fullmatch(r"#[0-9a-fA-F]{6}", f):
            sys.exit(f"{EDITED}: a shape without a plain fill colour ({e.get('id')})")
        return f

    def attrs(e, keys):
        return "".join(f' {k}="{e.get(k)}"' for k in keys if e.get(k))

    def walk(e, out):
        tag = e.tag.replace(ns, "")
        if tag == "g":
            out.append(f"<g{attrs(e, ('class', 'transform', 'clip-path'))}>")
            for c in e:
                walk(c, out)
            out.append("</g>")
        elif tag == "path":
            out.append(f'<path class="{cls(fill_of(e), e)}" d="{squeeze(e.get("d"))}"'
                       f'{attrs(e, ("transform",))}/>')
        else:
            sys.exit(f"{EDITED}: unexpected <{tag}> in the land")

    defs = []
    for cp in root.iter(ns + "clipPath"):
        inner = []
        for c in cp:
            tag = c.tag.replace(ns, "")
            if tag == "path":
                inner.append(f'<path d="{squeeze(c.get("d"))}"{attrs(c, ("transform",))}/>')
            elif tag == "rect":
                inner.append(f"<rect{attrs(c, ('x', 'y', 'width', 'height', 'transform'))}/>")
            else:
                sys.exit(f"{EDITED}: unexpected <{tag}> in a clip path")
        defs.append(f'<clipPath id="{cp.get("id")}">{"".join(inner)}</clipPath>')
    # The land group holds the scene in its own units (Inkscape may have put
    # the scale to millimetres on it or on a group around it). Shapes drawn
    # outside it, in any group up to the document itself, are mapped back
    # into scene units (the inverse of the land's own placement) and drawn
    # in document order with it: before its contents or after them.
    parent = {c: p for p in root.iter() for c in p}

    def matrix(tr):
        m = np.eye(3)
        for name, args in re.findall(r"([a-zA-Z]+)\s*\(([^)]*)\)", tr or ""):
            v = [float(x) for x in re.findall(r"-?[\d.]+(?:e-?\d+)?", args)]
            if name == "matrix":
                t = [[v[0], v[2], v[4]], [v[1], v[3], v[5]], [0, 0, 1]]
            elif name == "translate":
                t = [[1, 0, v[0]], [0, 1, v[1] if len(v) > 1 else 0], [0, 0, 1]]
            elif name == "scale":
                t = [[v[0], 0, 0], [0, v[1] if len(v) > 1 else v[0], 0], [0, 0, 1]]
            else:
                sys.exit(f"{EDITED}: unsupported transform {name}()")
            m = m @ np.array(t, float)
        return m

    def placement(e):                              # e's transform and its groups'
        chain = []
        while e is not None:
            chain.append(e)
            e = parent.get(e)
        m = np.eye(3)
        for n in reversed(chain):
            m = m @ matrix(n.get("transform"))
        return m

    to_scene = np.linalg.inv(placement(land))
    # where each shape lies across the scene (the middle of its box), for SPLITS
    centre_x = {}
    for e in root.iter(ns + "path"):
        pts = path_points(e.get("d") or "")
        if len(pts):
            cx, cy = (pts.min(0) + pts.max(0)) / 2
            centre_x[e] = float((to_scene @ placement(e) @ [cx, cy, 1])[0])
    way = set()
    n = land
    while n is not None:
        way.add(n)
        n = parent.get(n)
    before, after, past = [], [], [False]

    def extras(node):
        for c in node:
            if c is land:
                past[0] = True
            elif c in way:
                extras(c)
            elif c.tag in (ns + "g", ns + "path"):  # not defs, images, Inkscape's settings
                m = to_scene @ placement(parent[c])
                out = after if past[0] else before
                out.append(f'<g transform="matrix({m[0, 0]:.9g} {m[1, 0]:.9g} {m[0, 1]:.9g} '
                           f'{m[1, 1]:.9g} {m[0, 2]:.9g} {m[1, 2]:.9g})">')
                walk(c, out)
                out.append("</g>")

    extras(root)
    land.attrib.pop("transform", None)
    body = []
    walk(land, body)
    body = body[:1] + before + body[1:-1] + after + body[-1:]
    # the split-off classes take the numbers after the others
    names = {v: f"c{len(classes) + k}" for k, v in enumerate(split.values())}
    body = [re.sub(r'class="(cS\d+)"', lambda m: f'class="{names[m.group(1)]}"', ln) for ln in body]
    classes.update({key: names[v] for key, v in split.items()})
    vb = f"{X0} {TOP} {W - SHIFT - X0} {H - TOP}"
    bx, by, bw, bh = box
    a_defs, a_back, a_front = atmosphere()
    lines = [f'<svg class="about-scene" viewBox="{vb}" preserveAspectRatio="xMidYMax slice" '
             'aria-hidden="true" focusable="false">', "<defs>"] + defs + a_defs + ["</defs>"]
    for th in THEMES:
        lines.append(f'<image class="sky sky-{th}" x="{bx}" y="{by}" width="{bw}" height="{bh}" '
                     f'preserveAspectRatio="none" href="data:image/png;base64,{skies[th]}"/>')
    # the land gets an id, so the light over it can follow its skyline
    body[0] = body[0].replace('<g class="land"', '<g class="land" id="about-land"', 1)
    lines += a_back + body + a_front + ["</svg>"]
    colours = {c: {th: theme_colour(th, fill) for th in THEMES} for fill, c in classes.items()}
    return "\n".join(lines), colours


def scene_css(colours):
    classes = sorted(colours, key=lambda c: int(c[1:]))
    blocks = []
    for th in [DEFAULT] + [t for t in THEMES if t != DEFAULT]:
        sel = "#om-meg" if th == DEFAULT else f'[data-theme="{th}"] #om-meg'
        props = [f"--s{c}: {colours[c][th]};" for c in classes]
        lines, line = [], ""
        for p in props:
            if len(line) + len(p) > 100:
                lines.append(line.rstrip())
                line = ""
            line += p + " "
        lines.append(line.rstrip())
        blocks.append(sel + " {\n  " + "\n  ".join(lines) + "\n}")
    rules = [".about-scene .sky { display: none; }",
             ":root:not([data-theme]) .about-scene .sky-" + DEFAULT + ",\n"
             + ",\n".join(f'[data-theme="{th}"] .about-scene .sky-{th}' for th in THEMES)
             + " { display: inline; }"]
    rules += [f".about-scene .{c} {{ fill: var(--s{c}); }}" for c in classes]
    return "\n".join(blocks + rules)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--debug", help="folder for a preview page per theme")
    ap.add_argument("--no-write", action="store_true")
    ap.add_argument("--generated", action="store_true",
                    help="draw the scene this script builds, not the hand-edited one")
    args = ap.parse_args()
    parts, colours, skies, box = build()
    svg = svg_markup(parts, skies, box)
    if os.path.exists(EDITED) and not args.generated:
        svg, colours = edited_markup(skies, box)
    css = scene_css(colours)
    print(f"{' + '.join(str(len(v)) for v in parts.values())} shapes, {len(svg) / 1024:.0f} KB of SVG, {len(colours)} colours")
    if args.debug:
        for th in THEMES:
            with open(f"{args.debug}/preview-{th}.html", "w") as f:
                f.write(f'<!doctype html><html data-theme="{th}"><style>body{{margin:0;background:#888}}'
                        f'#om-meg{{overflow:hidden;padding-top:300px}}svg{{display:block;width:100%;height:auto;overflow:visible}}'
                        f'{css}</style><section id="om-meg">{svg}</section></html>')
    if args.no_write:
        return
    html = open(HTML, encoding="utf-8").read()
    html, n = re.subn(r'<svg class="about-scene".*?</svg>', lambda m: svg, html, count=1, flags=re.S)
    if n != 1:
        sys.exit("could not find the About background <svg> in index.html")
    block = "\n".join(("    " + r) if r else r for r in css.split("\n"))
    html, n = re.subn(r"/\* scene-tones:start \*/.*?/\* scene-tones:end \*/",
                      lambda m: "/* scene-tones:start */\n" + block + "\n    /* scene-tones:end */",
                      html, count=1, flags=re.S)
    if n != 1:
        sys.exit("no scene-tones markers in index.html")
    open(HTML, "w", encoding="utf-8").write(html)


if __name__ == "__main__":
    main()
