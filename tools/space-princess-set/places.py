"""Pinkwake Estuary: coral roads that stand like roots in a dark sea, a beacon, the reef at its edges, and the moon."""
import numpy as np

from clay import At, Clay, F, Tube, ball, box, clamp, cone, curve, egg, fbm, frame, mix, noise, rgb, ring, rod, step, turn, unit
from piece import Piece
from stuff import AMBER, CORAL, CORAL_DEEP, CORAL_LIGHT, CREAM, DARK, GREY, RED, RED_DEEP, RED_LIGHT, dice, enamel, line


def road(points, n=90, along=13, round_=3, wide=1.25, tall=0.85):
    """A limb of coral road: enamel over something grown."""
    tube = Tube(points, n, wide=wide, tall=tall)
    def uv(info): return info[0] * along, np.arctan2(info[1], info[2]) / (2 * np.pi) * round_ * 2 + 0.5
    def paint(p, info):
        u, v = uv(info); c, _ = enamel(u, v, 0.04); c = mix(c, mix(CORAL_LIGHT, CREAM, 0.3), (step(0.55, 0.95, info[2]) * 0.45)[..., None]); return mix(c, CORAL_DEEP * 0.75, (step(-0.35, -0.95, info[2]) * 0.6)[..., None])
    def seams(p, info):
        u, v = uv(info); return enamel(u, v, 0.05)[1] * 0.05 + 0.06 * np.cos(info[2] * 5)
    return tube, paint, seams


def deck(piece, tube, t0, t1, wide, n=40):
    """What runs along the crown: a dark road, two pale kerbs, and lamps down the middle."""
    rows, rails = [], ([], [])
    for t in np.linspace(t0, t1, n):
        at, r, ahead, up, side = tube.at(t); top = at + up * r * tube.tall * 1.04; rows.append([top + side * wide * k for k in (-1, -0.5, 0, 0.5, 1)]); [rails[i].append(top + side * wide * k + up * 0.12) for i, k in enumerate((-1.06, 1.06))]
    def paint(u, v, p):
        mid = line(v * 2 - 0.0, 0.03) * 0; dash = (np.abs(v - 0.5) < 0.05) & (np.floor(u * n * 1.5) % 2 == 0); c = np.broadcast_to(rgb("#3b3148"), p.shape) * (0.9 + 0.2 * noise(p, 2)[:, None]); return np.where(dash[:, None], CREAM, c) + mid[:, None]
    piece.sheet(rows, paint)
    for rail in rails:
        piece.pipe(rail, 0.16, CORAL_LIGHT, around=4, steps=n)


def arch():
    """The great one: a foot like a root on either hand, and a road over its crown. Nobody who flies through it is nearer than seven units to anything."""
    p = Piece("arch", 1024, fixed=True); c = Clay(); tube, paint, seams = road([(-12.6, -4.4, 3.0, 3.1), (-11.3, 0.6, 1.8, 2.3), (-8.9, 6.0, 0.8, 1.65), (-4.4, 9.6, 0.1, 1.30), (1.0, 10.8, -0.3, 1.20), (6.2, 9.4, -0.8, 1.35), (10.0, 5.0, -1.6, 1.75), (11.9, -0.2, -2.6, 2.35), (13.0, -4.4, -3.6, 3.2)]); c.add(tube, paint, swell=seams)
    for pts in ([(-10.6, 3.2, 1.3, 1.2), (-13.6, 1.8, -0.8, 1.0), (-15.6, -1.4, -2.2, 1.25), (-16.6, -4.4, -2.8, 1.9)], [(10.9, 2.6, -2.2, 1.2), (14.2, 1.6, -0.2, 1.05), (16.4, -1.2, 1.0, 1.2), (17.6, -4.4, 1.6, 1.9)]):
        t, pa, se = road(pts, 40, 4, 3); c.add(t, pa, swell=se, k=1.1)
    c.cut(At(box(60, 6, 40, 0.1), (0, -6.9, 0)), CORAL_DEEP, 0.1); p.clay(c, (-20, -4.1, -7.5), (21, 13.0, 7.5), 0.24, 3500); deck(p, tube, 0.20, 0.80, 0.85)
    return p


