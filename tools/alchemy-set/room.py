"""The alchemist's laboratory, modelled and lit in Blender.

    python room.py FOLDER [--draft] [--look] [--only] [--raw]

Writes alchemy-room.glb and its pictures. --draft is a quick, grainy bake;
--look also renders views beside the files, and --only stops after them.
Sizes come from packages/alchemy-lab/plan.json, which the game reads too.

The room is a tower with twelve sides. One wedge of floor, roof and corner post
is drawn twelve times, one set of shelves ten times, and everything that is
there once is one more mesh. Each has its light baked in.
"""
import json
import math
import sys
import time
from pathlib import Path

import numpy as np

from shape import *  # noqa: F403  (Blender first: it brings bmesh and mathutils)
import bpy
import bmesh

OUT, DRAFT, LOOK = Path(sys.argv[1]), "--draft" in sys.argv, "--look" in sys.argv
OUT.mkdir(parents=True, exist_ok=True)
PLAN = json.loads((Path(__file__).resolve().parents[2] / "packages/alchemy-lab/plan.json").read_text())
SIDE, WALL, CROWN, STEP = PLAN["side"], PLAN["wall"], PLAN["crown"], 2 * math.pi / PLAN["sides"]
A = SIDE / 2 / math.tan(STEP / 2)
SHELF, POT = PLAN["shelf"], PLAN["cauldron"]
TOPS = [SHELF["first"] + (4 - row) * SHELF["pitch"] for row in range(5)]
WALNUT, DARK, BRASS, MOSS, CANDLE = "#6a4226", "#3f2617", "#c0923a", "#6d8a34", "#ffc46b"
SHELVES_AT, WEDGE_AT = 9, 3
rng = np.random.default_rng(300)

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 2
scene.cycles.sample_clamp_indirect = 3


def side_yaw(side):
    return side * STEP


def planks(x0, x1, y0, y1, z, wide=0.22, code=DARK, thick=0.03, seed=0):
    """Upright boards of uneven width, standing against a wall at `z` out from the middle."""
    r = np.random.default_rng(seed)
    n = max(1, round((x1 - x0) / wide))
    cuts = np.linspace(x0, x1, n + 1)
    cuts[1:-1] += r.uniform(-0.03, 0.03, n - 1)
    for i in range(n):
        box((cuts[i + 1] - cuts[i] - 0.004, y1 - y0, thick), ((cuts[i] + cuts[i + 1]) / 2, (y0 + y1) / 2, z + thick / 2 + r.uniform(0, 0.008)), timber(code, "y"), 0.005, 1, wobble=0.002, open_back=True)


# ----- One wedge of the tower -----
def dome(k):
    """Height and distance from the middle, from the top of the wall (0) to the crown (1)."""
    a = k * math.pi / 2 * 0.92
    last = math.cos(math.pi / 2 * 0.92) ** 0.82
    return 0.34 + (A - 0.34) * (math.cos(a) ** 0.82 - last) / (1 - last), WALL + (CROWN - WALL) * math.sin(a) / math.sin(math.pi / 2 * 0.92)


def wedge(side):
    into("wedge")
    turn(side_yaw(side))
    half = math.tan(STEP / 2)
    # Floor: boards laid across, round the cauldron like the rings of a tree.
    r, rows, z = np.random.default_rng(4), 15, 0.0
    edges = np.linspace(0.0, A + 0.02, rows + 1)
    for i in range(rows):
        z0, z1 = edges[i] + 0.002, edges[i + 1] - 0.002
        w0, w1 = z0 * half, z1 * half
        cuts = [-1.0] + ([] if i < 5 else [r.uniform(-0.35, 0.35)] if i < 11 else [r.uniform(-0.5, -0.2), r.uniform(0.2, 0.5)]) + [1.0]
        shade = ("#5b3820", "#6a4226", "#4c2e1b", "#734a2b")[int(r.integers(4))]
        for a, b in zip(cuts, cuts[1:]):
            g = 0.0025
            top = [(a * w0 + g, 0, z0), (b * w0 - g, 0, z0), (b * w1 - g, 0, z1), (a * w1 + g, 0, z1)]
            low = [(x + (-g if n in (0, 3) else g) * 0.9, -0.007, zz + (-0.002 if n < 2 else 0.002)) for n, (x, _, zz) in enumerate(top)]
            sheet(top + low, [[0, 1, 2, 3], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], timber(shade, "x", 0.42), False, (0, 1, 0.001))
    # Roof: a night sky somebody painted on boards.
    steps = 9
    for i in range(steps):
        (r0, y0), (r1, y1) = dome(i / steps), dome((i + 1) / steps)
        code = ("#2a2340", "#232447", "#1e2a52", "#262048")[i % 4]
        for a, b in ((-1, 0), (0, 1)) if i < 5 else ((-1, 1),):
            sheet([(a * r0 * half, y0, r0), (b * r0 * half, y0, r0), (b * r1 * half, y1, r1), (a * r1 * half, y1, r1)], [[0, 1, 2, 3]], clay(code, 0.8, 24, 1.25, 0.7), False, (0, -1, -0.6))
    stars = np.random.default_rng(12)
    for _ in range(16):
        k, across = stars.uniform(0.04, 0.9), stars.uniform(-0.78, 0.78)
        (r0, y0), (r1, y1) = dome(k), dome(k + 0.01)
        out, up = r1 - r0, y1 - y0
        long = math.hypot(out, up)
        ahead, size, points = (out / long, up / long), stars.uniform(0.012, 0.034), []
        for i in range(10):
            a, s = i / 10 * 2 * math.pi, size * (1 if i % 2 == 0 else 0.42)
            points.append((across * r0 * half + math.cos(a) * s, y0 + math.sin(a) * s * ahead[1] - 0.012, r0 + math.sin(a) * s * ahead[0] - 0.012))
        sheet([(across * r0 * half, y0 - 0.017, r0 - 0.017)] + points, [[0, i + 1, (i + 1) % 10 + 1] for i in range(10)], metal("#e0b54e", 0.3), False, (0, -1, -0.6))
    # The corner post on the right, and its rib up to the crown.
    turn(side_yaw(side) + STEP / 2)
    corner = 1 / math.cos(STEP / 2)
    post = A * corner - 0.035
    lathe([(0.1, 0), (0.1, 0.1), (0.075, 0.13), (0.062, 0.18), (0.058, 1.2), (0.06, 2.3), (0.078, 2.36), (0.07, 2.4), (0.1, 2.52), (0.105, 2.62), (0.08, 2.66)], (0, 0, post), timber(WALNUT, "y"), 9, 30, 0.006)
    for y in (0.72, 1.62):
        lathe([(0.064, -0.02), (0.075, -0.012), (0.075, 0.012), (0.064, 0.02)], (0, y, post), metal(BRASS), 9)
    points = []
    for i in range(11):
        out, y = dome(i / 10)
        points.append((0, y - 0.03, out * corner - 0.04))
    for i in range(10):
        (x0, y0, z0), (x1, y1, z1) = points[i], points[i + 1]
        w = 0.055
        d = math.hypot(y1 - y0, z1 - z0)
        ny, nz = -(z0 - z1) / d * 0.085, -(y1 - y0) / d * 0.085
        ring = [(-w, y0 + 0.03, z0 + 0.03), (-w * 0.7, y0 + ny, z0 + nz), (w * 0.7, y0 + ny, z0 + nz), (w, y0 + 0.03, z0 + 0.03)]
        ring += [(x, y + y1 - y0, z + z1 - z0) for x, y, z in ring]
        sheet(ring, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6]], timber(WALNUT, "y"), False, (0, -1, -0.5))


