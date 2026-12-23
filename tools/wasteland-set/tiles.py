"""Inked materials for Zuzu's wasteland, worked out in code.

    python tiles.py OUT_DIR

waste-tiles.webp is eight square tiles above each other, in the order of LOOKS in
packages/wasteland/cast.ts (the slot of `glow` needs none and stays empty). Red is
the drawing with its ink in it, blue a field of pen strokes that shows where the
light runs out; green is unused. Original work: no photographs, no scans.
"""
import importlib.util
import sys
from pathlib import Path

import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location("slime_tiles", Path(__file__).parents[1] / "slime-set/tiles.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
N, X, Y = base.N, base.X, base.Y
noise, smooth, strokes, inked, cracks, put = base.noise, base.smooth, base.strokes, base.inked, base.cracks, base.put
TILES = ("plain", "plank", "shingle", "adobe", "glow", "rock", "iron", "cloth")


def plain():
    pen = strokes(np.pi * 0.28, 60, 301)
    tone = 0.88 + 0.16 * (noise(5, 302, 6) - 0.5)
    spots = smooth(0.80, 0.82, noise(110, 303, 1)) * smooth(0.45, 0.6, noise(4, 304, 3))
    return put(tone * (1 - 0.8 * spots) * (1 - cracks(305, 4, 0.005, 0.56)), 0, pen)


def plank():
    """Eight boards, run along x: grain, knots, nails, and gaps you could lose a coin in."""
    rows = 8
    row = np.floor(Y * rows).astype(int) % rows
    rng = np.random.default_rng(310)
    own, jog, end = rng.random(rows), rng.random(rows), rng.random(rows)
    fy = (Y * rows) % 1
    wob = (noise((7, 3), 311, 3) - 0.5) * 0.10
    gap = np.minimum(fy, 1 - fy) + wob * 0.35
    joint = np.abs(((X - end[row] + 0.5) % 1) - 0.5) * N
    # Long grain that bends round its knots.
    u = (X + jog[row]) % 1
    knots = np.zeros((N, N)); pull = np.zeros((N, N))
    for r in range(rows):
        for _ in range(rng.integers(0, 3)):
            kx, ky = rng.random(), (r + 0.3 + 0.4 * rng.random()) / rows
            dx, dy = np.abs(X - kx), Y - ky
            dx = np.minimum(dx, 1 - dx)
            d = np.hypot(dx / 0.030, dy / 0.016)
            here = row == r
            pull += np.where(here, np.sign(dy) * 0.55 * np.exp(-(dx / 0.05) ** 2 - (dy / 0.03) ** 2), 0)
            knots = np.maximum(knots, np.where(here, smooth(1.0, 0.75, d) * (0.5 + 0.5 * np.sin(d * 14)), 0))
    lines = np.abs((((fy + pull * 0.4) * 5 + noise((3, 34), 312, 4) * 2.2 + own[row] * 7 + 0.12 * np.sin(u * 6.283 * 2 + own[row] * 9)) % 1) - 0.5) * 2
    some = smooth(0.36, 0.62, noise((4, 26), 313, 4))
    grain = 1 - 0.72 * smooth(0.13, 0.03, lines) * some
    tone = 0.66 + 0.30 * own[row] + 0.18 * (noise((3, 30), 314, 5) - 0.5)
    tone = tone * grain * (1 - 0.85 * knots) * smooth(0.012, 0.034, gap) * smooth(1.6, 3.4, joint)
    nail = np.zeros((N, N))
    for r in range(rows):
        for side in (-0.012, 0.012):
            for k in (0.28, 0.72):
                d = np.hypot((np.abs(((X - end[r] - side + 0.5) % 1) - 0.5)) * N, (Y - (r + k) / rows) * N)
                nail = np.maximum(nail, smooth(5.0, 3.4, d))
    split = cracks(315, (3, 24), 0.010, 0.60)
    return put(tone * (1 - nail) * (1 - 0.8 * split), 0, strokes(np.pi * 0.5, 74, 316))


def shingle():
    cols, rows = 7, 9
    rng = np.random.default_rng(320)
    row = np.floor(Y * rows).astype(int) % rows
    u = (X * cols + 0.5 * (row % 2) + (rng.random(rows) * 0.2)[row]) % cols
    col = np.floor(u).astype(int) % cols
    own, drop = rng.random((rows, cols))[row, col], rng.random((rows, cols))[row, col]
    fx, fy = u % 1, (Y * rows) % 1
    low = smooth(0.02, 0.05, fy - 0.10 * drop)
    side = smooth(0.02, 0.06, np.minimum(fx, 1 - fx))
    grain = 1 - 0.6 * smooth(0.16, 0.04, np.abs(((fx * 6 + noise((30, 4), 321, 3) * 1.6) % 1) - 0.5) * 2) * smooth(0.4, 0.6, noise((24, 5), 322, 3))
    tone = (0.52 + 0.40 * own + 0.16 * fy) * low * side * grain
    gone = rng.random((rows, cols))[row, col] < 0.06
    return put(np.where(gone, 0.10, tone), 0, strokes(0, 66, 323))


def adobe():
    pen = strokes(np.pi * 0.22, 54, 330)
    tone = 0.86 + 0.26 * (noise(4, 331, 6) - 0.5)
    fallen = smooth(0.60, 0.615, noise(3, 332, 5))
    rim = fallen * (1 - smooth(0.615, 0.635, noise(3, 332, 5)))
    edge, own, fx, fy, lost = base.blocks(4, 9, 333, 0.004, 0.012, 0.02)
    brick = (0.50 + 0.30 * own) * (0.12 + 0.88 * smooth(0, 0.002, edge))
    return put((tone * (1 - cracks(334, 5, 0.007, 0.46)) * (1 - fallen) + brick * fallen) * (1 - rim), 0, pen)


def rock():
    """Beds of stone, and long hatching down the broken ones."""
    pen = strokes(np.pi * 0.40, 46, 340)
    beds = (Y * 7 + (noise((3, 2), 341, 4) - 0.5) * 1.5) % 1
    line = smooth(0.0, 0.05, np.minimum(beds, 1 - beds) + 0.10 * (noise(16, 342, 3) - 0.42))
    step = 0.72 + 0.32 * noise((2, 7), 343, 3)
    falls = np.abs(((X * 21 + noise((9, 3), 344, 4) * 5) % 1) - 0.5) * 2
    hatch = 1 - 0.85 * smooth(0.18, 0.06, falls) * smooth(0.50, 0.64, noise((7, 5), 345, 4)) * smooth(0.95, 0.5, beds)
    return put(step * line * hatch * (1 - cracks(346, 4, 0.008, 0.48)), 0, pen)


def iron():
    pen = strokes(np.pi * 0.25, 70, 350)
    tone = 0.80 + 0.30 * (noise((3, 16), 351, 5) - 0.5)
    pits = smooth(0.72, 0.75, noise(60, 352, 2)) * smooth(0.42, 0.6, noise(5, 353, 4))
    seam = np.minimum((X * 2) % 1, 1 - (X * 2) % 1) * 0.5 * N
    rivet = np.hypot((np.abs(((X * 2 + 0.5) % 1) - 0.5) * 0.5 - 0.022) * N, (((Y * 8) % 1) - 0.5) / 8 * N)
    tone = tone * (1 - 0.75 * pits) * smooth(1.5, 4, seam) * np.where(rivet < 11, np.where(rivet > 8, 0.05, 1.15), 1)
    return put(tone, 0, pen)


def cloth():
    pen = strokes(np.pi * 0.62, 60, 360)
    folds = np.abs(((X * 6 + noise((3, 2), 361, 3) * 2.6) % 1) - 0.5) * 2
    tone = 0.80 + 0.22 * folds
    ink = 0.8 * smooth(0.10, 0.02, folds) * smooth(0.45, 0.62, noise((5, 3), 362, 4))
    weave = 0.96 + 0.04 * np.sin(X * 6.283 * 150) * np.sin(Y * 6.283 * 150)
    return put(tone * weave * (1 - ink) * (1 - 0.7 * smooth(0.76, 0.78, noise(12, 363, 4))), 0, pen)


out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
made = {"plain": plain, "plank": plank, "shingle": shingle, "adobe": adobe, "rock": rock, "iron": iron, "cloth": cloth}
empty = put(np.full((N, N), 0.86), 0, 0.5)
strip = np.concatenate([made[name]() if name in made else empty for name in TILES])
Image.fromarray(np.round(strip * 255).astype("u1")).save(out / "waste-tiles.webp", quality=86, method=6)
if "--sheet" in sys.argv:
    Image.fromarray(np.round(np.concatenate([made[n]()[:, :, 0] for n in made], 1) * 255).astype("u1")).resize((N * len(made) // 3, N // 3)).save(sys.argv[sys.argv.index("--sheet") + 1])
print((out / "waste-tiles.webp").stat().st_size, "bytes")