def span():
    """A road that goes on: three arches of it, for far away."""
    p = Piece("span", 1024, fixed=True); c = Clay(); line_ = [(-34, 2.5, 6, 1.0), (-20, 7.2, 1, 1.15), (-6, 9.0, -1, 1.2), (8, 8.4, -1, 1.2), (22, 6.0, 2, 1.1), (36, 1.5, 8, 0.9)]; tube, paint, seams = road(line_, 110, 17, 2, 1.5, 0.7); c.add(tube, paint, swell=seams)
    for x, t in ((-22, 0.2), (-4, 0.45), (12, 0.66), (27, 0.87)):
        at = tube.at(t)[0]
        for s in (-1, 1):
            leg, pa, se = road([(*(at + np.array([s * 0.8, 0, 0], F)), 1.0), (at[0] + s * 2.0, at[1] * 0.55, at[2] + 0.3, 0.95), (at[0] + s * 4.6, 0.6, at[2] + 0.4, 1.3), (at[0] + s * 6.0, -3.0, at[2] + 0.4, 2.0)], 30, 3, 2); c.add(leg, pa, swell=se, k=1.5)
    c.cut(At(box(120, 6, 60, 0.1), (0, -5.0, 0)), CORAL_DEEP, 0.1); p.clay(c, (-37, -2.2, -6), (39, 12, 12), 0.36, 2600); deck(p, tube, 0.02, 0.98, 0.95, 44); return p


def tower():
    """The beacon: a red tower on a dock the shape of a dish. It stands on nothing, and when it is free it flies."""
    c = Clay()
    def wall(p, info=None):
        a = np.arctan2(p[..., 0], p[..., 2]); c, _ = enamel(a * 3 / np.pi, p[..., 1] * 0.85, 0.05, RED, RED_LIGHT, RED_DEEP, 0.10, 0.22); return c
    def dish(p, info=None):
        a = np.arctan2(p[..., 0], p[..., 2]); r = np.hypot(p[..., 0], p[..., 2]); c, _ = enamel(a * 6 / np.pi, r * 1.1, 0.045, CORAL, CORAL_LIGHT, CORAL_DEEP, 0.12, 0.0); under = step(-1.62, -1.78, p[..., 1]); c = mix(c, DARK, (under * 0.85)[..., None]); lamps = (np.abs(p[..., 1] + 1.72) < 0.07) & (r > 2.5) & (dice(a * 22 / np.pi) > 0.35); return np.where(lamps[..., None], mix(AMBER, CREAM, 0.6), c)
    c.add(At(egg(3.0, 0.62, 3.0), (0, -1.72, 0)), dish); c.add(At(cone(1.95, 1.15, 0.75, 0.08), (0, -1.45, 0)), dish, k=0.25); c.add(At(egg(1.25, 1.15, 1.25), (0, -2.25, 0)), DARK, k=0.2); c.add(At(cone(0.15, 0.75, 1.0, 0.05), (0, -3.6, 0)), GREY, k=0.25)
    c.add(At(cone(0.98, 0.74, 4.3, 0.12), (0, -0.9, 0)), wall, k=0.2); c.add(At(rod(0.95, 0.95, 0.16), (0, 3.55, 0)), wall, k=0.10); c.add(At(egg(0.82, 0.55, 0.82), (0, 4.05, 0)), RED_LIGHT, k=0.1)
    for a, y, h in ((0.5, 0.9, 2.9), (2.5, 1.6, 2.2), (4.4, 0.6, 2.4)):
        at = np.array([np.sin(a) * 0.92, y, np.cos(a) * 0.92], F); c.add(At(box(0.62, h, 0.42, 0.08), at, turn(0, a)), wall, k=0.05); c.add(At(box(0.34, h * 0.34, 0.2, 0.05), at + np.array([np.sin(a), 0, np.cos(a)], F) * 0.2, turn(0, a)), GREY, k=0.02)
    c.add(At(ring(1.06, 0.10), (0, 3.02, 0)), GREY, k=0.04); c.add(At(ring(0.99, 0.07), (0, 3.62, 0)), lambda p, info=None: np.where((dice(np.arctan2(p[..., 0], p[..., 2]) * 9 / np.pi) > 0.25)[..., None], mix(AMBER, CREAM, 0.5), DARK), k=0.01, glow=0.8)
    p = Piece("tower", 1024).clay(c, (-3.3, -3.9, -3.3), (3.3, 4.9, 3.3), 0.075, 2700)
    for a, h, b in ((0.0, 2.6, 0.0), (2.1, 1.5, 0.35), (4.3, 1.1, 0.3)):
        x, z = np.sin(a) * b, np.cos(a) * b; p.pipe([(x, 4.3, z), (x, 4.3 + h * 0.5, z), (x, 4.3 + h, z)], [0.06, 0.045, 0.015], GREY, around=4, steps=3); p.pipe([(x, 4.25 + h, z), (x, 4.45 + h, z)], 0.07, rgb("#ff5a3a"), around=5, steps=2, glow=1.0)
    return p