# ----- One collection's shelves -----
def shelves(side):
    into("shelves")
    turn(side_yaw(side))
    deep, thick = SHELF["depth"], SHELF["thick"]
    half, front = SIDE / 2 - 0.06, A - deep
    planks(-SIDE / 2, SIDE / 2, 0.0, WALL, A - 0.012, 0.25, DARK, 0.03, 8)
    for x in (-half + 0.02, half - 0.02):
        box((0.045, 1.99, deep - 0.02), (x, 0.995, A - deep / 2), timber(WALNUT, "y"), 0.008, 2, wobble=0.004, open_back=True)
    for row, y in enumerate(TOPS):
        box((2 * half, thick, deep), (0, y - thick / 2, A - deep / 2), timber("#7a4e2d", "x"), 0.009, 2, wobble=0.0055, open_back=True)
        # A strip of brass along the lip, pinned by hand.
        box((2 * half - 0.1, 0.012, 0.008), (0, y - thick / 2, front - 0.002), metal(BRASS), 0.003, 1, wobble=0.0015)
        for x in (-half + 0.09, 0, half - 0.09):
            ball((x, y - thick / 2, front - 0.006), 0.009, metal(BRASS), 7)
        for x in (-0.39, 0.39):
            points = [(x, y - thick, A - 0.03), (x, y - thick - 0.075, A - 0.035), (x, y - thick, A - 0.16)]
            sheet([(px + s * 0.012, py, pz) for s in (-1, 1) for px, py, pz in points], [[0, 1, 2], [3, 5, 4], [0, 2, 5, 3], [1, 4, 5, 2]], timber(WALNUT, "y"), False)
    # The sign, and a ledge over it for whatever has nowhere else to go.
    box((2 * half + 0.05, 0.045, deep + 0.05), (0, 2.005, A - deep / 2 - 0.02), timber("#7a4e2d", "x"), 0.012, 2, wobble=0.005, open_back=True)
    box((2 * half - 0.04, 0.12, 0.03), (0, 1.925, front + 0.012), timber(WALNUT, "x"), 0.008, 2, wobble=0.003)
    box((0.86, 0.085, 0.012), (0, 1.925, front - 0.008), metal(BRASS, 0.38, 46), 0.006, 2, wobble=0.002)
    for x in (-0.405, 0.405):
        for y in (1.898, 1.952):
            ball((x, y, front - 0.016), 0.006, metal("#e0b54e"), 7)
    # Cupboards underneath, with a diamond cut into every door.
    base = TOPS[4] - thick
    box((2 * half, 0.045, deep - 0.02), (0, 0.023, A - deep / 2 + 0.01), timber(DARK, "x"), 0.008, 1, open_back=True)
    for i in range(3):
        x, w = (i - 1) * 0.51, 0.485
        box((w, base - 0.06, 0.03), (x, 0.05 + (base - 0.06) / 2, front + 0.035), timber("#5f3a22", "y"), 0.008, 2, wobble=0.003)
        cy, cz = 0.05 + (base - 0.06) / 2, front + 0.018
        ring = [(x + dx * 0.17, cy + dy * 0.095, cz) for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1))]
        inner = [(x + dx * 0.135, cy + dy * 0.072, cz + 0.02) for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1))]
        top = [(px, py, cz - 0.007) for px, py, _ in ring]
        sheet(top + inner, [[k, (k + 1) % 4, (k + 1) % 4 + 4, k + 4] for k in range(4)] + [[4, 5, 6, 7]], timber("#7a4e2d", "y"), False, (0, 0, -1))
        ball((x, cy, front + 0.012), 0.016, metal(BRASS), 9)
    for x in (-0.255, 0.255):
        box((0.03, base - 0.04, 0.05), (x, 0.03 + (base - 0.04) / 2, front + 0.03), timber(WALNUT, "y"), 0.006, 1)
    # A pointed arch of thin wood over the ledge, against the wall.
    bow = []
    for i in range(13):
        t = i / 12 * 2 - 1
        bow.append((t * 0.72, 2.06 + 0.56 * (1 - abs(t) ** 1.7), A - 0.03))
    tube(bow, 0.02, timber(WALNUT, "y"), 5)


# ----- What there is once -----
def bottle(at, size, code, kind=0, seed=0):
    k = size
    profiles = [
        [(0, 0), (0.05, 0), (0.056, 0.02), (0.056, 0.09), (0.03, 0.12), (0.018, 0.135), (0.018, 0.175), (0.024, 0.18), (0.024, 0.19), (0, 0.19)],
        [(0, 0), (0.035, 0), (0.06, 0.03), (0.065, 0.06), (0.045, 0.1), (0.016, 0.125), (0.014, 0.19), (0.021, 0.2), (0, 0.2)],
        [(0, 0), (0.042, 0), (0.044, 0.13), (0.036, 0.15), (0.03, 0.155), (0.034, 0.17), (0, 0.17)],
        [(0, 0), (0.03, 0), (0.05, 0.07), (0.036, 0.15), (0.05, 0.2), (0.058, 0.21), (0, 0.205)],
    ]
    profile = [(r * k, y * k) for r, y in profiles[kind % 4]]
    lathe(profile, at, clay(code, 0.28, 26), 11, 40, 0.002)
    if kind % 4 < 3:
        top = profile[-1][1]
        lathe([(0, 0), (0.016 * k, 0), (0.019 * k, 0.025 * k), (0, 0.027 * k)], (at[0], at[1] + top - 0.004, at[2]), felt("#a5764a"), 8)


def books(at, count, seed, lying=False):
    r = np.random.default_rng(seed)
    x, y = at[0], at[1]
    for _ in range(count):
        code = ("#7c2f2a", "#2f5a4c", "#354a78", "#8a6a2c", "#5b3566", "#6d4a2c")[int(r.integers(6))]
        thick, high, deep = r.uniform(0.026, 0.05), r.uniform(0.17, 0.235), r.uniform(0.12, 0.15)
        if lying:
            yaw = r.uniform(-0.3, 0.3)
            box((high, thick, deep), (x, y + thick / 2, at[2]), clay(code, 0.6), 0.006, 1, yaw=yaw)
            box((high - 0.012, thick - 0.012, deep), (x + 0.002, y + thick / 2, at[2] - 0.006), clay("#d9c9a0", 0.8), 0.002, 1, yaw=yaw)
            y += thick
        else:
            lean = r.uniform(-0.05, 0.05)
            box((thick, high, deep), (x + thick / 2, y + high / 2, at[2]), clay(code, 0.6), 0.006, 1, roll=lean)
            for k in (0.2, 0.8):
                box((thick + 0.003, 0.008, 0.01), (x + thick / 2, y + high * k, at[2] - deep / 2 + 0.002), metal("#e0b54e"), 0.002, 1, roll=lean)
            x += thick + 0.003
    return x, y


def fern(at, size, count, seed, hang=0.5):
    r = np.random.default_rng(seed)
    for i in range(count):
        a, long = i * 2.4 + r.uniform(0, 0.5), size * r.uniform(0.7, 1.15)
        leaf(at, (math.cos(a), math.sin(a), 0.75), long, long * 0.26, felt(("#6d8a34", "#4f7a3a", "#86a043")[i % 3]), hang)


def vine(points, seed, leaves=1.0, size=0.07):
    """Ivy along a wire: a leaf every few centimetres, no two alike."""
    r = np.random.default_rng(seed)
    pts = [np.array(p, float) for p in points]
    tube([tuple(p) for p in pts], 0.006, felt("#4a5a28"), 4, thin=0.003)
    for a, b in zip(pts, pts[1:]):
        n = max(1, round(np.linalg.norm(b - a) / 0.042 * leaves))
        for i in range(n):
            p, t = a + (b - a) * (i + r.random()) / n, r.uniform(0, 2 * math.pi)
            leaf(tuple(p), (math.cos(t), -abs(math.sin(t)) * 0.9 - 0.2, r.uniform(-0.6, 0.3)), size * r.uniform(0.7, 1.3), size * r.uniform(0.7, 1.0), felt(("#5f8a3a", "#4a7034", "#7a9a3e")[int(r.integers(3))]), 0.5, 2)


