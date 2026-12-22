"""Carnegie Hall for Triangle Hero: Nam Edition, built in code and lit in Blender.

    python hall.py OUT_DIR [--draft]

Herman stands at the back of the stage with the percussion (the origin), an
empty orchestra in front of him, then the arch, then the house. Nobody is in
it. Needs numpy, pillow and bpy (`pip install bpy numpy pillow`).

Light is worked out here once and kept on the vertices, four lamps apart:
red the stage, green the chandelier, blue the house lamps, alpha the one bare
bulb. The game turns each up and down.
"""
import json
import sys
from pathlib import Path

import numpy as np

from carve import TAU, Body, turned, unit, write_glb

PODIUM = np.array([0, 0, -9.3])
ARCH_Z, ARCH_HALF, SPRING, CROWN = -11.9, 7.5, 4.3, 7.7
SHELL_X, SHELL_BACK, SHELL_HIGH = 8.9, 3.1, 8.6
FRONT = -11.5
STEPS = ((7.1, 0.0), (5.3, -0.22), (3.7, -0.44), (0.0, -0.66))
TIERS, TIER_LOW, TIER_RISE = 4, 1.35, 2.75
BULB = (1.0, 0, -3.1)
random = np.random.default_rng(1891)


def V(*p):
    return np.array(p, float)


def curve(points, n, closed=False):
    """A smooth line through points, n steps."""
    p = np.asarray(points, float)
    m = len(p)
    t = np.linspace(0, m if closed else m - 1, n, endpoint=not closed)
    out = []
    for k in t:
        i = min(int(k), m - 1 if closed else m - 2)
        f = k - i
        pick = (lambda j: p[j % m]) if closed else (lambda j: p[min(max(j, 0), m - 1)])
        a, b, c, d = pick(i - 1), pick(i), pick(i + 1), pick(i + 2)
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3))
    return np.array(out)


def resample(path, step):
    path = np.asarray(path, float)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    n = max(2, round(along[-1] / step) + 1)
    return np.stack([np.interp(np.linspace(0, along[-1], n), along, path[:, k]) for k in range(3)], 1)


def inward_of(path):
    way = unit(np.gradient(path, axis=0))
    return unit(np.cross(way, [0, 1, 0]))


def floor_at(x, z):
    """How high the stage stands under a place."""
    r = np.hypot(x - PODIUM[0], z - PODIUM[2])
    if z < PODIUM[2]:
        return STEPS[-1][1]
    return next(h for edge, h in STEPS if r >= edge)


# --------------------------------------------------------------- the building

def stage(body):
    boards = 2.4
    a = np.linspace(0, np.pi, 49)
    ring = lambda r, h: np.stack([PODIUM[0] - np.cos(a) * r, np.full_like(a, h), PODIUM[2] + np.sin(a) * r], -1)

    def clamp(p):
        """Out from the podium to the walls."""
        q = p.copy()
        for i, (x, _, z) in enumerate(p):
            dx, dz = x - PODIUM[0], z - PODIUM[2]
            k = min(1, SHELL_X / max(abs(dx), 1e-6), (SHELL_BACK - PODIUM[2]) / max(dz, 1e-6))
            q[i, 0], q[i, 2] = PODIUM[0] + dx * k, PODIUM[2] + dz * k
        return q

    def lay(rows):
        rows = np.array(rows)
        body.patch("parquet", rows, rows[..., [0, 2]] / boards)

    outer = 20
    for (edge, high) in STEPS:
        lay([clamp(ring(r, high)) for r in np.linspace(outer, max(edge, 0.01), 14 if outer > 10 else 5)])
        if edge:
            low = STEPS[[s[0] for s in STEPS].index(edge) + 1][1]
            riser = [ring(edge, low), ring(edge, high - 0.03), ring(edge - 0.03, high - 0.03), ring(edge - 0.03, high)]
            body.patch("gilt", riser[1:], flip=True)
            body.patch("dark", riser[:2], flip=True)
        outer = edge
    # Down stage, flat to the footlights, with a bow in the front edge.
    x = np.linspace(-SHELL_X, SHELL_X, 37)
    bow = FRONT - 0.7 * (1 - (x / SHELL_X) ** 2)
    rows = [np.stack([x, np.full_like(x, STEPS[-1][1]), PODIUM[2] + (bow - PODIUM[2]) * t], -1) for t in np.linspace(0, 1, 7)]
    lay(rows)
    for side in (-1, 1):
        # The open ends of the risers.
        for (r0, h0), (r1, h1) in zip(STEPS, STEPS[1:]):
            far = SHELL_X if r0 == STEPS[0][0] else [s[0] for s in STEPS][[s[0] for s in STEPS].index(r0) - 1]
            body.patch("dark", [[V(side * r0, STEPS[-1][1], PODIUM[2]), V(side * far, STEPS[-1][1], PODIUM[2])], [V(side * r0, h0, PODIUM[2]), V(side * far, h0, PODIUM[2])]], flip=side > 0)
    edge = rows[-1]
    out = inward_of(edge) * -1
    lift = lambda dy, dz: edge + out * dz + V(0, dy, 0)
    body.patch("gilt", [lift(-0.34, 0.02), lift(-0.2, 0.09), lift(-0.06, 0.1), lift(0.015, 0.05), lift(0.015, -0.06)], flip=True)
    body.patch("dark", [lift(-1.5, 0.0), lift(-0.34, 0.0)], flip=True)
    for i in range(23):
        k = (i + 0.5) / 23
        p = np.array([np.interp(k, np.linspace(0, 1, 37), edge[:, c]) for c in range(3)])
        body.lathe("gilt", [(0.02, 0), (0.13, 0.03), (0.17, 0.12), (0.155, 0.19)], p + V(0, 0, 0.12), 10, np.pi, yaw=np.pi / 2 + np.pi)
    return edge


