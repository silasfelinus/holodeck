"""Real materials for the Nam Edition sets, worked out in code: velvet, gilt,
plaster, parquet, varnished wood and the frieze that runs round the balconies.

    python stuff.py OUT_DIR

Each material is a colour picture and a relief picture. The relief holds the
normal in red and green, roughness in blue. Original work: no photographs, no
scans, no outside files. Every tile meets itself at its edges.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 1024


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(w, h, cells, seed, octaves=5, fall=0.5):
    """Value noise that meets itself at the edges."""
    out, size, total = np.zeros((h, w)), 1.0, 0.0
    cx, cy = cells if isinstance(cells, tuple) else (cells, cells)
    for octave in range(octaves):
        grid = np.random.default_rng(seed + octave).random((cy, cx))
        x, y = np.arange(w) / w * cx, np.arange(h) / h * cy
        xi, yi = x.astype(int), y.astype(int)
        fx, fy = x - xi, y - yi
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        a, b = grid[yi % cy][:, xi % cx], grid[yi % cy][:, (xi + 1) % cx]
        c, d = grid[(yi + 1) % cy][:, xi % cx], grid[(yi + 1) % cy][:, (xi + 1) % cx]
        fy = fy[:, None]
        out += size * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        total += size
        size *= fall
        cx, cy = min(cx * 2, w), min(cy * 2, h)
    return out / total


def blur(field, reach):
    """Round and round, so tiles still meet."""
    f = np.fft.rfft2(field)
    ky, kx = np.fft.fftfreq(field.shape[0])[:, None], np.fft.rfftfreq(field.shape[1])[None]
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * reach) ** 2 * (kx**2 + ky**2)), field.shape)


def rgb(*tones):
    """sRGB hex to floats."""
    return [np.array([int(t[i:i + 2], 16) / 255 for i in (0, 2, 4)]) for t in tones]


def blend(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def save(out, name, color, height, depth, rough, quality=86):
    """height in tiles of picture, depth how steep it looks."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * depth
    n = np.stack([-dx, dy, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    relief = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.broadcast_to(rough, height.shape)], -1)
    for kind, data, q in (("color", color, quality), ("relief", relief, 90)):
        Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype("uint8")).save(out / f"{name}-{kind}.webp", quality=q, method=6)


def velvet(out):
    n = SIZE
    nap = noise(n, n, 6, 1, 5)
    crush = smooth(0.42, 0.66, noise(n, n, (5, 9), 30, 4))
    thread = np.random.default_rng(4).random((n, n))
    height = blur(nap, 6) * 3 + blur(thread, 0.8) * 0.5
    dark, mid, light = rgb("4a0510", "780b1c", "a01a2c")
    tone = np.clip(0.28 + 0.75 * crush * nap + 0.18 * (blur(thread, 0.7) - 0.5) * 4, 0, 1)
    color = np.where(tone[..., None] < 0.5, blend(dark, mid, tone * 2), blend(mid, light, tone * 2 - 1))
    save(out, "velvet", color, height, 1.6, 0.78 + 0.14 * nap)


