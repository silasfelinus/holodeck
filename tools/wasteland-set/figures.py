"""The people of the wasteland, modelled in Blender: those who live there, and
those who came up out of Boot Hill.

Everybody faces north (+Y) and stands on the ground, in metres. Who they are and what
they wear is Kind Robots' own: the gamebook's plates, the Showdown's busts and the
portraits of Shifting Lands. Somebody who only stands there is one body; somebody
who shoots is in pieces, each around the joint it turns on (packages/wasteland/
figures.ts has the joints).
"""
import math

import numpy as np

import sculpt
from sculpt import Model, V, shade

# In the order of LOOKS in packages/wasteland/cast.ts.
PLAIN, PLANK, SHINGLE, ADOBE, GLOW, ROCK, IRON, CLOTH = range(8)
INK, BONE, STEEL, LEATHER, STRAW = "#1c1418", "#eadfc4", "#6d6a72", "#6b4630", "#dcb469"
TONIC = "#b4ec1e"


def limb(m, points, radius, color, look=CLOTH, sides=2):
    m.tube(points, radius, color, sides=sides, steps=3, look=look)


def eye(m, at, size, white="#f6efd8", pupil=INK, lid=None, look=(0, 0), glow=False):
    """An eye that looks ahead: white, a dark, and a heavy lid over it."""
    x, y, z = at
    m.ball(at, (size, size * 0.6, size), INK, detail=2); m.ball((x, y + size * 0.1, z), (size * 0.84, size * 0.56, size * 0.8), white, glow, detail=2)
    m.ball((x + look[0] * size, y + size * 0.32, z + look[1] * size), (size * 0.34, size * 0.22, size * 0.42), pupil, detail=1)
    if lid:
        s = 1 if x > 0 else -1
        m.box((x, y + size * 0.18, z + size * 0.36), (size * 1.15, size * 0.6, size * 0.44), lid, turn=(0, -s * 0.30, 0), bevel=size * 0.12, triangles=44)


def stetson(m, at, size, color, band, lean=0.0, brim=1.0, tall=1.0, torn=0.0):
    x, y, z = at
    curl = lambda a, i: (0.02 * math.sin(a * 5) * torn * size * 6 if i in (1, 2) else 0, (0.10 * size * abs(math.sin(a)) ** 3 - 0.04 * size * math.cos(a) ** 2 if i in (1, 2) else 0) + (0.03 * size * math.sin(a * 7) * torn if i == 1 else 0))
    r = size * 0.5
    m.lathe([(r * 0.5, -0.02 * size), (r * 1.75 * brim, 0.0), (r * 1.75 * brim, 0.03 * size), (r * 0.98, 0.06 * size)], color, at=at, around=22, wave=curl, look=CLOTH, smooth=60)
    pinch = lambda a, i: (-0.12 * size * max(0, math.cos(a)) ** 3 * (i >= 2), -0.09 * size * (i == 4) * abs(math.cos(a)))
    m.lathe([(r * 0.99, 0.02 * size), (r * 0.96, 0.2 * size * tall), (r * 0.90, 0.38 * size * tall), (r * 0.62, 0.50 * size * tall), (0, 0.42 * size * tall)], color, at=at, around=18, wave=pinch, look=CLOTH, smooth=60)
    m.lathe([(r * 1.0, 0.05 * size), (r * 1.04, 0.11 * size), (r * 1.0, 0.17 * size)], band, at=at, around=18, smooth=70)


def boots(m, spread, color, size=1.0, out=0.12, knee=None, trousers=None, y=0.0):
    """Legs to the hip, when there are trousers to see."""
    for s in (-1, 1):
        x = s * spread
        m.blob([((x + s * 0.02, y + 0.06 * size, 0.06 * size), 0.075 * size, (0.95, 1.8, 0.8)), ((x, y - 0.02, 0.13 * size), 0.075 * size, (1, 1, 1.3))], color, 0.035 * size, 130)
        m.box((x + s * 0.02, y + 0.03 * size, 0.012), (0.12 * size, 0.29 * size, 0.024), INK, bevel=0.008)
        if knee:
            limb(m, [(x, y - 0.02, 0.15 * size), (x + s * out * 0.2, y + 0.02, knee * 0.55), (x * 0.8, y, knee)], [0.072 * size, 0.082 * size, 0.10 * size], trousers)


def hand(m, at, size, color):
    x, y, z = at
    m.blob([(at, size, (0.85, 1.1, 1)), ((x, y + size * 0.7, z - size * 0.15), size * 0.6), ((x + size * 0.45, y + size * 0.35, z + size * 0.5), size * 0.36)], color, size * 0.42, 90)


def coat(m, outline, color, split=0.0, around=18, folds=6, torn=0.0, at=(0, 0, 0), look=CLOTH):
    """A long coat from its hem up; `split` opens it at the front."""
    n = len(outline)
    def wave(a, i):
        low = max(0.0, 1 - i / (n - 2))
        front = max(0.0, math.cos(a)) ** 6
        return (0.028 * math.sin(a * folds + i) * low * 1.4 - split * front * low, (0.05 * math.sin(a * 9 + 1) + 0.05 * math.sin(a * 4)) * torn if i <= 1 else 0)
    m.lathe(outline, color, at=at, around=around, wave=wave, look=look, smooth=70)


def scarf(m, z, r, color, y=0.0, tail=0.0, side=1):
    m.lathe([(r * 0.72, z - 0.05), (r * 1.12, z - 0.035), (r * 1.16, z + 0.03), (r * 0.86, z + 0.07)], color, at=(0, y, 0), around=14, wave=lambda a, i: (0.018 * math.sin(a * 5 + i), 0.018 * math.sin(a * 3)), look=CLOTH, smooth=80)
    if tail:
        m.lathe([(0.0, -tail), (r * 0.42, -tail * 0.45), (r * 0.7, 0), (0, 0.02)], color, at=(side * 0.02, y + r * 0.92, z - 0.02), around=6, look=CLOTH, smooth=80)


def revolver(m, at, size=1.0, turn=(0, 0, 0)):
    """Pointing north."""
    x, y, z = at; s = size
    m.box((x, y + 0.13 * s, z + 0.035 * s), (0.03 * s, 0.22 * s, 0.034 * s), STEEL, look=IRON, bevel=0.004)
    m.lathe([(0, -0.045 * s), (0.034 * s, -0.045 * s), (0.034 * s, 0.045 * s), (0, 0.045 * s)], shade(STEEL, 0.7), around=8, look=IRON, smooth=30)
    p, n, f, c, l, on = m.pieces.pop(); m.pieces.append((np.stack([p[:, 0] + x, p[:, 2] + y, -p[:, 1] + z + 0.03 * s], 1), np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1), f, c, l, on))
    m.box((x, y - 0.055 * s, z - 0.03 * s), (0.032 * s, 0.05 * s, 0.13 * s), LEATHER, turn=(0.35, 0, 0), look=PLANK, bevel=0.006); m.box((x, y - 0.06 * s, z + 0.06 * s), (0.014 * s, 0.03 * s, 0.04 * s), STEEL, look=IRON)


