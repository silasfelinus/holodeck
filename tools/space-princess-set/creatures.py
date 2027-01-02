"""Who swims in the estuary: the seahorse pickets and what they are made to wear, the pearl pod, and the far leviathan."""
import numpy as np

from clay import At, Clay, F, Tube, ball, box, clamp, curve, egg, fbm, frame, mix, noise, rgb, ring, rod, step, turn, unit
from piece import Piece
from seahorse import plates
from stuff import AMBER, CREAM, DARK, GREY, enamel, line

FOAM, FOAM_LIGHT, FOAM_DEEP = rgb("#4fb79f"), rgb("#b9f5dc"), rgb("#1c5a63")


def picket_line():
    return Tube([(0, 1.02, -0.12, 0.34, 0, 0.9, 0.5), (0, 0.72, 0.20, 0.33, 0, 0.4, 1), (0, 0.22, 0.24, 0.47, 0, 0, 1), (0, -0.28, 0.14, 0.50, 0, -0.1, 1), (0, -0.80, 0.14, 0.34, 0, -0.1, 1), (0, -1.16, 0.26, 0.23, 0, -0.5, 1), (0, -1.55, 0.24, 0.17, 0, -1, 0.5), (0, -1.74, -0.08, 0.14, 0, -1, -0.4), (0, -1.60, -0.40, 0.11, 0, -0.3, -1), (0, -1.33, -0.46, 0.08, 0, 0.6, -0.9), (0, -1.22, -0.30, 0.045, 0, 1, 0.3)], 90, wide=0.86)