def coral_tree(p, at, color, tip, seed, high=2.2, limbs=3, r=0.16, flat=0.35, wave=0.0):
    """One fan of branching coral."""
    roll = np.random.default_rng(seed); color, tip = rgb(color), rgb(tip)
    def limb(a, way, long, r, deep):
        way = unit(way); b = a + way * long * 0.5 + roll.normal(0, 0.10, 3) * long; e = a + way * long; end = deep == 0
        p.pipe([a, b, e] + ([e + way * r * 0.8] if end else []), [r, r * 0.86, r * 0.72] + ([r * 0.25] if end else []), (lambda u, v, q, d=deep: mix(color * 0.55, mix(color, tip, (d == 0) * step(0.3, 1.0, u)[:, None]), step(at[1] - 0.2, at[1] + high * 0.6, q[:, 1])[:, None])), around=4 if r < 0.1 else 5, steps=4 if not end else 5, cap=False, wave=lambda u, v: wave)
        if not end:
            n = 3 if deep == limbs else 2
            for k in range(n): limb(e, way + np.array([(k - (n - 1) / 2) * 1.15 + roll.normal(0, 0.2), 0.55, roll.normal(0, flat)]), long * roll.uniform(0.62, 0.84), r * 0.72, deep - 1)
    limb(np.asarray(at, float) - [0, 0.15, 0], (roll.normal(0, 0.15), 1, 0), high * 0.38, r, limbs)


def rock(seed, r, high, glow=True):
    """Something to stand on: dark, pitted, overgrown, with the shallows lit teal round its foot."""
    roll = np.random.default_rng(seed); c = Clay()
    def paint(p, info=None):
        up = fbm(p, 1.4, 3); c = mix(rgb("#2a1f3a"), rgb("#6d4a6e"), step(0.3, 0.7, up)[..., None]); moss = step(0.50, 0.62, fbm(p + 5, 1.1, 3)) * step(0.1, 0.9, p[..., 1]); c = mix(c, rgb("#3f8f8a"), (moss * 0.8)[..., None]); crust = step(0.60, 0.68, fbm(p + 20, 1.9, 2)); c = mix(c, rgb("#c0506c"), (crust * 0.75)[..., None]); return mix(rgb("#58d0cf"), c, step(-0.15, 0.35, p[..., 1])[..., None])
    for _ in range(5):
        a, k = roll.uniform(0, 6.28), roll.uniform(0.0, 0.62); s = roll.uniform(0.5, 0.95); c.add(At(egg(r * s, high * s, r * s * roll.uniform(0.7, 1)), (np.sin(a) * k * r, -0.05, np.cos(a) * k * r)), paint, k=0.35 * r, swell=lambda p: (fbm(p, 2.0 / r * 1.4, 3) - 0.5) * 0.55 * r * 0.5)
    return c