# --- those who live there -------------------------------------------------------------
def zuzu():
    """Short, grey, wide as he is high. He sits by the fire with his sword across his back, and is not amused."""
    m, fur, poncho = Model(), "#7f8790", "#8a5636"
    # He sits on his heels: a broad base in brown, and the poncho like a tent over it.
    m.blob([((-0.24, 0.16, 0.12), 0.17, (1.0, 1.7, 0.8)), ((0.24, 0.16, 0.12), 0.17, (1.0, 1.7, 0.8)), ((0, -0.08, 0.16), 0.26, (1.3, 1, 0.8))], "#5c4030", 0.07, 260, look=CLOTH)
    for s in (-1, 1):
        m.blob([((s * 0.20, 0.46, 0.055), 0.075, (1.1, 1.3, 0.8))], fur, 0.04, 60)
    coat(m, [(0.40, 0.16), (0.42, 0.20), (0.36, 0.38), (0.29, 0.54), (0.20, 0.65), (0.10, 0.68)], poncho, around=26, folds=7)
    # The zigzag that everybody knows him by.
    for z0, r0, high, color in ((0.27, 0.412, 0.045, "#e2802c"), (0.42, 0.352, 0.032, "#e8b25a")):
        ring = [(math.sin(a) * (r0 + 0.012 - (k % 2) * high * 0.5), math.cos(a) * (r0 + 0.012 - (k % 2) * high * 0.5), z0 + (high if k % 2 else -high)) for k, a in enumerate(np.linspace(0, math.tau, 29)[:-1])]
        m.tube(ring, 0.013, color, sides=0, closed=True, steps=1)
    scarf(m, 0.665, 0.20, "#e07a24", tail=0.22)
    # A head like a boulder, with the ears of a much sillier animal.
    m.blob([((0, 0.0, 0.88), 0.235, (1.18, 1.0, 0.95)), ((-0.13, 0.12, 0.80), 0.12), ((0.13, 0.12, 0.80), 0.12), ((0, 0.13, 0.76), 0.11)], fur, 0.055, 460)
    for s in (-1, 1):
        m.blob([((s * 0.31, -0.01, 0.93), 0.125, (1, 0.55, 1.05)), ((s * 0.38, 0.0, 0.88), 0.07, (1, 0.6, 1))], shade(fur, 0.92), 0.045, 170)
        m.blob([((s * 0.32, 0.045, 0.92), 0.078, (1, 0.45, 1.1))], "#d9d2cc", 0.035, 70)
        eye(m, (s * 0.105, 0.225, 0.895), 0.088, white="#f2ecdc", lid=shade(fur, 0.82), look=(-s * 0.08, -0.05))
        m.box((s * 0.105, 0.262, 0.955), (0.12, 0.035, 0.022), INK, turn=(0, -s * 0.42, 0), bevel=0.006)
    m.blob([((0, 0.27, 0.86), 0.055, (0.92, 0.7, 1.5)), ((0, 0.285, 0.82), 0.052, (1.1, 0.7, 1))], "#17131a", 0.022, 150)
    m.tube([(-0.07, 0.245, 0.732), (0, 0.27, 0.745), (0.07, 0.245, 0.732)], 0.009, INK, sides=0, steps=2)
    # The straw hat, wide and going at the edges.
    fray = lambda a, i: (0.02 * math.sin(a * 23) + 0.014 * math.sin(a * 11 + 2) if i in (1, 2) else 0, 0.02 * math.sin(a * 3) if i in (1, 2) else 0)
    m.lathe([(0.17, 0.985), (0.47, 0.945), (0.475, 0.965), (0.21, 1.06), (0.09, 1.135), (0, 1.15)], STRAW, around=40, wave=fray, smooth=60)
    for r, z in ((0.40, 0.985), (0.32, 1.017), (0.135, 1.112)):
        m.lathe([(r - 0.006, z - 0.004), (r, z + 0.007), (r + 0.006, z - 0.006)], shade(STRAW, 0.62), around=30)
    m.lathe([(0.225, 1.052), (0.238, 1.068), (0.19, 1.085)], "#e07a24", around=22)
    # The sword, hilt over the right shoulder, and his hands on his knees.
    a, b = V((0.33, -0.22, 0.98)), V((-0.36, -0.34, 0.16)); d = (b - a).normalized()
    m.tube([a + d * 0.22, (a + b) / 2, b], 0.026, "#241a20", sides=1, steps=1); m.tube([a, a + d * 0.1, a + d * 0.2], 0.022, "#b3322a", sides=1, steps=1); m.ball(a + d * 0.21, (0.095, 0.095, 0.03), "#caa14a", turn=sculpt.aim(d), detail=2, look=IRON)
    for s in (-1, 1):
        limb(m, [(s * 0.29, 0.10, 0.44), (s * 0.33, 0.25, 0.32), (s * 0.23, 0.38, 0.27)], [0.075, 0.07, 0.055], fur, PLAIN); hand(m, (s * 0.215, 0.41, 0.26), 0.06, fur)
    return m


def snouted(m, z, fur, long, high=0.15, wide=1.0, tip=INK, y=0.0, jaw=None):
    """A long head: skull, muzzle, jaw and a nose at the end of it."""
    m.blob([((0, y, z), high, (0.98 * wide, 1.08, 1.02)), ((0, y + long * 0.45, z - high * 0.28), high * 0.66, (0.92 * wide, 1.35, 0.8)), ((0, y + long * 0.85, z - high * 0.36), high * 0.42, (0.95, 1.2, 0.85))], fur, 0.036, 420)
    if jaw:
        m.blob([((0, y + long * 0.45, z - high * 0.72), high * 0.42, (0.9 * wide, 1.7, 0.55))], jaw, 0.032, 120)
    m.ball((0, y + long * 1.12, z - high * 0.2), (0.075, 0.06, 0.055), tip, detail=2)