def picket(far=False):
    """A seahorse that was made into a scout: enamelled plates, a rudder for a tail, and its own soft face. `far` is the same one with a third of the triangles."""
    tube, n = picket_line(), 15
    def skin(p, info):
        t, a, b = info; lip, keel, k, turned = plates(t, a, b, n); back = step(-0.45, 0.05, b); c = mix(mix(rgb("#f6c9c4"), rgb("#fff1e0"), lip[..., None]), mix(FOAM_DEEP, mix(FOAM, FOAM_LIGHT, 0.55 * noise(p, 2.2)[..., None]), (0.1 + 0.9 * lip)[..., None]), back[..., None])
        c = mix(c, FOAM_LIGHT, (keel * lip * back * 0.55)[..., None]); bolt = np.exp(-((np.abs(np.abs(turned) - 1.1) * 7) ** 2 + ((k - 0.3) * 7) ** 2)); c = mix(c, GREY * 0.6, (bolt * back * 0.9)[..., None]); return mix(c, c * 0.35, (step(0.90, 0.99, k) * 0.9)[..., None])
    def armor(p, info):
        t, a, b = info; lip, keel, _, _ = plates(t, a, b, n); return -(lip * (0.035 + 0.075 * keel * step(-0.5, 0.2, b)) * (1 - 0.7 * step(0.5, 0.9, t)))
    def face(p, info=None):
        back = step(0.72, 1.0, p[..., 1] + 0.10 * p[..., 2]); c = mix(rgb("#ffe7d8"), mix(FOAM, FOAM_LIGHT, 0.5 * noise(p, 3.0)[..., None]), back[..., None]); bars = step(0.55, 0.75, 0.5 + 0.5 * np.sin(p[..., 2] * 26)) * step(-0.52, -0.66, p[..., 2]) * back; c = mix(c, rgb("#e0708f"), (bars * 0.75)[..., None])
        blush = np.exp(-(((np.abs(p[..., 0]) - 0.30) ** 2 + (p[..., 1] - 0.93) ** 2 + (p[..., 2] + 0.36) ** 2) * 60)); return mix(c, rgb("#ff8fa0"), (blush * 0.8)[..., None])
    c = Clay().add(tube, skin, swell=(lambda p, info: 0.35 * armor(p, info)) if far else armor, free=1.0)
    c.add(Tube([(0, 1.06, 0.10, 0.30), (0, 1.16, -0.16, 0.40), (0, 1.10, -0.42, 0.30), (0, 1.02, -0.74, 0.145), (0, 0.99, -1.06, 0.125), (0, 0.98, -1.26, 0.155)], 26, wide=0.92), face, k=0.08, free=1.0); c.cut(At(ball(0.085), (0, 0.98, -1.42)), rgb("#7a2c46"), 0.03)
    for s in (-1, 1):
        at = np.array([s * 0.27, 1.20, -0.37], F); way = unit([s * 0.78, 0.12, -0.60]); m = frame(way)
        c.add(At(egg(0.200, 0.215, 0.10), at - way * 0.05, m), FOAM_LIGHT, k=0.05, free=0.8)
        def look(p, info=None, at=at, m=m, s=s):
            q = (p - at) @ m; r = np.hypot(q[..., 0], q[..., 1] * 0.9); c = mix(rgb("#2a1236"), mix(rgb("#ffcf5a"), rgb("#b4531a"), step(0.09, 0.125, r)[..., None]), step(0.072, 0.084, r)[..., None]); c = mix(c, rgb("#fff6ee"), step(0.125, 0.136, r)[..., None]); return mix(rgb("#ffffff"), c, step(0.022, 0.032, np.hypot(q[..., 0] + 0.035, q[..., 1] - 0.045))[..., None])
        c.add(At(ball(0.165), at), look, k=0.01, glow=0.3)
    c.add(At(rod(0.17, 0.22, 0.03), (0, 0.02, 0.60), turn(1.57)), GREY * 0.8, k=0.03)  # what drives it
    p = Piece("picket-far" if far else "picket", 512 if far else 1024); p.clay(c, (-0.9, -2.1, -1.6), (0.9, 1.8, 1.0), 0.05 if far else 0.026, 430 if far else 1750)
    p.sheet([[(np.sin(a) * r, 0.02 + np.cos(a) * r, 0.715) for a in np.linspace(0, 2 * np.pi, 9)] for r in (0.0, 0.125)], lambda u, v, q: np.broadcast_to(rgb("#9ffcf0"), q.shape), glow=1.0)
    # Two wide petals, a sail down its back, and a crown.
    for s in (-1, 1):
        rows = []
        for u in np.linspace(0, 1, 4 if far else 6):
            w = 0.16 + 0.62 * np.sin(np.pi * min(1, u * 0.62 + 0.08)) ** 1.2 * (1 - 0.55 * u ** 5); rows.append([(s * (0.34 + 1.35 * u), 0.10 + 0.48 * u - 0.25 * u * u + v * w * 0.72 + 0.05 * np.cos(v * 9) * u, 0.10 + 0.55 * u * u - v * w * 0.30) for v in np.linspace(-1, 1, 4 if far else 7)])
        def petal(u, v, q): c = mix(rgb("#a83c6c"), rgb("#ff9db4"), step(0.0, 0.75, u)[:, None]); c = mix(c, c * 0.6, (np.abs(np.cos(v * 4 * np.pi)) ** 12 * (1 - u * 0.5) * 0.7)[:, None]); return mix(c, rgb("#ffe9d0"), (step(0.86, 1.0, u) * 0.8)[:, None])
        p.sheet(rows, petal, free=1.0, wave=lambda u, v: u * 0.75, along=lambda u, v: 0.25 + 0.3 * u, shade=0.5)
    for t0, t1, high, many in ((0.10, 0.44, 0.42, 6), (0.60, 0.80, 0.20, 4)):
        rows = []
        for i, t in enumerate(np.linspace(t0, t1, many * 2 + 1)):
            at, r, ahead, up, _ = tube.at(t); tall = high * np.sin(np.pi * (0.12 + 0.80 * i / (many * 2))) * (0.72 if i % 2 else 1.0); rows.append([at + up * (r * 0.9 + tall * v) + ahead * tall * 0.5 * v * v for v in ((0, 1) if far else (0, 0.5, 1))])
        p.sheet(rows, lambda u, v, q: mix(rgb("#7f2c58"), rgb("#ff9db4"), step(0, 0.9, v)[:, None]), free=1.0, wave=lambda u, v: v * 0.4, along=lambda u, v, a=t0, b=t1: mix(a, b, u), shade=0.5)
    for a in (-0.55, 0.0, 0.55):
        way = unit([a, 1, 0.55]); root = np.array([a * 0.28, 1.46, -0.02], F); flat = unit(np.cross(way, [a, 0, 1.0]))
        p.sheet([[root + way * 0.52 * u * (1 - 0.3 * abs(a)) + flat * 0.10 * v * np.sin(np.pi * (0.25 + 0.75 * u)) for v in (-1, 0, 1)] for u in np.linspace(0, 1, 4)], lambda u, v, q: mix(rgb("#a83c6c"), rgb("#ffd0c4"), u[:, None]), free=1.0, along=0.1, shade=0.5)
    return p