def panel(body, a, b, y0, y1, into):
    """A gilt picture-frame moulding standing on a wall between two floor points."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    way = unit(b - a)
    corners = [a + V(0, y0, 0), b + V(0, y0, 0), b + V(0, y1, 0), a + V(0, y1, 0)]
    middle = sum(corners) / 4
    rows = []
    for inset, lift in ((0, 0), (0.02, 0.035), (0.06, 0.045), (0.09, 0.012), (0.1, 0)):
        ring = []
        for c in corners:
            d = c - middle
            ring.append(middle + way * (np.dot(d, way) - np.sign(np.dot(d, way)) * inset) + V(0, d[1] - np.sign(d[1]) * inset, 0) + np.asarray(into) * lift)
        rows.append(np.array(ring + ring[:1]))
    for k in range(4):
        body.patch("gilt", [[r[k], r[k + 1]] for r in rows], np.array([[[0, i / 4], [np.linalg.norm(rows[0][k + 1] - rows[0][k]), i / 4]] for i in range(5)]))


def shell(body):
    """The walls round the orchestra."""
    corner = 1.6
    plan = [V(-SHELL_X, 0, ARCH_Z + 0.4), V(-SHELL_X, 0, SHELL_BACK - corner)]
    plan += [V(-SHELL_X + corner * (1 - np.cos(t)), 0, SHELL_BACK - corner + corner * np.sin(t)) for t in np.linspace(0, np.pi / 2, 7)[1:]]
    plan = plan + [p * V(-1, 1, 1) for p in plan[::-1]]
    # From the player's left, behind them, to the right: the walls face in.
    path = resample(plan, 0.62)[::-1]
    into = inward_of(path)
    body.sweep(path, into, [
        ("dark", [(0.05, -0.66), (0.05, 0.16), (0.02, 0.2)], None),
        ("parquet", [(0.02, 0.2), (0.02, 1.05)], None),
        ("gilt", [(0.02, 1.05), (0.09, 1.08), (0.1, 1.14), (0.03, 1.19), (0, 1.2)], None),
        ("plaster", [(0, 1.2), (0, 2.6), (0, 4.2), (0, 5.8)], None),
        ("gilt", [(0, 5.8), (0.07, 5.83), (0.08, 5.9), (0.02, 5.94)], None),
        ("frieze", [(0.02, 5.94), (0.02, 6.79)], (0, 1)),
        ("gilt", [(0.02, 6.79), (0.2, 6.9), (0.34, 7.02), (0.36, 7.12), (0.3, 7.16)], None),
        ("plaster", [(0.3, 7.16), (0.6, 7.9), (1.6, 8.45), (3.4, SHELL_HIGH)], None),
    ], tile=2.2)
    # Pilasters and frames.
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    count = 14
    at = lambda s: (np.array([np.interp(s, along, path[:, k]) for k in range(3)]), unit(np.array([np.interp(s, along, into[:, k]) for k in range(3)])))
    for i in range(count + 1):
        p, n = at(along[-1] * i / count)
        yaw = np.arctan2(n[0], n[2])
        # Cut into lengths clear of its base and capital, so that light can be kept on it.
        front = [[V(x, y, z) for x, z in ((-0.21, 0.0), (-0.21, 0.11), (0.21, 0.11), (0.21, 0.0))] for y in np.linspace(1.46, 5.49, 7)]
        body.patch("plaster", turned(front, yaw, at=p), [[[u, y / 2.2] for u in (0, 0.05, 0.24, 0.29)] for y in np.linspace(1.46, 5.49, 7)])
        for y, w, h, d in ((1.32, 0.52, 0.24, 0.2), (5.56, 0.5, 0.1, 0.2), (5.7, 0.58, 0.16, 0.28)):
            body.box("gilt", (w, h, d), p + n * 0.06 + V(0, y, 0), yaw, skip="b")
        for s in (-1, 1):
            body.lathe("gilt", [(0.02, -0.06), (0.09, -0.03), (0.09, 0.03), (0.02, 0.06)], turned([[s * 0.2, 5.45, 0.16]], yaw, at=p)[0], 10, yaw=yaw, pitch=np.pi / 2)
        if i < count:
            a, na = at(along[-1] * (i + 0.5) / count - 0.68)
            b, _ = at(along[-1] * (i + 0.5) / count + 0.68)
            mid = unit(np.cross(b - a, [0, 1, 0]))
            lift = max(0, np.dot(at(along[-1] * (i + 0.5) / count)[0] - (a + b) / 2, -mid)) + 0.01
            panel(body, a + mid * 0.012, b + mid * 0.012, 1.6, 5.1, mid)
    x = np.linspace(-SHELL_X + 3.4, SHELL_X - 3.4, 9)
    z = np.linspace(ARCH_Z + 0.4, SHELL_BACK - 3.4, 12)
    body.patch("plaster", [[V(a, SHELL_HIGH, c) for a in x] for c in z], [[[a / 2.2, c / 2.2] for a in x] for c in z])


def arch_line(grow, n=40):
    """Up one side, over, and down, seen from the stage."""
    half, spring = ARCH_HALF + grow, SPRING
    a = np.linspace(0, np.pi, n)
    over = np.stack([-half * np.cos(a), spring + (CROWN - SPRING + grow) * np.sin(a) ** 0.9], -1)
    left = np.stack([np.full(9, -half), np.linspace(STEPS[-1][1], spring, 9)], -1)[:-1]
    return np.concatenate([left, over, left[::-1] * [-1, 1]])


def arch():
    body = Body()
    # (out from the opening, toward the stage): a splay, a leaf roll, the egg and dart, a deep hollow, a bead.
    bands = [
        ("gilt", [(-0.02, -0.75), (0.0, -0.6), (0.03, -0.12)], None),
        ("gilt", [(0.03, -0.12), (0.0, 0.0), (0.05, 0.13), (0.16, 0.19), (0.27, 0.13), (0.32, 0.03)], None),
        ("frieze", [(0.32, 0.03), (0.36, 0.05), (0.68, 0.05)], (0.0, 0.27)),
        ("gilt", [(0.68, 0.05), (0.72, 0.12), (0.8, 0.13), (0.86, 0.02)], None),
        ("plaster", [(0.86, 0.02), (0.96, -0.07), (1.2, -0.07)], None),
        ("gilt", [(1.2, -0.07), (1.26, 0.08), (1.38, 0.14), (1.5, 0.08), (1.56, -0.04)], None),
        ("plaster", [(1.56, -0.04), (3.4, -0.04)], None),
    ]
    for material, profile, span in bands:
        rows, deep = [], np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.array(profile), axis=0), axis=1))])
        for grow, near in profile:
            line = arch_line(grow)
            rows.append(np.stack([line[:, 0], line[:, 1], np.full(len(line), ARCH_Z + near)], -1))
        line = arch_line(0.8)
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        v = deep / 1.1 if span is None else span[0] + (span[1] - span[0]) * deep / deep[-1]
        body.patch(material, rows, np.stack(np.meshgrid(along / (1.1 if span is None else 2.2), v), -1))
    # Leaves lapped along the great roll, and roses in the hollow.
    line = arch_line(0.14, 120)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    at = lambda s: np.array([np.interp(s, along, line[:, k]) for k in (0, 1)])
    leaf = Body()
    t = np.linspace(0, 1, 5)
    wide = np.array([0.09, 0.13, 0.125, 0.08, 0.012])
    leaf.patch("gilt", np.stack([np.stack([wide * s, t * 0.36, 0.035 * (1 - abs(s) * 0.7) + 0.05 * t**2], -1) for s in (1, 0, -1)], 1)[:, ::-1])
    count = 118
    for i in range(count):
        s = along[-1] * (i + 0.5) / count
        p, q = at(s), at(min(along[-1], s + 0.05))
        d = unit(q - p) * (1 if i < count / 2 else -1)
        body.add(leaf, roll=np.arctan2(-d[0], d[1]), at=(p[0], p[1], ARCH_Z + 0.17))
    line = arch_line(1.03, 120)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    rose = Body()
    for k in range(6):
        a = k / 6 * TAU
        rose.ball("gilt", (0.052, 0.052, 0.03), (np.cos(a) * 0.058, np.sin(a) * 0.058, 0.0), 6, 4)
    rose.ball("gilt", (0.034, 0.034, 0.045), (0, 0, 0.012), 6, 4)
    for i in range(44):
        p = at(along[-1] * (i + 0.5) / 44)
        body.add(rose, at=(p[0], p[1], ARCH_Z + 0.0), size=1.25)
    # Over the middle, a shield; on it a lyre; in the lyre, a triangle.
    crest = Body()
    a = np.linspace(0, TAU, 33)
    oval = lambda r, z: np.stack([np.cos(a) * r * 0.78, np.sin(a) * r, np.full_like(a, z)], -1)
    crest.patch("plaster", [oval(0.01, 0.17), oval(0.35, 0.15), oval(0.56, 0.08)], closed=True, flip=True)
    crest.patch("gilt", [oval(0.56, 0.08), oval(0.58, 0.17), oval(0.68, 0.19), oval(0.76, 0.1), oval(0.78, -0.05)], closed=True, flip=True)
    for s in (-1, 1):
        crest.tube("gilt", curve([(0, -0.34, 0.2), (s * 0.2, -0.24, 0.22), (s * 0.27, 0.0, 0.22), (s * 0.15, 0.2, 0.22), (s * 0.22, 0.38, 0.22), (s * 0.31, 0.33, 0.21)], 18), 0.03, 7)
        for k, (turn, long) in enumerate(((0.5, 0.95), (0.05, 1.15), (-0.4, 0.95), (-0.9, 0.7))):
            spine = np.linspace(0, 1, 7)
            w = 0.15 * np.sin(np.pi * np.clip(spine * 0.92 + 0.08, 0, 1)) ** 0.7
            base = V(s * 0.6, -0.1 - 0.1 * k, 0)
            rows = [base + V(s * np.cos(turn - 0.5 * q) * long * q, np.sin(turn - 0.5 * q) * long * q, 0.06 + 0.1 * np.sin(q * 3)) + V(-s * np.sin(turn) * e * u, np.cos(turn) * e * u, 0.05 * (1 - abs(u))) for q, e in zip(spine, w) for u in (-1, 0, 1)]
            crest.patch("gilt", np.array(rows).reshape(7, 3, 3), flip=s < 0)
    crest.tube("gilt", [(-0.19, 0.28, 0.22), (0.19, 0.28, 0.22)], 0.022, 7)
    tri = [V(np.cos(q) * 0.15, np.sin(q) * 0.15 - 0.02, 0.25) for q in (np.pi / 2, -np.pi / 6, -5 * np.pi / 6)]
    crest.tube("gilt", [tri[2] + V(0.05, 0, 0), tri[1], tri[1] + V(-0.01, 0.017, 0), tri[0], tri[0] + V(-0.01, -0.017, 0), tri[2] + V(0.006, 0.03, 0)], 0.016, 7)
    body.add(crest, at=(0, CROWN + 0.62, ARCH_Z + 0.12), size=1.15)
    # Capitals where the arch springs.
    for s in (-1, 1):
        for y, w, d in ((SPRING - 0.3, 1.7, 0.36), (SPRING - 0.1, 1.86, 0.46), (0.0, 1.8, 0.4)):
            body.box("gilt", (w, 0.12, d), (s * (ARCH_HALF + 0.76), y, ARCH_Z + 0.05))
        for k in range(5):
            body.add(leaf, at=(s * (ARCH_HALF + 0.12 + k * 0.32), SPRING - 0.86, ARCH_Z + 0.16), size=1.5)
    return body


def tier_path(out):
    """One edge of a balcony, from the arch on Herman's left, round the back, to the arch on his right."""
    half, straight, deep = 10.1 + out, -22.0, 11.6 + out * 0.9
    left = [V(-half, 0, z) for z in np.linspace(ARCH_Z - 1.0, straight, 12)]
    round_ = [V(-half * np.cos(t), 0, straight - deep * np.sin(t)) for t in np.linspace(0, np.pi, 44)[1:]]
    right = [p * V(-1, 1, 1) for p in left[::-1]][1:]
    return np.array(left + round_ + right)


