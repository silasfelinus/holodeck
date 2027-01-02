"""The captain's bridge, in metres, round a captain whose eyes are 1.2 over the middle: the shell with its
cat-eared viewport, the deck, the chair, the desk and the crew's four consoles. Where everything
stands is the plan's (packages/space-princess/plan.ts): change that, and change this."""
import numpy as np

from clay import At, Clay, F, Tube, ball, box, clamp, cone, curve, egg, fbm, frame, mix, noise, rgb, ring, rod, step, turn, unit
from piece import Piece
from ships import ears
from stuff import AMBER, CORAL, CORAL_DEEP, CORAL_LIGHT, CREAM, DARK, GREY, dice, enamel, line

EYE, DECK, SIDE, EAR, EAR_WIDE, ARCH_SIDE, ARCH_HIGH = 1.2, -0.35, 78, 40, 15, 40, 33
NEAR, FAR, LOW, HIGH, HALF, SCREEN = 0.72, 1.12, 0.66, 0.86, 46, 25
CREW = (("azure", "#35e0ff", "needle", -124, 3.15, 0.64), ("maribel", "#ff5fb4", "petal", 124, 3.15, 0.62), ("solenne", "#ffd02e", "rings", -153, 4.5, 0.72), ("vivi", "#b98bff", "star", 153, 4.5, 0.62))
LILT = (-1.18, 0.98, 0.78)
INDIGO, INDIGO_LIGHT, INDIGO_DEEP = rgb("#2d2944"), rgb("#4b4567"), rgb("#171325")
R = np.pi / 180


def shell(az, el, inside=0.0):
    az, el = np.broadcast_arrays(np.asarray(az, float), np.asarray(el, float)); k = np.maximum(0, -np.cos(az * R)); r = 5.2 + 2.6 * k * k * (3 - 2 * k) - inside; c = np.cos(el * R); return np.stack([np.sin(az * R) * c * r, EYE + np.sin(el * R) * r, np.cos(az * R) * c * r], -1)


def window(a):
    a = np.abs(a); end = np.sqrt(np.maximum(0, 1 - (a / SIDE) ** 6)); return 6 - 30 * end, 6 + (35 + 19 * np.maximum(0, 1 - np.abs(a - EAR) / EAR_WIDE)) * end


def way_out(a):
    return -10 + (ARCH_HIGH + 10) * np.sqrt(np.maximum(0, 1 - (np.abs(a) / ARCH_SIDE) ** 2.6))


def desk(az, up, above=0.0):
    az, up = np.broadcast_arrays(np.asarray(az, float), np.asarray(up, float)); r = NEAR + (FAR - NEAR) * up; s = np.arctan2(HIGH - LOW, FAR - NEAR); out = r - np.sin(s) * above; return np.stack([np.sin(az * R) * out, LOW + (HIGH - LOW) * up + np.cos(s) * above, np.cos(az * R) * out], -1)


def lights():
    """Everything that gives light in here: the sky through the viewport, the way out at the back, the lamp overhead, the consoles."""
    out = []
    for az in range(-72, 73, 12):
        for el in (-14, 4, 20, 36):
            lo, hi = window(az)
            if lo < el < hi: k = np.exp(-((az + 42) / 30) ** 2 - ((el - 20) / 22) ** 2); out.append((shell(az, el), mix(rgb("#c07aa8"), rgb("#8fe6ee"), k) * (0.55 + 1.0 * k) * (1.15 if el < 10 else 0.8), 1.0))
    for az in range(150, 211, 15): out.append((shell(az, 5), rgb("#c58ac0") * 0.8, 1.0))
    out.append((np.array([0, 5.6, -0.6]), rgb("#ffd9b8") * 4.2, 1.0)); out.append((np.array([0, 4.6, -3.6]), rgb("#ffc8a0") * 2.6, 1.0))
    for _, color, _, az, far, foot in CREW: out.append((np.array([np.sin(az * R) * far * 0.9, DECK + foot + 0.55, np.cos(az * R) * far * 0.9]), rgb(color) * 0.55, 0.25))
    out.append((np.array([0, 1.0, 0.85]), rgb("#ffb0c8") * 0.18, 0.15)); return out