def coyote():
    """One eye, one hand, a coat that was somebody's once, and he has pulled up a chair."""
    m, fur, green = Model(), "#a8794e", "#59603c"
    # The chair, tipped back on the wall.
    for s in (-1, 1):
        m.tube([(s * 0.2, 0.17, 0.0), (s * 0.2, 0.14, 0.44)], 0.02, LEATHER, sides=0, steps=1, look=PLANK); m.tube([(s * 0.2, -0.24, 0.0), (s * 0.2, -0.2, 0.44), (s * 0.2, -0.3, 0.98)], 0.02, LEATHER, sides=0, steps=2, look=PLANK)
    m.box((0, -0.02, 0.45), (0.46, 0.44, 0.035), LEATHER, look=PLANK, bevel=0.008)
    for z in (0.68, 0.82, 0.94):
        m.box((0, -0.25 - (z - 0.68) * 0.15, z), (0.4, 0.02, 0.06), LEATHER, look=PLANK)
    # Boots out in front of him, crossed.
    limb(m, [(-0.11, 0.05, 0.52), (-0.12, 0.42, 0.50), (0.02, 0.86, 0.16)], [0.10, 0.082, 0.06], "#4b4038"); limb(m, [(0.11, 0.05, 0.52), (0.13, 0.40, 0.46), (0.05, 0.80, 0.10)], [0.10, 0.082, 0.06], "#554a40")
    for x, y, z in ((0.03, 0.93, 0.18), (0.06, 0.87, 0.09)):
        m.blob([((x, y, z), 0.068, (0.9, 1.0, 1.9)), ((x, y - 0.03, z + 0.08), 0.05)], "#3d2c22", 0.032, 110)
    # A coat with its hem in ribbons, and rags under it.
    coat(m, [(0.33, 0.30), (0.33, 0.36), (0.27, 0.56), (0.25, 0.80), (0.27, 1.02), (0.17, 1.16), (0.08, 1.18)], green, split=0.05, folds=5, torn=1.2, at=(0, -0.05, 0))
    m.blob([((0, 0.10, 0.88), 0.17, (0.8, 0.7, 1.4))], "#b9a88c", 0.06, 90, look=CLOTH)
    for x, z, c in ((-0.17, 0.72, "#7a6a48"), (0.19, 0.56, "#8a4a34")):
        m.box((x, 0.165, z), (0.11, 0.03, 0.10), c, turn=(0.1, 0.2, -x * 2), look=CLOTH, bevel=0.01)
    scarf(m, 1.16, 0.135, "#7c2f2a", y=-0.03, tail=0.16)
    # The left hand has a cup in it. The right is a bandage, and stays in his lap.
    limb(m, [(-0.24, -0.03, 1.05), (-0.36, 0.12, 0.84), (-0.26, 0.32, 0.92)], [0.085, 0.075, 0.062], green); hand(m, (-0.25, 0.37, 0.94), 0.052, fur); m.lathe([(0, 0), (0.036, 0), (0.042, 0.10), (0.034, 0.10), (0.03, 0.05)], STEEL, at=(-0.25, 0.41, 0.93), around=10, look=IRON)
    limb(m, [(0.24, -0.03, 1.05), (0.33, 0.10, 0.80), (0.15, 0.24, 0.68)], [0.085, 0.075, 0.062], green); m.blob([((0.11, 0.27, 0.67), 0.062, (1.1, 1, 1))], "#e0d3b8", 0.03, 90, look=CLOTH)
    for k in range(3):
        m.tube([(0.06 + k * 0.03, 0.315, 0.63), (0.08 + k * 0.03, 0.335, 0.67), (0.07 + k * 0.03, 0.31, 0.715)], 0.006, "#a89878", sides=0, steps=1)
    snouted(m, 1.35, fur, 0.21, 0.145, 0.95, y=-0.02, jaw="#d8bb92")
    for s in (-1, 1):
        m.lathe([(0.055, 0), (0.06, 0.05), (0.03, 0.17), (0, 0.24)], shade(fur, 0.86), at=(s * 0.10, -0.06, 1.43), around=8, smooth=80)
    eye(m, (-0.066, 0.105, 1.385), 0.062, white="#f1d684", lid=shade(fur, 0.8)); m.ball((0.07, 0.108, 1.385), (0.085, 0.045, 0.08), INK, detail=2); m.tube([(-0.11, 0.04, 1.47), (0.05, 0.10, 1.42), (0.15, 0.0, 1.36)], 0.009, INK, sides=0, steps=2)
    m.tube([(0.03, 0.27, 1.275), (0.13, 0.33, 1.27)], 0.006, STRAW, sides=0, steps=1)
    stetson(m, (0, -0.03, 1.455), 0.30, "#4a3a2c", "#2b2320", brim=1.05, torn=0.8)
    # Tail, over the side.
    limb(m, [(0.12, -0.2, 0.44), (0.30, -0.28, 0.26), (0.38, -0.20, 0.10)], [0.05, 0.085, 0.03], shade(fur, 0.9), PLAIN)
    return m


def longears(m, z, fur, inner, hat=False, y=0.0, lop=0.0):
    m.blob([((0, y, z), 0.145, (0.98, 1.02, 1.05)), ((-0.06, y + 0.09, z - 0.065), 0.075), ((0.06, y + 0.09, z - 0.065), 0.075), ((0, y + 0.10, z - 0.02), 0.07)], fur, 0.034, 420)
    m.ball((0, y + 0.185, z - 0.02), (0.045, 0.035, 0.03), "#c97b6c", detail=2); m.tube([(0, y + 0.18, z - 0.04), (0, y + 0.178, z - 0.075)], 0.005, INK, sides=0, steps=1)
    m.tube([(-0.045, y + 0.155, z - 0.10), (0, y + 0.172, z - 0.085), (0.045, y + 0.155, z - 0.10)], 0.006, INK, sides=0, steps=2)
    for s in (-1, 1):
        eye(m, (s * 0.085, y + 0.105, z + 0.045), 0.062, white="#3a2418", pupil="#0f0a0a", lid=shade(fur, 0.8)); m.ball((s * 0.078, y + 0.14, z + 0.06), (0.013, 0.01, 0.013), "#ffffff", True, detail=1)
        base = V((s * 0.055, y - 0.02, z + 0.12)); tip = base + V((s * (0.10 + lop), -0.06, 0.40 - lop * 0.5))
        m.tube([base, (base + tip) / 2 + V((s * 0.015, 0, 0.02)), tip], [0.045, 0.062, 0.02], fur, sides=2, steps=4); m.tube([base + V((0, 0.03, 0.06)), (base + tip) / 2 + V((s * 0.012, 0.036, 0.02)), tip + V((-s * 0.01, 0.015, -0.05))], [0.02, 0.036, 0.008], inner, sides=1, steps=3)
        for k in (-1, 1):
            m.tube([(s * 0.07, y + 0.15, z - 0.05), (s * 0.19, y + 0.13, z - 0.045 + k * 0.025)], 0.003, BONE, sides=0, steps=1)


def mags():
    """She runs the place. There is a scattergun within reach, and there always is."""
    m, fur = Model(), "#9d8264"
    coat(m, [(0.27, 0.02), (0.28, 0.10), (0.25, 0.45), (0.19, 0.82), (0.23, 1.02), (0.235, 1.20), (0.15, 1.33), (0.07, 1.36)], "#48617c", folds=9, around=20)
    # The apron, which has had a hard life.
    m.lathe([(0.29, 0.22), (0.262, 0.46), (0.205, 0.82), (0.243, 1.02), (0.235, 1.16)], "#c6ae86", around=20, wave=lambda a, i: (0 if math.cos(a) > 0.25 else -0.05, 0), look=CLOTH, smooth=70)
    for x, z, r in ((-0.09, 0.62, 0.06), (0.10, 0.42, 0.08), (0.03, 0.95, 0.05)):
        m.ball((x, 0.225 - (0.8 - z) * -0.06 if z < 0.8 else 0.235, z), (r, 0.03, r * 1.3), "#8a6a48", detail=1)
    for s in (-1, 1):
        m.tube([(s * 0.10, 0.225, 1.14), (s * 0.12, 0.12, 1.33), (s * 0.10, -0.08, 1.33)], 0.018, LEATHER, sides=0, steps=2)
        limb(m, [(s * 0.21, 0, 1.24), (s * 0.34, 0.05, 1.04), (s * 0.28, 0.27, 1.05)], [0.082, 0.078, 0.06], "#5a7490"); m.lathe([(0.06, 0), (0.072, 0.02), (0.06, 0.05)], "#7a94ac", at=(s * 0.29, 0.22, 1.02), around=10)
        hand(m, (s * 0.255, 0.34, 1.05), 0.05, fur)
    # A glass that she is not really cleaning.
    m.lathe([(0, 0), (0.036, 0), (0.042, 0.11), (0.036, 0.11), (0.03, 0.02)], "#9ec3c0", at=(-0.17, 0.38, 1.03), around=10); m.blob([((0.10, 0.37, 1.05), 0.07, (1.4, 0.7, 0.8))], BONE, 0.035, 80, look=CLOTH)
    scarf(m, 1.36, 0.12, "#9c2f28", tail=0.13)
    longears(m, 1.53, fur, "#d9a088"); m.blob([((0, 0.12, 1.45), 0.07, (1.4, 0.8, 0.8))], "#e5d8bd", 0.03, 80)
    stetson(m, (0, -0.02, 1.635), 0.29, "#5a4632", "#8f2e2a", torn=0.6, tall=0.86); m.box((-0.12, 0.09, 1.72), (0.10, 0.012, 0.12), BONE, turn=(-0.1, -0.2, 0.6))
    return m