def tiers():
    body, lamps, spots = Body(), [], []
    for tier in range(TIERS):
        y, out = TIER_LOW + tier * TIER_RISE, tier * 0.5
        path = resample(tier_path(out), 0.95)
        into = inward_of(path)
        body.sweep(path, into, [
            ("dark", [(-2.7, y - 0.34), (-0.2, y - 0.3)], None),
            ("gilt", [(-0.2, y - 0.3), (0.0, y - 0.26), (0.1, y - 0.13), (0.04, y - 0.05)], None),
            ("frieze", [(0.04, y - 0.05), (0.17, y + 0.22), (0.17, y + 0.5), (0.05, y + 0.78)], (0, 1)),
            ("gilt", [(0.05, y + 0.78), (0.15, y + 0.83), (0.13, y + 0.91), (0.05, y + 0.93)], None),
            ("velvet", [(0.05, y + 0.93), (0.02, y + 1.0), (-0.12, y + 1.02), (-0.2, y + 0.95)], None),
        ], tile=1.2)
        body.sweep(path, into, [("dark", [(-0.2, y + 0.95), (-0.2, y - 0.1), (-2.7, y + 0.35)], None)], tile=2)
        back = path - into * 2.7
        body.sweep(back, into, [
            ("velvet", [(0, y + 0.35), (0, y + 1.3), (0, y + 2.45)], None),
        ], tile=2)
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        at = lambda s: (np.array([np.interp(s, length, path[:, k]) for k in range(3)]), unit(np.array([np.interp(s, length, into[:, k]) for k in range(3)])))
        # A pair of globes where the garlands meet, and a slim column behind every other one.
        joins = int(length[-1] // 1.7)
        for i in range(1, joins + 1, 2):
            p, n = at(i * 1.7)
            yaw = np.arctan2(n[0], n[2])
            stem = Body()
            stem.lathe("gilt", [(0.075, -0.03), (0.06, 0.0), (0.015, 0.03)], (0, 0.42, 0.16), 7, pitch=np.pi / 2)
            for s in (-1, 1):
                stem.tube("gilt", curve([(0, 0.42, 0.18), (s * 0.07, 0.34, 0.27), (s * 0.15, 0.37, 0.3), (s * 0.16, 0.46, 0.3)], 5), 0.014, 5, caps=False)
                stem.lathe("gilt", [(0.012, 0.44), (0.055, 0.49)], (s * 0.16, 0, 0.3), 6)
                lamps.append((*turned([[s * 0.16, 0.56, 0.3]], yaw, at=p + V(0, y, 0))[0], 0.075))
            body.add(stem, yaw=yaw, at=p + V(0, y, 0))
            q = p - n * 0.55
            top = y + TIER_RISE - 0.34 if tier < TIERS - 1 else y + 2.75
            body.lathe("gilt", [(0.12, y), (0.12, y + 0.9), (0.075, y + 0.98), (0.07, top - 0.3), (0.1, top - 0.24), (0.075, top - 0.2), (0.15, top)], q * V(1, 0, 1), 7)
        spots.append([[round(float(v), 2) for v in (*at(s)[0][[0]], y, at(s)[0][2])] for s in np.linspace(1.5, length[-1] - 1.5, 13)])
    return body, lamps, spots


def house():
    """Boards, walls and ceiling: what the rest stands against."""
    body = Body()
    edge = stage(body)
    shell(body)
    # The stalls slope up and away under one dark carpet.
    x = np.linspace(-15, 15, 25)
    rows = [[V(a, -1.95 + max(0, -z - 13) * 0.075, z) for a in x] for z in np.linspace(-11.6, -37, 22)]
    body.patch("carpet", rows, [[[p[0] / 2, p[2] / 2] for p in row] for row in rows])
    path = resample(tier_path(2.7), 1.6)
    into = inward_of(path)
    body.sweep(path, into, [("dark", [(0, -2), (0, 0.0), (0, 1.1)], None)], tile=2)
    top = TIER_LOW + (TIERS - 1) * TIER_RISE + 2.6
    path = resample(tier_path(1.5 + 2.7), 1.6)
    into = inward_of(path)
    body.sweep(path, into, [
        ("gilt", [(-0.1, top - 0.1), (0.25, top), (0.5, top + 0.2), (0.5, top + 0.34)], None),
        ("frieze", [(0.5, top + 0.34), (0.75, top + 1.1)], (0, 1)),
        ("gilt", [(0.75, top + 1.1), (1.05, top + 1.2), (1.1, top + 1.34)], None),
    ], tile=1.6)
    # A shallow dome with gilded ribs, meeting the front wall over the arch.
    rim = path + into * 1.1 + V(0, top + 1.34, 0)
    middle = V(0, top + 3.7, -21.5)
    k = np.linspace(0, 1, 9)
    dome = np.array([rim + (middle - rim) * V(1, 0, 1) * t + V(0, (middle[1] - rim[0][1]) * np.sin(t * np.pi / 2), 0) for t in k])
    body.patch("plaster", dome, np.stack(np.meshgrid(np.arange(len(path)) * 0.7, k * 5), -1))
    for i in range(2, len(path) - 1, 4):
        rib = dome[:, i] + V(0, -0.02, 0)
        way = unit(path[i + 1] - path[i - 1])
        rows = np.stack([rib + way * w * (1 - 0.7 * k[:, None]) + V(0, -h, 0) for w, h in ((-0.2, 0), (-0.12, 0.09), (0.12, 0.09), (0.2, 0))], 1)
        body.patch("gilt", rows, np.stack(np.meshgrid(np.arange(4) * 0.2, k * 8), -1))
    a = np.linspace(0, TAU, 41)
    for r, y in ((2.1, 0.0), (4.6, -0.42)):
        ring = [np.stack([middle[0] - np.cos(a) * (r + w), np.full_like(a, middle[1] + y - h), middle[2] - np.sin(a) * (r + w) * 1.05], -1) for w, h in ((0.22, 0.02), (0.14, 0.17), (-0.14, 0.17), (-0.22, 0.02))]
        body.patch("gilt", ring, np.stack(np.meshgrid(a * r, np.arange(4) * 0.2), -1), closed=True)
    # The wall over the arch, seen only in the headset, and the wall either side of it.
    wall = [[V(a, h, ARCH_Z - 0.78) for a in np.linspace(-15, 15, 13)] for h in np.linspace(CROWN + 1, top + 3.8, 4)]
    body.patch("plaster", wall, np.array(wall)[..., :2] / 2.2, flip=True)
    return body, edge


def chandelier():
    """Three rings of lamps, one above another; each is lit on its own."""
    rings, lamps = {}, []
    centre = V(0, 0, -20.2)
    for k, (r, y, count) in enumerate(((2.9, 8.3, 30), (1.95, 9.05, 20), (1.0, 9.8, 12))):
        body, glass = Body(), []
        a = np.linspace(0, TAU, 49 - k * 8)
        profile = ((0.0, -0.09), (0.07, -0.05), (0.08, 0.04), (0.03, 0.1), (-0.05, 0.08), (-0.07, -0.03), (0.0, -0.09))
        rows = [np.stack([np.sin(a) * (r + w), np.full_like(a, h), np.cos(a) * (r + w)], -1) for w, h in profile]
        body.patch("gilt", rows, np.stack(np.meshgrid(a * r, np.arange(7) * 0.1), -1), closed=True)
        for i in range(count):
            t = i / count * TAU
            p = V(np.sin(t) * (r + 0.13), 0, np.cos(t) * (r + 0.13))
            body.lathe("gilt", [(0.015, -0.1), (0.05, -0.04), (0.055, 0.02), (0.02, 0.05), (0.018, 0.11)], p, 6)
            lamps.append((*(p + centre + V(0, y + 0.2, 0)), 0.085, k))
        for i in range(count * 2):
            # Strings of cut glass, slung below.
            t = i / count / 2 * TAU
            for j in range(3):
                drop = 0.17 + j * 0.13 + 0.09 * abs(np.sin(i / 2 * np.pi))
                body.ball("glass", (0.028, 0.05, 0.028), (np.sin(t) * (r - j * 0.05), -drop, np.cos(t) * (r - j * 0.05)), 4, 2)
        for i in range(6):
            t = i / 6 * TAU + k
            body.tube("gilt", [(np.sin(t) * r, 0.05, np.cos(t) * r), (0, 1.5, 0)], 0.012, 4, caps=False)
        if k == 2:
            body.tube("gilt", [(0, 1.4, 0), (0, 5.2, 0)], 0.03, 6, caps=False)
        moved = Body().add(body, at=centre + V(0, y, 0))
        rings[f"ring-{k + 1}"] = moved
    return rings, lamps


# ------------------------------------------------------------- what they left

def seat(fine):
    """Red velvet, gilt number, folding. Faces +z."""
    body = Body()
    n, m = (7, 8) if fine else (3, 3)
    u, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)

    def cushion(wide, long, thick, crown, place, buttons):
        def height(a, b):
            puff = (1 - a**4) * (1 - (2 * b - 1) ** 4)
            dimple = sum(np.exp(-(((a - x) / 0.16) ** 2 + ((b - y) / 0.08) ** 2)) for x, y in buttons) if fine else 0
            return thick * (0.35 + 0.65 * puff**0.5) - 0.022 * dimple
        front = [[V(a * wide / 2 * (1 - crown * b**6 * abs(a)), b * long + crown * 0.5 * b**4 * (1 - a * a) * long, height(a, b)) for a in u] for b in v]
        body.patch("velvet", place(np.array(front)), np.stack(np.meshgrid(u * 0.3, v * 0.6), -1))
        back = [[p * V(1, 1, -0.25 if fine else 0) for p in row] for row in front]
        body.patch("velvet" if not fine else "dark", place(np.array(back)), flip=True)

    buttons = [(x, y) for y in (0.35, 0.65) for x in (-0.45, 0.0, 0.45)]
    cushion(0.52, 0.66, 0.085, 0.18, lambda p: turned(p, pitch=-0.16, at=(0, 0.42, -0.02)), buttons)
    cushion(0.5, 0.44, 0.09, 0.0, lambda p: turned(p, pitch=-np.pi / 2 + 0.1, at=(0, 0.4, 0.44)) * V(1, 1, 1), buttons)
    for s in (-1, 1):
        if fine:
            body.tube("dark", curve([(s * 0.29, 0, 0.1), (s * 0.29, 0.3, 0.08), (s * 0.29, 0.58, 0.1)], 5), 0.035, 6, caps=False)
            body.box("velvet", (0.065, 0.045, 0.36), (s * 0.29, 0.62, 0.17), pitch=0.05, tile=0.8, skip="u")
            body.lathe("gilt", [(0.034, 0), (0.03, 0.012), (0.005, 0.016)], (s * 0.29, 0.61, 0.352), 8, pitch=np.pi / 2)
        else:
            body.patch("dark", [[V(s * 0.28, 0, 0.36), V(s * 0.28, 0, -0.02)], [V(s * 0.28, 0.62, 0.36), V(s * 0.28, 0.62, -0.02)]], flip=s < 0)
    if fine:
        body.ball("gilt", (0.04, 0.025, 0.008), (0, 1.03, 0.0), 8, 4)
    return body