def harness():
    """What a picket is made to wear: an amber collar with a lock, and a visor with one eye over its own two."""
    c = Clay(); at = np.array([0, 0.60, 0.215], F); m = turn(-0.42); c.add(At(ring(0.47, 0.085, 1.5), at, m), lambda p, info=None: np.where((np.floor(np.arctan2(p[..., 0], p[..., 2] - 0.2) * 14 / np.pi + 0.25) % 4 == 0)[..., None], DARK, AMBER))
    c.add(At(box(0.26, 0.26, 0.16, 0.04), (0, 0.44, -0.27), m), AMBER, k=0.03); c.cut(At(rod(0.045, 0.2, 0.01), (0, 0.44, -0.36), turn(1.57)), DARK, 0.01)
    c.add(Tube([(-0.46, 1.16, -0.18, 0.13), (-0.38, 1.21, -0.46, 0.17), (0, 1.25, -0.63, 0.19), (0.38, 1.21, -0.46, 0.17), (0.46, 1.16, -0.18, 0.13)], 26, tall=1.25), rgb("#3a3350"), k=0.02); c.add(At(egg(0.17, 0.17, 0.10), (0, 1.25, -0.80)), GREY, k=0.03)
    p = Piece("harness", 512).clay(c, (-0.9, 0.1, -1.1), (0.9, 1.7, 0.9), 0.024, 620)
    def eye(u, v, q): return mix(rgb("#fff0c0"), rgb("#ff4a2a"), step(0.2, 0.95, u)[:, None])
    return p.sheet([[(np.sin(a) * r, 1.25 + np.cos(a) * r, -0.905 + r * 0.25) for a in np.linspace(0, 2 * np.pi, 11)] for r in (0.0, 0.06, 0.115)], eye, glow=1.0)


def collar():
    """The great collar, a unit across: square to z, with two locks that hang from it. Worn by the seahorse and by the station."""
    def paint(p, info=None):
        turned = np.arctan2(p[..., 0], p[..., 1]); u = turned * 16 / np.pi; c, _ = enamel(u, np.zeros_like(u) + 0.5, 0.06, AMBER, rgb("#ffe08a"), rgb("#a8561a"), 0.0, 0.0); band = np.hypot(p[..., 0], p[..., 1]); hazard = (np.floor(u * 1.0 + p[..., 2] * 7) % 2 == 0) & (np.abs(p[..., 2]) < 0.085) & (band > 1.12); return np.where(hazard[..., None], DARK, c)
    c = Clay().add(At(ring(1.0, 0.165, 1.35), (0, 0, 0), turn(1.5708)), paint)
    for a in np.linspace(0, 2 * np.pi, 9)[:-1] + np.pi / 8:
        c.add(At(box(0.16, 0.13, 0.52, 0.03), (np.sin(a) * 1.13, np.cos(a) * 1.13, 0), turn(0, 0, -a)), GREY, k=0.02)
    for s in (-1, 1):
        c.add(At(box(0.50, 0.56, 0.20, 0.07), (0, -1.16, s * 0.20)), AMBER, k=0.04); c.add(At(ring(0.15, 0.045), (0, -1.14, s * 0.315), turn(1.5708)), rgb("#fff0c0"), k=0.02, glow=1.0); c.cut(At(egg(0.07, 0.07, 0.08), (0, -1.14, s * 0.32)), rgb("#ff4a2a"), 0.01); c.add(At(ring(0.16, 0.05), (0, -0.84, s * 0.20), turn(1.5708)), GREY, k=0.02)
    return Piece("collar", 512).clay(c, (-1.5, -1.7, -0.6), (1.5, 1.5, 0.6), 0.034, 1500)