def gilt(out):
    """Leaf laid in squares over red clay, rubbed thin where hands would reach."""
    n = SIZE
    worn, fine = noise(n, n, 5, 50, 6), noise(n, n, 40, 60, 3)
    y, x = np.mgrid[0:n, 0:n]
    step = n // 8
    lap = np.zeros((n, n))
    rng = np.random.default_rng(8)
    leaf = rng.random((8, 8))
    for axis in (x, y):
        edge = np.abs((axis + 6 * (worn - 0.5)) % step - step / 2)
        lap = np.maximum(lap, smooth(step / 2 - 4, step / 2, edge))
    rub = smooth(0.62, 0.8, worn * 0.7 + fine * 0.35 + lap * 0.05)
    clay, deep, gold, pale = rgb("7a3318", "a86a1e", "e0a544", "ffd98a")
    tone = np.clip(0.45 + 0.9 * (worn - 0.5) + 0.35 * (leaf[(y // step) % 8, (x // step) % 8] - 0.5), 0, 1)
    color = blend(blend(deep, gold, smooth(0, 0.6, tone)), pale, smooth(0.6, 1.1, tone))
    color = blend(color, clay, rub * 0.75)
    height = fine * 0.8 + blur(worn, 3) * 2 + lap * 0.25 - rub * 0.3
    save(out, "gilt", color, height, 0.9, 0.24 + 0.22 * worn + 0.35 * rub)


def plaster(out):
    n = SIZE
    big, fine = noise(n, n, 4, 70, 6), noise(n, n, 64, 80, 3)
    crack = 1 - smooth(0.0, 0.012, np.abs(noise(n, n, 5, 90, 5) - 0.5))
    crack *= smooth(0.5, 0.75, noise(n, n, 3, 97, 3))
    warm, cream, soot = rgb("d8c39c", "f0e2c4", "a5895f")
    color = blend(blend(warm, cream, smooth(0.3, 0.7, big)), soot, 0.25 * smooth(0.55, 0.8, noise(n, n, 6, 101, 5)) + 0.3 * crack)
    save(out, "plaster", color, fine + big - crack * 0.8, 1.1, 0.72 + 0.18 * fine)


def planks(n, across, tones, seed, long=3):
    """Boards running up the picture, each with a grain of its own."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n]
    wide = n / across
    board = (x / wide).astype(int) % across
    shift = rng.random(across)[board]
    span = n / long
    row = ((y + shift * n) / span).astype(int) % (long * 4)
    piece = rng.random((across, long * 4))[board, row]
    offset = (piece * 977).astype(int)
    grain = noise(n, n, (90, 3), seed + 5, 4)[(y + offset * 3) % n, (x + offset) % n]
    pores = noise(n, n, (256, 12), seed + 15, 2)[(y + offset) % n, x]
    rings = 0.5 + 0.5 * np.sin((x % wide) / wide * 9 + 14 * noise(n, n, (4, 2), seed + 25, 3)[y, (x + offset) % n] + piece * 20)
    gap = np.maximum(smooth(wide / 2 - 2.2, wide / 2 - 0.4, np.abs(x % wide - wide / 2)),
                     smooth(span / 2 - 1.8, span / 2 - 0.3, np.abs((y + shift * n) % span - span / 2)))
    dark, mid, light = tones
    tone = np.clip(0.15 + 0.55 * piece + 0.35 * (grain - 0.5) + 0.22 * (rings - 0.5), 0, 1)
    color = np.where(tone[..., None] < 0.5, blend(dark, mid, tone * 2), blend(mid, light, tone * 2 - 1))
    color = blend(color, dark * 0.45, 0.4 * smooth(0.62, 0.8, pores))
    return blend(color, dark * 0.12, gap), grain * 0.5 + pores * 0.25 - gap * 2.5, gap, grain


def parquet(out):
    color, height, gap, grain = planks(SIZE, 12, rgb("5d3014", "95571f", "c4863c"), 110)
    scuff = smooth(0.55, 0.75, noise(SIZE, SIZE, 7, 140, 5))
    save(out, "parquet", color, height, 0.9, 0.24 + 0.14 * scuff + 0.12 * grain + 0.4 * gap)


def varnish(out):
    """Flamed maple under old red-brown varnish, for the strings."""
    n = 512
    y, x = np.mgrid[0:n, 0:n]
    wander = noise(n, n, (3, 6), 150, 4)
    flame = 0.5 + 0.5 * np.sin(y / n * np.pi * 2 * 22 + wander * 16)
    grain = noise(n, n, (120, 2), 160, 3)
    dark, mid, light = rgb("3d1206", "7c3210", "b9641f")
    tone = np.clip(0.2 + 0.42 * flame * smooth(0.25, 0.7, noise(n, n, 3, 170, 3)) + 0.3 * (grain - 0.3) + 0.25 * (noise(n, n, 3, 180, 3) - 0.4), 0, 1)
    color = np.where(tone[..., None] < 0.5, blend(dark, mid, tone * 2), blend(mid, light, tone * 2 - 1))
    save(out, "varnish", color, grain * 0.3, 0.5, 0.2 + 0.1 * grain)


def fringe(out):
    """Bullion fringe: gold threads, twisted, uneven at the foot."""
    n = 256
    y, x = np.mgrid[0:n, 0:n]
    cord = np.abs(np.sin(x / n * np.pi * 16 + 0.5 * np.sin(y / n * np.pi * 2)))
    twist = 0.5 + 0.5 * np.sin(y / n * np.pi * 36 + x / n * np.pi * 32)
    dark, gold, pale = rgb("4a240c", "c98a2e", "ffd98a")
    color = blend(blend(dark, gold, smooth(0.1, 0.6, cord)), pale, smooth(0.75, 1.3, cord * 0.7 + twist * 0.5))
    save(out, "fringe", color, cord * 2 + twist * 0.5, 0.8, 0.45 + 0.2 * (1 - cord))


# ---- the frieze: garlands, roses and bows in gilt on cream, and mouldings

class Relief:
    """Carved a leaf at a time; everything wraps round sideways."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.height, self.gold = np.zeros((h, w)), np.zeros((h, w))
        self.y, self.x = np.mgrid[0:h, 0:w].astype(float)

    def near(self, x, y, reach):
        x0, x1 = int(x - reach), int(x + reach) + 1
        y0, y1 = max(0, int(y - reach)), min(self.h, int(y + reach) + 1)
        cols = np.arange(x0, x1)
        rows = np.arange(y0, y1)
        yy, xx = np.meshgrid(rows, cols, indexing="ij")
        return np.ix_(rows, cols % self.w), xx - x, yy - y

    def raise_(self, where, shape, base, gold=1.0):
        inside = shape > 0
        self.height[where] = np.where(inside, np.maximum(self.height[where], base + shape), self.height[where])
        self.gold[where] = np.where(inside, np.maximum(self.gold[where], gold), self.gold[where])

    def leaf(self, x, y, turn, long, wide, high, base=0.0):
        where, dx, dy = self.near(x, y, long + 2)
        c, s = np.cos(turn), np.sin(turn)
        u, v = (dx * c + dy * s) / long, (-dx * s + dy * c) / wide
        width = np.sin(np.pi * np.clip(u, 0, 1) ** 0.75)
        shape = np.where((u > 0) & (u < 1), 1 - (v / np.maximum(width, 1e-3)) ** 2, 0)
        vein = 1 - 0.35 * np.exp(-(v * 7) ** 2)
        self.raise_(where, np.clip(shape, 0, 1) ** 0.6 * vein * high * (0.6 + 0.6 * u), base)

    def ball(self, x, y, r, high, base=0.0):
        where, dx, dy = self.near(x, y, r + 1)
        self.raise_(where, np.sqrt(np.clip(1 - (dx * dx + dy * dy) / (r * r), 0, 1)) * high, base)

    def rose(self, x, y, r, high):
        for ring, count in ((1.0, 8), (0.7, 7), (0.42, 5)):
            for i in range(count):
                a = i / count * np.pi * 2 + ring * 2.3
                self.ball(x + np.cos(a) * r * ring * 0.62, y + np.sin(a) * r * ring * 0.62, r * 0.42 * (0.6 + 0.5 * ring), high * 0.45, high * (1 - ring) * 0.6)
        self.ball(x, y, r * 0.2, high * 0.5, high * 0.65)

    def rod(self, points, r, high, base=0.0):
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            steps = max(2, int(np.hypot(bx - ax, by - ay) / max(1, r * 0.3)))
            for i in range(steps + 1):
                t = i / steps
                self.ball(ax + (bx - ax) * t, ay + (by - ay) * t, r, high, base)


def frieze(out):
    """Top three quarters: one swag, with the evening's instrument in the middle. Below: egg and dart, beads."""
    w, h = 1024, 512
    r = Relief(w, h)
    rng = np.random.default_rng(5)
    band = 372
    curve = lambda t: (t * w, 74 + 210 * (1 - (2 * t - 1) ** 2) ** 0.9)
    for i in range(150):
        t = (i + 0.5) / 150
        x, y = curve(t)
        x2, y2 = curve(min(1, t + 0.01))
        x1, y1 = curve(max(0, t - 0.01))
        along = np.arctan2(y2 - y1, x2 - x1) + (0 if t < 0.5 else np.pi)
        fat = 0.55 + 0.75 * np.sin(np.pi * t)
        for side in (-1, 1):
            r.leaf(x, y, along + side * (0.55 + rng.random() * 0.35), 46 * fat, 11 * fat, 7, 1 + rng.random() * 3)
        if i % 5 == 0:
            r.ball(x + (rng.random() - 0.5) * 16, y + (rng.random() - 0.5) * 16, 8 * fat, 6, 5)
    for x, y, size in ((w * 0.5, 284, 34), (w * 0.385, 262, 25), (w * 0.615, 262, 25), (w * 0.27, 212, 20), (w * 0.73, 212, 20)):
        r.rose(x, y, size, 13)
    # The bow the garland hangs from, and its two tails.
    for side in (-1, 1):
        for turn, long in ((0.25, 74), (-0.45, 60)):
            a = turn if side > 0 else np.pi - turn
            r.leaf(0, 66, a, long, 19, 8, 2)
        r.rod([(side * 6, 74), (side * 26, 130), (side * 14, 186), (side * 34, 250)], 9, 5, 1)
    r.rose(0, 66, 25, 14)
    # A wreath, and in it a triangle.
    cx, cy, size = w * 0.5, 118, 46
    for i in range(44):
        a = i / 44 * np.pi * 2
        for turn in (0.5, -0.5):
            r.leaf(cx + np.cos(a) * 82, cy + np.sin(a) * 82, a + np.pi / 2 + turn, 25, 7, 5, 1)
    corner = lambda a: (cx + np.cos(a) * size, cy + 6 + np.sin(a) * size)
    top, right, left = corner(-np.pi / 2), corner(np.pi / 6), corner(np.pi * 5 / 6)
    r.rod([(left[0] + 14, left[1]), right, top, (left[0] + 3, left[1] - 9)], 5, 8, 2)
    # Mouldings.
    r.height[:16] = np.maximum(r.height[:16], (6 * np.sin(np.pi * np.arange(16) / 16))[:, None]); r.gold[:16] = 1
    y0 = band + 8
    r.height[band:band + 10] = 7; r.gold[band:] = 1
    eggs = 16
    for i in range(eggs):
        x = (i + 0.5) * w / eggs
        where, dx, dy = r.near(x, y0 + 42, 40)
        d = np.sqrt((dx / 21) ** 2 + (dy / 31) ** 2)
        r.raise_(where, np.where(d < 1, np.sqrt(np.clip(1 - d * d, 0, 1)) * 13, 0), 0)
        r.raise_(where, np.exp(-((d - 1.28) * 9) ** 2) * 6 * (dy > -28), 0)
        r.leaf(i * w / eggs, y0 + 8, np.pi / 2, 62, 7, 9, 0)
    for i in range(48):
        r.ball((i + 0.5) * w / 48, h - 24, 9.6, 9, 0)
    r.height[h - 10:] = 5
    height = blur(np.pad(r.height, ((h // 2,) * 2, (0, 0)), "edge"), 1.1)[h // 2:-h // 2]
    ground = noise(w, h, (8, 4), 200, 5)
    cavity = np.clip((height - blur(np.pad(height, ((h // 2,) * 2, (0, 0)), "edge"), 9)[h // 2:-h // 2]) / 5, -1, 1)
    cream, shade, clay, gold, pale = rgb("ead9b6", "b89c70", "6d3414", "d69a3b", "ffdf98")
    flat = blend(cream, shade, np.clip(0.18 + 0.4 * (ground - 0.4) - 0.7 * np.minimum(cavity, 0), 0, 1))
    leaf = blend(blend(clay, gold, smooth(-0.6, 0.1, cavity)), pale, smooth(0.25, 0.95, cavity))
    color = blend(flat, leaf, blur(np.pad(r.gold, ((h // 2,) * 2, (0, 0)), "edge"), 0.6)[h // 2:-h // 2])
    save(out, "frieze", color, height, 0.42, np.where(r.gold > 0.5, 0.3 + 0.15 * ground, 0.75), 90)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    for make in (velvet, gilt, plaster, parquet, varnish, fringe, frieze):
        make(folder)