def reef(name, seed, trees, tubes, crowns, far=False):
    p = Piece(name, 256 if far else 512, fixed=True); c = rock(seed, 1.9, 0.95); roll = np.random.default_rng(seed + 50)
    for x, z, r, color in crowns:  # brain corals, and the ones like cushions
        y = 0.55; c.add(At(egg(r, r * 0.8, r), (x, y, z)), lambda p, info=None, color=rgb(color): mix(color * 0.5, color * 1.15, step(-0.4, 0.5, np.sin(noise(p, 3.2) * 24))[..., None]), k=0.06, swell=lambda p: -0.05 * np.sin(noise(p, 3.2) * 24))
    c.cut(At(box(20, 4, 20), (0, -2.35, 0)), rgb("#58d0cf"), 0.05); p.clay(c, (-3.2, -0.4, -3.2), (3.2, 2.2, 3.2), 0.085, 130 if far else 620)
    for i, (x, z, color, tip, high) in enumerate(trees): coral_tree(p, (x, 0.35, z), color, tip, seed + i, high, 1 if far else 2, 0.22 if far else 0.16)
    for x, z, color, n in tubes:
        for _ in range(n):
            a, k = roll.uniform(0, 6.28), roll.uniform(0.05, 0.5); h = roll.uniform(0.7, 1.5); x0, z0 = x + np.sin(a) * k, z + np.cos(a) * k; col = rgb(color)
            p.pipe([(x0, 0.2, z0), (x0 + np.sin(a) * 0.1, 0.3 + h * 0.5, z0 + np.cos(a) * 0.1), (x0 + np.sin(a) * 0.2, 0.3 + h, z0 + np.cos(a) * 0.2)], [0.13, 0.15, 0.19], lambda u, v, q, col=col: mix(col * 0.4, mix(col, CREAM, 0.35), step(0.1, 0.9, u)[:, None]) * (1 - 0.75 * (u > 0.9))[:, None], around=6, steps=3)
    return p


def kelp():
    """A long stem of it, twelve units high, each leaf with a twist of its own. It is swayed by how high up it is."""
    p = Piece("kelp", 512); roll = np.random.default_rng(4); stem = curve([(0, 0, 0), (0.35, 3, 0.2), (-0.25, 6, -0.1), (0.3, 9, 0.2), (0.1, 12, 0)], 25); p.pipe(stem, np.linspace(0.11, 0.03, 25), rgb("#8a6a1e"), around=4, steps=14, wave=lambda u, v: u, cap=False)
    for i in range(15):
        y = 0.7 + i * 0.76; at = np.array([np.interp(y, stem[:, 1], stem[:, k]) for k in range(3)]); a = i * 2.4 + roll.uniform(-0.4, 0.4); out = np.array([np.sin(a), 0, np.cos(a)]); side = np.cross([0, 1, 0], out); long, wide = roll.uniform(1.9, 2.8) * (1 - y / 30), roll.uniform(0.34, 0.5); twist = roll.uniform(1.6, 3.4) * (1 if i % 2 else -1); rows = []
        for u in np.linspace(0, 1, 7):
            w = wide * np.sin(np.pi * (0.06 + 0.94 * u)) ** 0.7; t = twist * u; across = side * np.cos(t) + np.array([0, 1, 0]) * np.sin(t); mid = at + out * long * 0.62 * u + np.array([0, long * (0.85 * u - 0.1 * u * u), 0]) + side * 0.18 * np.sin(u * 7 + i); rows.append([mid + across * w * v + np.cross(across, out) * 0.06 * np.cos(v * 3) for v in (-1, 0, 1)])
        def leaf(u, v, q, k=roll.uniform(0.85, 1.1)): c = mix(rgb("#8f7a2c"), rgb("#ffd257"), step(0.0, 1.0, u)[:, None]) * k; c = mix(c, c * 0.55, (np.exp(-((v - 0.5) * 14) ** 2) * 0.7)[:, None]); spots = step(0.70, 0.78, noise(q, 5.0)); return mix(c, rgb("#d86a28"), (spots * 0.6 * u)[:, None])
        p.sheet(rows, leaf, wave=min(1.0, y / 12 + 0.06), shade=0.0)
    return p


def buoy():
    """A glass buoy: a lamp in a coral float, for steering by."""
    c = Clay().add(At(egg(1.0, 0.46, 1.0), (0, 0, 0)), lambda p, info=None: enamel(np.arctan2(p[..., 0], p[..., 2]) * 4 / np.pi, p[..., 1] * 2.2 + 0.5, 0.06, CORAL, CORAL_LIGHT, CORAL_DEEP, 0.0, 0.0)[0]); c.add(At(cone(0.5, 0.34, 0.5, 0.04), (0, 0.25, 0)), GREY, k=0.06); c.add(At(ball(0.52), (0, 1.12, 0)), lambda p, info=None: mix(rgb("#fff2d0"), rgb("#ffffff"), noise(p, 2)[..., None]), k=0.02, glow=1.0); c.add(At(cone(0.30, 0.06, 0.5, 0.02), (0, 1.52, 0)), GREY, k=0.04)
    return Piece("buoy", 256).clay(c, (-1.2, -0.7, -1.2), (1.2, 2.3, 1.2), 0.055, 210)


