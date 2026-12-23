"""Inked materials for the Slime City room, worked out in code.

    python tiles.py OUT_DIR

One picture, slime-tiles.webp: eight square tiles above each other, in the order of
TILES. Red is the paint's tone with the ink lines already in it (0 is ink),
green is how much muck clings there, blue is a field of pen strokes: the
room's shader inks them in where its light is low. The shader gives each tile
its colour. Original work: no photographs, no scans.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

N = 1024
TILES = ("brick", "slab", "plate", "metal", "wood", "flesh", "plaster", "meat")
Y, X = np.mgrid[0:N, 0:N] / N


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(cells, seed, octaves=5, fall=0.5):
    """Value noise that meets itself at the edges."""
    out, size, total = np.zeros((N, N)), 1.0, 0.0
    cx, cy = cells if isinstance(cells, tuple) else (cells, cells)
    for octave in range(octaves):
        grid = np.random.default_rng(seed * 97 + octave).random((cy, cx))
        x, y = X * cx, Y * cy
        xi, yi = x.astype(int) % cx, y.astype(int) % cy
        fx, fy = x % 1, y % 1
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        a, b = grid[yi, xi], grid[yi, (xi + 1) % cx]
        c, d = grid[(yi + 1) % cy, xi], grid[(yi + 1) % cy, (xi + 1) % cx]
        out += size * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        total += size
        size *= fall
        cx, cy = min(cx * 2, N // 2), min(cy * 2, N // 2)
    return out / total


def blur(field, reach):
    f = np.fft.rfft2(field)
    ky, kx = np.fft.fftfreq(N)[:, None], np.fft.rfftfreq(N)[None]
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * reach) ** 2 * (kx**2 + ky**2)), field.shape)


def strokes(angle, lines, seed):
    """Pen strokes as a field: 0 in the middle of a stroke, 1 between two. The line count is whole both ways, so tiles meet."""
    kx, ky = round(lines * np.cos(angle)), round(lines * np.sin(angle))
    wobble = noise(6, seed, 3) * 1.1 + noise(40, seed + 1, 2) * 0.35
    wave = np.abs(((X * kx + Y * ky + wobble) % 1) - 0.5) * 2
    return np.clip(wave * (0.75 + 0.5 * noise((9, 9), seed + 2, 4)), 0, 1)


def inked(field, thick):
    """1 where the paper shows, for strokes this thick. None at all under 0.12."""
    return smooth(0, 0.16, field - (thick * 1.25 - 0.28))


def cracks(seed, cells=5, thin=0.006, some=0.5):
    line = 1 - smooth(0, thin, np.abs(noise(cells, seed, 5) - 0.5))
    return line * smooth(some, some + 0.06, noise(3, seed + 9, 3))


def put(tone, muck, pen):
    return np.stack([np.clip(c, 0, 1) for c in np.broadcast_arrays(tone, muck, pen)], -1)


def blocks(cols, rows, seed, joint, wobble, gone=0.0, half=0.5):
    """Hand-cut blocks: distance to each one's edge, its own number, where in it a point is."""
    rng = np.random.default_rng(seed)
    x = X + (noise(9, seed, 4) - 0.5) * wobble
    y = Y + (noise(9, seed + 3, 4) - 0.5) * wobble
    row = np.floor(y * rows).astype(int) % rows
    jog = rng.random(rows) * 0.18 + half * (np.arange(rows) % 2)
    u = (x * cols + jog[row]) % cols
    col = np.floor(u).astype(int) % cols
    fx, fy = u % 1, (y * rows) % 1
    wide, high = 1 / cols, 1 / rows
    size = rng.random((rows, cols)) * 0.5 + 0.75
    dx, dy = np.minimum(fx, 1 - fx) * wide, np.minimum(fy, 1 - fy) * high
    # Round the corners off.
    r = high * 0.22
    edge = np.where((dx < r) & (dy < r), r - np.hypot(r - dx, r - dy), np.minimum(dx, dy)) - joint * size[row, col]
    lost = rng.random((rows, cols))[row, col] < gone
    return edge, rng.random((rows, cols))[row, col], fx, fy, lost