def peddler():
    """A hare in the black coat of something nearly holy, holding up the merchandise."""
    m, fur = Model(), "#a58c6a"
    boots(m, 0.10, "#2a2224", knee=0.80, trousers="#4a4038")
    coat(m, [(0.24, 0.42), (0.25, 0.48), (0.21, 0.72), (0.18, 0.95), (0.215, 1.18), (0.20, 1.33), (0.12, 1.42), (0.05, 1.44)], "#2d282e", split=0.09, folds=6, torn=0.3)
    m.blob([((0, 0.095, 1.05), 0.14, (0.9, 0.75, 1.7))], "#6a5648", 0.05, 110, look=CLOTH)
    for k in range(4):
        m.ball((0, 0.205, 0.90 + k * 0.09), (0.02, 0.014, 0.02), "#caa14a", detail=1)
    for s in (-1, 1):
        m.box((s * 0.05, 0.155, 1.40), (0.085, 0.03, 0.06), BONE, turn=(0.5, s * 0.5, 0), look=CLOTH)
    m.tube([(-0.08, 0.10, 1.38), (0, 0.20, 1.24), (0.08, 0.10, 1.38)], 0.006, LEATHER, sides=0, steps=2); m.lathe([(0.0, 0.05), (0.018, 0.045), (0.024, 0.01), (0.034, 0)], "#caa14a", at=(0, 0.215, 1.19), around=10, look=IRON)
    # Up, so that the light comes through it.
    limb(m, [(-0.20, 0, 1.32), (-0.37, 0.10, 1.22), (-0.36, 0.26, 1.52)], [0.078, 0.07, 0.055], "#2d282e"); hand(m, (-0.355, 0.29, 1.58), 0.05, fur)
    m.lathe([(0, 0), (0.052, 0), (0.056, 0.02), (0.056, 0.12), (0.036, 0.145), (0.036, 0.165), (0, 0.165)], TONIC, at=(-0.35, 0.34, 1.60), glow=True, around=12); m.lathe([(0.04, 0.155), (0.042, 0.18), (0, 0.182)], "#caa14a", at=(-0.35, 0.34, 1.60), around=12, look=IRON)
    limb(m, [(0.20, 0, 1.32), (0.33, 0.06, 1.08), (0.24, 0.27, 1.02)], [0.078, 0.07, 0.055], "#2d282e"); hand(m, (0.22, 0.32, 1.03), 0.05, fur)
    longears(m, 1.60, fur, "#c98f78", lop=0.03); m.blob([((0, 0.10, 1.52), 0.075, (1.3, 0.8, 0.8))], "#e8dcc2", 0.03, 80)
    return m


def ash():
    """A crow in a witch's hat. She has already seen how this goes."""
    m, black = Model(), "#262431"
    coat(m, [(0.34, 0.02), (0.34, 0.07), (0.27, 0.38), (0.21, 0.72), (0.24, 0.98), (0.17, 1.14), (0.08, 1.18)], "#3c3a40", folds=8, torn=1.3, around=22)
    # A cape of feathers, layer on layer.
    for row, (z, r, count, long) in enumerate(((0.62, 0.285, 15, 0.24), (0.80, 0.262, 14, 0.24), (0.97, 0.235, 13, 0.23), (1.10, 0.18, 11, 0.20))):
        for k in range(count):
            a = (k + 0.5 * (row % 2)) / count * math.tau
            if math.cos(a) > 0.80:
                continue
            s, c = math.sin(a), math.cos(a); m.tube([(s * (r - 0.05), c * (r - 0.05), z + 0.06), (s * (r + 0.02), c * (r + 0.02), z - long * 0.4), (s * (r + 0.045), c * (r + 0.045), z - long)], [0.042, 0.055, 0.008], black if (k + row) % 3 else "#34324a", sides=0, steps=2)
    m.blob([((0, 0.14, 0.82), 0.16, (0.85, 0.6, 1.9))], "#57505a", 0.06, 100, look=CLOTH)
    m.tube([(math.sin(a) * 0.13, 0.06 + math.cos(a) * 0.15, 1.10 - 0.09 * max(0, math.cos(a))) for a in np.linspace(0, math.tau, 13)[:-1]], 0.013, BONE, sides=0, closed=True, steps=1)
    # Head, and a beak that comes round before she does.
    m.blob([((0, 0.02, 1.28), 0.135, (0.92, 1.05, 1.05)), ((0, 0.10, 1.24), 0.10)], black, 0.034, 300)
    m.tube([(0, 0.12, 1.27), (0, 0.27, 1.26), (0, 0.38, 1.20)], [0.060, 0.044, 0.008], "#3a363e", sides=2, steps=4); m.tube([(0, 0.13, 1.225), (0, 0.26, 1.205), (0, 0.33, 1.185)], [0.042, 0.028, 0.006], "#2b2830", sides=1, steps=3)
    for s in (-1, 1):
        eye(m, (s * 0.085, 0.115, 1.305), 0.058, white="#ffb52e", glow=True, lid=black)
    brim = lambda a, i: (0.03 * math.sin(a * 5) + 0.015 * math.sin(a * 13), 0.045 * math.sin(a * 2 + 0.6) + 0.02 * math.sin(a * 7)) if i in (1, 2) else (0, 0)
    m.lathe([(0.10, 1.375), (0.32, 1.345), (0.32, 1.36), (0.15, 1.41)], "#2a2730", around=26, wave=brim, look=CLOTH, smooth=70)
    m.tube([(0, 0, 1.38), (0.0, -0.02, 1.56), (0.06, -0.05, 1.70), (0.17, -0.08, 1.72)], [0.145, 0.095, 0.05, 0.012], "#2a2730", sides=2, steps=3, look=CLOTH); m.lathe([(0.148, 1.40), (0.156, 1.43), (0.138, 1.46)], "#6b4a7a", around=18)
    # A stick, and claws on it.
    m.tube([(0.36, 0.24, 0.0), (0.34, 0.25, 0.7), (0.37, 0.24, 1.25), (0.33, 0.27, 1.42)], [0.018, 0.022, 0.024, 0.03], LEATHER, sides=1, steps=3, look=PLANK)
    limb(m, [(0.22, 0.02, 1.02), (0.34, 0.08, 0.86), (0.35, 0.22, 0.98)], [0.07, 0.06, 0.035], "#2d2b36", PLAIN)
    for k in range(3):
        m.tube([(0.34, 0.21, 0.96 + k * 0.035), (0.385, 0.265, 0.97 + k * 0.035), (0.33, 0.29, 0.965 + k * 0.035)], [0.014, 0.012, 0.004], "#5a5550", sides=0, steps=2)
    return m