def fiddle(long, kind, fine=True):
    """Violin, cello or bass, lying along +y with its face to +z. long is the body."""
    body = Body()
    slope = {"violin": 1.0, "cello": 1.0, "bass": 0.72}[kind]
    deep = {"violin": 0.1, "cello": 0.16, "bass": 0.19}[kind] * long
    edge = curve([(0, 0), (0.2, 0.01), (0.295, 0.1), (0.29, 0.24), (0.2, 0.36), (0.155, 0.46), (0.175, 0.56), (0.232, 0.62), (0.225, 0.76 if slope == 1 else 0.7), (0.15, 0.93 if slope == 1 else 0.85), (0.055, 0.985), (0, 1)], 22 if fine else 14)
    w, y = np.maximum(edge[:, 0], 0) * long, edge[:, 1] * long
    across = np.linspace(-1, 1, 9 if fine else 7)
    lift = lambda s, ww: 0.045 * long * (1 - s**2) ** 0.8 * np.minimum(1, ww / (0.12 * long))
    for sign in (1, -1):
        face = np.stack([np.stack([s * w, y, sign * (deep / 2 + lift(s, w))], -1) for s in across], 1)
        body.patch("varnish", face, face[..., :2] / long * V(1.2, 1.0)[None, None, :2], flip=sign < 0)
    ribs = [np.stack([s * w * 0.965, y, np.full_like(y, z)], -1) for s in (1,) for z in (deep / 2, -deep / 2)]
    body.patch("varnish", ribs, flip=False)
    body.patch("varnish", [r * V(-1, 1, 1) for r in ribs], flip=True)
    # Neck, fingerboard, scroll and pegs.
    neck, top = {"violin": 0.37, "cello": 0.38, "bass": 0.55}[kind] * long, deep / 2 + 0.05 * long
    body.box("dark", (0.075 * long, neck + 0.42 * long, 0.022 * long), (0, long + (neck - 0.42 * long) / 2, top + 0.02 * long), pitch=0.045, skip="u")
    body.tube("varnish", [(0, long * 0.97, deep * 0.15), (0, long + neck * 0.5, top - 0.02 * long), (0, long + neck, top - 0.02 * long)], np.array([0.05, 0.032, 0.03]) * long, 7)
    t = np.linspace(0, 4.4, 15 if fine else 8)
    head = V(0, long + neck, top - 0.03 * long)
    scroll = np.concatenate([[head, head + V(0, 0.15, -0.04) * long], [head + V(0, 0.27 + 0.052 * (1 - q / 6) * np.cos(q + 3.6), -0.05 + 0.055 * (1 - q / 6) * np.sin(q + 3.6)) * long for q in t]])
    body.tube("varnish", scroll, np.concatenate([[0.032, 0.03], np.linspace(0.028, 0.013, len(t))]) * long, 7 if fine else 5)
    for i in range(4):
        s = 1 if i % 2 else -1
        peg = ("brass", [(0.006, 0), (0.006, 0.08), (0.03, 0.085), (0.03, 0.11)]) if kind == "bass" else ("dark", [(0.007, -0.05), (0.01, 0.06), (0.022, 0.075), (0.018, 0.12)])
        body.lathe(*peg, head + V(0, 0.05 + i * 0.045, -0.03) * long, 6, roll=-s * np.pi / 2)
    bridge = deep / 2 + 0.115 * long
    body.box("plaster", (0.12 * long, 0.012 * long, 0.075 * long), (0, 0.42 * long, deep / 2 + 0.075 * long), skip="b")
    body.box("dark", (0.07 * long, 0.27 * long, 0.02 * long), (0, 0.17 * long, deep / 2 + 0.06 * long), pitch=-0.12, skip="b")
    for i in range(4):
        x = (i - 1.5) * 0.016 * long
        body.tube("steel", [(x * 1.1, 0.3 * long, deep / 2 + 0.085 * long), (x * 1.6, 0.42 * long, bridge), (x * 0.8, long + neck, top + 0.035 * long)], 0.0022 * long if kind != "violin" else 0.003 * long, 3, caps=False)
    for s in (-1, 1):
        f = curve([(0.07, 0.52), (0.055, 0.5), (0.08, 0.46), (0.115, 0.4), (0.14, 0.36), (0.125, 0.335), (0.11, 0.35)], 9) * long
        z = deep / 2 + 0.037 * long + 0.003
        body.patch("black", [np.stack([s * (f[:, 0] + d * long), f[:, 1], np.full(9, z)], -1) for d in (-0.008, 0.008)], flip=s > 0)
    if kind != "violin":
        body.tube("steel", [(0, 0.02 * long, 0), (0, -0.2 * long, 0)], 0.007, 6)
    return body