def brick():
    edge, own, fx, fy, lost = blocks(5, 12, 11, 0.0042, 0.018, 0.035)
    face = smooth(0, 0.0022, edge)
    chipped = noise(24, 21, 4)
    face *= 1 - smooth(0.70, 0.73, chipped) * (edge < 0.012)
    tone = 0.42 + 0.34 * own + 0.22 * (noise(30, 23, 4) - 0.5)
    # Light catches the top left, ink gathers at the bottom right.
    tone += 0.30 * smooth(0.010, 0.004, edge) * (fy < 0.35)
    low = smooth(0.45, 1.0, 0.45 * fx + 0.75 * fy)
    pen = strokes(np.pi * 0.27, 74, 31)
    dots = smooth(0.80, 0.82, noise(120, 41, 1))
    tone = tone * face * inked(pen, 0.10 + 0.50 * low * (0.4 + own)) * (1 - 0.75 * dots)
    tone *= 1 - cracks(51, 6, 0.007, 0.52)
    tone = np.where(lost, 0.02, tone)
    mortar = 0.10 * noise(60, 61, 2) * (1 - face)
    muck = smooth(0.46, 0.66, noise((7, 3), 71, 5)) * 0.8 + 0.35 * (1 - face)
    return put(tone + mortar, muck, pen)


def slab():
    edge, own, fx, fy, lost = blocks(3, 4, 12, 0.0045, 0.030, 0.0, 0.41)
    face = smooth(0, 0.0028, edge)
    tone = 0.42 + 0.26 * own + 0.4 * (noise(12, 24, 5) - 0.5)
    tone += 0.25 * smooth(0.013, 0.004, edge) * (fy < 0.4)
    pen = strokes(np.pi * 0.70, 58, 32)
    pits = smooth(0.74, 0.78, noise(48, 42, 3))
    tone = tone * face * inked(pen, 0.05 + 0.5 * smooth(0.55, 0.8, noise(5, 33, 4))) * (1 - 0.8 * pits) * (1 - cracks(52, 4, 0.008, 0.45))
    pool = smooth(0.52, 0.60, noise(3, 82, 5))
    return put(tone, 0.9 * pool * smooth(0.45, 0.7, noise(6, 72, 4)) + 0.5 * (1 - face), pen)


def plate():
    """Riveted sheets, run with rust."""
    cols = rows = 2
    x, y = (X * cols) % 1, (Y * rows) % 1
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)) / cols
    tone = 0.5 + 0.3 * (noise((4, 14), 25, 5) - 0.5) + 0.12 * ((X * cols).astype(int) + (Y * rows).astype(int)) % 2 * 0.5
    seam = smooth(0.0012, 0.004, edge)
    tone += 0.35 * (smooth(0.010, 0.006, edge) - smooth(0.006, 0.003, edge))
    n = 7
    for along, across in ((x, y), (y, x)):
        for side in (across, 1 - across):
            d = np.hypot((((along * n) % 1) - 0.5) / n, side - 0.055) / cols
            tone = np.where(d < 0.0095, 0.72, tone)
            tone = np.where((d > 0.0075) & (d < 0.0108), 0.0, tone)
    pen = strokes(np.pi * 0.30, 80, 34)
    scratch = 1 - 0.8 * smooth(0.012, 0.0, np.abs(noise((3, 40), 43, 4) - 0.5)) * smooth(0.55, 0.6, noise(5, 44, 3))
    rust = smooth(0.50, 0.72, noise((12, 2), 73, 5))
    return put(tone * seam * inked(pen, 0.5 * smooth(0.5, 0.75, noise((3, 5), 35, 4))) * scratch, rust, pen)


