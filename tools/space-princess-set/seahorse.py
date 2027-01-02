"""The Pearl Seahorse: body, head and jaw. Its line is the game's own (BOSS in
packages/space-princess/shapes.ts), so that every shot still meets it where the rules say.

Pearl, and very old; coral-pink armor laid along it; emerald sails down its back; a yellow
jewel on its breast. Under the collar it is the color of dusk. Free, it has all of them.
"""
import numpy as np

from clay import At, Clay, F, Tube, ball, box, clamp, curve, egg, fbm, frame, mix, noise, rgb, ring, step, turn, unit
from piece import Piece

BOSS = [(-2.5, 4.3, -0.9, 0.84, 0.25, 0.65, 0.7), (-2.15, 3.2, -0.05, 0.84, 0.7, 0.35, 0.65), (-1.75, 1.8, 0.05, 0.90, 0.85, 0.1, 0.5), (-2.05, 0.3, 0.25, 1.12, 0.8, 0.2, 0.55),
        (-1.65, -1.35, 0.3, 1.38, 0.6, 0.65, 0.4), (0.1, -2.35, 0.25, 1.48, 0.1, 1, 0.2), (2.3, -2.75, 0.2, 1.45, -0.15, -0.8, 0.5), (4.6, -1.9, 0.3, 1.38, 0.8, -0.6, 0.35),
        (5.5, 0.3, 0.7, 1.30, 1, 0.1, 0.25), (4.5, 2.35, 1.0, 1.20, 0.6, 0.8, 0.2), (2.4, 2.9, 1.3, 1.08, -0.1, 1, 0.2), (0.75, 1.9, 1.7, 0.96, -0.8, 0.6, 0.3),
        (0.35, 0.0, 2.3, 0.80, -1, 0, 0.4), (1.6, -1.5, 3.0, 0.64, -0.4, -0.8, 0.6), (3.6, -1.2, 3.8, 0.46, 0.5, -0.8, 0.5), (4.9, 0.9, 4.2, 0.30, 1, -0.1, 0.4), (4.5, 2.9, 4.0, 0.17, 0.7, 0.6, 0.3), (3.5, 3.5, 3.6, 0.05, 0, 1, 0.2)]
JAW = (0, -0.34, -0.95)
PEARL, DUSK, BELLY, CORAL, EMERALD, JEWEL = rgb("#d9cbe4"), rgb("#7d6bb0"), rgb("#f3dfe2"), rgb("#e0708f"), rgb("#1f9d7c"), rgb("#ffc62e")
RINGS = 34


# Where its back is at each knot: away from the ship at the breast, so that the jewel faces it, and round the outside of the coil.
BACK = [(.25, .65, .7), (.6, .3, .75), (.45, .05, .9), (.1, 0, 1), (-.35, -.3, .9), (-.2, -.75, .65), (0, -.95, .3), (.6, -.7, .25), (1, .05, .2), (.65, .75, .15), (-.05, 1, .15), (-.75, .6, .25), (-1, 0, .3), (-.4, -.85, .5), (.5, -.8, .5), (1, -.1, .4), (.7, .6, .3), (0, 1, .2)]


def line():
    return Tube([(*k[:4], *up) for k, up in zip(BOSS, BACK)], 200)


def plates(t, a, b, n=RINGS):
    """Armor in rings: each swells toward its far edge and tucks under the next; seven keels run the length of it, and peak on every ring."""
    k = (t * n) % 1.0; lip = step(0.0, 0.8, k) * (1 - step(0.88, 1.0, k)); turned = np.arctan2(a, b); keel = np.abs(np.cos(turned * 3.5)) ** 5
    return lip, keel, k, turned


def skin(p, info):
    t, a, b = info; lip, keel, k, turned = plates(t, a, b); back = step(-0.25, 0.35, b); hue = noise(p, 0.6)[..., None]
    belly = mix(rgb("#e9b9c6"), rgb("#fff1e2"), lip[..., None]); side = mix(rgb("#5b4a9c"), mix(rgb("#cdbdf0"), rgb("#9fe0e2"), hue), (0.12 + 0.88 * lip)[..., None])
    c = mix(belly, side, back[..., None])
    # Coral along the back, plate by plate, paler to its edge, and on every peak.
    crest = clamp(step(0.55, 0.80, b) + keel * lip * back * 0.55); c = mix(c, mix(rgb("#8f2f55"), rgb("#ffa9b4"), lip[..., None]), crest[..., None])
    c = mix(c, c * np.array([0.34, 0.24, 0.46], F), (step(0.93, 0.99, k) * 0.8)[..., None])
    # A row of small lamps along each side, as deep things have.
    spot = np.exp(-((np.abs(np.abs(turned) - 1.35) * 5.5) ** 2 + ((k - 0.48) * 5.0) ** 2)) * step(0.97, 0.8, t); return mix(c, rgb("#9ffcf0"), clamp(spot * 1.7)[..., None])