def light(color, p, n, shadow, ao):
    total = np.broadcast_to(np.array([0.30, 0.25, 0.38], F), p.shape).copy()
    for at, c, soft in lights():
        d = at.astype(F) - p; q = (d * d).sum(-1) + soft; total += (c * 0.62).astype(F) * (clamp((n * d).sum(-1) / np.sqrt(q) * 0.85 + 0.15) / q * 2.2)[:, None]
    return color * total


def wall(u, v, p):
    d = unit(p - np.array([0, EYE, 0], F)); az, el = np.degrees(np.arctan2(d[:, 0], d[:, 2])), np.degrees(np.arcsin(clamp(d[:, 1], -1, 1))); c, _ = enamel(az / 12 + 0.5, el / 15 + 0.5, 0.035, INDIGO, INDIGO_LIGHT, INDIGO_DEEP, 0.10, 0.10, shift=False)
    # Padding between the ribs, and a dado of coral below it.
    pad = np.abs(np.sin((az / 12 + 0.5) * 2 * np.pi)) * np.abs(np.sin((el / 15 + 0.5) * 3 * np.pi)); c = c * (0.84 + 0.22 * pad)[:, None]; low = step(-3, -4, el); c = mix(c, enamel(az / 12, el / 12, 0.05, CORAL * 0.62, CORAL_LIGHT * 0.62, CORAL_DEEP * 0.8, 0.2, 0.0, shift=False)[0], low[:, None])
    strip = (np.abs(el + 3.0) < 0.5) & (dice(az / 3) > 0.15); c = np.where(strip[:, None], AMBER, c)
    # Instruments behind each of the crew: dark glass, with something going on in it.
    for _, color, _, a, _, _ in CREW:
        x, y = (az - a) / 9.5, (el - 15) / 9.5; on = (np.abs(x) < 1.0) & (np.abs(y) < 1.0) & (np.maximum(np.abs(x * 2 % 1 - 0.5), np.abs(y * 1.5 % 1 - 0.5)) < 0.43); k = dice(np.floor(x * 2), np.floor(y * 1.5) + a); trace = np.where(k > 0.5, step(0.07, 0.03, np.abs((y * 1.5 % 1) - 0.5 - 0.22 * np.sin(x * 24 + k * 9))), (dice(x * 14, y * 9) > 0.62) * 0.75); c = np.where(on[:, None], mix(rgb("#0e1030"), rgb(color), (trace * 0.95 + 0.06)[:, None]), c); rim = (np.abs(x) < 1.07) & (np.abs(y) < 1.09) & ~on; c = np.where(rim[:, None], GREY * 0.7, c)
    return c


def floor(u, v, p):
    r, a = np.hypot(p[:, 0], p[:, 2]), np.arctan2(p[:, 0], p[:, 2]); ring_ = np.floor(r / 0.82); c, _ = enamel(a * np.maximum(3, np.round(ring_ * 3)) / np.pi, r / 0.82, 0.03, rgb("#302b42"), rgb("#4a435f"), rgb("#1b1729"), 0.10, 0.0); grip = step(0.3, 0.5, np.abs(np.sin(p[:, 0] * 42) * np.sin(p[:, 2] * 42))); c = c * (0.90 + 0.10 * grip)[:, None]
    for r0, color in ((2.35, AMBER), (3.9, rgb("#7fe9f0"))): lamp = (np.abs(r - r0) < 0.022) & (np.floor(a * r0 * 4) % 2 == 0); c = np.where(lamp[:, None], color * 1.6, np.where((np.abs(r - r0) < 0.06)[:, None], DARK, c))
    return c


def coral(u, v, p):
    return enamel(u * 46, v * 0 + 0.5, 0.05, CORAL, CORAL_LIGHT, CORAL_DEEP, 0.10, 0.0)[0]