def bow(long=0.74):
    body = Body()
    t = np.linspace(0, 1, 8)
    body.tube("dark", np.stack([np.zeros(8), t * long, 0.012 - 0.03 * np.sin(np.pi * t)], -1), 0.0045, 5)
    body.box("plaster", (0.009, long * 0.94, 0.0015), (0, long * 0.51, 0.026))
    body.box("dark", (0.013, 0.05, 0.026), (0, 0.06, 0.015))
    body.box("dark", (0.01, 0.018, 0.03), (0, long - 0.005, 0.016))
    return body


def chair():
    """Bent black wood. Faces +z."""
    body = Body()
    for s in (-1, 1):
        body.tube("dark", [(s * 0.19, 0, 0.19), (s * 0.18, 0.45, 0.17)], 0.015, 5, caps=False)
        body.tube("dark", curve([(s * 0.2, 0, -0.24), (s * 0.18, 0.45, -0.19), (s * 0.185, 0.88, -0.27)], 5), 0.015, 5)
        body.tube("dark", [(s * 0.185, 0.2, 0.18), (s * 0.19, 0.2, -0.21)], 0.009, 5, caps=False)
    a = np.linspace(-1, 1, 7)
    for low, high in ((0.62, 0.7), (0.76, 0.9)):
        rows = [np.stack([a * 0.19, np.full(7, y), -0.2 - 0.09 * (y - 0.45) / 0.4 - 0.035 * (1 - a * a) + d], -1) for y, d in ((low, 0), (high, 0), (high, 0.014), (low, 0.014))]
        body.patch("dark", rows + rows[:1], flip=False)
    n = np.linspace(-1, 1, 5)
    top = [[V(x * 0.215 * (1 - 0.08 * z * z), 0.455 + 0.035 * (1 - x**4) * (1 - z**4), z * 0.2) for x in n] for z in n[::-1]]
    body.patch("velvet", top, np.stack(np.meshgrid(n * 0.2, n * 0.2), -1))
    body.box("dark", (0.42, 0.03, 0.4), (0, 0.44, 0))
    return body


def stand():
    body = Body()
    body.lathe("brass", [(0.03, 0.1), (0.022, 0.2), (0.016, 0.24), (0.013, 0.78), (0.022, 0.8), (0.022, 0.84), (0.01, 0.86), (0.009, 1.12)], sides=6)
    for i in range(3):
        a = i / 3 * TAU + 0.5
        body.tube("brass", curve([(0, 0.24, 0), (np.sin(a) * 0.12, 0.2, np.cos(a) * 0.12), (np.sin(a) * 0.24, 0.035, np.cos(a) * 0.24), (np.sin(a) * 0.29, 0.02, np.cos(a) * 0.29)], 5), 0.011, 5, caps=False)
        body.ball("dark", 0.018, (np.sin(a) * 0.29, 0.014, np.cos(a) * 0.29), 5, 2)
    tilt = dict(pitch=-0.42, at=(0, 1.17, 0))
    desk = Body()
    w, h = 0.29, 0.19
    # Lyre work behind the page.
    desk.tube("brass", [(-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0)], 0.008, 5, closed=True)
    for s in (-1, 1):
        desk.tube("brass", curve([(0, -h, 0), (s * 0.14, -0.1, 0), (s * 0.17, 0.02, 0), (s * 0.08, 0.1, 0), (s * 0.13, h, 0)], 7), 0.006, 4, caps=False)
    desk.box("brass", (0.6, 0.012, 0.055), (0, -h, 0.026))
    desk.box("brass", (0.6, 0.02, 0.006), (0, -h + 0.008, 0.052))
    n = np.linspace(-1, 1, 13)
    page = lambda lift: [np.stack([n * 0.265, np.full(13, y), 0.012 + lift + 0.014 * np.abs(np.sin(n * np.pi)) ** 0.8], -1) for y in (-0.175, 0.175)]
    desk.patch("page", page(0.002))
    body.add(desk, **tilt)
    return body


def timpani():
    """Copper, calfskin, and a pedal."""
    body, r = Body(), 0.36
    t = np.linspace(0.12, 1, 11)
    body.lathe("copper", [(r * np.sin(np.pi / 2 * q) ** 0.7, 0.33 + 0.44 * (1 - np.cos(np.pi / 2 * q))) for q in t], sides=28)
    body.lathe("copper", [(0.001, 0.33), (0.1, 0.335)], sides=12)
    body.lathe("brass", [(r, 0.75), (r + 0.03, 0.755), (r + 0.032, 0.79), (r + 0.008, 0.8), (r + 0.004, 0.79)], sides=28)
    body.lathe("skin", [(r + 0.008, 0.785), (r * 0.8, 0.79), (r * 0.4, 0.791), (0.001, 0.791)], sides=28)
    for i in range(8):
        a = i / 8 * TAU
        p = V(np.sin(a), 0, np.cos(a))
        body.tube("steel", [p * (r + 0.035) + V(0, 0.8, 0), p * (r + 0.02) + V(0, 0.56, 0)], 0.007, 5)
        body.box("steel", (0.035, 0.012, 0.012), p * (r + 0.035) + V(0, 0.81, 0), a)
    for i in range(4):
        a = i / 4 * TAU + 0.4
        p = V(np.sin(a), 0, np.cos(a))
        body.tube("steel", curve([p * (r + 0.02) + V(0, 0.6, 0), p * (r - 0.02) + V(0, 0.35, 0), p * 0.24 + V(0, 0.12, 0), p * 0.3 + V(0, 0.03, 0)], 7), 0.013, 6)
    body.lathe("steel", [(0.34, 0.0), (0.35, 0.03), (0.3, 0.05), (0.001, 0.06)], sides=20)
    body.box("steel", (0.1, 0.02, 0.26), (0, 0.09, 0.32), pitch=0.35)
    return body


def horn():
    """French horn, resting on its bell beside a chair."""
    body = Body()
    t = np.linspace(0, 1, 9)
    bell = [(0.155 * q**3.2 + 0.012 + 0.02 * q, -0.3 * q) for q in t]
    body.lathe("brass", bell, (0, 0.31, 0), 16)
    body.lathe("brass", [(r - 0.004, y) for r, y in bell[::-1]], (0, 0.31, 0), 16)
    coil = lambda r, z, turns, n: [(np.cos(q) * r - 0.08, 0.34 + np.sin(q) * r, z + 0.006 * q) for q in np.linspace(0, TAU * turns, n)]
    body.tube("brass", coil(0.135, -0.01, 1.8, 30), np.linspace(0.013, 0.008, 30), 6)
    body.tube("brass", coil(0.085, 0.03, 1.3, 18), 0.0065, 5)
    body.tube("brass", curve([(-0.2, 0.43, 0.02), (-0.27, 0.42, 0.05), (-0.31, 0.5, 0.05)], 7), np.linspace(0.006, 0.004, 7), 6)
    for i in range(3):
        body.lathe("brass", [(0.018, 0), (0.018, 0.06), (0.012, 0.065), (0.006, 0.09), (0.014, 0.093)], (-0.12 + i * 0.045, 0.32, 0.05), 8, pitch=np.pi / 2)
    return body


def trombone():
    """On its peg, bell down."""
    body = Body()
    body.lathe("dark", [(0.02, 0.0), (0.016, 0.28), (0.06, 0.34), (0.075, 0.42)], sides=8)
    for i in range(3):
        a = i / 3 * TAU
        body.tube("dark", [(0, 0.12, 0), (np.sin(a) * 0.18, 0.01, np.cos(a) * 0.18)], 0.009, 5)
    t = np.linspace(0, 1, 12)
    bell = [(0.095 * (1 - q) ** 4 + 0.011, 0.3 + 0.6 * q) for q in t]
    body.lathe("brass", bell, sides=14)
    body.lathe("brass", [(r - 0.003, y) for r, y in bell[::-1]], sides=14)
    bend = [(0.055 - 0.055 * np.cos(q), 0.9 + 0.055 * np.sin(q), 0) for q in np.linspace(0, np.pi, 9)]
    body.tube("brass", bend + [(0.11, 0.42, 0)], 0.0095, 7)
    slide = [(0.11, 0.44, 0), (0.11, 1.16, 0.02)]
    body.tube("brass", slide, 0.0075, 7)
    body.tube("brass", [(0.11, 0.45, 0.085), (0.11, 1.16, 0.105)], 0.0075, 7)
    body.tube("brass", [(0.11, 1.15 + 0.043 * np.sin(q), 0.0625 - 0.0425 * np.cos(q)) for q in np.linspace(0, np.pi, 7)], 0.009, 7)
    for y in (0.5, 0.62):
        body.tube("brass", [(0.11, y, 0.0), (0.11, y, 0.09)], 0.006, 5)
    return body