def hester():
    """A badger with a writ. She will wait."""
    m, dark = Model(), "#4c4c50"
    boots(m, 0.12, "#38281f", 1.1, knee=0.72, trousers="#453a33")
    coat(m, [(0.33, 0.24), (0.34, 0.30), (0.29, 0.60), (0.25, 0.88), (0.29, 1.10), (0.27, 1.27), (0.15, 1.38), (0.07, 1.40)], "#6b4a30", split=0.07, folds=6, torn=0.25, around=22)
    m.lathe([(0.262, 0.82), (0.275, 0.85), (0.262, 0.89)], "#33241c", around=20); m.box((0, 0.268, 0.855), (0.09, 0.02, 0.075), "#caa14a", look=IRON, bevel=0.01)
    for s in (-1, 1):
        m.box((s * 0.10, 0.235, 1.18), (0.12, 0.03, 0.22), "#7c583a", turn=(0.2, s * 0.35, -s * 0.3), look=CLOTH, bevel=0.01)
    scarf(m, 1.385, 0.13, "#8f2e2a", tail=0.12)
    m.tube([(-0.30 + 0.07 * math.sin(a), 0.10 + 0.02 * math.cos(a * 2), 0.70 + 0.12 * math.cos(a)) for a in np.linspace(0, math.tau, 11)[:-1]], 0.03, "#b8955a", sides=1, closed=True, steps=2, look=CLOTH)
    # A paper in one hand; the other rests where she can reach.
    limb(m, [(-0.27, 0, 1.24), (-0.38, 0.10, 1.00), (-0.17, 0.30, 1.06)], [0.095, 0.085, 0.07], "#6b4a30"); hand(m, (-0.13, 0.33, 1.07), 0.056, dark); m.box((-0.07, 0.37, 1.13), (0.15, 0.012, 0.20), BONE, turn=(-0.35, 0.15, 0.1))
    limb(m, [(0.27, 0, 1.24), (0.40, 0.03, 0.98), (0.33, 0.17, 0.80)], [0.095, 0.085, 0.07], "#6b4a30"); hand(m, (0.32, 0.21, 0.77), 0.056, dark)
    snouted(m, 1.55, "#e4dccb", 0.17, 0.15, 1.05)
    for s in (-1, 1):
        # Two black stripes, through the eyes and on back.
        m.tube([(s * 0.035, 0.235, 1.505), (s * 0.078, 0.13, 1.575), (s * 0.095, 0.0, 1.66), (s * 0.09, -0.12, 1.62)], [0.022, 0.045, 0.055, 0.05], "#2a272b", sides=1, steps=3); m.ball((s * 0.135, -0.04, 1.65), (0.08, 0.05, 0.08), "#2a272b", detail=2); m.ball((s * 0.138, -0.015, 1.652), (0.045, 0.03, 0.045), "#e4dccb", detail=1)
        m.ball((s * 0.082, 0.163, 1.585), (0.036, 0.02, 0.03), "#f0c050", True, detail=1); m.ball((s * 0.081, 0.175, 1.584), (0.014, 0.01, 0.02), INK, detail=1)
    stetson(m, (0, -0.03, 1.66), 0.31, "#4a3324", "#241a16", brim=1.08)
    return m


def mittens():
    """Sits on the edge of a roof with a boot in his lap. It is not his."""
    m, fur = Model(), "#7d7b7c"
    # The seat is at nought, and his legs hang over.
    limb(m, [(-0.09, 0.0, 0.07), (-0.10, 0.24, 0.06), (-0.10, 0.27, -0.22)], [0.075, 0.062, 0.05], "#5c5a5a"); limb(m, [(0.09, 0.0, 0.07), (0.11, 0.24, 0.06), (0.12, 0.30, -0.20)], [0.075, 0.062, 0.05], "#5c5a5a")
    for x, y, z in ((-0.10, 0.31, -0.29), (0.12, 0.34, -0.27)):
        m.blob([((x, y, z), 0.05, (0.9, 1.7, 0.7))], "#2b282b", 0.025, 80)
    coat(m, [(0.13, 0.02), (0.14, 0.08), (0.125, 0.22), (0.14, 0.36), (0.09, 0.45), (0.04, 0.47)], "#d8ccb0", around=14)
    m.lathe([(0.145, 0.07), (0.14, 0.2), (0.152, 0.36), (0.12, 0.42)], "#6e7a68", around=16, wave=lambda a, i: (-0.05 * max(0, math.cos(a)) ** 8, 0), look=CLOTH, smooth=70)
    limb(m, [(-0.13, 0, 0.40), (-0.22, 0.08, 0.26), (-0.10, 0.21, 0.20)], [0.05, 0.045, 0.032], "#d8ccb0"); limb(m, [(0.13, 0, 0.40), (0.22, 0.08, 0.26), (0.09, 0.22, 0.22)], [0.05, 0.045, 0.032], "#d8ccb0")
    for s in (-1, 1):
        hand(m, (s * 0.075, 0.24, 0.205), 0.036, "#1d1a1e")
    m.blob([((0, 0.25, 0.16), 0.058, (0.9, 1.9, 0.75)), ((0, 0.17, 0.25), 0.055, (0.95, 0.9, 1.6))], "#7a4a2c", 0.028, 160)
    m.blob([((0, 0.0, 0.57), 0.115, (1.12, 1, 0.98)), ((0, 0.09, 0.535), 0.06, (0.9, 1.4, 0.8)), ((-0.08, 0.02, 0.535), 0.06), ((0.08, 0.02, 0.535), 0.06)], fur, 0.028, 380)
    m.ball((0, 0.183, 0.545), (0.042, 0.035, 0.032), INK, detail=2)
    for s in (-1, 1):
        m.tube([(s * 0.02, 0.10, 0.578), (s * 0.075, 0.085, 0.585), (s * 0.135, 0.02, 0.55)], [0.022, 0.042, 0.018], "#1f1c20", sides=1, steps=3); m.tube([(s * 0.02, 0.105, 0.625), (s * 0.075, 0.075, 0.645), (s * 0.13, 0.01, 0.60)], [0.008, 0.02, 0.008], "#e8e2d6", sides=0, steps=2)
        m.ball((s * 0.064, 0.122, 0.592), (0.036, 0.022, 0.036), "#fff3cf", detail=2); m.ball((s * 0.06, 0.135, 0.592), (0.016, 0.01, 0.02), INK, detail=1)
        m.ball((s * 0.105, -0.03, 0.685), (0.085, 0.045, 0.09), "#2b282c", detail=2); m.ball((s * 0.105, -0.01, 0.685), (0.05, 0.03, 0.055), "#d8d0c4", detail=1)
    # The tail, in rings.
    at = [V((0.02, -0.10, 0.06)), V((0.16, -0.16, 0.05)), V((0.30, -0.08, 0.06)), V((0.38, 0.08, 0.0)), V((0.40, 0.17, -0.12)), V((0.41, 0.18, -0.25))]
    for i in range(len(at) - 1):
        m.tube([at[i], (at[i] + at[i + 1]) / 2, at[i + 1]], [0.05 + 0.012 * (i > 0), 0.066, 0.055 - 0.02 * (i == 4)], "#2a272b" if i % 2 else fur, sides=1, steps=1)
    return m