def chair(c):
    """Low enough to look back over; it has ears of its own."""
    soft, frame_ = rgb("#c8506f"), GREY * 0.9
    def leather(p, info=None):
        q = np.abs(np.sin(p[..., 0] * 22)) * np.abs(np.sin((p[..., 1] + p[..., 2]) * 22)); return mix(rgb("#8c2f52"), rgb("#ee8098"), (0.25 + 0.75 * q)[..., None])
    tuft = lambda p: -0.010 * np.abs(np.sin(p[..., 0] * 22)) * np.abs(np.sin((p[..., 1] + p[..., 2]) * 22))
    c.add(At(rod(0.32, 0.05, 0.02), (0, 0.025, -0.18)), frame_); c.add(At(cone(0.11, 0.08, 0.36, 0.02), (0, 0.03, -0.18)), DARK, k=0.05); c.add(At(box(0.70, 0.07, 0.62, 0.03), (0, 0.385, -0.16)), frame_, k=0.03)
    c.add(At(box(0.62, 0.15, 0.58, 0.06), (0, 0.47, -0.13)), leather, k=0.015, swell=tuft); m = turn(-0.17); c.add(At(box(0.68, 0.44, 0.09, 0.04), (0, 0.67, -0.535), m), rgb("#e0708f"), k=0.03); c.add(At(box(0.58, 0.38, 0.13, 0.06), (0, 0.67, -0.46), m), leather, k=0.015, swell=tuft)
    for s in (-1, 1):
        def ear(p): return np.maximum(np.abs(p[..., 2]) - 0.030 * clamp(1.6 - p[..., 1] * 6, 0.3, 1.2), (np.abs(p[..., 0]) * 1.5 + p[..., 1] - 0.18) * 0.55) - 0.010
        c.add(At(lambda p: np.maximum(ear(p), -p[..., 1] - 0.05), (s * 0.20, 0.86, -0.57), m), rgb("#e0708f"), k=0.02); c.add(At(lambda p: np.maximum(ear(p * np.array([1.5, 1.5, 0.8], F)) * 0.65, -p[..., 1]), (s * 0.20, 0.865, -0.555), m), rgb("#ffc0c4"), k=0.005)
        c.add(Tube([(s * 0.36, 0.40, -0.32, 0.035), (s * 0.40, 0.56, -0.30, 0.035), (s * 0.40, 0.645, -0.2, 0.035)], 8), frame_, k=0.02); c.add(At(box(0.11, 0.07, 0.50, 0.03), (s * 0.395, 0.675, -0.08)), leather, k=0.01)
        c.add(At(box(0.12, 0.05, 0.14, 0.02), (s * 0.395, 0.69, 0.19)), frame_, k=0.015); c.add(At(egg(0.032, 0.018, 0.032), (s * 0.395, 0.72, 0.18)), AMBER if s > 0 else rgb("#7fe9f0"), k=0.004, glow=0.9)


def consoles(c, piece):
    for _, color, mark, az, far, foot in CREW:
        at = np.array([np.sin(az * R) * far, DECK, np.cos(az * R) * far], F); to = unit(np.array([-at[0], 0, -at[2]], F)); m = frame(to); top = foot + 0.14; own = rgb(color); here = at + to * 0.02
        def body(p, info=None, own=own, top=top):
            a = np.arctan2(p[..., 0], p[..., 2]); cc, _ = enamel(a * 3.2, p[..., 1] * 3.2, 0.04, CORAL * 0.95, CORAL_LIGHT, CORAL_DEEP, 0.16, 0.0); band = np.abs(p[..., 1] - top + 0.12) < 0.018; cc = np.where(band[..., None], own * 1.3, cc); return np.where((p[..., 1] < 0.07)[..., None], DARK, cc)
        def halfring(r, t, h, y):
            def f(p): q = np.hypot(p[..., 0], p[..., 2]); d = np.maximum(np.abs(q - r) - t, np.abs(p[..., 1] - y) - h); return np.maximum(d, -p[..., 2] - 0.12) - 0.02
            return f
        c.add(At(halfring(0.44, 0.05, top / 2 - 0.02, top / 2), here, m), lambda p, info=None, b=body, here=here, m=m: b((p - here) @ m), k=0.02)
        def board(p, info=None, here=here, m=m, own=own, top=top):
            q = (p - here) @ m; a, r = np.arctan2(q[..., 0], q[..., 2]), np.hypot(q[..., 0], q[..., 2]); cc = np.broadcast_to(rgb("#2a2538"), p.shape); u, v = a * 5, (r - 0.32) * 13; key = (np.maximum(np.abs(u % 1 - 0.5), np.abs(v % 1 - 0.5)) < 0.34) & (q[..., 1] > top + 0.02); k = dice(u, v); cc = np.where(key[..., None], np.where((k > 0.72)[..., None], own * 1.4, np.where((k > 0.5)[..., None], AMBER, np.where((k > 0.25)[..., None], CREAM * 0.8, GREY * 0.5))), cc); return np.where((r > 0.53)[..., None], CORAL_LIGHT, cc)
        c.add(At(halfring(0.43, 0.10, 0.010, top + 0.02), here, m), board, k=0.01)
        size, front_ = 0.13, here + to * 0.515 + np.array([0, top * 0.52, 0], F); paint = own * 1.15
        c.add(At(rod(0.185, 0.03, 0.01), front_ - to * 0.02, m @ turn(1.5708)), DARK, k=0.01)
        if mark == "rings": [c.add(At(ring(size * r, 0.016), front_, m @ turn(1.5708)), paint, k=0.004, glow=0.8) for r in (0.95, 0.48)]
        elif mark == "needle": c.add(At(lambda p: (np.abs(p[..., 0]) * 2.6 + np.abs(p[..., 1]) * 0.85 - size) * 0.36 + np.abs(p[..., 2]) * 0.3 - 0.004, front_, m), paint, k=0.004, glow=0.8)
        else:
            many = 3 if mark == "star" else 4
            for i in range(many):
                a = i * 2 * np.pi / many + (0 if mark == "star" else np.pi / 4 * 0); d = np.array([np.sin(a), np.cos(a), 0], F); c.add(At(egg(0.036 if mark == "star" else 0.044, 0.072, 0.022), front_ + m @ (d * 0.066), m @ turn(0, 0, -a)), paint, k=0.006, glow=0.8)