def metal():
    tone = 0.55 + 0.45 * (noise((3, 26), 26, 5) - 0.5)
    pen = strokes(np.pi * 0.5, 66, 36)
    pits = smooth(0.70, 0.73, noise(44, 45, 3))
    return put(tone * inked(pen, 0.45 * smooth(0.45, 0.75, noise((2, 6), 37, 4))) * (1 - 0.85 * pits) * (1 - 0.7 * cracks(53, 7, 0.006, 0.55)), smooth(0.48, 0.70, noise((9, 3), 74, 5)), pen)


def wood():
    boards = 5
    x = X * boards
    own = np.random.default_rng(13).random(boards)[x.astype(int) % boards]
    f = x % 1
    seam = smooth(0.018, 0.05, np.minimum(f, 1 - f))
    warp = noise((4, 3), 27, 4) * 2.4 + own * 9
    grain = np.abs(((f * 3.0 + warp) * 2.2) % 1 - 0.5) * 2
    lines = smooth(0.06, 0.22, grain - 0.16 * noise((30, 6), 28, 3))
    tone = (0.40 + 0.35 * own + 0.25 * (noise((40, 5), 29, 4) - 0.5)) * seam * lines
    ends = np.abs(((Y + own * 0.7) % 1) - 0.5)
    tone *= smooth(0.001, 0.0035, ends)
    return put(tone, smooth(0.55, 0.75, noise((8, 3), 75, 5)), strokes(0.0, 70, 38))


def flesh():
    bumps, fine = noise(7, 14, 4), noise(26, 15, 4)
    tone = 0.55 + 0.7 * (bumps - 0.5) + 0.25 * (fine - 0.5)
    veins = np.zeros((N, N))
    for seed, cells, thin in ((16, 4, 0.016), (17, 7, 0.010), (18, 11, 0.006)):
        veins = np.maximum(veins, 1 - smooth(thin * 0.5, thin, np.abs(noise(cells, seed, 4) - 0.5)))
    shine = smooth(0.74, 0.77, noise(18, 19, 3))
    pen = strokes(np.pi * 0.2, 60, 39)
    pores = smooth(0.73, 0.76, noise(70, 46, 2))
    tone = tone * inked(pen, 0.5 * smooth(0.55, 0.32, bumps)) * (1 - 0.8 * pores)
    return put(np.maximum(tone * (1 - 0.75 * veins), 0.95 * shine), veins, pen)


def plaster():
    big = noise(4, 47, 6)
    tone = 0.78 + 0.35 * (big - 0.5)
    line = np.maximum(cracks(54, 5, 0.008, 0.35), cracks(55, 9, 0.005, 0.5))
    pen = strokes(np.pi * 0.28, 70, 48)
    return put(tone * (1 - line) * inked(pen, 0.45 * smooth(0.6, 0.8, noise(4, 49, 4))), smooth(0.45, 0.7, noise((7, 2), 76, 5)), pen)


def meat():
    """Marbled, with a rind of fat. A cut of something."""
    warp = noise(5, 56, 5)
    grain = np.abs(((X * 9 + warp * 5) % 1) - 0.5) * 2
    fat = np.maximum(smooth(0.80, 0.90, grain) * smooth(0.45, 0.6, noise(6, 57, 4)), 1 - smooth(0.010, 0.022, np.abs(noise(4, 58, 5) - 0.5)))
    tone = 0.40 + 0.3 * (noise((40, 10), 59, 4) - 0.5) + 0.15 * grain
    return put(np.maximum(tone, 0.95 * fat), fat, strokes(np.pi * 0.4, 56, 60))


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    strip = np.concatenate([globals()[name]() for name in TILES], 0)
    Image.fromarray((strip * 255 + 0.5).astype("uint8")).save(out / "slime-tiles.webp", quality=88, method=4)
    print("slime-tiles.webp", (out / "slime-tiles.webp").stat().st_size)