def harp():
    """Gilt column, carved neck, forty strings. Column toward +x."""
    body = Body()
    body.lathe("gilt", [(0.09, 0.08), (0.095, 0.14), (0.06, 0.18), (0.05, 0.24), (0.042, 0.4), (0.042, 1.5), (0.055, 1.54), (0.045, 1.58), (0.075, 1.66), (0.085, 1.72), (0.05, 1.78), (0.02, 1.8)], (0.42, 0, 0), 14, tile=0.6)
    for i in range(12):
        a = i / 12 * TAU
        body.tube("gilt", [(0.42 + np.sin(a) * 0.043, 0.42, np.cos(a) * 0.043), (0.42 + np.sin(a) * 0.043, 1.48, np.cos(a) * 0.043)], 0.006, 4, caps=False)
    neck = curve([(0.4, 1.7, 0), (0.24, 1.72, 0), (0.1, 1.56, 0), (-0.06, 1.42, 0), (-0.22, 1.44, 0), (-0.36, 1.36, 0), (-0.4, 1.24, 0)], 20)
    body.tube("gilt", neck, np.interp(np.linspace(0, 1, 20), [0, 0.5, 0.9, 1], [0.05, 0.036, 0.05, 0.03]), 8)
    foot, head = V(0.32, 0.14, 0), V(-0.4, 1.32, 0)
    way = unit(head - foot)
    side = unit(np.cross(way, [0, 0, 1]))
    a = np.linspace(0, np.pi, 9)
    rows = []
    for t in np.linspace(0, 1, 8):
        r = 0.17 - 0.115 * t
        rows.append(foot + (head - foot) * t - side * (np.sin(a) * r * 0.8)[:, None] + V(0, 0, 1) * (np.cos(a) * r)[:, None])
    shape = np.array(rows)
    if np.cross(shape[0, 1] - shape[0, 0], shape[1, 0] - shape[0, 0]) @ (shape[0, 4] - (shape[0, 0] + shape[0, 8]) / 2) < 0:
        shape = shape[:, ::-1]
    body.patch("varnish", shape, np.stack(np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 2, 8)), -1))
    body.patch("varnish", [[r[-1], r[0]] for r in shape], [[[0, t], [0.5, t]] for t in np.linspace(0, 2, 8)])
    for i in range(36):
        t = (i + 1.5) / 38
        low = foot + (head - foot) * (0.06 + 0.9 * t) + side * 0.004
        high = neck[int(np.clip(2 + t * 16, 0, 19))]
        frac = 2 + t * 16 - int(2 + t * 16)
        high = high + (neck[min(19, int(3 + t * 16))] - high) * frac
        body.tube("steel" if i % 7 else "velvet", [low, high], 0.0016, 3, caps=False)
    body.box("gilt", (0.52, 0.09, 0.3), (0.32, 0.05, 0))
    for sx in (0.1, 0.54):
        for sz in (-0.13, 0.13):
            body.ball("gilt", (0.05, 0.03, 0.04), (sx, 0.02, sz), 7, 4)
    return body


def podium():
    """Two steps, a brass rail, a desk, and the baton lying across the score. Faces +z, toward the orchestra."""
    body = Body()
    for w, d, y0, y1, dz in ((1.5, 1.3, 0, 0.14, -0.05), (1.2, 1.05, 0.14, 0.28, 0.05)):
        body.box("dark", (w, y1 - y0 - 0.02, d), (0, (y0 + y1) / 2 - 0.01, dz), skip="ut")
        body.box("gilt", (w + 0.03, 0.02, d + 0.03), (0, y1 - 0.01, dz), skip="ut")
        body.box("carpet", (w + 0.02, 0.012, d + 0.02), (0, y1, dz), tile=1, skip="ufblr")
    for x in (-0.55, 0, 0.55):
        body.lathe("brass", [(0.035, 0.28), (0.03, 0.3), (0.014, 0.33), (0.014, 1.16), (0.024, 1.19), (0.024, 1.23), (0.008, 1.25)], (x, 0, -0.42), 8)
    for y in (0.75, 1.17):
        body.tube("brass", [(-0.55, y, -0.42), (0.55, y, -0.42)], 0.016, 8)
    desk = stand()
    body.add(desk, yaw=np.pi, at=(0, 0.0, 0.78), size=0.95)
    body.tube("plaster", [(-0.17, 1.12, 0.735), (0.14, 1.145, 0.725)], [0.005, 0.0022], 5)
    body.ball("dark", (0.022, 0.011, 0.011), (-0.18, 1.12, 0.735), 7, 4)
    return body


def curtain():
    """The house curtain, close in front of him, and what stays up round the arch."""
    body = Body()
    n, rows = 233, 9
    x = np.linspace(-7.2, 7.2, n)
    fold = np.sin(x * TAU / 0.42 + 0.6 * np.sin(x * 1.7))
    grid = []
    for k in np.linspace(0, 1, rows):
        y = 0.04 + 6.2 * k
        depth = 0.105 * (1 - 0.25 * k)
        grid.append(np.stack([x + 0.03 * np.sin(x * 7 + k * 3), np.full(n, y) + (1 - k) ** 6 * 0.03 * np.sin(x * 5), depth * fold + 0.02 * np.sin(x * 3 + k * 5)], -1))
    grid = np.array(grid)
    uv = np.stack(np.meshgrid(x * 0.9, np.linspace(0, 3.4, rows)), -1)
    hem = 0.34
    body.patch("velvet", grid, uv)
    low = grid[0]
    body.patch("gilt", [low * V(1, 0, 1) + V(0, y, z) for y, z in ((hem, 0.012), (hem + 0.07, 0.014))], np.stack(np.meshgrid(x, [0, 0.1]), -1), flip=False)
    body.patch("fringe", [low * V(1, 0, 1) + V(0, y, 0.016) for y in (0.015, hem)], np.stack(np.meshgrid(x * 4, [0, 1]), -1))
    dress = Body()
    swags = 7
    for i in range(swags):
        # Each swag hangs from two points and falls in folds that follow its own curve.
        x0, x1 = -ARCH_HALF - 0.3 + (2 * ARCH_HALF + 0.6) * i / swags, -ARCH_HALF - 0.3 + (2 * ARCH_HALF + 0.6) * (i + 1) / swags
        t = np.linspace(0, 1, 17)
        rows_ = []
        for k in np.linspace(0, 1, 9):
            sag = 0.25 + 1.0 * k
            line = np.stack([x0 + (x1 - x0) * t, SPRING + (CROWN - SPRING) * np.sqrt(np.clip(1 - ((x0 + (x1 - x0) * t) / (ARCH_HALF + 0.4)) ** 2, 0, 1)) * 0.98 + 0.4 - sag * (1 - (2 * t - 1) ** 2) - 0.15 * k, ARCH_Z - 0.25 + 0.12 * np.sin(k * 24) * np.sin(np.pi * t) ** 0.5 + 0.12 * k], -1)
            rows_.append(line)
        dress.patch("velvet", rows_[::-1], np.stack(np.meshgrid(t * 2, np.linspace(0, 1.2, 9)), -1))
        end = np.array(rows_[-1])
        dress.patch("fringe", [end + V(0, -0.2, 0.01), end], np.stack(np.meshgrid(t * 10, [0, 1]), -1))
    for s in (-1, 1):
        u, k = np.linspace(0, 1, 33), np.linspace(0, 1, 13)
        rows_ = []
        for q in k:
            y = STEPS[-1][1] + (SPRING + 2.4 - STEPS[-1][1]) * q
            pinch = np.exp(-(((y - 1.1) / 0.9) ** 2))
            wide = 1.5 - 1.05 * pinch
            rows_.append(np.stack([s * (ARCH_HALF + 0.35 - wide * u), np.full(33, y), ARCH_Z - 0.35 + (0.1 - 0.05 * pinch) * np.sin(u * TAU * 5)], -1))
        dress.patch("velvet", rows_, np.stack(np.meshgrid(u * 1.6, k * 4), -1), flip=s > 0)
        dress.tube("gilt", curve([(s * (ARCH_HALF + 0.4), 1.2, ARCH_Z - 0.3), (s * (ARCH_HALF - 0.12), 1.0, ARCH_Z - 0.16), (s * (ARCH_HALF - 0.14), 0.98, ARCH_Z - 0.3)], 7), 0.04, 7)
        dress.lathe("gilt", [(0.02, 0), (0.05, 0.05), (0.07, 0.1), (0.03, 0.15)], (s * (ARCH_HALF - 0.1), 0.8, ARCH_Z - 0.14), 8)
        dress.lathe("fringe", [(0.09, -0.3), (0.05, 0.02)], (s * (ARCH_HALF - 0.1), 0.8, ARCH_Z - 0.14), 10)
    return body, dress