def moss(at, size, seed):
    r = np.random.default_rng(seed)
    for _ in range(5):
        x, z, k = r.uniform(-1, 1) * size, r.uniform(-1, 1) * size * 0.6, r.uniform(0.3, 0.75) * size
        ball((at[0] + x, at[1] + k * 0.12, at[2] + z), k, felt(("#6d8a34", "#56762c", "#84993c")[int(r.integers(3))]), 8, (1, 0.55, 1), 0.006)


def candle(at, radius, saucer=True, tall=None):
    """Wax only. Its flame is the game's."""
    high = tall or radius * 2.6
    r = np.random.default_rng(int(abs(at[0] * 997 + at[2] * 313)) + 1)
    lathe([(0, 0), (radius * 0.98, 0), (radius, high * 0.5), (radius * 0.94, high * 0.97), (radius * 0.8, high), (radius * 0.55, high * 0.93), (0, high * 0.92)], (at[0], at[1] - high, at[2]), wax(), 11, 50, 0.002)
    for i in range(4):
        a, long = r.uniform(0, 6.28), r.uniform(0.3, 0.8) * high
        tube([(at[0] + math.cos(a) * radius * 0.97, at[1] - 0.004, at[2] + math.sin(a) * radius * 0.97), (at[0] + math.cos(a) * radius * 1.02, at[1] - long, at[2] + math.sin(a) * radius * 1.02)], radius * 0.13, wax(), 5, thin=radius * 0.2)
    tube([(at[0], at[1] - high * 0.08, at[2]), (at[0] + 0.001, at[1] + radius * 0.16, at[2])], 0.0025, clay("#1c1512"), 4)
    if saucer:
        lathe([(0, 0), (radius * 1.5, 0.004), (radius * 1.9, radius * 0.34), (radius * 1.8, radius * 0.36), (radius * 1.35, 0.012), (0, 0.01)], (at[0], at[1] - high - 0.008, at[2]), metal(BRASS), 16)


def wax():
    def build(nodes, links, skin):
        skin.inputs["Base Color"].default_value = tone("#f3e2b8")
        skin.inputs["Roughness"].default_value = 0.5
        skin.inputs["Emission Color"].default_value = tone("#ff9a3c")
        skin.inputs["Emission Strength"].default_value = 0.28
    return material("wax", build)


def gothic(half, sill, spring, rise, n=9):
    """The outline of a pointed window: up the left, over the point, down the right."""
    left = [(-half, sill), (-half, spring)]
    r = (half * half + rise * rise) / (2 * half)
    top = math.asin(min(1, rise / r))
    arc = [(-half + r - r * math.cos(top * i / n), spring + r * math.sin(top * i / n)) for i in range(1, n + 1)]
    return left + arc + [(-x, y) for x, y in reversed(arc[:-1])] + [(half, spring), (half, sill)]


WINDOW = dict(half=0.5, sill=1.12, spring=1.92, rise=0.66)


def opening(outline, side_half, top, z, mat_seed, y0=0.0):
    """A boarded wall with a hole in it."""
    xs = [-side_half, outline[0][0]]
    planks(xs[0], xs[1], y0, top, z, 0.2, DARK, 0.03, mat_seed)
    planks(-xs[1], side_half, y0, top, z, 0.2, DARK, 0.03, mat_seed + 1)
    if outline[0][1] > y0 + 0.01:
        planks(xs[1], -xs[1], y0, outline[0][1], z, 0.2, DARK, 0.03, mat_seed + 2)
    arch = outline[1:-1]
    for (xa, ya), (xb, yb) in zip(arch, arch[1:]):
        sheet([(xa, ya, z + 0.008), (xb, yb, z + 0.008), (xb, top, z + 0.008), (xa, top, z + 0.008)], [[0, 1, 2, 3]], timber(DARK, "y"), False, (0, 0, -1))


def window_wall():
    turn(side_yaw(PLAN["window"]))
    outline = gothic(**WINDOW)
    opening(outline, SIDE / 2, WALL, A - 0.012, 30)
    for grow, out, size in ((0.05, 0.0, 0.036), (0.0, 0.03, 0.022)):
        ring = [(x * (1 + grow / WINDOW["half"]), y + (grow if y > WINDOW["sill"] + 0.01 else -grow * 0.4), A - 0.03 + out) for x, y in outline]
        tube(ring + [ring[0]], size, timber(WALNUT if grow else "#7a4e2d", "y"), 7)
    # The lead: a mullion, two lancets and a rose, in bent wire.
    glass = A + 0.045
    tube([(0, WINDOW["sill"], glass - 0.01), (0, WINDOW["spring"] + 0.16, glass - 0.01)], 0.014, clay("#1c1816", 0.4), 6)
    for s in (-1, 1):
        small = gothic(0.235, WINDOW["sill"], WINDOW["spring"] - 0.1, 0.34, 6)
        tube([(x + s * 0.248, y, glass - 0.01) for x, y in small], 0.010, clay("#1c1816", 0.4), 5)
    tube([(math.cos(a) * 0.15, WINDOW["spring"] + 0.33 + math.sin(a) * 0.15, glass - 0.01) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], 0.011, clay("#1c1816", 0.4), 5, True)
    # A deep sill that is a workbench too, over cupboards.
    box((1.5, 0.05, 0.42), (0, 0.98, A - 0.2), timber("#7a4e2d", "x"), 0.014, 2, wobble=0.006)
    box((1.4, 0.93, 0.32), (0, 0.47, A - 0.17), timber("#5f3a22", "y"), 0.012, 2, wobble=0.004, open_back=True)
    for x in (-0.46, 0, 0.46):
        box((0.4, 0.74, 0.022), (x, 0.5, A - 0.342), timber("#6a4226", "y"), 0.01, 2, wobble=0.003)
        ring = [(x + math.cos(a) * 0.115, 0.56 + math.sin(a) * 0.115, A - 0.356) for a in np.linspace(0, 2 * math.pi, 13)[:-1]]
        tube(ring, 0.011, timber("#7a4e2d", "y"), 5, True)
        for a in range(4):
            c = a * math.pi / 2 + math.pi / 4
            tube([(x, 0.56, A - 0.356), (x + math.cos(c) * 0.11, 0.56 + math.sin(c) * 0.11, A - 0.356)], 0.008, timber("#7a4e2d", "y"), 4)
        ball((x + 0.15, 0.34, A - 0.362), 0.014, metal(BRASS), 8)
    top = 1.006
    for i, (x, z, size, code, kind) in enumerate([(-0.56, 0.2, 1.15, "#8a3a3a", 1), (-0.43, 0.13, 0.9, "#2f6a66", 0), (-0.33, 0.24, 0.8, "#c9b98a", 2), (0.38, 0.14, 1.0, "#4a3a78", 1), (0.5, 0.24, 1.2, "#a5672c", 0), (0.29, 0.26, 0.7, "#5f8a3a", 3)]):
        bottle((x, top, A - z), size, code, kind, i)
    # Scales, for weighing whatever cannot be weighed.
    lathe([(0, 0), (0.07, 0), (0.065, 0.018), (0.02, 0.03), (0.009, 0.05), (0.008, 0.24), (0.016, 0.25), (0, 0.27)], (-0.04, top, A - 0.17), metal(BRASS), 12)
    tube([(-0.2, top + 0.215, A - 0.17), (-0.04, top + 0.25, A - 0.17), (0.12, top + 0.235, A - 0.17)], 0.006, metal(BRASS), 5)
    for x, y in ((-0.2, 0.215), (0.12, 0.235)):
        for a in range(3):
            tube([(x, top + y, A - 0.17), (x + math.cos(a * 2.09) * 0.045, top + y - 0.14, A - 0.17 + math.sin(a * 2.09) * 0.045)], 0.0016, metal(BRASS), 3)
        lathe([(0, 0), (0.03, 0.002), (0.05, 0.016), (0.046, 0.017), (0, 0.006)], (x, top + y - 0.155, A - 0.17), metal(BRASS), 12)
    moss((0.66, top, A - 0.2), 0.05, 3)
    for s in (-1, 1):
        vine([(s * 0.82, 2.66, A - 0.1), (s * 0.74, 2.3, A - 0.08), (s * 0.78, 1.95, A - 0.09), (s * 0.69, 1.6, A - 0.08), (s * 0.73, 1.33, A - 0.07)], 40 + s, 1.3)
        vine([(s * 0.8, 2.64, A - 0.1), (s * 0.5, 2.67, A - 0.09), (s * 0.2, 2.68, A - 0.1)], 50 + s, 1.4)