def bridge():
    p = Piece("bridge", 2048, fixed=True, light=light, smooth=2); inward = lambda q: unit(np.array([0, EYE, 0], F) - q)
    def panel(az, lo, hi, rows):
        az = np.asarray(az, float); t = np.linspace(0, 1, rows); el = lo[:, None] + (hi - lo)[:, None] * t; q = shell(az[:, None], el); p.sheet(q, wall, normal=inward(q.astype(F)))
    ahead = np.concatenate([np.linspace(-78, -74, 5), np.arange(-72, 73, 3), np.linspace(74, 78, 5)]); lo, hi = window(ahead); panel(ahead, np.full(len(ahead), -25.0), lo, 4); panel(ahead, hi, np.full(len(ahead), 90.0), 9)
    for s in (-1, 1): az = s * np.arange(78, 141, 3.1)[:21]; az[-1] = s * 140; panel(az, np.full(21, -25.0), np.full(21, 90.0), 13)
    behind = np.concatenate([[-40, -39.5, -38.5], np.arange(-36, 37, 3), [38.5, 39.5, 40]]); panel(behind + 180, way_out(behind), np.full(len(behind), 90.0), 9)
    # Ribs, a frame round the viewport in coral with a thread of light in it, and one round the way out.
    for az in (-132, -108, -84, 84, 108, 132): q = shell(az, np.linspace(-20, 82, 12), 0.05); p.pipe(q, 0.07, rgb("#77708e"), around=5, steps=20)
    a = np.concatenate([np.linspace(-SIDE, -60, 8), np.linspace(-57, 57, 39), np.linspace(60, SIDE, 8)]); loop = np.concatenate([np.column_stack([a, window(a)[1]]), np.column_stack([a[::-1], window(a[::-1])[0]])[1:]])
    p.pipe(shell(loop[:, 0], loop[:, 1], 0.02), 0.13, coral, around=7, steps=170, cap=False); mid = np.array([0, 9.0]); near = mid + (loop - mid) * np.array([0.982, 0.955]); p.pipe(shell(near[:, 0], near[:, 1], 0.10), 0.022, rgb("#fff0dc"), around=4, steps=150, cap=False, glow=1.0)
    b = np.linspace(-ARCH_SIDE, ARCH_SIDE, 31); p.pipe(shell(180 + b, np.maximum(way_out(b), -14), 0.03), 0.13, lambda u, v, q: enamel(u * 18, v * 0 + 0.5, 0.05, CORAL, CORAL_LIGHT, CORAL_DEEP, 0.1, 0.0)[0], around=7, steps=60); p.pipe(shell(180 + b * 0.965, np.maximum(way_out(b) - 1.6, -14), 0.10), 0.02, AMBER, around=4, steps=56, glow=1.0)
    for s in (-1, 1): p.pipe(shell(s * np.linspace(86, 134, 12), 47 + 5 * np.sin(np.linspace(0, np.pi, 12)), 0.07), 0.04, rgb("#ffe3c0"), around=5, steps=26, glow=1.0)
    # The lamp overhead: a dish with a cat's eye in it.
    for r0, r1, y, col, g in ((0.0, 0.5, 6.18, "#fff0d8", 1.0), (0.5, 0.72, 6.12, "#8b8796", 0.0)): p.sheet([[(np.sin(k) * r, y, np.cos(k) * r - 0.3) for k in np.linspace(0, 2 * np.pi, 21)] for r in (r0, r1)], lambda u, v, q, col=rgb(col): np.broadcast_to(col, q.shape), glow=g, normal=(0, -1, 0))
    return p


