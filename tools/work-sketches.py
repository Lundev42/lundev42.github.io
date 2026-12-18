#!/usr/bin/env python3
"""The owner's sketches beside Jobberfaring, cleaned for the page.

The owner cut these pictures out of a sheet of drawings and placed them
left of the work timeline in tools/work-sketches/*.png (from their own
Inkscape file, Sketches_WebsiteBackgroundSVG.svg, 2026-12-17). Here each one
is kept exactly as it is drawn: only the paper is taken away from under it.

For every picture:
  1. its brightness, less the paper's (a low percentile over a wide window,
     so the paper's slow glow goes but fills and shading stay),
  2. less the grid of the paper (each grid line runs straight across the
     whole picture: its row's and its column's median, taken where no
     stroke is),
  3. less the bits of words cut off at the edges and the words that the
     page now sets in its own lettering (ERASE, in the picture's pixels),
  4. becomes how strongly the ink shows (an alpha mask), twice as large
     as the picture is shown on a 1920 px window (the well logs, cut out
     small and soft, are first enlarged and their lines' edges drawn in:
     crisp_mask).

The page colours each mask in its period's ink (CSS mask-image), so all the
sketches are drawn in one ink and follow the theme. In the well logs the
resistivity and density curves are blue: they go to a mask of their own.

Needs numpy, opencv-python-headless, scipy and Pillow.
Writes assets/img/sketches/*.webp.
"""
import os

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "work-sketches")
OUT = os.path.join(HERE, "..", "assets", "img", "sketches")

# name: the size it is shown at on a 1920 px window (CSS px), and the parts
# to erase (polygons in the picture's own pixels)
SKETCHES = {
    "ekofisk-map": {
        "size": (243.1, 464.9),
        "erase": [
            [(318, 28), (342, 28), (342, 88), (318, 88)],                  # "Ac / Ak" (cut off)
            [(294, 136), (300, 143), (342, 118), (342, 104)],              # the line to that label
            [(334, 494), (342, 494), (342, 522), (334, 522)],              # a cut-off letter
        ],
    },
    "core-sample": {
        "size": (120.7, 180.6),
        "erase": [
            [(0, 133), (133, 133), (133, 199), (0, 199)],                  # its name (set by the page)
        ],
    },
    "pdc-bit": {
        "size": (125.1, 139.3),
        "erase": [
            [(101, 4), (132, 4), (132, 47), (101, 47)],                    # "Bor / PDC" (cut off)
        ],
    },
    "well-logs": {
        "size": (221.5, 199.2),
        "erase": [
            [(20, 1), (153, 23), (153, 42), (20, 17)],                     # "Petrofysiske logger / CPI"
            [(21, 25), (60, 31), (60, 43), (21, 36)],                      # "Gamma Ray"
            [(62, 33), (97, 39), (97, 51), (62, 45)],                      # "Resistivity"
            [(105, 42), (128, 45), (128, 56), (105, 53)],                  # "RHOB"
        ],
        "blue": True,
        # (cut out small and soft: shown sharper, see crisp_mask)
        "crisp": True,
    },
    "ammonite": {
        "size": (43.3, 52.8),
        "erase": [
            [(0, 138), (160, 138), (160, 195), (0, 195)],                  # its name (set by the page)
            [(147, 0), (160, 0), (160, 15), (147, 15)],                    # a cut-off stroke
        ],
    },
}


def lum(im):
    return 0.2126 * im[..., 0] + 0.7152 * im[..., 1] + 0.0722 * im[..., 2]