def pod():
    """Two halves of a shell in coral enamel, and somebody's pearl between them."""
    c = Clay()
    for s in (-1, 1):
        def shell(p, s=s):
            q = p - np.array([0, -s * 0.06, 0.42], F); r = np.linalg.norm(q * np.array([0.92, 1, 1], F), axis=-1); a = np.arctan2(q[..., 0], -q[..., 2]); rib = np.cos(a * 11) * 0.045 * step(0.2, 0.9, np.hypot(q[..., 0], q[..., 2])); d = np.abs(r - 1.08 - rib) - 0.07; return np.maximum(d, -s * q[..., 1] + 0.30 + 0.34 * step(0.2, -1.2, q[..., 2]))
        def paint(p, info=None, s=s):
            q = p - np.array([0, -s * 0.06, 0.42], F); a = np.arctan2(q[..., 0], -q[..., 2]); rib = 0.5 + 0.5 * np.cos(a * 11); r = np.linalg.norm(q, axis=-1); c = mix(rgb("#a83c6c"), rgb("#ffb1c0"), rib[..., None]); c = mix(c, CREAM, (line(np.abs(q[..., 1]) * 3.4, 0.10) * 0.7)[..., None]); return np.where((r < 1.05)[..., None], mix(rgb("#ffd9e4"), rgb("#b9f5f0"), noise(p, 2)[..., None]), c)
        c.add(shell, paint, k=0.04, free=0.3)
    c.add(At(rod(0.16, 1.1, 0.05), (0, 0, 1.42), turn(0, 0, 1.5708)), AMBER, k=0.05)
    def pearl(p, info=None): n = unit(p); return mix(rgb("#fff6ee"), mix(rgb("#ffc4d8"), rgb("#a9f0ee"), (0.5 + 0.5 * np.sin(n[..., 0] * 3 + n[..., 1] * 4))[..., None]), step(0.1, 0.9, 1 + n[..., 2])[..., None])
    c.add(ball(0.52), pearl, k=0.01, glow=0.7, free=0.5); return Piece("pod", 512).clay(c, (-1.4, -1.4, -1.0), (1.4, 1.4, 1.8), 0.032, 1900)