def deck():
    """The floor that the crew stands on."""
    p = Piece("deck", 2048, fixed=True, light=light, smooth=2)
    k = np.linspace(0, 2 * np.pi, 61); far = 5.35 + 2.75 * np.maximum(0, -np.cos(k)) ** 2; rings = np.array([1.48, 2.3, 3.2, 4.2, 5.2]) / 5.35; p.sheet([[(np.sin(a) * f * r if i else np.sin(a) * 1.48, DECK, np.cos(a) * f * r if i else np.cos(a) * 1.48) for a, f in zip(k, far)] for i, r in enumerate([*rings, 1.0])], floor, normal=(0, 1, 0))
    return p


def turned(p, at, up, profile, color, glow=0.0, around=18):
    """Something round that is worked with a finger, on a slope: pairs of how far out and how high."""
    side = unit(np.cross(up, [0, 0, 1.0])); ahead = np.cross(side, up); rows = []; lean = []
    for i, (r, y) in enumerate(profile):
        r0, y0 = profile[max(0, i - 1)]; r1, y1 = profile[min(len(profile) - 1, i + 1)]; out = unit([y1 - y0, r0 - r1]); ways = [np.sin(k) * side + np.cos(k) * ahead for k in np.linspace(0, 2 * np.pi, around + 1)]; rows.append([at + up * y + w * r for w in ways]); lean.append([w * out[0] + up * out[1] for w in ways])
    return p.sheet(rows, color if callable(color) else (lambda u, v, q, c=rgb(color) if isinstance(color, str) else color: np.broadcast_to(c, q.shape)), glow=glow, normal=np.array(lean, F))