def wing():
    """What stands in the dark beside a stage: ropes, a bucket of sand, one red lamp."""
    ropes, bucket, lamp = Body(), Body(), Body()
    ropes.box("parquet", (0.12, 1.25, 0.1), (-0.44, 0.62, 0)), ropes.box("parquet", (0.12, 1.25, 0.1), (0.44, 0.62, 0))
    ropes.box("parquet", (1.1, 0.1, 0.13), (0, 1.0, 0.01)), ropes.box("parquet", (1.1, 0.1, 0.13), (0, 0.42, 0.01))
    for i in range(5):
        x = (i - 2) * 0.19
        ropes.lathe("steel", [(0.012, 0.86), (0.014, 1.08), (0.02, 1.1), (0.022, 1.16), (0.01, 1.19)], (x, 0, 0.07), 7)
        sway = 0.02 * np.sin(i * 2.1)
        ropes.tube("rope", curve([(x, 1.02, 0.09), (x + 0.01, 1.3, 0.06), (x + sway, 3.0, 0.02), (x, 6.2, 0)], 9), 0.013, 6, caps=False)
        for k in range(4):
            wide, drop = 0.045 + 0.008 * k, 0.2 + 0.05 * k + 0.05 * (i % 2)
            loop = [(x + np.sin(a) * wide, 1.02 - drop + np.cos(a) * drop, 0.1 + 0.012 * k + 0.006 * np.sin(3 * a)) for a in np.linspace(0, TAU, 15)[:-1]]
            ropes.tube("rope", loop, 0.012, 5, closed=True)
    pail = [(0.105, 0), (0.15, 0.27)]
    bucket.lathe("red", pail, sides=18)
    bucket.lathe("red", [(0.147, 0.27), (0.108, 0.2)], sides=18)
    bucket.lathe("steel", [(0.15, 0.262), (0.158, 0.27), (0.15, 0.28)], sides=18)
    bucket.lathe("rope", [(0.128, 0.225), (0.08, 0.245), (0.001, 0.25)], sides=18)
    bucket.tube("steel", [(np.cos(a) * 0.152, 0.262 + np.sin(a) * 0.17, 0) for a in np.linspace(0, np.pi, 13)], 0.005, 5)
    lamp.lathe("steel", [(0.07, 0), (0.075, 0.02), (0.05, 0.05), (0.045, 0.07)], sides=12)
    lamp.lathe("lens", [(0.043, 0.07), (0.05, 0.12), (0.04, 0.18), (0.001, 0.2)], sides=12)
    for i in range(4):
        a = i / 4 * TAU
        lamp.tube("steel", [(np.sin(a) * r, y, np.cos(a) * r) for r, y in ((0.056, 0.05), (0.064, 0.12), (0.05, 0.2), (0.0, 0.23))], 0.004, 4, caps=False)
    return {"ropes": ropes, "bucket": bucket, "lamp": lamp}


def small():
    out = {}
    sign = Body()
    sign.box("dark", (1.15, 0.5, 0.12))
    sign.patch("exit", [[V(-0.53, -0.21, 0.063), V(0.53, -0.21, 0.063)], [V(-0.53, 0.21, 0.063), V(0.53, 0.21, 0.063)]])
    out["hall-exit"] = {"sign": sign}
    bulb = Body()
    bulb.box("parquet", (0.6, 0.04, 0.07), (0, 0.02, 0)), bulb.box("parquet", (0.07, 0.04, 0.6), (0, 0.05, 0))
    bulb.lathe("steel", [(0.04, 0.07), (0.018, 0.1), (0.014, 0.16), (0.014, 1.62), (0.026, 1.64), (0.026, 1.71), (0.02, 1.72)], sides=10)
    bulb.tube("dark", curve([(0.02, 1.62, 0), (0.05, 1.1, 0.01), (0.03, 0.4, -0.01), (0.12, 0.02, 0.1), (0.7, 0.012, 0.5), (1.6, 0.012, 0.35)], 18), 0.006, 5)
    glass = Body()
    glass.lathe("bulb", [(0.016, 1.72), (0.02, 1.75), (0.046, 1.8), (0.052, 1.835), (0.04, 1.87), (0.001, 1.888)], sides=14)
    out["hall-bulb"] = {"pole": bulb, "glass": glass}
    programme = Body()
    for s, lift in ((1, 0.0), (-1, 0.05)):
        programme.patch("programme" if s < 0 else "plaster", [[V(-0.07, 0.004 + lift * 0.1, 0.1), V(0.07, 0.004 + lift * 0.1, 0.1)], [V(-0.07, 0.006 + lift, -0.1), V(0.07, 0.006 + lift, -0.1)]])
    out["hall-row-f"] = {"programme": programme}
    rose = Body()
    rose.tube("leaf", curve([(0, 0.0, 0.02), (0.02, 0.012, -0.12), (-0.01, 0.01, -0.3)], 6), 0.004, 4)
    for k in range(9):
        a, r = k * 2.4, 0.01 + 0.0032 * k
        petal = [[V(np.sin(a + u) * (r + 0.012 * v), 0.02 + np.cos(a + u) * (r + 0.012 * v), 0.02 + 0.045 * v - 0.012 * v * v * k / 4) for u in np.linspace(-0.7, 0.7, 4)] for v in np.linspace(0, 1, 3)]
        rose.patch("petal", petal, flip=True)
    for s in (-1, 1):
        rose.patch("leaf", [[V(s * 0.01, 0.012, -0.1 - 0.02 * t), V(s * (0.012 + 0.05 * t), 0.014 + 0.02 * np.sin(t * 3), -0.1 - 0.05 * t + 0.03 * np.sin(np.pi * t))] for t in np.linspace(0, 1, 4)])
    out["hall-roses"] = {"rose": rose, "programme": programme}
    return out


# ------------------------------------------------------------- where it goes

def layout():
    """Instances: x, y, z, yaw, size. Everyone faced the podium until a minute ago."""
    put = {}

    def arc(node, radius, turns, extra=0.0, lift=0.0, size=1.0, shift=0.0):
        for t in turns:
            x, z = PODIUM[0] + np.sin(t) * radius, PODIUM[2] + np.cos(t) * radius
            face = t + np.pi
            x += np.cos(face) * shift
            z -= np.sin(face) * shift
            put.setdefault(node, []).append([x, floor_at(x, z) + lift, z, face + extra + (random.random() - 0.5) * 0.24, size])

    arc("hall-strings/violin", 2.45, (-1.3, -0.85, -0.4))
    arc("hall-strings/violin", 3.25, (-1.4, -1.05, -0.7, -0.35))
    arc("hall-strings/cello", 2.5, (0.85, 1.35))
    arc("hall-strings/cello", 3.3, (0.75, 1.15, 1.5))
    arc("hall-strings/chair", 2.45, (0.05, 0.42))
    arc("hall-strings/chair", 3.25, (0.0, 0.36))
    arc("hall-strings/chair", 4.75, (-1.15, -0.82, -0.5, -0.2, 0.12, 0.44, 0.78, 1.1))
    arc("hall-strings/chair", 6.5, (-1.05, -0.8, -0.56, 0.2, 0.42, 0.64, 0.86))
    arc("hall-stand/stand", 1.8, (-1.08, -0.62, 0.24, 1.1), np.pi)
    arc("hall-stand/stand", 4.05, (-0.98, -0.66, -0.35, -0.04, 0.28, 0.6, 0.94), np.pi)
    arc("hall-stand/stand", 5.75, (-0.92, -0.68, 0.31, 0.53, 0.75), np.pi)
    arc("hall-brass/horn", 6.45, (-1.05, -0.8, -0.56), shift=0.42)
    arc("hall-brass/trombone", 6.35, (0.42, 0.64, 0.86), shift=0.46)
    # Herman's own corner.
    for x, z, yaw, size in ((-2.05, -0.55, 0.5, 0.92), (-2.75, 0.05, 0.8, 1.0), (-3.4, 0.85, 1.1, 1.08)):
        put.setdefault("hall-timpani/drum", []).append([x, 0, z, yaw, size])
    for x, z, yaw in ((4.35, -4.4, -0.6), (5.35, -3.7, -0.85), (6.3, -4.6, -1.0), (6.9, -5.8, -1.3)):
        put.setdefault("hall-bass/bass", []).append([x, floor_at(x, z), z, yaw, 1.0])
    put["hall-harp/harp"] = [[-5.7, floor_at(-5.7, -5.4), -5.4, 0.35, 1.0]]
    put["hall-podium/podium"] = [[0, STEPS[-1][1], PODIUM[2] - 0.35, 0.0, 1.0]]
    put["hall-stand/his"] = [[-1.02, 0, -1.5, 0.42, 1.0]]
    put["hall-wing/ropes"] = [[-1.25, 0, -1.0, 0.45, 1.0]]
    put["hall-wing/lamp"] = [[-0.854, 1.245, -1.191, 0.45, 1.0]]
    put["hall-wing/bucket"] = [[1.05, 0, -1.15, 0.6, 1.0]]
    put["hall-bulb/pole"] = put["hall-bulb/glass"] = [[*BULB, 0.4, 1.0]]
    put["hall-exit/sign"] = [[-11.6, 11.25, -28.6, 0.65, 1.4]]
    roses = []
    for i in range(46):
        x, z = random.normal(0, 1.7), -1.7 - random.random() ** 0.8 * 7.5
        if abs(x) < 0.3 and z > -2.4:
            continue
        roses.append([x, floor_at(x, z) + 0.004, z, random.random() * TAU, 0.9 + random.random() * 0.5])
    put["hall-roses/rose"] = roses[:34]
    put["hall-roses/programme"] = roses[34:]
    return put