def moon():
    """The turquoise one: bands of weather, a night side, and a thin bright ring. A unit across its middle, seen from -z."""
    p = Piece("moon", 1024, fixed=True, light=(lambda c, q, n, s, ao: c)); day = unit(np.array([-0.78, 0.50, -0.38], F))
    def skin(u, v, q):
        n = unit(q); tilt = n @ turn(0.0, 0.0, 0.42); warp = fbm(tilt * np.array([1, 2.2, 1], F), 2.2, 4) - 0.5; band = tilt[:, 1] * 7 + warp * 2.6; k = 0.5 + 0.5 * np.sin(band * 1.9) * np.sin(band * 0.7 + 1); c = mix(rgb("#3f93ad"), rgb("#c9f2ee"), step(0.1, 0.9, k)[:, None]); c = mix(c, rgb("#8fb7e0"), step(0.55, 0.75, fbm(tilt * np.array([1, 3, 1], F) + 4, 2.0, 4))[:, None] * 0.5)
        lit = step(-0.22, 0.75, n @ day); c = mix(rgb("#22304f"), c, lit[:, None]); edge = (1 - clamp(-n[:, 2])) ** 3; return mix(c, rgb("#bff6ff"), (edge * (0.25 + 0.6 * lit))[:, None])
    lat = np.linspace(0, np.pi, 17); lon = np.linspace(-np.pi / 2 - 0.25, np.pi / 2 + 0.25, 23); p.sheet([[(np.sin(a) * np.sin(b), np.cos(a), -np.sin(a) * np.cos(b)) for b in lon] for a in lat], skin, glow=1.0, shade=0.0)
    m = turn(0.0, 0.0, 0.42) @ turn(-0.24)
    for r0, r1, color, bright in ((1.42, 1.66, "#8fe0dd", 0.9), (1.70, 1.98, "#e7b6e0", 0.75), (2.03, 2.12, "#c9f2ee", 0.9)):
        def dust(u, v, q, color=rgb(color), r0=r0, r1=r1, bright=bright):
            r = np.linalg.norm(q, axis=1); k = 0.55 + 0.45 * noise(np.column_stack([r * 60, r * 0, r * 0]).astype(F), 1.0); behind = step(1.05, 0.9, np.hypot(*(q - np.outer(q @ day, day)).T[:2])) * (q @ day < 0); return color * (k * bright * (1 - 0.8 * behind))[:, None]
        p.sheet([[m @ np.array([np.sin(a) * r, 0, np.cos(a) * r]) for a in np.linspace(0, 2 * np.pi, 49)] for r in (r0, r1)], dust, glow=1.0, shade=0.0)
    return p


PIECES = {"arch": arch, "span": span, "tower": tower, "kelp": kelp, "buoy": buoy, "moon": moon,
    "reef-a": lambda: reef("reef-a", 11, [(-0.5, 0.1, "#d8483f", "#ffb08a", 3.4), (0.9, -0.5, "#e0506c", "#ffc0b0", 2.2)], [(0.2, -1.1, "#ff9a3c", 3)], [(-1.1, -0.9, 0.55, "#2f9f9a")]),
    "reef-b": lambda: reef("reef-b", 23, [(0.4, 0.2, "#7a2f6a", "#e07ad0", 2.8)], [(-0.9, -0.4, "#3fc0b8", 5), (1.0, -0.9, "#ffb04a", 3)], [(0.1, -1.2, 0.6, "#c03a5a")]),
    "reef-c": lambda: reef("reef-c", 37, [(-0.9, 0.3, "#ff6a4a", "#ffe0a0", 2.0)], [(0.9, 0.0, "#c060d0", 4)], [(0.0, -0.9, 0.85, "#d8703a"), (-1.2, -0.8, 0.5, "#e0506c"), (1.2, -1.0, 0.45, "#2f9f9a")]),
    "reef-far": lambda: reef("reef-far", 11, [(-0.5, 0.1, "#d8483f", "#ffb08a", 3.4), (0.9, -0.5, "#e0506c", "#ffc0b0", 2.2)], [], [], True)}