# --- those who came up out of Boot Hill ------------------------------------------------
# Every one in pieces: a body that carries head and hat, an arm with an iron in it that
# points north from the shoulder, and two legs that hang from the hip.
def skull(m, z, y=0.0, size=1.0, glow="#ffb52e", color=BONE, jaw=True):
    s = size
    m.blob([((0, y, z), 0.115 * s, (0.95, 1.12, 1.0)), ((0, y + 0.075 * s, z - 0.06 * s), 0.07 * s, (1.05, 0.8, 0.8))], color, 0.03 * s, 300)
    for k in (-1, 1):
        m.ball((k * 0.047 * s, y + 0.108 * s, z + 0.005 * s), (0.068 * s, 0.045 * s, 0.075 * s), INK, detail=2); m.ball((k * 0.045 * s, y + 0.13 * s, z + 0.002 * s), (0.022 * s, 0.015 * s, 0.022 * s), glow, True, detail=1)
    m.box((0, y + 0.135 * s, z - 0.045 * s), (0.026 * s, 0.03 * s, 0.04 * s), INK, bevel=0.005)
    for k in range(6):
        m.box(((k - 2.5) * 0.019 * s, y + 0.132 * s - abs(k - 2.5) * 0.006 * s, z - 0.092 * s), (0.015 * s, 0.018 * s, 0.032 * s), color, bevel=0.003)
    if jaw:
        m.tube([(-0.075 * s, y + 0.0, z - 0.07 * s), (-0.055 * s, y + 0.095 * s, z - 0.14 * s), (0.055 * s, y + 0.095 * s, z - 0.14 * s), (0.075 * s, y, z - 0.07 * s)], 0.018 * s, color, sides=1, steps=2)


def bony(points, r=0.022, color=BONE):
    return points, [r * 1.35, r * 0.8, r * 1.35], color


def slinger():
    """What is left of a gunslinger, in what is left of his good coat."""
    b, wine = Model(), "#7a2342"
    coat(b, [(0.25, -0.42), (0.26, -0.36), (0.19, 0.0), (0.16, 0.22), (0.215, 0.44), (0.21, 0.55), (0.12, 0.64), (0.05, 0.66)], wine, split=0.10, folds=6, torn=1.2)
    for k in range(4):
        b.tube([(-0.10, 0.10, 0.50 - k * 0.075), (0, 0.175, 0.475 - k * 0.075), (0.10, 0.10, 0.50 - k * 0.075)], 0.013, BONE, sides=0, steps=2)
    b.box((0, 0.13, 0.36), (0.18, 0.05, 0.34), INK); b.lathe([(0.185, -0.03), (0.2, 0.0), (0.185, 0.04)], LEATHER, around=16); b.box((0, 0.195, 0.005), (0.07, 0.02, 0.055), "#caa14a", look=IRON)
    for s in (-1, 1):
        b.box((s * 0.075, 0.155, 0.56), (0.10, 0.03, 0.17), shade(wine, 1.3), turn=(0.15, s * 0.4, 0), look=CLOTH)
    limb(b, [(-0.19, 0, 0.55), (-0.29, 0.02, 0.33), (-0.24, 0.15, 0.17)], [0.07, 0.06, 0.05], wine); b.tube([(-0.24, 0.15, 0.17), (-0.22, 0.2, 0.12)], 0.02, BONE, sides=1, steps=1); hand(b, (-0.21, 0.22, 0.10), 0.035, BONE)
    scarf(b, 0.655, 0.10, "#caa14a", tail=0.14); skull(b, 0.80); stetson(b, (0, -0.01, 0.875), 0.27, "#211a22", wine, torn=1.0)
    a = Model(); limb(a, [(0, 0, 0), (0.02, 0.20, -0.05), (0, 0.40, 0)], [0.07, 0.06, 0.05], wine); a.tube([(0, 0.38, 0), (0, 0.46, 0)], 0.02, BONE, sides=1, steps=1); hand(a, (0, 0.49, 0), 0.036, BONE); revolver(a, (0, 0.55, 0.03), 1.15)
    l = Model(); limb(l, [(0, 0, 0), (0.0, 0.03, -0.32), (0, 0, -0.60)], [0.075, 0.055, 0.05], "#2c2630"); boot(l, "#1f1a1c", -0.80)
    return {"body": b, "arm": a, "leg": l}


def boot(m, color, z, size=1.0):
    m.blob([((0, 0.05 * size, z + 0.05 * size), 0.066 * size, (0.95, 1.9, 0.8)), ((0, -0.02, z + 0.14 * size), 0.064 * size, (1, 1, 1.7))], color, 0.032 * size, 110); m.box((0, 0.03 * size, z + 0.01), (0.105 * size, 0.27 * size, 0.02), INK, bevel=0.006)


def mutant():
    """An outlaw who had a case of the green water. It has gone to his head, his back, and one arm."""
    b, hide, shirt = Model(), "#8aa24a", "#7a5a3c"
    b.blob([((0, 0, 0.12), 0.24, (1.05, 0.95, 0.9)), ((0, 0.02, 0.42), 0.29, (1.2, 0.95, 0.95)), ((0.16, -0.12, 0.66), 0.22, (1, 1, 0.9)), ((-0.18, -0.08, 0.58), 0.17)], shirt, 0.07, 480, look=CLOTH)
    # What came up through the shirt, and is still coming.
    for x, y, z, r in ((0.24, -0.16, 0.82, 0.10), (0.10, -0.27, 0.70, 0.08), (0.31, -0.05, 0.70, 0.07), (-0.10, 0.27, 0.33, 0.05), (-0.17, 0.24, 0.24, 0.035)):
        b.ball((x, y, z), (r * 2, r * 2, r * 1.8), TONIC, True, detail=2)
    b.blob([((0.05, 0.20, 0.26), 0.13, (1.2, 0.6, 1.1))], hide, 0.05, 110)
    b.lathe([(0.235, -0.06), (0.25, -0.02), (0.235, 0.03)], LEATHER, around=18)
    for s in (-1, 1):
        b.tube([(s * 0.12, 0.20, 0.0), (s * 0.16, 0.24, 0.40), (s * 0.13, 0.08, 0.68), (s * 0.12, -0.2, 0.5)], 0.02, LEATHER, sides=0, steps=2)
    # A head that has slid. Three eyes, and none of them agree.
    b.blob([((-0.04, 0.14, 0.74), 0.15, (1.1, 1, 1)), ((-0.05, 0.22, 0.66), 0.11, (1.25, 0.9, 0.7)), ((0.07, 0.14, 0.84), 0.09)], hide, 0.036, 420)
    for x, z, r, c in ((-0.115, 0.77, 0.075, "#fff2c0"), (0.01, 0.79, 0.095, "#ffe27a"), (0.10, 0.87, 0.05, "#fff2c0")):
        eye(b, (x, 0.268, z), r, white=c, lid=shade(hide, 0.8))
    b.tube([(-0.16, 0.25, 0.655), (-0.05, 0.33, 0.62), (0.07, 0.27, 0.665)], [0.012, 0.03, 0.012], INK, sides=1, steps=3)
    for k in range(5):
        b.box((-0.125 + k * 0.042, 0.322 - abs(k - 2) * 0.014, 0.628 + (k % 2) * 0.02), (0.024, 0.02, 0.04), BONE, turn=(0, (k - 2) * 0.12, 0), bevel=0.004)
    stetson(b, (0.0, 0.06, 0.885), 0.27, "#5c4028", "#2b2320", torn=1.2)
    # The other arm: more of it than there should be, with a claw and no gun.
    limb(b, [(-0.27, 0.02, 0.52), (-0.42, 0.06, 0.25), (-0.36, 0.22, 0.0)], [0.10, 0.12, 0.14], hide, PLAIN)
    for k in range(3):
        b.tube([(-0.42 + k * 0.06, 0.27, -0.04), (-0.44 + k * 0.07, 0.36, -0.10), (-0.42 + k * 0.06, 0.38, -0.18)], [0.045, 0.034, 0.006], shade(hide, 0.85), sides=1, steps=2)
    a = Model(); limb(a, [(0, 0, 0), (0.03, 0.17, -0.06), (0, 0.36, 0)], [0.09, 0.08, 0.06], shirt); hand(a, (0, 0.42, 0), 0.055, hide)
    # A sawn-off, one hand.
    for s in (-1, 1):
        a.tube([(s * 0.02, 0.44, 0.045), (s * 0.02, 0.78, 0.05)], 0.02, STEEL, sides=1, steps=1, look=IRON); a.ball((s * 0.02, 0.785, 0.05), (0.03, 0.01, 0.03), INK, detail=1)
    a.box((0, 0.44, 0.02), (0.05, 0.22, 0.06), LEATHER, look=PLANK, bevel=0.01)
    l = Model(); limb(l, [(0, 0, 0), (0.0, 0.05, -0.30), (0, 0, -0.52)], [0.12, 0.095, 0.075], "#4a4038"); boot(l, "#3a2a20", -0.72, 1.25)
    return {"body": b, "arm": a, "leg": l}