def leviathan():
    """The far one: whale-shaped, a hundred miles of it, free, and made of the light it swims in. It looks along -z, ten units from nose to tail."""
    tube = Tube([(0, 0.10, -5.0, 0.30), (0, 0.18, -4.4, 0.95), (0, 0.15, -3.2, 1.45), (0, 0.0, -1.6, 1.62), (0, -0.05, 0.2, 1.36), (0, 0.05, 1.9, 0.86), (0, 0.25, 3.4, 0.42), (0, 0.50, 4.5, 0.20), (0, 0.62, 5.0, 0.12)], 80, wide=1.12, tall=0.92)
    def glowing(p, t, b):
        vein = fbm(p * np.array([1.6, 1.0, 0.7], F), 1.5, 4); web = step(0.06, 0.0, np.abs(vein - 0.5)) * step(0.3, 0.7, fbm(p + 3, 0.6, 2)) ; band = fbm(p * np.array([1, 1, 0.45], F) + 7, 0.8, 3); c = mix(rgb("#2a1a5e"), rgb("#8a4fc0"), step(0.35, 0.75, band)[..., None]); c = mix(c, rgb("#2f9fc0"), (step(0.5, 0.8, fbm(p, 0.7, 3)) * 0.7)[..., None]); return mix(c, rgb("#ffe3ff"), (web * 0.5)[..., None])
    def skin(p, info):
        t, a, b = info; c = glowing(p, t, b); groove = step(0.5, 0.9, 0.5 + 0.5 * np.cos(a * 26)) * step(-0.15, -0.5, b) * step(0.55, 0.35, t); c = mix(c, rgb("#ffc4f0"), (groove * 0.55)[..., None]); stars = step(0.80, 0.84, noise(p, 7.0)); return mix(c, rgb("#ffffff"), (stars * 0.6)[..., None])
    c = Clay().add(tube, skin, free=1.0, glow=1.0, swell=lambda p, info: 0.035 * np.cos(info[1] * 26) * step(-0.1, -0.5, info[2]) * step(0.55, 0.35, info[0]))
    c.add(Tube([(0, -0.35, -5.05, 0.22), (0, -0.62, -4.2, 0.55), (0, -0.80, -3.0, 0.75), (0, -0.80, -1.8, 0.62)], 20, wide=1.5), skin, k=0.25, free=1.0, glow=1.0)
    for s in (-1, 1):
        at = np.array([s * 1.16, -0.05, -3.65], F); c.add(At(egg(0.10, 0.13, 0.17), at), rgb("#fff7d8"), k=0.05, glow=1.0)
    p = Piece("leviathan", 1024); p.clay(c, (-2.2, -2.0, -5.6), (2.2, 2.0, 5.4), 0.07, 3400)
    def fin(rows, along, wave):
        def paint(u, v, q): c = glowing(q, u, v); ray = np.abs(np.cos(v * 9 * np.pi)) ** 8; return mix(mix(c, rgb("#ff9cf0"), (ray * 0.6)[:, None]), rgb("#fff0ff"), (step(0.80, 1.0, u) * 0.6)[:, None])
        p.sheet(rows, paint, free=1.0, glow=1.0, wave=wave, along=along, shade=0.0)
    for s in (-1, 1):
        fin([[(s * (1.25 + 3.9 * u), -0.55 - 0.9 * u + 0.9 * u * u, -2.9 + 2.7 * u ** 1.3 + (v - 0.35) * 1.45 * (1 - u ** 1.8 * 0.86)) for v in np.linspace(0, 1, 6)] for u in np.linspace(0, 1, 11)], lambda u, v: 0.25 + 0.35 * u, lambda u, v: u * u)
        fin([[(s * (0.05 + 2.5 * u), 0.62 + 0.35 * u * u, 4.75 + 1.35 * u ** 1.5 + (v - 0.4) * 1.15 * (1 - u ** 1.5 * 0.88) * (0.55 + 0.9 * min(1, u * 2))) for v in np.linspace(0, 1, 5)] for u in np.linspace(0, 1, 9)], lambda u, v: 0.9 + 0.3 * u, lambda u, v: 0.5 + 0.5 * u)
    fin([[(0, 1.25 + 1.55 * u, 0.0 + 1.5 * u ** 1.4 + (v - 0.5) * 1.7 * (1 - u ** 1.3 * 0.9)) for v in np.linspace(0, 1, 5)] for u in np.linspace(0, 1, 7)], lambda u, v: 0.5 + 0.2 * u, lambda u, v: u * 0.5)
    # Long veils behind the fins: the part of it that is only light.
    for s in (-1, 1):
        for k, (y, z0, long) in enumerate(((-1.3, -1.6, 5.2), (-0.9, -0.4, 4.2), (0.9, 0.4, 3.9))):
            fin([[(s * (1.0 + 0.5 * k * 0.4 + 0.55 * np.sin(u * 4 + k) * u), y - 0.5 * u * np.cos(u * 3 + k) + (v - 0.5) * (0.5 + 0.6 * np.sin(np.pi * u)) * (1 - 0.8 * u), z0 + long * u) for v in np.linspace(0, 1, 3)] for u in np.linspace(0, 1, 12)], lambda u, v: 0.4 + 0.6 * u, lambda u, v: 0.3 + 0.7 * u)
    return p


PIECES = {"picket": picket, "picket-far": lambda: picket(True), "harness": harness, "collar": collar, "pod": pod, "leviathan": leviathan}