def armor(p, info):
    t, a, b = info; lip, keel, k, _ = plates(t, a, b); side = step(-0.5, 0.3, b); size = 0.20 * (1 - step(0.55, 0.95, t) * 0.8); return -(lip * size * (0.35 + 0.65 * side) + keel * lip * size * 1.1 * side)


def sail(piece, tube, t0, t1, high, rays, color, edge, rise=0.84, free=1.0, side=0.0):
    """A fin along the back between two places: rays with skin between, scalloped at the edge."""
    n, m = rays * 3 + 1, 5; rows = []
    for i, s in enumerate(np.linspace(0, 1, n)):
        t = mix(t0, t1, s); at, r, ahead, up, across = tube.at(t); up = unit(up + across * side); tall = high(s) * (0.82 + 0.18 * np.cos(s * rays * 2 * np.pi)); base = at + up * r * rise
        rows.append([base + up * tall * v + ahead * tall * 0.55 * v ** 1.6 for v in np.linspace(0, 1, m)])
    color, edge = rgb(color), rgb(edge)
    def paint(u, v, p):
        ray = np.abs(np.cos(u * rays * np.pi)) ** 14; c = mix(color * 0.55, color, step(0.0, 0.5, v)[:, None]); c = mix(c, edge, (step(0.55, 1.0, v) * 0.85)[:, None]); c = mix(c, c * 0.5, (ray * (1 - v * 0.6) * 0.8)[:, None]); return mix(c, edge * 1.1, (step(0.93, 1.0, v) * 0.8)[:, None])
    piece.sheet(rows, paint, free=free, wave=lambda u, v: v, along=lambda u, v: mix(t0, t1, u), shade=0.55)


def body():
    tube = line(); c = Clay().add(tube, skin, swell=armor, free=1.0)
    # The jewel on its breast, in a coral setting.
    at, r, ahead, up, side = tube.at(0.205); out = unit(np.array([-0.15, 0.18, -1.0], F)); here = at + out * r * 1.02; m = frame(out, (0, 1, 0))
    c.add(At(egg(0.56, 0.74, 0.20), here, m), CORAL, k=0.10, free=0.2); 
    def gem(p, info):
        q = (p - here) @ m; r = np.hypot(q[..., 0] / 0.40, q[..., 1] / 0.56); cut = np.abs(np.cos(np.arctan2(q[..., 1], q[..., 0]) * 4)) ** 3 * step(0.25, 0.6, r); return mix(mix(rgb("#fff6b8"), rgb("#ffb41f"), step(0.1, 0.75, r)[..., None]), rgb("#c2540f"), (step(0.7, 1.0, r) * 0.9 + cut * 0.25)[..., None])
    c.add(At(egg(0.40, 0.56, 0.34), here + out * 0.06, m), gem, k=0.02, glow=0.6)
    p = Piece("seahorse", 2048); p.clay(c, (-4.3, -5.0, -2.4), (7.9, 5.9, 5.2), 0.062, 11500)
    bell = lambda lo, hi: (lambda s: lo + hi * np.sin(np.pi * clamp(np.asarray(s, F))) ** 0.7)
    sail(p, tube, 0.02, 0.10, bell(0.3, 0.75), 5, "#1f9d7c", "#8ff0cf"); sail(p, tube, 0.145, 0.34, bell(0.3, 1.15), 11, "#1f9d7c", "#8ff0cf"); sail(p, tube, 0.43, 0.70, bell(0.25, 1.0), 15, "#1f9d7c", "#8ff0cf"); sail(p, tube, 0.76, 0.90, bell(0.15, 0.55), 8, "#1f9d7c", "#8ff0cf")
    return p