def ghoul():
    """Not a skeleton yet. He has had to dig, and he has something to throw."""
    b, skin = Model(), "#8f9c8a"
    b.blob([((0, 0, 0.10), 0.16, (1, 0.85, 1)), ((0, 0.03, 0.36), 0.19, (1.1, 0.85, 1.1)), ((0, 0.10, 0.56), 0.11)], skin, 0.05, 330)
    coat(b, [(0.21, -0.22), (0.22, -0.16), (0.175, 0.06), (0.17, 0.28), (0.21, 0.44), (0.13, 0.56), (0.07, 0.58)], "#5a4a58", split=0.12, folds=5, torn=2.0, around=16)
    for k in range(3):
        b.tube([(-0.09, 0.155, 0.40 - k * 0.07), (0, 0.205, 0.38 - k * 0.07), (0.09, 0.155, 0.40 - k * 0.07)], 0.011, "#d8cdb0", sides=0, steps=2)
    b.blob([((0, 0.15, 0.70), 0.12, (0.95, 1.1, 1.1)), ((0, 0.23, 0.63), 0.075, (1, 0.9, 0.9))], skin, 0.032, 320)
    for s in (-1, 1):
        b.ball((s * 0.05, 0.262, 0.715), (0.06, 0.035, 0.05), INK, detail=2); b.ball((s * 0.05, 0.278, 0.715), (0.026, 0.016, 0.026), "#8affa0", True, detail=1)
        b.tube([(s * 0.12, 0.08, 0.72), (s * 0.22, 0.03, 0.76), (s * 0.26, -0.02, 0.84)], [0.03, 0.024, 0.005], skin, sides=1, steps=2)
    b.box((0, 0.29, 0.60), (0.10, 0.04, 0.05), INK, bevel=0.012)
    for k in range(3):
        b.box((-0.03 + k * 0.03, 0.31, 0.615 - (k % 2) * 0.02), (0.014, 0.01, 0.024), BONE)
    for k in range(7):
        a = k * 0.5 - 1.5; b.tube([(math.sin(a) * 0.09, 0.10 + math.cos(a) * 0.03, 0.81), (math.sin(a) * 0.15, 0.06, 0.76), (math.sin(a) * 0.16, 0.02, 0.62)], [0.012, 0.012, 0.003], "#cfc8b4", sides=0, steps=2)
    limb(b, [(-0.18, 0.02, 0.46), (-0.29, 0.16, 0.34), (-0.20, 0.38, 0.40)], [0.05, 0.038, 0.032], skin, PLAIN); hand(b, (-0.19, 0.42, 0.41), 0.045, skin)
    a = Model(); limb(a, [(0, 0, 0), (0.02, 0.19, -0.04), (0, 0.38, 0)], [0.05, 0.038, 0.032], skin, PLAIN); hand(a, (0, 0.42, 0), 0.045, skin)
    a.tube([(0, 0.46, 0.0), (0, 0.46, 0.20)], 0.028, "#b8322a", sides=1, steps=1); a.tube([(0, 0.46, 0.2), (0.02, 0.47, 0.25), (0.0, 0.48, 0.28)], 0.006, BONE, sides=0, steps=1); a.ball((0, 0.48, 0.29), (0.035, 0.035, 0.035), "#ffd23a", True, detail=1)
    l = Model(); limb(l, [(0, 0, 0), (0.0, 0.07, -0.30), (0, 0, -0.56)], [0.075, 0.05, 0.04], "#4c4a52"); l.blob([((0, 0.05, -0.655), 0.045, (0.9, 2.0, 0.6)), ((0, 0, -0.6), 0.042)], skin, 0.026, 80)
    return {"body": b, "arm": a, "leg": l}


def bones():
    """What is left of a coyote. It has a hat, a neckerchief and a lit fuse, and it is running."""
    b = Model()
    b.tube([(0, -0.36, 0.0), (0, -0.05, 0.05), (0, 0.28, 0.03)], [0.022, 0.028, 0.022], BONE, sides=1, steps=3)
    for k in range(5):
        y = -0.06 + k * 0.075; r = 0.105 - abs(k - 2.4) * 0.012
        b.tube([(math.sin(a) * r, y, -0.06 + math.cos(a) * (r + 0.02)) for a in np.linspace(0, math.tau, 9)[:-1]], 0.012, BONE, sides=0, closed=True, steps=1)
    b.ball((0, -0.36, -0.01), (0.12, 0.13, 0.09), BONE, detail=2)
    b.tube([(0, 0.28, 0.03), (0, 0.36, 0.13), (0, 0.38, 0.20)], 0.026, BONE, sides=1, steps=2)
    b.blob([((0, 0.40, 0.25), 0.085, (0.95, 1.1, 0.95)), ((0, 0.52, 0.215), 0.05, (0.95, 1.9, 0.75))], BONE, 0.025, 240); b.tube([(-0.035, 0.42, 0.18), (0, 0.60, 0.155), (0.035, 0.42, 0.18)], 0.013, BONE, sides=0, steps=2); b.ball((0, 0.615, 0.225), (0.04, 0.03, 0.03), INK, detail=1)
    for s in (-1, 1):
        b.ball((s * 0.042, 0.465, 0.27), (0.045, 0.035, 0.045), INK, detail=2); b.ball((s * 0.045, 0.48, 0.27), (0.02, 0.014, 0.02), "#ff7a2a", True, detail=1); b.lathe([(0.028, 0), (0.02, 0.06), (0, 0.10)], BONE, at=(s * 0.055, 0.36, 0.31), around=6)
        for k in range(3):
            b.box((s * 0.025, 0.50 + k * 0.035, 0.178), (0.01, 0.014, 0.025), BONE)
    scarf(b, 0.15, 0.06, "#c23b2a", y=0.36); stetson(b, (0, 0.38, 0.32), 0.16, "#a8322a", INK)
    b.tube([(0, -0.40, 0.02), (0, -0.52, 0.10), (0, -0.58, 0.24)], [0.016, 0.014, 0.008], BONE, sides=1, steps=3); b.ball((0, -0.585, 0.28), (0.07, 0.07, 0.11), "#ffb52e", True, detail=2)
    for s in (-1, 1):
        b.tube([(s * 0.10, -0.16, 0.10), (s * 0.10, 0.10, 0.10)], 0.03, "#b8322a", sides=1, steps=1)
    l = Model(); l.tube([(0, 0, 0), (0, 0.05, -0.17), (0, -0.02, -0.33)], [0.024, 0.016, 0.018], BONE, sides=1, steps=2); l.blob([((0, 0.02, -0.375), 0.032, (0.9, 1.7, 0.7))], BONE, 0.02, 50)
    return {"body": b, "leg": l}