def paper(L, win=61, pct=20):
    """The paper's own brightness: a low percentile over a wide window."""
    h, w = L.shape
    s = cv2.resize(L, (max(1, w // 2), max(1, h // 2)), interpolation=cv2.INTER_AREA)
    p = ndi.percentile_filter(s, pct, size=max(3, win // 2), mode="nearest")
    p = cv2.GaussianBlur(p, (0, 0), win / 8)
    return cv2.resize(p, (w, h), interpolation=cv2.INTER_LINEAR)


def ink(L):
    """How much brighter than the paper each pixel is, the grid taken out."""
    D = L - paper(L)
    bare = D < 16
    rows = np.nan_to_num(np.nanmedian(np.where(bare, D, np.nan), axis=1))
    D = D - rows[:, None]
    cols = np.nan_to_num(np.nanmedian(np.where(bare, D, np.nan), axis=0))
    return D - cols[None, :]


def erase(D, polys):
    m = np.zeros(D.shape, np.uint8)
    for poly in polys:
        cv2.fillPoly(m, [np.round(np.array(poly, np.float32)).astype(np.int32)], 1)
    # (a soft edge, a pixel wide, so nothing is cut sharp)
    keep = 1 - cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.6)
    keep[m > 0] = 0
    return D * keep


def mask(D, size, t0=6.0, t1=118.0, gamma=0.9):
    """The ink as alpha, twice as large as shown on a 1920 px window."""
    a = np.clip((D - t0) / (t1 - t0), 0, 1) ** gamma
    w, h = int(round(size[0] * 2)), int(round(size[1] * 2))
    if w > a.shape[1]:
        # (enlarged: smoothly, then the soft edges drawn in a little, so the
        # lines stay as thin and clean as drawn)
        a = cv2.resize(a, (w, h), interpolation=cv2.INTER_CUBIC)
        a = np.clip(a, 0, 1)
        a = np.clip((a - 0.04) / 0.86, 0, 1)
    else:
        a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    return np.clip(a, 0, 1)


def crisp_mask(D, size, up=4, sig=2.0, k=1.0, t0=14.0, t1=58.0):
    """The ink as alpha, for a picture cut out much smaller and softer than
    it is shown (the well logs): enlarged four times (Lanczos), the soft
    edges of its lines drawn in (an unsharp mask a few pixels wide), and
    only then made alpha and brought down to twice its size on a 1920 px
    window, so its lines show as clean and sharp as the other drawings'.
    Nothing is redrawn: every line is where and as wide as it was."""
    h, w = D.shape
    U = cv2.resize(D, (w * up, h * up), interpolation=cv2.INTER_LANCZOS4)
    U = U + k * (U - cv2.GaussianBlur(U, (0, 0), sig))
    a = np.clip((U - t0) / (t1 - t0), 0, 1)
    W, H = int(round(size[0] * 2)), int(round(size[1] * 2))
    return np.clip(cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA), 0, 1)


def save(a, name):
    rgba = np.zeros(a.shape + (4,), np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = np.round(a * 255).astype(np.uint8)
    path = os.path.join(OUT, name + ".webp")
    Image.fromarray(rgba, "RGBA").save(path, "WEBP", lossless=True, quality=100, method=6)
    return path


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, cfg in SKETCHES.items():
        im = np.array(Image.open(os.path.join(SRC, name + ".png")).convert("RGB")).astype(np.float32)
        D = erase(ink(lum(im)), cfg["erase"])
        mk = crisp_mask if cfg.get("crisp") else mask
        if cfg.get("blue"):
            # the blue curves: bright, and cool where all else is warm
            r, g, b = im[..., 0], im[..., 1], im[..., 2]
            wb = np.clip(((g + b) / 2 - r + 12) / 8, 0, 1) * np.clip((lum(im) - 70) / 30, 0, 1)
            wb = cv2.GaussianBlur(wb, (0, 0), 0.7)
            paths = [save(mk(D * (1 - wb), cfg["size"]), name), save(mk(D * wb, cfg["size"]), name + "-blue")]
        else:
            paths = [save(mk(D, cfg["size"]), name)]
        for p in paths:
            print(os.path.relpath(p, os.path.join(HERE, "..")), os.path.getsize(p), "bytes")


if __name__ == "__main__":
    main()