def seat():
    """What the captain sits in and at: the step, the chair, the desk, and the light that Lilt-7 stands on."""
    p = Piece("seat", 2048, fixed=True, light=light, smooth=2)
    c = Clay(); c.add(At(rod(1.5, 0.35, 0.05), (0, -0.175, 0)), lambda q, info=None: np.where((np.abs(q[..., 1] + 0.09) < 0.02)[..., None], AMBER * 1.3, np.where((np.hypot(q[..., 0], q[..., 2]) > 1.36)[..., None], CORAL * 0.9, floor(None, None, q.reshape(-1, 3)).reshape(q.shape))))
    for i, (x, z, r) in enumerate(((0, 0.55, 0.15), (-0.18, 0.72, 0.07), (-0.065, 0.80, 0.07), (0.065, 0.80, 0.07), (0.18, 0.72, 0.07))): c.add(At(egg(r, 0.012, r * 0.92), (x, 0, z)), rgb("#e0708f"), k=0.004)
    chair(c); x, y, z = LILT; c.add(At(cone(0.05, 0.035, y - 0.3 - DECK, 0.01), (x, DECK, z)), GREY); c.add(At(rod(0.10, 0.05, 0.02), (x, y - 0.29, z)), CORAL, k=0.02); c.add(At(egg(0.055, 0.02, 0.055), (x, y - 0.26, z)), rgb("#ff9ce0"), k=0.005, glow=1.0)
    p.clay(c, (-1.7, -0.42, -1.7), (1.7, 1.12, 1.7), 0.0125, 8000)
    # What stands at both ends of the desk: two levers with a slot each, and three big friendly knobs in collars of their own.
    for s in (-1, 1):
        for i, col in enumerate(("#ffb52e", "#ffe6d2", "#7fe9f0")):
            a = s * (29.5 + i * 5.2); n = unit(np.array([-np.sin(a * R) * 0.45, 0.89, -np.cos(a * R) * 0.45])); q = desk(a, 0.30)
            turned(p, q, n, ((0.031, -0.004), (0.031, 0.010), (0.027, 0.014), (0.022, 0.014)), DARK); turned(p, q, n, ((0.021, 0.006), (0.021, 0.020), (0.018, 0.027), (0.010, 0.0305), (0.0, 0.031)), col, glow=0.35)
        for i in range(2):
            a = s * (31 + i * 7); n = unit(np.array([-np.sin(a * R) * 0.45, 0.89, -np.cos(a * R) * 0.45])); q = desk(a, 0.74); way = unit(n + np.array([0, 0, -0.5 + 0.9 * i])); turned(p, q, n, ((0.024, -0.002), (0.022, 0.010), (0.012, 0.016), (0.0, 0.017)), DARK, around=14)
            p.pipe([q + n * 0.008, q + way * 0.05, q + way * 0.085], 0.0062, rgb("#b9b4c6"), around=8, steps=3); tip = q + way * 0.083; turned(p, tip, way, ((0.006, 0.0), (0.016, 0.006), (0.019, 0.016), (0.016, 0.027), (0.008, 0.033), (0.0, 0.034)), "#e0708f", around=14)
    plum = lambda u, v, q: enamel(u * 15, v * 2, 0.04, rgb("#40395a"), rgb("#625a82"), rgb("#1f1a30"), 0.1, 0.0)[0]; az = np.linspace(-HALF, HALF, 41); n = np.array([[(-np.sin(a * R) * 0.45, 0.89, -np.cos(a * R) * 0.45)] * 3 for a in az], F); p.sheet([[desk(a, u) for u in (0, 0.5, 1)] for a in az], plum, normal=unit(n))
    ang = lambda a, rows: [(np.sin(a * R) * r, y, np.cos(a * R) * r) for r, y in rows]; p.sheet([ang(a, ((FAR, HIGH), (FAR + 0.04, HIGH - 0.06), (FAR - 0.05, 0.25), (FAR, 0.0))) for a in az], coral); p.sheet([ang(a, ((NEAR, LOW), (NEAR + 0.07, LOW - 0.12), (FAR - 0.06, 0))) for a in az], lambda u, v, q: np.broadcast_to(INDIGO_DEEP * 1.4, q.shape))
    for s in (-1, 1): p.sheet([[desk(s * HALF, u) for u in np.linspace(0, 1, 5)], [(np.sin(s * HALF * R) * r, y, np.cos(s * HALF * R) * r) for r, y in zip(np.linspace(NEAR + 0.07, FAR - 0.02, 5), np.linspace(LOW - 0.12, HIGH - 0.10, 5))], [(np.sin(s * HALF * R) * r, 0, np.cos(s * HALF * R) * r) for r in np.linspace(FAR - 0.06, FAR, 5)]], lambda u, v, q: enamel(u * 2, v * 2, 0.04, CORAL, CORAL_LIGHT, CORAL_DEEP, 0.1, 0.0)[0], normal=(s * np.cos(HALF * R), 0, -np.sin(HALF * R)))
    for up, r in ((0, 0.024), (1, 0.030)): p.pipe([desk(a, up, 0.004) for a in az], r, coral, around=6, steps=44)
    p.pipe([desk(a, 0.965, 0.022) for a in az], 0.006, rgb("#fff0dc"), around=3, steps=44, glow=1.0); return p



def posts():
    """The crew's four consoles, each with its pilot's mark."""
    c = Clay(); p = Piece("posts", 1024, fixed=True, light=light, smooth=2); consoles(c, p); return p.clay(c, (-3.4, -0.42, -4.9), (3.4, 0.75, -1.1), 0.017, 6800)


PIECES = {"bridge": bridge, "deck": deck, "seat": seat, "posts": posts}