def wisp():
    """Nobody is in it. It carries a light, and the light is what is dangerous."""
    b, violet = Model(), "#4a3468"
    coat(b, [(0.05, -0.62), (0.20, -0.40), (0.24, -0.05), (0.20, 0.30), (0.24, 0.50), (0.17, 0.68), (0.12, 0.82), (0.06, 0.92), (0, 0.95)], violet, folds=7, torn=3.0, around=20)
    b.lathe([(0.03, 0.60), (0.14, 0.64), (0.165, 0.76), (0.12, 0.90), (0.02, 0.95)], shade(violet, 0.75), at=(0, 0.04, 0), around=16, look=CLOTH, smooth=80); b.ball((0, 0.13, 0.755), (0.20, 0.14, 0.24), INK, detail=3)
    for s in (-1, 1):
        b.ball((s * 0.045, 0.195, 0.775), (0.04, 0.02, 0.05), "#c99bff", True, detail=1)
        limb(b, [(s * 0.17, 0.02, 0.56), (s * 0.26, 0.20, 0.44), (s * 0.12, 0.42, 0.42)], [0.09, 0.085, 0.10], violet)
        for k in range(3):
            b.tube([(s * (0.10 + k * 0.018), 0.44, 0.40 + k * 0.012), (s * (0.08 + k * 0.02), 0.52, 0.37 + k * 0.01)], [0.012, 0.004], BONE, sides=0, steps=1)
    b.tube([(0, 0.50, 0.40), (0, 0.51, 0.30)], 0.006, STEEL, sides=0, steps=1); b.box((0, 0.51, 0.20), (0.10, 0.10, 0.15), "#ffd27a", True); b.box((0, 0.51, 0.285), (0.13, 0.13, 0.025), STEEL, look=IRON); b.box((0, 0.51, 0.12), (0.13, 0.13, 0.025), STEEL, look=IRON)
    for k in range(6):
        a = k * 1.05; b.tube([(math.sin(a) * 0.14, math.cos(a) * 0.14, -0.42), (math.sin(a + 0.3) * 0.12, math.cos(a + 0.3) * 0.12, -0.66), (math.sin(a + 0.9) * 0.05, math.cos(a + 0.9) * 0.05, -0.92)], [0.06, 0.04, 0.004], shade(violet, 0.85), sides=0, steps=2, look=CLOTH)
    return {"body": b}


def marshal():
    """The Grave Marshal: two and a half metres of law, some time dead, and still serving papers."""
    b, grey = Model(), "#3a4450"
    coat(b, [(0.46, -0.72), (0.47, -0.64), (0.34, 0.0), (0.30, 0.34), (0.42, 0.70), (0.42, 0.88), (0.24, 1.02), (0.09, 1.06)], grey, split=0.16, folds=7, torn=2.0, around=28)
    b.box((0, 0.21, 0.52), (0.36, 0.10, 0.66), INK, bevel=0.02)
    for k in range(5):
        b.tube([(-0.17, 0.20, 0.84 - k * 0.115), (0, 0.31, 0.80 - k * 0.115), (0.17, 0.20, 0.84 - k * 0.115)], 0.022, BONE, sides=0, steps=2)
    b.lathe([(0.35, -0.05), (0.37, 0.0), (0.35, 0.06)], LEATHER, around=24)
    for k in range(9):
        a = -0.9 + k * 0.22; b.lathe([(0, 0), (0.016, 0), (0.016, 0.07), (0, 0.075)], "#caa14a", at=(math.sin(a) * 0.375, math.cos(a) * 0.375, -0.03), around=6, look=IRON)
    # The star, which is the only clean thing about him.
    star = [(math.sin(k * math.pi / 5) * (0.105 if k % 2 == 0 else 0.045), 0, math.cos(k * math.pi / 5) * (0.105 if k % 2 == 0 else 0.045)) for k in range(10)]
    b.tube([V(p) + V((-0.24, 0.40, 0.72)) for p in star], 0.018, "#ffd45a", True, sides=0, closed=True, steps=1); b.ball((-0.24, 0.40, 0.72), (0.10, 0.03, 0.10), "#ffd45a", True, detail=2)
    for s in (-1, 1):
        b.box((s * 0.15, 0.30, 0.86), (0.20, 0.05, 0.32), shade(grey, 1.3), turn=(0.18, s * 0.42, 0), look=CLOTH, bevel=0.01)
        b.blob([((s * 0.40, 0, 0.90), 0.15, (1.1, 1, 0.75))], grey, 0.06, 130, look=CLOTH)
    limb(b, [(-0.40, 0, 0.88), (-0.58, 0.04, 0.48), (-0.50, 0.26, 0.20)], [0.12, 0.105, 0.09], grey); hand(b, (-0.47, 0.34, 0.12), 0.07, BONE)
    # Papers, a good many of them.
    b.box((-0.42, 0.42, 0.10), (0.20, 0.04, 0.28), "#d8c9a0", turn=(-0.4, 0.2, 0.2))
    scarf(b, 1.05, 0.17, "#2a2228", tail=0.24); skull(b, 1.26, 0.03, 1.55, glow="#8affc0")
    for s in (-1, 1):
        b.tube([(s * 0.015, 0.25, 1.185), (s * 0.10, 0.25, 1.165), (s * 0.19, 0.18, 1.09)], [0.028, 0.034, 0.005], "#b9b4a8", sides=1, steps=3)
    stetson(b, (0, 0.0, 1.38), 0.42, "#1f1a22", "#5a6472", brim=1.12, tall=1.15, torn=0.8)
    a = Model(); limb(a, [(0, 0, 0), (0.04, 0.32, -0.08), (0, 0.62, 0)], [0.12, 0.10, 0.085], grey); a.tube([(0, 0.60, 0), (0, 0.72, 0)], 0.032, BONE, sides=1, steps=1); hand(a, (0, 0.77, 0), 0.06, BONE); revolver(a, (0, 0.88, 0.05), 2.1)
    l = Model(); limb(l, [(0, 0, 0), (0.0, 0.05, -0.48), (0, 0, -0.92)], [0.12, 0.09, 0.08], "#26242c"); boot(l, "#17141a", -1.2, 1.55)
    return {"body": b, "arm": a, "leg": l}


FOLK = {"zuzu": zuzu, "coyote": coyote, "mags": mags, "mittens": mittens, "peddler": peddler, "ash": ash, "hester": hester}
FOES = {"slinger": slinger, "mutant": mutant, "ghoul": ghoul, "bones": bones, "wisp": wisp, "marshal": marshal}


def body(model, seed=0):
    """One set of arrays out of a model's pieces, still in Blender's axes."""
    points, normals, faces, paint, on, base = [], [], [], [], [], 0
    for p, n, f, color, look, uv in model.pieces:
        points.append(p); normals.append(n); faces.append(f + base); base += len(p)
        paint.append(np.tile(sculpt.hexed(color), (len(p), 1))); on.append(np.column_stack([uv, np.full(len(p), look), np.full(len(p), seed)]))
    return dict(p=np.concatenate(points), n=np.concatenate(normals), i=np.concatenate(faces), c=np.concatenate(paint), f=np.concatenate(on), r=np.zeros((base, 2)))