def door_wall():
    turn(side_yaw(PLAN["door"]))
    shape = gothic(0.5, 0.0, 1.72, 0.5)
    opening(shape, SIDE / 2, WALL, A - 0.012, 60)
    ring = [(x * 1.09, y + (0.045 if y > 0.01 else 0), A - 0.035) for x, y in shape]
    tube(ring, 0.042, timber(WALNUT, "y"), 7)
    for i in range(5):
        x = -0.4 + i * 0.2
        high = max(y for y in np.interp([x - 0.09, x, x + 0.09], [p[0] for p in shape], [p[1] for p in shape]))
        box((0.192, high - 0.02, 0.04), (x, (high - 0.02) / 2 + 0.01, A + 0.02), timber("#6a4226", "y"), 0.008, 2, wobble=0.004, open_back=True)
    iron = metal("#4a4640", 0.5, 60)
    for y in (0.42, 1.46):
        box((0.78, 0.055, 0.012), (-0.08, y, A - 0.006), iron, 0.004, 1)
        for s in (-1, 1):
            tube([(0.3, y, A - 0.008), (0.37, y + s * 0.045, A - 0.008), (0.41, y + s * 0.025, A - 0.008)], 0.01, iron, 5, thin=0.004)
        for x in (-0.4, -0.2, 0, 0.2):
            ball((x, y, A - 0.014), 0.013, iron, 7)
    tube([(0.34 + math.cos(a) * 0.055, 0.98 + math.sin(a) * 0.055, A - 0.024) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 0.009, metal(BRASS), 6, True)
    ball((0.34, 1.045, A - 0.016), 0.022, metal(BRASS), 9)
    # A little round window with a star in it.
    tube([(math.cos(a) * 0.09, 1.76 + math.sin(a) * 0.09, A - 0.004) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], 0.013, metal(BRASS), 6, True)
    ball((0, 1.76, A + 0.004), 0.08, glow("#f3b95a", 1.4), 12, (1, 1, 0.12))
    vine([(-0.84, 2.66, A - 0.08), (-0.7, 2.44, A - 0.08), (-0.3, 2.42, A - 0.08), (0.1, 2.46, A - 0.08), (0.5, 2.4, A - 0.08), (0.72, 2.2, A - 0.08), (0.76, 1.95, A - 0.08)], 70, 1.2)


def sconces():
    for x, y, z, radius in PLAN["candles"]:
        turn()
        out = math.hypot(x, z)
        if out < 2.95 and y > 2:
            candle((x, y, z), radius)
        elif y > 1.2 and out > 3:
            candle((x, y, z), radius)
            yaw = (math.floor(math.atan2(x, z) / STEP) + 0.5) * STEP
            wall = (math.sin(yaw) * (A / math.cos(STEP / 2) - 0.08), math.cos(yaw) * (A / math.cos(STEP / 2) - 0.08))
            low = y - radius * 2.6
            tube([(wall[0], low - 0.16, wall[1]), ((wall[0] + x) / 2, low - 0.17, (wall[1] + z) / 2), (x, low - 0.1, z), (x, low - 0.01, z)], 0.011, metal("#4a4640", 0.5), 6)
        else:
            candle((x, y, z), radius, True)


def cauldron():
    turn()
    iron, rim, body = clay("#26262b", 0.42, 22, 1.5, 0.6), POT["rim"], POT["body"]
    y0, top, inner = POT["step"] + 0.1, POT["top"], POT["inner"]
    high = top - y0
    out = [(0, 0), (0.2, 0.012), (0.36, 0.09), (body * 0.96, 0.22), (body, 0.34), (body * 0.95, 0.46), (0.4, 0.57), (0.375, high - 0.07), (0.39, high - 0.05), (rim, high - 0.035), (rim + 0.008, high - 0.012), (rim - 0.012, high), (inner + 0.012, high - 0.004), (inner - 0.006, high - 0.05), (inner - 0.004, high - 0.24)]
    lathe(out, (0, y0, 0), iron, 36, 60, 0.005)
    lathe([(body * 0.985, 0.0), (body * 0.985 + 0.014, 0.006), (body * 0.985 + 0.014, 0.024), (body * 0.985, 0.03)], (0, y0 + 0.375, 0), iron, 36, 40, 0.003)
    for s in (-1, 1):
        x = s * (rim + 0.035)
        ball((s * (rim + 0.0), top - 0.075, 0), 0.036, iron, 9)
        tube([(x + s * 0.02 + math.sin(a) * 0.012 * s, top - 0.135 + math.cos(a) * 0.062, math.sin(a) * 0.062) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 0.013, iron, 6, True)
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.5
        tube([(math.sin(a) * 0.3, y0 + 0.08, math.cos(a) * 0.3), (math.sin(a) * 0.4, y0 - 0.02, math.cos(a) * 0.4), (math.sin(a) * 0.43, POT["step"] + 0.005, math.cos(a) * 0.43)], 0.05, iron, 7, thin=0.036)
    # The hearth: a ring of river stones round a bed of coals.
    stones = np.random.default_rng(21)
    lathe([(0, 0.004), (POT["hearth"] - 0.06, 0.004), (POT["hearth"] - 0.06, -0.01)], (0, POT["step"] - 0.045, 0), clay("#2a211c", 0.9, 40), 28)
    n = 21
    for i in range(n):
        a = i / n * 2 * math.pi
        w = stones.uniform(0.9, 1.15)
        ball((math.sin(a) * (POT["hearth"] - 0.04), 0.032, math.cos(a) * (POT["hearth"] - 0.04)), 0.108 * w, clay(("#6f6a63", "#7d7466", "#5d5a58", "#807a72")[i % 4], 0.85, 18), 9, (1, 0.62, 0.85), 0.012)
    for i in range(34):
        a, d = stones.uniform(0, 6.28), 0.08 + 0.42 * math.sqrt(stones.random())
        hot = d < 0.36
        ball((math.sin(a) * d, POT["step"] - 0.02, math.cos(a) * d), stones.uniform(0.03, 0.055), glow("#ff5a14", stones.uniform(1.0, 4.5)) if hot and i % 3 else clay("#241c19", 0.95), 6, (1, 0.7, 1), 0.008)
    for a in (0.4, 2.3, 4.6):
        tube([(math.sin(a) * 0.6, POT["step"] + 0.01, math.cos(a) * 0.6), (math.sin(a) * 0.18, POT["step"] + 0.045, math.cos(a) * 0.18)], 0.034, timber("#3a2416", "y"), 7, thin=0.028)


def workbench():
    turn()
    b, (sx, _, sz) = PLAN["bench"], PLAN["station"]
    arc = lambda a, r, y: (sx + math.sin(a) * r, y, sz + math.cos(a) * r)
    n = 14
    angles = np.linspace(b["from"], b["to"], n)

    def slab(near, far, y0, y1, a0, a1, mat, lip=0.0):
        span = np.linspace(a0, a1, n)
        pts = [q for a in span for q in (arc(a, near, y0), arc(a, near, y1), arc(a, far, y1), arc(a, far, y0))]
        faces = [[i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k] for i in range(n - 1) for k in range(4)] + [[0, 1, 2, 3], [n * 4 - 1, n * 4 - 2, n * 4 - 3, n * 4 - 4]]
        thing = sheet(pts, faces, mat, True, None, 30, 0.003)
        rounded = thing.modifiers.new("round", "BEVEL")
        rounded.width, rounded.segments, rounded.limit_method = 0.008, 2, "ANGLE"
    slab(b["near"] - 0.02, b["far"], b["top"] - 0.045, b["top"], b["from"], b["to"], timber("#7a4e2d", "z"))
    mid = (b["front"] + b["behind"]) / 2 - 0.005
    slab(mid + 0.005, b["far"] - 0.01, b["top"] - 0.002, b["top"] + b["riser"], b["from"] + 0.02, b["to"] - 0.02, timber("#6a4226", "z"))
    slab(b["near"] + 0.09, b["far"] - 0.04, 0.07, b["top"] - 0.04, b["from"] + 0.05, b["to"] - 0.05, timber("#5f3a22", "y"))
    slab(b["near"] + 0.07, b["far"] - 0.02, 0.0, 0.075, b["from"] + 0.03, b["to"] - 0.03, timber(DARK, "z"))
    # Drawers, each with a ring to pull.
    for i in range(4):
        a = b["from"] + 0.05 + (b["to"] - b["from"] - 0.1) * (i + 0.5) / 4
        x, _, z = arc(a, b["near"] + 0.083, 0)
        for y, h in ((0.61, 0.2), (0.36, 0.24)):
            box((0.17, h, 0.016), (x, y, z), timber("#7a4e2d", "y"), 0.006, 2, yaw=a, wobble=0.002)
            px, _, pz = arc(a, b["near"] + 0.066, 0)
            tube([(px + math.cos(t) * 0.022 * math.cos(a), y + math.sin(t) * 0.022, pz - math.cos(t) * 0.022 * math.sin(a)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]], 0.004, metal(BRASS), 5, True)
    edge = [arc(a, b["near"] - 0.024, b["top"] - 0.022) for a in angles]
    tube(edge, 0.006, metal(BRASS), 5)
    x, _, z = arc(b["to"] - 0.06, 0.62, 0)
    moss(arc(b["to"] - 0.05, 0.9, b["top"] + b["riser"]), 0.035, 9)


def lectern():
    book = PLAN["book"]
    x, y, z = book["at"]
    turn(book["yaw"], (x, 0, z))
    lathe([(0, 0), (book["foot"], 0), (book["foot"] - 0.02, 0.035), (0.12, 0.06), (0.075, 0.1), (0.05, 0.2), (0.075, 0.27), (0.048, 0.34), (0.045, 0.72), (0.08, 0.79), (0.06, 0.83), (0.09, 0.9), (0, 0.9)], (0, 0, 0), timber(WALNUT, "y"), 10, 30, 0.005)
    lean = book["lean"]
    c, s = math.cos(lean), math.sin(lean)
    w, h = book["width"], book["height"]
    # The desk leans toward whoever reads: `up` is along the page, `off` is out of it.
    lie = lambda px, up, off: (px, y + up * s + off * c, up * c - off * s)
    slab = [lie(px, up, off) for off in (-0.075, -0.04) for px, up in ((-w / 2 - 0.05, -h / 2 - 0.05), (w / 2 + 0.05, -h / 2 - 0.05), (w / 2 + 0.05, h / 2 + 0.04), (-w / 2 - 0.05, h / 2 + 0.04))]
    sheet(slab, [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], timber("#7a4e2d", "y"), False, None, 40, 0.003)
    tube([lie(-w / 2 - 0.03, -h / 2 - 0.045, -0.02), lie(w / 2 + 0.03, -h / 2 - 0.045, -0.02)], 0.014, metal(BRASS), 6)
    cover = [lie(px, up, off) for off in (-0.04, -0.026) for px, up in ((-w / 2 - 0.018, -h / 2 - 0.02), (w / 2 + 0.018, -h / 2 - 0.02), (w / 2 + 0.018, h / 2 + 0.02), (-w / 2 - 0.018, h / 2 + 0.02))]
    sheet(cover, [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], clay("#5b2a5e", 0.6), False)
    # The block of leaves. The page on top of it is the game's.
    leaves = [lie(px, up, off) for off in (-0.027, -0.002) for px, up in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    sheet(leaves, [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], clay("#d9c79a", 0.85, 90), False)
    tube([lie(0.02, h / 2, 0.0), lie(0.03, h / 2 + 0.05, -0.02), lie(0.05, h / 2 + 0.07, -0.12)], 0.006, felt("#a02c3a"), 4)


def overhead():
    turn()
    # The crown where the ribs meet, and an orrery hanging from it.
    lathe([(0.0, 0.05), (0.34, 0.05), (0.42, 0.0), (0.38, -0.07), (0.2, -0.1), (0.07, -0.16), (0, -0.17)], (0, CROWN - 0.02, 0), timber(WALNUT, "y"), 24, 40, 0.004)
    tube([(0, CROWN - 0.17, 0), (0, 3.42, 0)], 0.009, metal(BRASS), 6)
    ball((0, 3.36, 0), 0.085, metal("#e8b84a", 0.25, 40), 18)
    for i, (r, size, code, tilt) in enumerate([(0.2, 0.022, "#a5764a", 0.10), (0.34, 0.034, "#4a8ab0", -0.07), (0.5, 0.028, "#b0532f", 0.05), (0.72, 0.062, "#c9a060", -0.05), (0.98, 0.05, "#7a92b0", 0.04)]):
        ring = [(math.cos(a) * r, 3.36 + math.cos(a) * r * tilt, math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 41)[:-1]]
        tube(ring, 0.0045, metal(BRASS), 4, True)
        a = i * 2.2 + 0.7
        spot = (math.cos(a) * r, 3.36 + math.cos(a) * r * tilt, math.sin(a) * r)
        ball(spot, size, clay(code, 0.4), 14, wobble=0.001)
        if i == 3:
            tube([(spot[0] + math.cos(t) * 0.105, spot[1] + math.sin(t) * 0.03, spot[2] + math.sin(t) * 0.1) for t in np.linspace(0, 2 * math.pi, 23)[:-1]], 0.006, metal("#e0b54e"), 4, True)
    # Something small that was never identified, on two wires.
    bone, m = clay("#e2d3ac", 0.6, 40), (-1.25, 2.98, 1.35)
    spine = [(m[0] + 0.55 * (t - 0.4), m[1] + 0.05 * math.sin(t * 5.2), m[2] + 0.42 * (t - 0.4) + 0.05 * math.sin(t * 6)) for t in np.linspace(0, 1.75, 21)]
    tube(spine, 0.017, bone, 6, thin=0.004)
    for i in range(3, 10):
        p, k = spine[i], 0.075 * math.sin((i - 2) / 8 * math.pi) + 0.03
        for s in (-1, 1):
            tube([p, (p[0] - s * 0.6 * k, p[1] - 0.35 * k, p[2] + s * 0.78 * k), (p[0] - s * 0.35 * k, p[1] - 1.45 * k, p[2] + s * 0.45 * k)], 0.0055, bone, 4, thin=0.003)
    head = spine[0]
    ball((head[0] - 0.045, head[1] + 0.012, head[2] - 0.034), 0.05, bone, 11, (1.25, 0.82, 0.9), 0.004)
    tube([(head[0] - 0.08, head[1] + 0.005, head[2] - 0.06), (head[0] - 0.175, head[1] - 0.022, head[2] - 0.13)], 0.032, bone, 7, thin=0.013)
    tube([(head[0] - 0.05, head[1] - 0.03, head[2] - 0.04), (head[0] - 0.15, head[1] - 0.066, head[2] - 0.115)], 0.013, bone, 5, thin=0.006)
    for s in (-1, 1):
        tube([(head[0] - 0.02, head[1] + 0.045, head[2] - 0.015), (head[0] + 0.03 - s * 0.02, head[1] + 0.105, head[2] + 0.02 + s * 0.03), (head[0] + 0.075 - s * 0.03, head[1] + 0.13, head[2] + 0.05 + s * 0.045)], 0.011, bone, 5, thin=0.003)
        ball((head[0] - 0.072 - s * 0.026, head[1] + 0.022, head[2] - 0.05 + s * 0.034), 0.0135, clay("#1c1512"), 7)
        for i in (5, 10):
            p = spine[i]
            tube([p, (p[0] - s * 0.055, p[1] - 0.10, p[2] + s * 0.07), (p[0] - s * 0.075 - 0.02, p[1] - 0.19, p[2] + s * 0.09)], 0.009, bone, 5, thin=0.005)
    for i in (3, 12):
        tube([spine[i], (spine[i][0], WALL + 0.95, spine[i][2])], 0.0022, metal("#4a4640"), 3)


def clutter():
    """The ledge over each collection says what is on its shelves."""
    y, z = 2.03, A - 0.14
    for alcove in range(10):
        side = alcove + (1 if alcove < PLAN["door"] - 1 else 2)
        turn(side_yaw(side))
        r = np.random.default_rng(500 + alcove)
        if alcove == 0:
            for i, (x, code) in enumerate([(-0.5, "#b0532f"), (-0.32, "#4a8ab0"), (-0.14, "#c9d6d0"), (0.04, "#6d8a34")]):
                bottle((x, y, z), 1.25 - 0.08 * i, code, i, i)
            fern((0.5, y, z), 0.24, 11, 1)
        elif alcove == 1:
            for x, h, w in ((-0.5, 0.3, 0.09), (-0.4, 0.2, 0.07), (-0.58, 0.17, 0.06), (0.42, 0.24, 0.075), (0.52, 0.34, 0.08)):
                lathe([(w * 0.7, 0), (w, h * 0.3), (w * 0.8, h * 0.72), (0, h)], (x, y, z), clay(("#8a7ab0", "#6f9ab0")[x > 0], 0.25, 12), 6, 10, 0.006, (r.uniform(-0.16, 0.16), 0))
            lathe([(0, 0), (0.09, 0), (0.08, 0.02), (0.012, 0.04), (0.01, 0.1), (0, 0.1)], (0, y, z), metal(BRASS), 12)
            ball((0, y + 0.2, z), 0.1, clay("#3f7a8a", 0.4, 12), 16, wobble=0.004)
            tube([(math.sin(a) * 0.118, y + 0.2 + math.cos(a) * 0.118, z) for a in np.linspace(-0.2, 3.3, 14)], 0.005, metal(BRASS), 4)
        elif alcove == 2:
            for x, s in ((-0.52, 0.28), (0.02, 0.34), (0.54, 0.26)):
                lathe([(0, 0), (0.05, 0), (0.075, 0.1), (0.07, 0.105), (0, 0.095)], (x, y, z), clay("#b0683f", 0.8), 10, wobble=0.003)
                fern((x, y + 0.09, z), s, 13, int(x * 100) + 90, 0.75)
            for x, h in ((-0.26, 0.17), (-0.2, 0.1), (0.28, 0.14)):
                lathe([(0.015, 0), (0.012, h * 0.8), (0, h * 0.85)], (x, y, z - 0.02), clay("#e2d3ac"), 7)
                lathe([(0.02, h * 0.74), (0.06, h * 0.72), (0.05, h * 0.92), (0.02, h * 1.05), (0, h * 1.07)], (x, y, z - 0.02), clay("#b03a30", 0.4), 11)
        elif alcove == 3:
            lathe([(0, 0), (0.1, 0), (0.13, 0.03), (0.15, 0.09), (0.135, 0.095), (0.1, 0.05), (0, 0.04)], (-0.42, y, z), felt("#8a6a3c", 0.4), 12, 60, 0.012)
            for a in range(3):
                ball((-0.42 + math.cos(a * 2.1) * 0.045, y + 0.095, z + math.sin(a * 2.1) * 0.045), 0.036, clay(("#9ac0c0", "#d9cfa8", "#a5b88a")[a], 0.4), 9, (0.85, 1.15, 0.85))
            # An owl that has seen worse.
            ball((0.34, y + 0.115, z), 0.09, felt("#8a5f3a"), 12, (1, 1.25, 0.85), 0.004)
            ball((0.34, y + 0.245, z), 0.072, felt("#9a6f45"), 12, (1.08, 0.88, 0.9), 0.003)
            for s in (-1, 1):
                ball((0.34 + s * 0.031, y + 0.255, z - 0.052), 0.026, clay("#f0dca0", 0.4), 10, (1, 1, 0.5))
                ball((0.34 + s * 0.031, y + 0.255, z - 0.064), 0.013, clay("#17110f", 0.2), 8)
                tube([(0.34 + s * 0.04, y + 0.29, z), (0.34 + s * 0.062, y + 0.335, z - 0.005)], 0.017, felt("#8a5f3a"), 5, thin=0.003)
                ball((0.34 + s * 0.086, y + 0.12, z + 0.005), 0.05, felt("#6f4a2c"), 9, (0.45, 1.5, 0.95))
            lathe([(0.012, 0), (0, 0.028)], (0.34, y + 0.225, z - 0.07), clay("#d08a2c", 0.4), 5)
            moss((0.02, y, z), 0.06, 14)
        elif alcove == 4:
            for x, w, h in ((-0.52, 0.12, 0.13), (-0.37, 0.1, 0.19), (-0.24, 0.11, 0.11), (0.3, 0.13, 0.15), (0.45, 0.1, 0.22), (0.58, 0.1, 0.12)):
                box((w, h, 0.11), (x, y + h / 2, z), clay(("#b98a5a", "#a5764a", "#c9b08a")[int(r.integers(3))], 0.8), 0.006, 1)
                sheet([(x - w * 0.62, y + h, z - 0.075), (x + w * 0.62, y + h, z - 0.075), (x + w * 0.62, y + h, z + 0.06), (x - w * 0.62, y + h, z + 0.06), (x, y + h + w * 0.75, z - 0.075), (x, y + h + w * 0.75, z + 0.06)], [[0, 1, 4], [1, 2, 5, 4], [2, 3, 5], [3, 0, 4, 5], [0, 3, 2, 1]], clay(("#7c3a2a", "#3a5a6a", "#5b3566")[int(r.integers(3))], 0.7), False)
                box((0.028, 0.036, 0.006), (x, y + h * 0.55, z - 0.056), glow("#ffb84a", 2.2), 0, wobble=0)
            books((-0.06, y, z), 3, 77, True)
        elif alcove == 5:
            for x, size, teeth in ((-0.42, 0.13, 12), (-0.24, 0.08, 9), (0.5, 0.11, 11)):
                ring = []
                for i in range(teeth * 4):
                    a, k = i / teeth / 4 * 2 * math.pi, 1.0 if i % 4 in (0, 1) else 0.83
                    ring.append((x + math.cos(a) * size * k, y + size + math.sin(a) * size * k))
                m = len(ring)
                sheet([(px, py, z + dz) for dz in (-0.014, 0.014) for px, py in ring] + [(x, y + size, z - 0.014), (x, y + size, z + 0.014)], [[i, (i + 1) % m, (i + 1) % m + m, i + m] for i in range(m)] + [[2 * m, (i + 1) % m, i] for i in range(m)] + [[2 * m + 1, i + m, (i + 1) % m + m] for i in range(m)], metal(("#c0923a", "#a5673a", "#8f8a80")[int(r.integers(3))]), False, None, 20)
                ball((x, y + size, z - 0.016), size * 0.22, metal(BRASS), 9)
            box((0.2, 0.17, 0.12), (0.12, y + 0.085, z), timber("#6a4226", "y"), 0.012, 2)
            lathe([(0.075, 0), (0.08, 0.006), (0.068, 0.014), (0, 0.012)], (0.12, y + 0.09, z - 0.062), metal("#e0b54e"), 16, tilt=(0, 0))
            tube([(0.12 + math.cos(a) * 0.066, y + 0.09 + math.sin(a) * 0.066, z - 0.066) for a in np.linspace(0, 2 * math.pi, 19)[:-1]], 0.009, metal(BRASS), 5, True)
            ball((0.12, y + 0.09, z - 0.064), 0.06, clay("#f0e4c4", 0.6), 14, (1, 1, 0.1))
        elif alcove == 6:
            x, _ = books((-0.62, y, z), 9, 61)
            books((0.42, y, z), 3, 62, True)
            for s, code in ((-1, "#e8dcc0"), (1, "#e8dcc0")):
                cx = 0.06 + s * 0.085
                ball((cx, y + 0.13 + s * 0.014, z - 0.03), 0.075, clay(code, 0.5), 14, (0.85, 1.12, 0.35), 0.002)
                for e in (-1, 1):
                    ball((cx + e * 0.027, y + 0.155 + s * 0.014, z - 0.056), 0.013, clay("#17110f"), 7, (1, 0.7, 0.6))
                tube([(cx + t * 0.036, y + 0.092 + s * 0.014 - s * 0.018 * (1 - t * t) , z - 0.057) for t in np.linspace(-1, 1, 7)], 0.006, clay("#17110f"), 5)
        elif alcove == 7:
            lathe([(0.17, 0), (0.175, 0.006), (0.075, 0.016), (0.062, 0.05), (0.04, 0.17), (0.02, 0.25), (0, 0.3)], (-0.44, y, z), felt("#3a2a5e"), 16, 60, 0.008, (0.2, 0.0))
            lathe([(0.078, 0.016), (0.08, 0.03), (0.066, 0.045)], (-0.44, y, z), felt("#a5672c"), 16)
            tube([(-0.12, y + 0.01, z - 0.05), (0.3, y + 0.04, z + 0.02)], 0.009, timber("#5a3a22", "y"), 6, thin=0.005)
            ball((0.5, y + 0.11, z), 0.085, clay("#e6dcc0", 0.6, 24), 13, (0.92, 0.95, 1.05), 0.004)
            box((0.085, 0.05, 0.09), (0.5, y + 0.035, z - 0.02), clay("#e6dcc0", 0.6), 0.016, 2)
            for s in (-1, 1):
                ball((0.5 + s * 0.031, y + 0.105, z - 0.074), 0.021, clay("#120d0b"), 8, (1, 1.1, 0.5))
            candle((0.5, y + 0.235, z), 0.02, False, 0.05)
        elif alcove == 8:
            ball((-0.46, y + 0.1, z), 0.1, metal("#c9ccd0", 0.15, 90), 16)
            ball((0.02, y + 0.062, z), 0.07, clay("#f2c02c", 0.35), 13, (1.15, 0.86, 1.0))
            ball((-0.035, y + 0.137, z - 0.01), 0.045, clay("#f2c02c", 0.35), 12)
            ball((-0.083, y + 0.13, z - 0.012), 0.02, clay("#e0702c", 0.35), 8, (1.3, 0.5, 1))
            for s in (-1, 1):
                ball((-0.06, y + 0.15, z - 0.012 + s * 0.03), 0.0075, clay("#17110f", 0.2), 6)
            box((0.24, 0.19, 0.12), (0.45, y + 0.095, z), clay("#b0532f", 0.5), 0.02, 2)
            box((0.15, 0.12, 0.012), (0.425, y + 0.1, z - 0.06), glow("#6ab8c0", 0.9), 0.012, 2)
            for k in (0.07, 0.12):
                ball((0.54, y + k, z - 0.062), 0.012, metal(BRASS), 7)
            for s in (-1, 1):
                tube([(0.45, y + 0.19, z), (0.45 + s * 0.07, y + 0.31, z)], 0.004, metal("#8f8a80"), 4)
        else:
            for s in (0, 1):
                lathe([(0, 0), (0.07, 0), (0.075, 0.014), (0.06, 0.02)] + [(0.05 * abs(math.cos(t)) + 0.008, 0.02 + 0.21 * (t / math.pi)) for t in np.linspace(0.1, math.pi - 0.1, 9)] + [(0.06, 0.23), (0.075, 0.236), (0.07, 0.25), (0, 0.25)], (-0.42 + s * 0.95, y, z), clay("#c9dce0", 0.15) if s else clay("#e0cfa0", 0.2), 14)
                for a in range(3):
                    tube([(-0.42 + s * 0.95 + math.cos(a * 2.1) * 0.064, y + 0.01, z + math.sin(a * 2.1) * 0.064), (-0.42 + s * 0.95 + math.cos(a * 2.1) * 0.064, y + 0.24, z + math.sin(a * 2.1) * 0.064)], 0.006, metal(BRASS), 5)
            loop = [(0.03 + 0.17 * math.cos(t) / (1 + math.sin(t) ** 2), y + 0.13 + 0.22 * math.sin(t) * math.cos(t) / (1 + math.sin(t) ** 2), z + 0.03 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 41)[:-1]]
            tube(loop, 0.016, metal("#8a7ab0", 0.25), 7, True)
        if alcove % 3 == 1:
            vine([(-0.84, 2.62, A - 0.1), (-0.8, 2.35, A - 0.16), (-0.82, 2.1, A - 0.3), (-0.8, 1.85, A - 0.33), (-0.82, 1.62, A - 0.33)], 200 + alcove, 1.0, 0.065)
    # Whatever fell, and was going to be picked up.
    turn()
    for i, (x, z, yaw) in enumerate([(1.55, 1.2, 0.4), (-1.9, 0.6, 1.3), (-1.35, -1.75, 2.2), (0.95, 1.75, 0.9)]):
        c, s = math.cos(yaw), math.sin(yaw)
        n, pts = 4, []
        for a in range(n + 1):
            for b in range(n + 1):
                u, v = (a / n - 0.5) * 0.24, (b / n - 0.5) * 0.17
                pts.append((x + c * u + s * v, 0.006 + 0.05 * abs(u * 4) ** 3 + 0.012 * math.sin(b * 1.7 + i), z + c * v - s * u))
        sheet(pts, [[a * (n + 1) + b, a * (n + 1) + b + 1, (a + 1) * (n + 1) + b + 1, (a + 1) * (n + 1) + b] for a in range(n) for b in range(n)], clay("#d9c79a", 0.9), True, (0, 1, 0), 80).modifiers.new("thick", "SOLIDIFY").thickness = 0.002
    for side in (0.5, 1.5, 3.5, 5.5, 6.5, 8.5, 10.5, 11.5):
        turn(side * STEP)
        moss((0.02, 0, A - 0.12), 0.055, int(side * 10))


# ----- Light -----
def lamp(kind, at, power, tint, size=0.1, toward=None):
    data = bpy.data.lights.new("lamp", kind)
    data.energy, data.color = power, tint
    if kind == "AREA":
        data.shape, data.size, data.size_y = "RECTANGLE", *size
    else:
        data.shadow_soft_size = size
    thing = bpy.data.objects.new("lamp", data)
    thing.location = place(at)
    if toward is not None:
        thing.rotation_euler = (place(toward) - place(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(thing)
    return thing


def light():
    scene.world = bpy.data.worlds.new("night")
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes["Background"]
    sky.inputs[0].default_value, sky.inputs[1].default_value = (0.3, 0.36, 0.7, 1), 0.05
    warm, lamps = (1, 0.60, 0.27), []
    for x, y, z, radius in PLAN["candles"]:
        lamps.append(lamp("POINT", (x, y + 0.05, z), (14.0 if y > 2 else 7.0) * (radius / 0.05), warm, 0.03))
    lamps.append(lamp("AREA", (0, 1.95, A + 0.25), 34, (0.45, 0.58, 1), (0.95, 1.5), (0, 0.4, -0.8)))
    lamps.append(lamp("POINT", (0, 0.12, 0), 2.2, (1, 0.32, 0.08), 0.2))
    # Enough from everywhere to read by: this is a room somebody works in.
    lamps.append(lamp("AREA", (0, 3.1, 0), 52, (1, 0.74, 0.48), (3.4, 3.4), (0, 0, 0)))
    lamps.append(lamp("POINT", (0, 1.7, 0), 34, (1, 0.72, 0.46), 0.9))
    return lamps


def bake(name, thing, size, samples, plain=False):
    start = time.time()
    size, samples = (size // 4, 12) if DRAFT else (size, samples)
    image = bpy.data.images.new("bake " + name, size, size, float_buffer=True, alpha=True)
    for mat in thing.data.materials:
        node = mat.node_tree.nodes.get("bake") or mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.name, node.image = "bake", image
        mat.node_tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    scene.cycles.samples = samples
    settings = scene.render.bake
    settings.margin, settings.margin_type = max(3, size // 170), "EXTEND"
    settings.use_pass_direct = settings.use_pass_indirect = True
    if plain:
        settings.use_pass_color = False
        bpy.ops.object.bake(type="DIFFUSE", use_clear=True)
    else:
        settings.use_pass_color = settings.use_pass_diffuse = settings.use_pass_glossy = settings.use_pass_emit = settings.use_pass_transmission = True
        bpy.ops.object.bake(type="COMBINED", use_clear=True)
    pixels = np.empty(size * size * 4, "f4")
    image.pixels.foreach_get(pixels)
    print("baked", name, size, samples, round(time.time() - start), "s", flush=True)
    pixels = pixels.reshape(size, size, 4)[::-1, :, :3]
    if "--raw" in sys.argv:
        np.save(OUT / f"{name.replace(' ', '-')}.npy", pixels.astype("f2"))
    return pixels


def shoulder(x):
    x = np.maximum(0, x)
    return np.where(x < 0.6, x, 0.6 + 0.4 * (1 - np.exp(-(x - 0.6) / 0.4)))


def save(name, pixels, quality=86):
    from PIL import Image
    picture = Image.fromarray((np.clip(pixels, 0, 1) * 255 + 0.5).astype("u1"))
    picture.save(OUT / f"{name}.webp", quality=quality, method=6)
    print(name, picture.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB", flush=True)


def look(name, eye, to, wide=80, size=(900, 580)):
    data = bpy.data.cameras.new(name)
    data.angle, data.clip_start = math.radians(wide), 0.02
    thing = bpy.data.objects.new(name, data)
    thing.location = place(eye)
    thing.rotation_euler = (place(to) - place(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(thing)
    scene.camera = thing
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.cycles.samples, scene.cycles.use_denoising = 14, True
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.3
    scene.render.filepath = str(OUT / f"look-{name}.png")
    bpy.ops.render.render(write_still=True)


def copies(thing, sides, yaw0):
    """The other sides of the tower, so that the light has something to bounce off."""
    made = []
    for side in sides:
        other = bpy.data.objects.new("copy", thing.data)
        other.matrix_world = Matrix.Rotation(0, 4, "Z") @ turned_z(side_yaw(side) - yaw0)
        scene.collection.objects.link(other)
        made.append(other)
    return made


def turned_z(yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    ry = Matrix(((c, 0, s), (0, 1, 0), (-s, 0, c)))
    return (FLIP @ ry @ FLIP.inverted()).to_4x4()


def main():
    wedge(WEDGE_AT)
    shelves(SHELVES_AT)
    into("things")
    window_wall()
    door_wall()
    cauldron()
    workbench()
    lectern()
    overhead()
    sconces()
    clutter()
    for things in GROUPS.values():
        for thing in things:
            if thing.modifiers:
                data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
                thing.modifiers.clear()
                thing.data = data
    whole = {name: joined(name) for name in ("wedge", "shelves", "things")}
    for thing in whole.values():
        print(thing.name, sum(len(p.vertices) - 2 for p in thing.data.polygons), "triangles", flush=True)
    other = copies(whole["wedge"], [s for s in range(12) if s != WEDGE_AT], side_yaw(WEDGE_AT))
    other += copies(whole["shelves"], [s for s in range(12) if s not in (PLAN["window"], PLAN["door"], SHELVES_AT)], side_yaw(SHELVES_AT))
    lamps = light()
    if LOOK:
        eye = PLAN["station"]
        look("station", (0, 1.62, eye[2] - 0.5), (0, 1.15, 2))
        look("right", (0, 1.62, eye[2]), (3, 1.0, -0.6))
        look("left", (0.2, 1.62, eye[2]), (-3, 1.0, -0.2))
        look("up", (0, 1.3, -1.6), (-0.3, 3.6, 1.0), 90)
        look("door", (0, 1.62, 1.4), (0, 1.3, -3))
        if "--only" in sys.argv:
            return
    faint = lambda name, face: 0.45 if face.calc_center_median().z > 2.9 else 1.0
    unwrap(whole["wedge"], 0.0015, faint, DRAFT)
    unwrap(whole["shelves"], 0.0012, None, DRAFT)
    unwrap(whole["things"], 0.0008, lambda name, face: 0.6 if face.calc_center_median().z > 2.05 or name.startswith("felt") else 1.0, DRAFT)
    for name, samples in (("wedge", 90), ("shelves", 90), ("things", 90)):
        save("alchemy-" + name, display(shoulder(bake(name, whole[name], 2048, samples) * 1.5)))
    # What the brew itself lights up, by itself, so that the game can color it.
    for thing in lamps:
        thing.hide_render = True
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
    for mat in bpy.data.materials:
        for node in mat.node_tree.nodes if mat.node_tree else ():
            if node.type == "BSDF_PRINCIPLED":
                node.inputs["Emission Strength"].default_value = 0
    lamp("AREA", (0, POT["top"] + 0.02, 0), 14, (1, 1, 1), (0.62, 0.62), (0, 3, 0))
    lamp("POINT", (0, POT["top"] + 0.42, 0), 6, (1, 1, 1), 0.25)
    channels = [bake("glow " + name, whole[name], 1024, 48, True).mean(-1) for name in ("wedge", "shelves", "things")]
    save("alchemy-glow", display(np.clip(np.stack(channels, -1) * 0.5, 0, 1)), 84)
    # The one wedge and the one set of shelves go to the middle side; the game turns them round.
    whole["wedge"].data.transform(turned_z(-side_yaw(WEDGE_AT)))
    whole["shelves"].data.transform(turned_z(-side_yaw(SHELVES_AT)))
    bpy.ops.object.select_all(action="DESELECT")
    for thing in whole.values():
        thing.select_set(True)
        thing.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=str(OUT / "alchemy-room.glb"), export_format="GLB", use_selection=True, export_materials="NONE", export_yup=True, export_apply=True, export_texcoords=True, export_normals=True)
    print("alchemy-room.glb", (OUT / "alchemy-room.glb").stat().st_size // 1024, "KB")


main()