def eye(c, at, size, way):
    m = frame(way); way = unit(way)
    c.add(At(egg(size * 1.28, size * 1.18, size * 0.72), at - way * size * 0.25, m), rgb("#c98aa6"), k=0.12, free=0.8)
    def iris(p):
        q = (p - at) @ m; r = np.hypot(q[..., 0], q[..., 1] * 0.92) / size; turned = np.arctan2(q[..., 1], q[..., 0]); c = np.broadcast_to(rgb("#f4ece6"), p.shape)
        gold = mix(rgb("#ffb52e"), rgb("#9b3d12"), step(0.35, 0.72, r)[..., None]); gold = gold * (0.82 + 0.25 * np.cos(turned * 26) ** 2 * step(0.3, 0.5, r))[..., None]; c = mix(gold, c, step(0.70, 0.75, r)[..., None]); c = mix(rgb("#140a1e"), c, step(0.34, 0.39, r)[..., None])
        for x, y, s in ((-0.24, 0.30, 0.16), (0.22, -0.26, 0.08)):
            c = mix(rgb("#ffffff"), c, step(s * 0.7, s, np.hypot(q[..., 0] / size - x, q[..., 1] / size - y))[..., None])
        return c
    c.add(At(ball(size * 0.92), at), lambda p, info: iris(p), k=0.015, glow=0.35)
    # A heavy lid over it: she has been told what to do for a long time.
    c.add(At(egg(size * 1.16, size * 0.46, size * 0.98), at + m[:, 1] * size * 0.74 + way * size * 0.04, m @ turn(0.30)), rgb("#8d78c4"), k=0.07, free=1.0)


def head_skin(p):
    up = p[..., 1] - 0.02 * p[..., 2] ** 2; back = step(-0.35, 0.25, up + 0.10 * np.sin(p[..., 2] * 3)); c = mix(rgb("#ffe9dc"), mix(rgb("#7a68b8"), rgb("#cdbdf0"), step(0.2, 0.9, noise(p, 1.1) + 0.25 * up)[..., None]), back[..., None])
    bars = step(0.55, 0.72, 0.5 + 0.5 * np.sin(p[..., 2] * 8.5 + np.abs(p[..., 0]) * 2.5)) * step(-1.55, -1.95, p[..., 2]) * step(-0.22, 0.12, p[..., 1]); c = mix(c, rgb("#e0708f"), (bars * 0.8)[..., None])
    blush = np.exp(-((np.abs(p[..., 0]) - 0.8) ** 2 * 5 + (p[..., 1] + 0.10) ** 2 * 9 + (p[..., 2] + 1.0) ** 2 * 4)); c = mix(c, rgb("#f08aa0"), (blush * 0.75)[..., None]); return mix(c, rgb("#9fe0e2"), (step(0.60, 0.85, up) * 0.45)[..., None])