def seating():
    """Two aisles, seventeen rows; then a line of chairs in every box. x, y, z, yaw."""
    stalls, boxes = [], []
    for row in range(19):
        z0 = -13.6 - row * 1.02
        for i in range(-14, 15):
            if abs(abs(i) - 5) < 0.6:
                continue
            x = i * 0.6
            z = z0 + x * x / 70 * -1 + 0.3
            if abs(x) > 8.4 - max(0, row - 9) * 0.35:
                continue
            stalls.append([x, -1.95 + max(0, -z - 13) * 0.075, z, -x * 0.03])
    for tier in range(TIERS):
        y, path = TIER_LOW + tier * TIER_RISE, resample(tier_path(tier * 0.5), 0.72)
        into = inward_of(path)
        for p, n in zip(path[1:-1], into[1:-1]):
            q = p - n * 0.85
            boxes.append([q[0], y - 0.02, q[2], np.arctan2(n[0], n[2])])
    return stalls, boxes


def orchestra():
    violin, cello, his = Body(), Body(), stand()
    violin.add(chair()).add(fiddle(0.355, "violin", False), pitch=-np.pi / 2 + 0.03, yaw=0.5, at=(-0.13, 0.52, 0.1)).add(bow(), pitch=-np.pi / 2, yaw=0.15, at=(0.13, 0.505, 0.36))
    cello.add(chair()).add(fiddle(0.75, "cello", False), pitch=-0.12, roll=1.7, yaw=0.12, at=(0.52, 0.225, 0.5)).add(bow(0.71), pitch=-np.pi / 2, yaw=0.3, at=(-0.02, 0.505, 0.34))
    bass = Body().add(fiddle(1.12, "bass"), pitch=-0.12, roll=1.7, yaw=0.0, at=(0.62, 0.335, 0.0))
    return {
        "hall-strings": {"violin": violin, "cello": cello, "chair": chair()},
        "hall-stand": {"stand": stand(), "his": his},
        "hall-timpani": {"drum": timpani()}, "hall-bass": {"bass": bass},
        "hall-brass": {"horn": horn(), "trombone": trombone()}, "hall-harp": {"harp": harp()}, "hall-podium": {"podium": podium()},
    }


def lamp_mesh(lamps):
    """Every glass globe in the building, lit by what lights it: green rings, blue house, red footlights."""
    body = []
    for *p, r, light in lamps:
        ball = Body()
        ball.ball("lamp", r, p, 6, 3)
        points, normals, uv, faces = ball.meshes()["lamp"]
        body.append((points, normals, uv, faces, np.tile(light, (len(points), 1))))
    base, out = 0, [[], [], [], [], []]
    for points, normals, uv, faces, light in body:
        for bag, data in zip(out, (points, normals, uv, faces + base, light)):
            bag.append(data)
        base += len(points)
    return tuple(map(np.concatenate, out))


def build(folder, draft=False):
    from light import Lighting
    folder.mkdir(parents=True, exist_ok=True)
    solid, edge = house()
    galleries, globes, spots = tiers()
    rings, crown = chandelier()
    drop, dress = curtain()
    fixed = {("hall-house", "house"): solid, ("hall-tier", "tiers"): galleries, ("hall-arch", "arch"): arch(), ("hall-curtain", "dress"): dress}
    fixed.update({("hall-chandelier", name): body for name, body in rings.items()})
    props = {(piece, node): body for piece, nodes in {**orchestra(), "hall-wing": wing(), **small()}.items() for node, body in nodes.items()}
    props[("hall-curtain", "drop")] = drop
    props[("hall-seat", "near")], props[("hall-seat", "far")] = seat(True), seat(False)
    put = layout()
    put["hall-curtain/drop"] = [[0, 0, -2.4, 0, 1.0]]
    stalls, boxes = seating()

    rig = Lighting(draft)
    for key, body in fixed.items():
        rig.add(key, body)
    rig.place_seats(props[("hall-seat", "far")], stalls + boxes)
    foot = [(*p, 0.05) for p in edge[1::2] + V(0, 0.07, 0.14)]
    rig.lamps(foot, globes, crown, V(BULB[0], 1.82, BULB[2]))
    baked = rig.bake()
    where = [[*p[:3]] for places in put.values() for p in places]
    probes = rig.probe([V(p[0], p[1] + 0.6, p[2]) for p in where], [V(s[0], s[1] + 0.95, s[2]) for s in stalls + boxes])
    shade = rig.shade(props)

    files = {}
    for (piece, node), body in {**fixed, **props}.items():
        light = baked.get((piece, node)) or shade[(piece, node)]
        files.setdefault(piece, {})[node] = {m: (*mesh, light[m]) for m, mesh in body.meshes().items()}
    glow = [(*p, (1, 0, 0, 0)) for p in foot] + [(*p, (0, 0, 1, 0)) for p in globes]
    files["hall-tier"]["lamps"] = {"lamp": lamp_mesh(glow)}
    for k in range(3):
        ring = lamp_mesh([(*p[:4], (0, 1, 0, 0)) for p in crown if p[4] == k])
        files["hall-chandelier"][f"ring-{k + 1}"]["lamp"] = ring
    counts = {piece: write_glb(folder / f"{piece}.glb", nodes) for piece, nodes in files.items()}

    tidy = lambda rows, digits=3: [[round(float(v), digits) for v in row] for row in rows]
    lit = iter(np.round(probes[0], 3).tolist())
    places = {node: [[*map(lambda v: round(float(v), 3), p), *next(lit)] for p in rows] for node, rows in put.items()}
    seats = [[*a, *map(lambda v: round(float(v), 3), b)] for a, b in zip(tidy(stalls + boxes, 2), probes[1])]
    row_f = min(range(len(stalls)), key=lambda i: abs(stalls[i][0] - 1.2) + abs(stalls[i][2] + 13.6 + 5 * 1.02 - 0.3) * 3)
    s = stalls[row_f]
    places["hall-row-f/programme"] = [[round(float(s[0]), 3), round(float(s[1]) + 0.52, 3), round(float(s[2]) + 0.25, 3), 0.3, 1.0, *seats[row_f][4:]]]
    (folder / "hall-layout.json").write_text(json.dumps({"places": places, "seats": seats, "tiers": spots, "light": rig.scale}, separators=(",", ":")))
    return counts


if __name__ == "__main__":
    out = Path(sys.argv[1])
    counts = build(out, "--draft" in sys.argv)
    for piece, n in sorted(counts.items()):
        print(f"{piece:18}{n:7} triangles {(out / (piece + '.glb')).stat().st_size:9} bytes")
