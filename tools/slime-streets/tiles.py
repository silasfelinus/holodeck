"""Inked materials for the streets of Slime City, worked out in code.

    python tiles.py OUT_DIR [--sheet PICTURE]

streets-tiles.webp is twelve square tiles above each other, in the order of LOOKS
in packages/superfamous/plan.ts (the slot of `glow`, which needs none, holds the
grime that lies over everything, and the last is the road). Red is the drawing
with its ink in it, green is glass on walls with windows and muck on the others,
blue is a field of pen strokes that show where the light runs out. A tile's first
row is its foot. Original work: no photographs, no scans.
"""
import importlib.util
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

spec = importlib.util.spec_from_file_location("slime_tiles", Path(__file__).parents[1] / "slime-set/tiles.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
N, X, Y = base.N, base.X, base.Y
noise, smooth, strokes, inked, cracks, put = base.noise, base.smooth, base.strokes, base.inked, base.cracks, base.put
S = 2  # drawn this much larger, then brought down
TILES = ("plain", "flats", "glass", "deco", "grime", "brick", "shutter", "plate", "flesh", "goo", "stone", "road")


class Pen:
    """Draws in the tile's own pixels, wrapping round its edges. `tone` is the drawing, `glass` where light comes through."""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.tone, self.glass = Image.new("L", (N * S, N * S), 255), Image.new("L", (N * S, N * S), 0)
        self.t, self.g = ImageDraw.Draw(self.tone), ImageDraw.Draw(self.glass)

    def wob(self, points, amount=2.2):
        """A hand that is not quite steady."""
        out = []
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            n = max(1, int(np.hypot(bx - ax, by - ay) / 26))
            for i in range(n):
                f = i / n
                out.append(((ax + (bx - ax) * f + self.rng.normal(0, amount)) * S, (ay + (by - ay) * f + self.rng.normal(0, amount)) * S))
        return out + [(points[-1][0] * S, points[-1][1] * S)]

    def line(self, points, width=5, tone=0):
        self.t.line(self.wob(points), fill=tone, width=int(width * S), joint="curve")

    def shape(self, points, tone, edge=6, glass=None, wob=2.2):
        p = self.wob([*points, points[0]], wob)
        self.t.polygon(p, fill=tone)
        if glass is not None:
            self.g.polygon(p, fill=glass)
        if edge:
            self.t.line([*p, p[0]], fill=0, width=int(edge * S), joint="curve")

    def rect(self, x0, y0, x1, y1, tone, edge=6, glass=None, wob=1.6):
        self.shape([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], tone, edge, glass, wob)

    def oval(self, x, y, rx, ry, tone, edge=5, glass=None):
        a = np.linspace(0, 2 * np.pi, 26)[:-1]
        self.shape([(x + np.cos(t) * rx, y + np.sin(t) * ry) for t in a], tone, edge, glass, 0.8)

    def hatch(self, x0, y0, x1, y1, step=11, width=3, lean=0.6):
        for k in np.arange(x0 - (y1 - y0) * lean, x1, step):
            a, b = max(x0, k), min(x1, k + (y1 - y0) * lean)
            if a < b:
                self.line([(a, y0 + (a - k) / lean), (b, y0 + (b - k) / lean)], width)

    def out(self):
        size = (N, N)
        tone, glass = (np.asarray(im.resize(size, Image.LANCZOS), float)[::-1] / 255 for im in (self.tone, self.glass))
        return tone, glass


def over(wall, pen, mask, muck, field):
    """A drawing laid on a wall: `mask` is where it covers."""
    return put(wall * (1 - mask) + pen * mask, muck, field)


def plain():
    pen = strokes(np.pi * 0.28, 60, 201)
    tone = 0.80 + 0.30 * (noise(5, 202, 6) - 0.5)
    spots = smooth(0.79, 0.81, noise(90, 203, 1))
    chips = smooth(0.69, 0.71, noise(14, 204, 4))
    tone = tone * (1 - 0.8 * spots) * (1 - 0.55 * chips) * (1 - cracks(205, 4, 0.006, 0.5)) * inked(pen, 0.42 * smooth(0.6, 0.8, noise(3, 206, 4)))
    return put(tone, smooth(0.5, 0.72, noise((6, 2), 207, 5)), pen)


def small_brick(seed, cols=13, rows=30):
    edge, own, fx, fy, lost = base.blocks(cols, rows, seed, 0.0017, 0.010, 0.03)
    face = smooth(0, 0.0014, edge)
    tone = 0.58 + 0.30 * own + 0.14 * (noise(30, seed + 1, 3) - 0.5)
    tone = np.where(lost, 0.06, tone * (0.16 + 0.84 * face))
    # Somebody plastered over it once.
    patch = smooth(0.55, 0.565, noise(4, seed + 2, 5))
    rim = patch * (1 - smooth(0.565, 0.585, noise(4, seed + 2, 5)))
    return (tone * (1 - patch) + (0.82 + 0.2 * (noise(7, seed + 3, 4) - 0.5)) * patch) * (1 - rim)


def ink_mask(p, grow=0):
    return p


def flats():
    """Four windows of a tenement and who lives behind them. Five metres wide, six point two high."""
    p = Pen(210)
    cover = Image.new("L", (N * S, N * S), 0)
    c = ImageDraw.Draw(cover)
    w, h = 512, 512
    for col in range(2):
        for row in range(2):
            x, y, kind = col * w, row * h, col + row * 2
            a, b, t, f = x + 108, x + 404, y + 96, y + 428
            c.rectangle([(a - 26) * S, (t - 34) * S, (b + 26) * S, (f + 40) * S], fill=255)
            p.rect(a - 22, t - 30, b + 22, f + 12, 205, 8)
            p.rect(a, t, b, f, 238, 8, 255)
            if kind == 0:  # curtains, and more arms than usual
                for k in range(5):
                    bx = a + 60 + k * 44
                    p.line([(bx + 10, f), (bx - 24, f - 90 - (k % 3) * 34), (bx + 26, f - 150 - (k * 37) % 70), (bx + 4, f - 200 + (k * 53) % 50)], 24 - k * 2)
                p.oval((a + b) / 2 + 10, f - 66, 62, 56, 20)
                for e in (-24, 6, 30):
                    p.oval((a + b) / 2 + 10 + e, f - 80 + abs(e) * 0.4, 10, 12, 255, 3)
                p.shape([(a, t), (a + 76, t), (a + 48, t + 160), (a + 20, f), (a, f)], 128, 6)
                p.shape([(b, t), (b - 62, t), (b - 50, t + 120), (b - 14, f - 40), (b, f)], 128, 6)
                for k in (20, 42):
                    p.line([(a + k, t + 8), (a + k * 0.7, f - 60)], 4)
                    p.line([(b - k, t + 8), (b - k * 0.6, f - 90)], 4)
            elif kind == 1:  # boarded, with a cooler hanging on
                p.line([((a + b) / 2, t), ((a + b) / 2, f)], 9)
                p.shape([(a + 20, t + 40), (a + 70, t + 20), (a + 112, t + 96), (a + 60, t + 130), (a + 34, t + 104)], 10, 5, 0)
                for k, (ya, yb) in enumerate(((60, 110), (180, 140))):
                    p.shape([(a - 26, t + ya), (b + 26, t + yb), (b + 26, t + yb + 48), (a - 26, t + ya + 48)], 170, 7, 0)
                    for nx in (a - 8, b + 8):
                        p.oval(nx, t + (ya if nx < a + 20 else yb) + 24, 5, 5, 0, 0)
                p.rect(a + 78, f - 116, b - 24, f + 34, 214, 8, 0)
                for k in range(6):
                    p.line([(a + 92, f - 98 + k * 20), (b - 100, f - 98 + k * 20)], 5)
                p.oval(b - 62, f - 44, 28, 28, 90, 5)
                p.line([(b - 90, f + 34), (b - 90, f + 80)], 5)
            elif kind == 2:  # a cat, not impressed, over a sill of things in pots
                p.line([(a, t + 130), (b, t + 130)], 9)
                p.line([((a + b) / 2, t), ((a + b) / 2, t + 130)], 7)
                m = (a + b) / 2 - 44
                p.shape([(m - 58, f), (m - 66, f - 80), (m - 40, f - 130), (m - 48, f - 196), (m - 14, f - 168), (m + 14, f - 168), (m + 46, f - 198), (m + 40, f - 130), (m + 62, f - 70), (m + 58, f)], 14, 0)
                for e in (-18, 18):
                    p.shape([(m + e - 13, f - 142), (m + e, f - 150), (m + e + 13, f - 142), (m + e, f - 135)], 255, 0)
                p.line([(m + 56, f - 8), (m + 104, f - 30), (m + 100, f - 84), (m + 124, f - 104)], 15)
                p.shape([(b - 66, f), (b - 72, f - 46), (b - 14, f - 46), (b - 20, f)], 150, 6, 0)
                for k in range(4):
                    p.line([(b - 43, f - 46), (b - 74 + k * 22, f - 118 - (k % 2) * 26)], 8)
                    p.oval(b - 74 + k * 22, f - 122 - (k % 2) * 26, 13, 13, 240, 4)
            else:  # washing, and a lamp nobody turned off
                p.line([(a, t + 116), (b, t + 116)], 9)
                p.line([(a + 100, t), (a + 100, f)], 7)
                p.line([(b - 100, t), (b - 100, f)], 7)
                p.line([(b - 48, t), (b - 48, t + 60)], 5)
                p.shape([(b - 86, t + 104), (b - 62, t + 60), (b - 34, t + 60), (b - 10, t + 104)], 60, 5)
                p.shape([(a + 14, t + 140), (a + 84, t + 140), (a + 90, t + 236), (a + 62, t + 238), (a + 50, t + 176), (a + 40, t + 238), (a + 10, t + 236)], 40, 5)
            p.rect(a - 40, f + 10, b + 40, f + 44, 226, 8)
            p.hatch(a - 34, f + 30, b + 34, f + 42, 14, 4)
            for k in range(3):
                dx = a - 20 + p.rng.random() * (b - a + 40)
                p.line([(dx, f + 44), (dx + 2, f + 70 + p.rng.random() * 60)], 5)
    tone, glass = p.out()
    # Lines drawn past the frame count as covered too.
    mask = np.asarray(cover.resize((N, N), Image.LANCZOS), float)[::-1] / 255
    wall = small_brick(211)
    return put(wall * (1 - mask) * np.where(tone < 0.99, tone, 1) + tone * mask, glass, strokes(np.pi * 0.27, 62, 213))


def glass():
    """A tower for people who do not look down: panes that lean on one another, one of them mended. Eight panes."""
    p = Pen(220)
    w, h = 256, 512
    for col in range(4):
        for row in range(2):
            x, y, k = col * w, row * h, col + row * 4
            p.rect(x + 14, y + 60, x + w - 14, y + h - 16, 250, 7, 255)
            p.rect(x - 2, y + 4, x + w + 2, y + 50, 190, 7)
            p.line([(x + 14, y + 30), (x + w - 14, y + 30)], 4)
            if k in (1, 4, 6):
                p.shape([(x + 30, y + 300), (x + 150, y + 76), (x + 200, y + 76), (x + 30, y + 400)], 214, 0)
            if k == 2:  # a chandelier
                m = x + w / 2
                p.line([(m, y + 60), (m, y + 130)], 6)
                p.shape([(m - 74, y + 190), (m - 40, y + 130), (m + 40, y + 130), (m + 74, y + 190)], 40, 5)
                for q in range(-3, 4):
                    p.oval(m + q * 24, y + 214 + abs(q) * -6, 7, 20, 235, 4)
            if k == 5:  # a party, from behind
                for q in range(4):
                    m = x + 46 + q * 54
                    top = y + h - 200 - (q * 47) % 60
                    p.shape([(m - 26, y + h - 16), (m - 30, top + 74), (m - 12, top + 52), (m + 12, top + 52), (m + 30, top + 74), (m + 26, y + h - 16)], 16, 0)
                    p.oval(m, top + 30, 20, 25, 16, 0)
                    if q % 2:
                        p.shape([(m - 18, top + 16), (m - 24, top - 30), (m - 4, top + 6)], 16, 0)
                        p.shape([(m + 18, top + 16), (m + 24, top - 30), (m + 4, top + 6)], 16, 0)
            if k == 7:  # broken, and taped
                m, q = x + 130, y + 260
                for a in np.linspace(0, 2 * np.pi, 10)[:-1]:
                    p.line([(m, q), (m + np.cos(a) * 88, q + np.sin(a) * 150)], 4)
                p.line([(x + 30, y + 170), (x + 226, y + 380)], 26, 200)
                p.line([(x + 226, y + 170), (x + 30, y + 380)], 26, 200)
            if k == 0:
                p.oval(x + 90, y + 420, 44, 60, 60, 5)
                p.oval(x + 90, y + 340, 60, 50, 90, 5)
    tone, mask = p.out()
    return put(tone * (0.92 + 0.16 * (noise(8, 221, 4) - 0.5)), mask, strokes(np.pi * 0.25, 58, 222))


def deco():
    """Gold on the outside: fluted piers, a face over every window. Four bays, two floors."""
    p = Pen(230)
    w, h = 256, 512
    p.rect(-10, -10, N + 10, N + 10, 214, 0)
    for col in range(4):
        for row in range(2):
            x, y, k = col * w, row * h, col + row * 4
            m = x + w / 2
            for q in (-1, 1):
                for f in (0, 16, 32):
                    p.line([(x + (22 + f if q < 0 else w - 22 - f), y), (x + (22 + f if q < 0 else w - 22 - f), y + h)], 5)
            arch = [(m - 62, y + h - 60), (m - 62, y + 180)] + [(m - np.cos(a) * 62, y + 180 - np.sin(a) * 74) for a in np.linspace(0, np.pi, 9)] + [(m + 62, y + 180), (m + 62, y + h - 60)]
            p.shape(arch, 246, 9, 255)
            p.line([(m, y + 112), (m, y + h - 60)], 6)
            for q in (0.36, 0.7):
                p.line([(m - 62, y + 180 + (h - 240) * q), (m + 62, y + 180 + (h - 240) * q)], 6)
            if k in (1, 6):  # somebody rich and horned
                p.shape([(m - 50, y + h - 60), (m - 46, y + h - 150), (m - 20, y + h - 176), (m + 20, y + h - 176), (m + 46, y + h - 150), (m + 50, y + h - 60)], 14, 0)
                p.oval(m, y + h - 206, 27, 32, 14, 0)
                for q in (-1, 1):
                    p.line([(m + q * 20, y + h - 226), (m + q * 48, y + h - 244), (m + q * 44, y + h - 276)], 12)
            # A spandrel with a hook on it, and the grinning head over the arch.
            p.rect(m - 66, y + h - 52, m + 66, y + h - 10, 236, 7)
            p.line([(m - 8, y + h - 44), (m - 8, y + h - 28), (m + 6, y + h - 20), (m + 18, y + h - 30)], 7)
            p.oval(m, y + 74, 30, 32, 250, 7)
            for q in (-1, 1):
                p.oval(m + q * 11, y + 68, 7, 9, 0, 0)
                p.shape([(m + q * 24, y + 56), (m + q * 48, y + 30), (m + q * 30, y + 76)], 236, 5)
            p.line([(m - 15, y + 90), (m, y + 97), (m + 15, y + 90)], 6)
    for y in (0, h):
        p.rect(-10, y - 9, N + 10, y + 10, 244, 7)
    tone, mask = p.out()
    return put(tone * (0.9 + 0.3 * (noise((10, 5), 231, 5) - 0.5)) * (1 - 0.8 * cracks(232, 5, 0.005, 0.56)), mask, strokes(np.pi * 0.5, 74, 233))


def grime():
    """What fourteen metres of any wall have been through: soot that ran down (red), old slime (green), and wet (blue)."""
    top = noise((40, 1), 240, 3)
    long = noise((26, 1), 241, 4)
    run = smooth(0.50, 0.80, top) * smooth(0.0, 0.35, long - Y * 0.6 + 0.25)
    soot = np.clip(0.75 * run + 0.8 * smooth(0.52, 0.74, noise((5, 3), 242, 6)), 0, 1)
    # Slime from ledges: rounded ends, at three heights of the tile.
    slime = np.zeros((N, N))
    for k, (from_, seed) in enumerate(((0.98, 243), (0.64, 244), (0.31, 245))):
        length = 0.02 + 0.26 * smooth(0.52, 0.86, noise((34, 1), seed, 2)[0]) ** 1.5
        on = smooth(0.46, 0.56, noise((4, 1), seed + 9, 2)[0])
        d = (from_ - Y) % 1
        slime = np.maximum(slime, smooth(0.004, -0.004, d - (length * on)[None]) * (on[None] > 0.02))
    return put(soot, np.asarray(Image.fromarray((slime * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(3)), float) / 255, noise(6, 246, 5))


def shutter():
    """Rolled down, kicked, painted over."""
    slats = 26
    f = (Y * slats + 0.10 * (noise((3, 9), 250, 3) - 0.5)) % 1
    tone = 0.50 + 0.42 * smooth(0.0, 0.6, f) - 0.25 * smooth(0.6, 1.0, f)
    tone *= smooth(0.0, 0.13, np.minimum(f, 1 - f))
    dent = smooth(0.62, 0.70, noise(5, 251, 4))
    pen = strokes(np.pi * 0.3, 64, 252)
    tone = tone * (1 - 0.25 * dent) * inked(pen, 0.7 * dent * smooth(0.5, 0.7, noise(9, 253, 3))) * (1 - 0.7 * smooth(0.77, 0.79, noise(60, 254, 2)))
    return put(tone, smooth(0.5, 0.7, noise((12, 2), 255, 5)), pen)


def goo():
    """Slime on its way down: thick strands with a hard light along one side. Green is that light."""
    x = X + 0.02 * np.sin(Y * 2 * np.pi * 2) + 0.03 * (noise((6, 3), 260, 3) - 0.5)
    n = 14
    own = np.random.default_rng(261).random(n)
    i, f = (x * n).astype(int) % n, (x * n) % 1
    round_ = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1))
    bead = 0.5 + 0.5 * np.sin((Y * (2 + (own[i] * 3).astype(int)) + own[i]) * 2 * np.pi)
    body = round_ * (0.72 + 0.28 * bead)
    tone = 0.18 + 0.32 * (body > 0.34) + 0.30 * (body > 0.62) + 0.2 * smooth(0.80, 0.84, body)
    tone = np.where(round_ < 0.22, 0.05, tone)
    shine = smooth(0.0, 0.02, 0.055 - np.abs(f - 0.33)) * smooth(0.60, 0.66, bead) + smooth(0.86, 0.88, noise(26, 262, 2))
    bubbles = smooth(0.79, 0.81, noise(20, 263, 2))
    return put(tone * (1 - 0.7 * bubbles * (1 - smooth(0.83, 0.85, noise(20, 263, 2)))), shine, strokes(np.pi * 0.45, 50, 264))