def head():
    """Looks along -z from the end of its neck: a horse's long face on a fish that is older than horses."""
    c = Clay(); far = lambda p, info: head_skin(p)
    c.add(Tube([(0, -0.55, 1.15, 0.72), (0, -0.20, 0.55, 0.90), (0, 0.10, -0.15, 0.98), (0, 0.20, -0.85, 0.90), (0, 0.14, -1.45, 0.64), (0, 0.06, -2.1, 0.43), (0, 0.03, -2.9, 0.36), (0, 0.03, -3.45, 0.43), (0, 0.02, -3.75, 0.34)], 44, wide=0.92), far, free=1.0)
    c.add(At(egg(0.44, 0.27, 0.16), (0, 0.06, -3.84)), rgb("#e0708f"), k=0.10, free=0.6)  # the lips
    c.add(Tube([(0, 0.44, -3.0, 0.07), (0, 0.66, -2.0, 0.12), (0, 0.98, -1.15, 0.17), (0, 1.16, -0.35, 0.20), (0, 1.05, 0.4, 0.12)], 24, wide=0.7), rgb("#e0708f"), k=0.16, free=0.5)  # a ridge down the face
    for s in (-1, 1):
        c.add(At(egg(0.36, 0.52, 0.66), (s * 0.62, -0.22, -0.62)), far, k=0.28, free=1.0)  # cheeks
        c.add(Tube([(s * 0.52, 0.52, -1.72, 0.05), (s * 0.72, 0.74, -1.35, 0.11), (s * 0.84, 0.84, -0.85, 0.15), (s * 0.86, 0.78, -0.25, 0.12), (s * 0.80, 0.55, 0.35, 0.05)], 22), rgb("#e0708f"), k=0.14, free=0.5)  # the edge of the brow
        for i, z in enumerate((-0.05, 0.28, 0.60)):  # gill plates
            c.add(At(egg(0.13, 0.60 - i * 0.05, 0.20), (s * (0.90 - i * 0.02), -0.12 - i * 0.04, z + 0.1), turn(0.25, s * 0.35, -s * 0.15)), mix(rgb("#cdbdf0"), rgb("#e0708f"), 0.35 + 0.2 * i), k=0.06, free=0.8)
        c.cut(At(egg(0.06, 0.045, 0.12), (s * 0.18, 0.33, -3.58)), rgb("#4a2440"), 0.03)
        eye(c, np.array([s * 0.70, 0.40, -1.10], F), 0.37, (s * 0.72, 0.08, -0.69))
    # The jaw closes into a groove under the snout.
    c.cut(At(egg(0.42, 0.34, 1.9), (0, -0.46, -2.35)), rgb("#8b2a4e"), 0.05)
    p = Piece("seahorse-head", 1024); p.clay(c, (-1.7, -1.9, -4.4), (1.7, 1.9, 2.3), 0.034, 5200)
    # The crown: two tiers of coral blades, swept back like something that was once a wave.
    for tier, (many, tall0, wide, z0, lean) in enumerate(((7, 1.9, 0.30, -0.15, 0.75), (5, 2.5, 0.34, 0.35, 1.25))):
        for i, a in enumerate(np.linspace(-1, 1, many)):
            tall = tall0 * (1 - 0.42 * abs(a)); root = np.array([a * 0.50, 1.02 - a * a * 0.20, z0 + abs(a) * 0.28], F); way = unit([a * 0.60, 1.0, lean]); flat = unit(np.cross(way, [a * 0.6, 0.0, 1.0]))
            rows = [[root + way * tall * u + flat * wide * v * (np.sin(np.pi * min(1, u * 0.72 + 0.28)) ** 0.8) * (1 - u ** 3) + np.array([0, -0.15, 0.55], F) * u * u * (1 + tier * 0.4) for v in np.linspace(-1, 1, 4)] for u in np.linspace(0, 1, 7)]
            def blade(u, v, p): c = mix(rgb("#8f2f55"), rgb("#ff9fae"), step(0.0, 0.7, u)[:, None]); c = mix(c, c * 0.55, (np.abs(np.cos((v - 0.5) * 9)) ** 10 * 0.6)[:, None]); return mix(c, rgb("#ffe9c4"), (step(0.72, 1.0, u) * 0.9)[:, None])
            p.sheet(rows, blade, free=0.9, wave=lambda u, v: u * 0.6, along=lambda u, v, a=a: 0.5 + 0.07 * a + 0.1 * u, shade=0.5)
    for s in (-1, 1):  # ears of fin
        root = np.array([s * 0.90, 0.02, 0.35], F); rows = [[root + np.array([s * (0.95 * u + 0.1), 0.95 * (v - 0.45) * (0.35 + u) * 1.25, 0.95 * u * u + 0.15 * abs(v - 0.5)], F) * (1 - 0.13 * (np.cos(v * 5 * 2 * np.pi) > 0.3) * u) for v in np.linspace(0, 1, 11)] for u in np.linspace(0, 1, 5)]
        def ear(u, v, p): c = mix(EMERALD * 0.55, rgb("#8ff0cf"), step(0.1, 1.0, u)[:, None]); return mix(c, c * 0.5, (np.abs(np.cos(v * 5 * np.pi)) ** 14 * 0.8)[:, None])
        p.sheet(rows, ear, free=1.0, wave=lambda u, v: u, along=lambda u, v: 0.45 + 0.3 * u, shade=0.5)
    return p


def jaw():
    c = Clay().add(Tube([(0, 0.02, 0.35, 0.34), (0, -0.14, -0.1, 0.44), (0, -0.10, -0.9, 0.34), (0, -0.05, -1.7, 0.30), (0, 0.0, -2.35, 0.36), (0, 0.02, -2.72, 0.22)], 26, tall=0.72), lambda p, info: mix(mix(BELLY, PEARL, 0.4), CORAL, step(-2.2, -2.5, p[..., 2])[..., None]), free=1.0)
    c.cut(At(egg(0.24, 0.20, 1.5), (0, 0.24, -1.45)), rgb("#8b2a4e"), 0.05); c.add(At(egg(0.17, 0.08, 1.05), (0, 0.06, -1.3)), rgb("#f0708a"), k=0.05)
    return Piece("seahorse-jaw", 512).clay(c, (-0.9, -0.9, -3.3), (0.9, 0.7, 1.0), 0.026, 1100)


PIECES = {"seahorse": body, "seahorse-head": head, "seahorse-jaw": jaw}