def stone():
    edge, own, fx, fy, lost = base.blocks(3, 5, 270, 0.0038, 0.016, 0.0)
    face = smooth(0, 0.0024, edge)
    pen = strokes(np.pi * 0.29, 66, 271)
    tone = 0.62 + 0.24 * own + 0.3 * (noise(9, 272, 5) - 0.5) + 0.22 * smooth(0.011, 0.004, edge) * (fy > 0.6)
    tone = tone * face * inked(pen, 0.10 + 0.42 * smooth(0.5, 1.0, 0.5 * fx + 0.7 * (1 - fy))) * (1 - cracks(273, 5, 0.006, 0.5)) * (1 - 0.7 * smooth(0.79, 0.81, noise(80, 274, 1)))
    return put(tone, smooth(0.5, 0.7, noise((8, 2), 275, 5)) * 0.8 + 0.3 * (1 - face), pen)


def road():
    """Tar, patched by whoever felt like it."""
    pen = strokes(np.pi * 0.15, 54, 280)
    tone = 0.60 + 0.34 * (noise(7, 281, 6) - 0.5)
    grit = smooth(0.70, 0.74, noise(110, 282, 2))
    patch = noise(3, 283, 2)
    seam = 1 - smooth(0.0, 0.012, np.abs(patch - 0.56))
    tone = np.where(patch > 0.56, tone * 0.78, tone)
    tone = tone * (1 - 0.55 * grit) * (1 - 0.9 * cracks(284, 6, 0.010, 0.42)) * (1 - 0.8 * seam) * (1 - 0.8 * cracks(285, 12, 0.006, 0.5))
    return put(tone * inked(pen, 0.4 * smooth(0.55, 0.75, noise(4, 286, 4))), smooth(0.52, 0.64, noise(4, 287, 5)), pen)


def build(name):
    made = {"brick": base.brick, "plate": base.plate, "flesh": base.flesh}.get(name) or globals()[name]
    return made()


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    strip = np.concatenate([build(name) for name in TILES], 0)
    picture = Image.fromarray((np.clip(strip, 0, 1) * 255 + 0.5).astype("uint8"))
    picture.save(out / "streets-tiles.webp", quality=84, method=4)
    print("streets-tiles.webp", (out / "streets-tiles.webp").stat().st_size)
    if "--sheet" in sys.argv:
        sheet = Image.new("RGB", (4 * 420, 3 * 420))
        for i in range(12):
            red = Image.fromarray((np.clip(strip[i * N:(i + 1) * N][::-1], 0, 1) * 255).astype("uint8")).resize((410, 410), Image.LANCZOS)
            sheet.paste(red, (i % 4 * 420, i // 4 * 420))
        sheet.save(sys.argv[sys.argv.index("--sheet") + 1], quality=88)
