"""Builds the Velvet Crypt: the room, its curtain, what glows in it and the mirror ball, in one file with its light baked in.

python room.py <folder> [--draft]
"""
import ctypes
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

import numpy as np

import paint

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = json.load(open(os.path.join(HERE, '../../packages/velvet-crypt/plan.json')))
TAU = 2 * math.pi
V = lambda *p: np.array(p, float)


class Mesh:
    """Quads, each with its four corners to itself: a place, a way up, a spot in the picture, a color of its own."""
    def __init__(self, name):
        self.name, self.at, self.up, self.uv, self.tint, self.lit = name, [], [], [], [], []

    def quad(self, points, ups, uvs, tint=(1, 1, 1), lit=True):
        a, b, c, _ = points
        # Corners run counterclockwise for whoever the face looks at.
        if np.dot(np.cross(b - a, c - a), sum(ups)) + np.dot(np.cross(c - a, points[3] - a), sum(ups)) < 0:
            points, ups, uvs = points[::-1], ups[::-1], uvs[::-1]
        for p, n, t in zip(points, ups, uvs):
            self.at.append(p); self.up.append(n / max(1e-9, np.linalg.norm(n))); self.uv.append(t); self.tint.append(tint); self.lit.append(lit)

    def sheet(self, f, nu, nv, key, across, up, out, tint=(1, 1, 1), lit=True, smooth=True, close=False):
        """A surface f(u, v), u and v from 0 to 1, `across` and `up` pictures wide and high. `out(p)` is roughly its outside."""
        if key in paint.REPEATS:  # whole cells to every picture
            nu, nv = (math.ceil(n / k) * int(k) if k >= 1 and k == int(k) else n for n, k in ((nu, across), (nv, up)))
        x0, y0, x1, y1 = paint.spot(key)
        P = np.array([[f(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)])
        du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1)
        if close:
            du[0] = du[-1] = (P[1] - P[-2]) / 2
        N = np.cross(du, dv)
        for i in range(nu + 1):
            for j in range(nv + 1):
                if np.linalg.norm(N[i, j]) < 1e-9: N[i, j] = out(P[i, j])
                if np.dot(N[i, j], out(P[i, j])) < 0: N[i, j] *= -1
                N[i, j] /= max(1e-9, np.linalg.norm(N[i, j]))
        whole = key not in paint.REPEATS
        def place(k, n, count):
            # A cell never runs over the edge of its picture, so each row of cells starts again where the last picture ended.
            a, b = k / n * count, (k + 1) / n * count
            base = math.floor(a + 1e-6)
            return a - base, min(1, b - base)
        for i in range(nu):
            for j in range(nv):
                (a, b), (c, d) = ((i / nu, (i + 1) / nu), (j / nv, (j + 1) / nv)) if whole else (place(i, nu, across), place(j, nv, up))
                p = [P[i, j], P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]]
                n = [N[i, j], N[i + 1, j], N[i + 1, j + 1], N[i, j + 1]]
                if not smooth:
                    flat = sum(n); n = [flat] * 4
                self.quad(p, n, [(x0 + (x1 - x0) * s, y1 - (y1 - y0) * t) for s, t in ((a, c), (b, c), (b, d), (a, d))], tint, lit)

    def field(self, place, face, key, size, cell, a0, a1, low, high, tint=(1, 1, 1)):
        """A flat piece of any outline, in squares that lie the same way everywhere: from low(a) to high(a) for each a. place(a, b) is a point of it."""
        x0, y0, x1, y1 = paint.spot(key)
        A = sorted({a0, a1, *[k * cell for k in range(math.ceil(a0 / cell), math.floor(a1 / cell) + 1)]})
        A = [a for i, a in enumerate(A) if not i or a - A[i - 1] > 1e-6]
        for a, b in zip(A, A[1:]):
            L, H = (low(a + 1e-7), low(b - 1e-7)), (high(a + 1e-7), high(b - 1e-7))
            for k in range(math.floor(min(L) / cell + 1e-6), math.ceil(max(H) / cell - 1e-6)):
                c, d = k * cell, (k + 1) * cell
                q = [(a, np.clip(c, L[0], H[0])), (b, np.clip(c, L[1], H[1])), (b, np.clip(d, L[1], H[1])), (a, np.clip(d, L[0], H[0]))]
                if max(q[3][1] - q[0][1], q[2][1] - q[1][1]) < 1e-6: continue
                s0, t0 = math.floor((a + b) / 2 / size), math.floor((c + d) / 2 / size)
                uv = [(x0 + (x1 - x0) * np.clip(u / size - s0, 0, 1), y1 - (y1 - y0) * np.clip(v / size - t0, 0, 1)) for u, v in q]
                self.quad([place(u, v) for u, v in q], [V(*face)] * 4, uv, tint)

    def block(self, middle, size, key, tint=(1, 1, 1), yaw=0, per=.6, lit=True, skip=''):
        m, s = V(*middle), V(*size) / 2
        r = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
        for name, axis, way in (('e', 0, 1), ('w', 0, -1), ('t', 1, 1), ('b', 1, -1), ('n', 2, 1), ('s', 2, -1)):
            if name in skip: continue
            u, v = ((2, 1), (0, 2), (0, 1))[axis]
            def f(a, b):
                p = V(0, 0, 0); p[axis] = way * s[axis]; p[u] = (a * 2 - 1) * s[u]; p[v] = (b * 2 - 1) * s[v]
                return m + r @ p
            o = V(0, 0, 0); o[axis] = way; o = r @ o
            cells = lambda size: max(1, min(24, round(size / .3)))
            self.sheet(f, cells(s[u] * 2), cells(s[v] * 2), key, max(.02, s[u] * 2 / per / 2), max(.02, s[v] * 2 / per / 2), lambda p: o, tint, lit)

    def lathe(self, middle, rings, sides, key, across=1, up=1, tint=(1, 1, 1), lit=True):
        """Turned on the upright: rings of a radius at a height, from the bottom."""
        m = V(*middle)
        R = np.array(rings, float)
        f = lambda u, v: m + V(math.sin(u * TAU) * np.interp(v * (len(R) - 1), range(len(R)), R[:, 0]), np.interp(v * (len(R) - 1), range(len(R)), R[:, 1]), math.cos(u * TAU) * np.interp(v * (len(R) - 1), range(len(R)), R[:, 0]))
        self.sheet(f, sides, len(R) - 1, key, across, up, lambda p: V(p[0] - m[0], 1e-3, p[2] - m[2]) + V(0, 1e-3, 0), tint, lit, close=True)

    def tube(self, path, radius, sides, key, across=1, up=1, tint=(1, 1, 1), lit=True):
        P = np.array(path, float)
        n = len(P)
        way = np.gradient(P, axis=0)
        side = []
        last = V(0, 1, 0) if abs(way[0][1]) < .9 * np.linalg.norm(way[0]) else V(1, 0, 0)
        for w in way:
            w = w / np.linalg.norm(w); s = last - w * np.dot(last, w); last = s / np.linalg.norm(s); side.append((last, np.cross(w, last)))
        def f(u, v):
            k = min(n - 1, round(v * (n - 1))); a, b = side[k]; r = radius(v) if callable(radius) else radius
            return P[k] + (a * math.cos(u * TAU) + b * math.sin(u * TAU)) * r
        self.sheet(f, sides, n - 1, key, across, up, lambda p: p - P[np.argmin(((P - p) ** 2).sum(1))], tint, lit, close=True)

    def ball(self, middle, size, sides, rows, key, across=1, up=1, tint=(1, 1, 1), lit=True, smooth=True):
        m, s = V(*middle), V(*size)
        f = lambda u, v: m + s * V(math.cos((v - .5) * math.pi) * math.sin(u * TAU), math.sin((v - .5) * math.pi), math.cos((v - .5) * math.pi) * math.cos(u * TAU))
        self.sheet(f, sides, rows, key, across, up, lambda p: p - m, tint, lit, smooth, close=True)


def between(rows, t):
    """The place a share t of the way along a list of places."""
    x = t * (len(rows) - 1)
    k = min(len(rows) - 2, int(x + 1e-9))
    return rows[k] + (rows[k + 1] - rows[k]) * (x - k)


def pointed(half, spring, top, count):
    """The outline of a pointed arch, from its left foot to its right: upright at the foot, and two slopes that meet over the middle."""
    left = []
    for i in range(count + 1):
        t = (i / count) ** 1.7
        left.append((-half * (1 - t), spring + (top - spring) * t ** .6))
    return left + [(-x, y) for x, y in left[-2::-1]]


def build():
    room, curtain, glow, ball = Mesh('room'), Mesh('curtain'), Mesh('glow'), Mesh('ball')
    R, S, A = PLAN['room'], PLAN['stage'], PLAN['arch']
    half, south, north = R['half'], R['south'], R['north']
    long = north - south
    up = lambda *n: (lambda p: V(*n))

    # ---- The floor: a border of wood, a line of gilt, and the old checks.
    room.sheet(lambda u, v: V(-half + .5 + u * 12, 0, south + .5 + v * 13.5), 48, 54, 'check', 8, 9, up(0, 1, 0))
    for side in (-1, 1):
        room.sheet(lambda u, v: V(side * (half - .25) + (u - .5) * .5, 0, south + v * long), 2, 40, 'wood', .5, 15, up(0, 1, 0))
    for z in (south + .25, north - .5):
        room.sheet(lambda u, v: V(-half + .5 + u * 12, 0, z + (v - .5) * (.5 if z < 0 else 1)), 30, 2, 'wood', 12, .5, up(0, 1, 0))
    for side in (-1, 1):
        room.block((side * (half - .5), .008, 0), (.05, .016, long), 'gilt', skip='b')
    room.block((0, .008, south + .5), (12, .016, .05), 'gilt', skip='b')

    # ---- Walls: velvet over a rail, panels under it.
    def wall(side):
        out = up(-side, 0, 0)
        room.sheet(lambda u, v: V(side * half, 1.25 + v * (R['spring'] - 1.25), south + u * long), 50, 7, 'velvet', 7, 1, out)
        room.sheet(lambda u, v: V(side * (half - .02), .16 + v * 1.02, south + u * long), 50, 4, 'tuft', 12, 1, out, (.82, .78, .86))
        room.block((side * (half - .04), 1.22, 0), (.1, .1, long), 'wood', (1.2, 1.05, .95), skip='ns')
        room.block((side * (half - .035), 1.285, 0), (.06, .03, long), 'gilt', skip='ns')
        room.block((side * (half - .04), .08, 0), (.1, .17, long), 'wood', skip='ns')
    wall(-1); wall(1)

    # ---- The vault, and its ribs on their piers.
    vault = pointed(half, R['spring'], R['top'], 9)
    def along(line):
        L = np.array(line); d = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]; d /= d[-1]
        return lambda t: (np.interp(t, d, L[:, 0]), np.interp(t, d, L[:, 1]))
    over = along(vault)
    room.sheet(lambda u, v: V(over(u)[0], over(u)[1], south + v * long), 36, 40, 'vault', 9, 8, lambda p: V(-p[0], 3 - p[1], 0))
    def rib(z, wide=.34, deep=.3, line=vault, key='stone', tint=(1, 1, 1), shrink=.0):
        f = along(line)
        n = 40
        pts = np.array([f(i / n) for i in range(n + 1)])
        way = np.gradient(pts, axis=0); way /= np.linalg.norm(way, axis=1)[:, None]
        inward = np.c_[way[:, 1], -way[:, 0]]
        size = np.hypot(*np.diff(pts, axis=0).T).sum()
        at = lambda u, off, zz: V(*(between(pts, u) + between(inward, u) * off), zz)
        face = lambda p: V(-p[0], 3 - p[1], 0)
        tiles = round(size / 1.5)
        room.sheet(lambda u, v: at(u, deep, z + (v - .5) * wide), n, 1, key, tiles, wide / 1.5, face, tint)
        for s in (-1, 1):
            room.sheet(lambda u, v: at(u, deep * v, z + s * wide / 2), n, 1, key, tiles, deep / 1.5, up(0, 0, s), tint)
    high_line = [(-half, 4.15)] + [p for p in vault if p[1] > 4.2] + [(half, 4.15)]
    high_line[0] = (-np.interp(4.15, [p[1] for p in vault[9:]][::-1], [p[0] for p in vault[9:]][::-1]), 4.15); high_line[-1] = (-high_line[0][0], 4.15)
    rib(0, line=high_line)
    for side in (-1, 1):
        x = high_line[-1][0] * side
        room.ball((x - side * .1, 4.1, 0), (.2, .26, .22), 12, 8, 'gilt')
    for z in (-7.3, -3.75, 3.75):
        rib(z)
        for side in (-1, 1):
            x = side * (half - .17)
            room.block((x, R['spring'] / 2, z), (.34, R['spring'], .36), 'stone', per=.75, skip='tb' + ('e' if side > 0 else 'w'))
            room.block((x - side * .03, R['spring'] - .06, z), (.46, .2, .5), 'stone', (1.15, 1.1, 1.1), per=.75)
            room.block((x - side * .03, R['spring'] - .2, z), (.4, .07, .43), 'gilt')
            room.block((x - side * .03, .14, z), (.46, .28, .48), 'stone', (.9, .9, .95), per=.75, skip='b')

    # ---- The ends of the room.
    roof = lambda x: float(np.interp(x, [p[0] for p in vault], [p[1] for p in vault]))
    hole = pointed(A['half'], A['spring'], A['top'], 9)
    under = lambda x: float(np.interp(x, [p[0] for p in hole], [p[1] for p in hole])) if abs(x) < A['half'] else 0
    room.field(lambda a, b: V(a, b, south), (0, 0, 1), 'velvet', 2, .3333333333, -half, half, lambda a: 0, roof)
    for a0, a1 in ((-half, -A['half']), (-A['half'], A['half']), (A['half'], half)):
        room.field(lambda a, b: V(a, b, A['z']), (0, 0, -1), 'stone', 1.5, .25, a0, a1, under, roof, (.86, .8, .88))
    arch = [(-A['half'], .55)] + hole + [(A['half'], .55)]
    rib(A['z'] - .12, .62, -.42, arch, tint=(1.12, 1.06, 1.1))
    rib(A['z'] - .3, .3, -.16, arch, 'gilt')
    for side in (-1, 1):
        x = side * (A['half'] + .24)
        room.block((x, .28, A['z'] - .18), (.8, .56, .9), 'stone', per=.75, skip='b')
        room.block((x, A['spring'] + .02, A['z'] - .18), (.74, .2, .84), 'stone', (1.15, 1.1, 1.12), per=.75)
        room.block((x, A['spring'] - .11, A['z'] - .18), (.66, .06, .76), 'gilt')
    # Behind the arch: a small dark room for the curtain to hang in.
    room.sheet(lambda u, v: V(-half + u * 2 * half, v * 7.1, north), 20, 10, 'vault', 8, 4, up(0, 0, -1), (.4, .36, .46))

    # ---- The stage.
    high, deep, wide, mid = S['high'], S['deep'], S['half'], S['middle']
    rim = lambda a, k=1.: V(math.sin(a) * wide * k, 0, mid - math.cos(a) * deep * k)
    room.field(lambda a, b: V(a, high, b), (0, 1, 0), 'carpet', 1.6, .2, -wide * .99, wide * .99, lambda a: mid - deep * .985 * math.sqrt(max(0, 1 - (a / wide / .99) ** 2)), lambda a: north)
    room.sheet(lambda u, v: rim((u - .5) * math.pi, .975 + .012 * abs(math.cos(u * 40 * math.pi))) + V(0, .05 + v * (high - .1), 0), 120, 3, 'tuft', 12, 1, lambda p: V(p[0], 0, p[2] - mid), (.8, .7, .85))
    for y, r in ((high - .03, .045), (.05, .05)):
        room.tube([rim((i / 60 - .5) * math.pi) + V(0, y, 0) for i in range(61)], r, 8, 'gilt', 1, 20, (1.1, 1.05, 1))
    for i in range(26):
        a = ((i + .5) / 26 - .5) * math.pi * .94
        glow.ball(rim(a, 1.012) + V(0, high - .03, 0), (.036, .036, .036), 8, 5, 'bulb', tint=(1, .74, .4), lit=False)
    # Two steps up, at her right hand.
    a = -.98
    for k, h in ((1.19, high / 3), (1.08, high * 2 / 3)):
        p = rim(a, k); room.block((p[0], h / 2, p[2]), (1.15, h, .42), 'carpet', (.8, .72, .85), yaw=-math.atan2(wide * math.cos(a), deep * math.sin(-a)) + math.pi / 2 - 1.05, skip='b')

    # ---- The gold curtain, and velvet on both sides of it.
    C = PLAN['curtain']
    def gold(u, v):
        x = (u * 2 - 1) * C['half']
        fold = .09 * math.sin(u * 30 * math.pi) + .035 * math.sin(u * 71 * math.pi + 1)
        return V(x, high + v * 5.4, C['z'] - C['deep'] * (1 - (x / C['half']) ** 2) * .25 + fold)
    curtain.sheet(gold, 120, 14, 'sequin', 8, 6, up(0, 0, -1))
    for side in (-1, 1):
        def drape(u, v):
            # Gathered at the waist by a cord, full above it and below.
            y = high + v * 5.2
            waist = math.exp(-((y - 2.1) / .75) ** 2)
            reach = (1.55 - .95 * waist) * (1 if y < 2.1 else 1 + .28 * min(1, (y - 2.1) / 2.6))
            x = A['half'] + .1 - u * reach
            return V(side * x, y, A['z'] + .36 + (.1 - .05 * waist) * math.sin(u * 7 * math.pi) + .1 * u)
        room.sheet(drape, 42, 26, 'drape', 2, 3, up(0, 0, -1), (1.1, 1, 1.1))
        room.tube([V(side * (A['half'] + .05 - t * .72), 2.1 - .16 * math.sin(t * math.pi), A['z'] + .2 - .05 * math.sin(t * math.pi)) for t in np.linspace(0, 1, 9)], .035, 8, 'gilt', 1, 4)
        room.ball((side * (A['half'] - .3), 1.72, A['z'] + .14), (.055, .15, .055), 8, 6, 'gilt')
    # Swags across the top of the arch.
    for k in range(5):
        x0, x1 = -2.6 + k * 1.04, -2.6 + (k + 1) * 1.04
        def swag(u, v):
            x = x0 + (x1 - x0) * u
            roof = np.interp(x, [p[0] for p in hole], [p[1] for p in hole]) + .25
            return V(x, roof - v * (.5 + .42 * math.sin(u * math.pi)), A['z'] + .12 - .12 * math.sin(v * math.pi) * math.sin(u * math.pi) + .02 * math.sin(v * 14))
        room.sheet(swag, 14, 10, 'drape', 1, 1, up(0, 0, -1), (1.1, .95, 1.1))
        room.tube([swag(t, 1) + V(0, 0, -.02) for t in np.linspace(0, 1, 11)], .028, 6, 'gilt', 1, 2)

    # ---- Her name in lights, over the arch.
    y = 5.98
    room.block((0, y, A['z'] - .5), (4.3, .92, .1), 'plain', (.07, .035, .1), per=1)
    for yy in (y - .47, y + .47): room.block((0, yy, A['z'] - .52), (4.4, .05, .14), 'gilt')
    for xx in (-2.17, 2.17): room.block((xx, y, A['z'] - .52), (.05, .99, .14), 'gilt')
    picture(glow, 'name', V(0, y, A['z'] - .56), V(1, 0, 0), 4.0, .83)
    for i in range(23):
        for yy in (y - .47, y + .47): glow.ball((-2.15 + i * 4.3 / 22, yy, A['z'] - .6), (.03, .03, .03), 6, 4, 'bulb', tint=(1, .8, .5), lit=False)

    # ---- West: the sleeve of 1974, in far too much gilt, and benches under it.
    P = PLAN['sleeve']; s = P['size']; c = V(*P['at'])
    picture(room, 'sleeve', c + V(.03, 0, 0), V(0, 0, 1), s, s, cells=8, lit=True)
    for k, w, d in ((.5, .2, .07), (.56, .1, .12), (.47, .05, .05)):
        for side in (-1, 1):
            room.block(c + V(d / 2, side * s * k, 0), (d, w, s * k * 2 + w), 'gilt', per=.3)
            room.block(c + V(d / 2, 0, side * s * k), (d, s * k * 2 - w, w), 'gilt', per=.3)
    for sy in (-1, 1):
        for sz in (-1, 0, 1):
            m = c + V(.1, sy * s * .55, sz * s * .55)
            for q, r in ((0, .15), (-.17, .09), (.17, .09)):
                room.ball(m + V(0, 0, q), (.07, r, r), 10, 7, 'gilt')
        room.ball(c + V(.1, 0, sy * s * .55), (.07, .17, .11), 10, 7, 'gilt')
    for a, b in PLAN['benches']:
        m, l = (a + b) / 2, b - a
        room.block((-half + .36, .24, m), (.66, .46, l), 'tuft', (.75, .7, .8), per=.45, skip='bw')
        room.sheet(lambda u, v: V(-half + .04 + .72 * v, .47 + .07 * math.sin(v * math.pi) ** .5, a + u * l), 20, 6, 'tuft', max(2, round(l)), 1, up(0, 1, 0), (1.05, 1, 1.05))
        room.sheet(lambda u, v: V(-half + .05 + .2 * (1 - v) + .07 * math.sin(v * math.pi), .5 + v * .62, a + u * l), 20, 5, 'tuft', max(2, round(l)), 1, up(1, 0, 0), (1.05, 1, 1.05))
        for z in (a, b): room.block((-half + .38, .4, z), (.74, .8, .1), 'wood', (1.15, 1.05, 1), skip='b')
        room.block((-half + .72, .06, m), (.03, .1, l), 'gilt')

    # ---- East: a wall of looking glass, the heart, and the bar.
    B = PLAN['bar']; H = PLAN['heart']
    for i in range(28):
        for j in range(15):
            z0, z1, y0_, y1_ = -3.5 + i * .25, -3.5 + (i + 1) * .25, 1.3 + j * .135, 1.3 + (j + 1) * .135
            x = half - .05
            a0, b0, a1, b1 = paint.spot('mirror')
            cu, cv = i % 4 / 4, j % 7 / 7
            pts = [V(x, y0_, z0), V(x, y0_, z1), V(x, y1_, z1), V(x, y1_, z0)]
            uv = [(a0 + (a1 - a0) * (cu + q / 4), b1 - (b1 - b0) * (cv + w / 7)) for q, w in ((0, 0), (1, 0), (1, 1), (0, 1))]
            room.quad(pts, [V(-1, 0, 0)] * 4, uv, (1.1, 1.05, 1.1))
    for z in (-3.55, 3.55): room.block((half - .06, 2.3, z), (.12, 2.1, .1), 'gilt')
    for yy in (1.28, 3.36): room.block((half - .06, yy, 0), (.12, .09, 7.2), 'gilt')
    # The heart is neon: five tubes, one inside the other.
    c = V(*H['at'])
    for k, color in ((1, (1, .42, .82)), (.84, (.5, .78, 1)), (.68, (.5, 1, .72)), (.52, (1, .88, .45)), (.36, (1, .5, .42))):
        path = []
        for i in range(57):
            t = i / 56 * TAU + math.pi
            path.append(V(half - .16, c[1] - .55 + (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 * H['size'] / 2 * k, c[2] + 16 * math.sin(t) ** 3 / 17 * H['size'] / 2 * k))
        glow.tube(path, .024, 6, 'bulb', tint=color, lit=False)
    m, l = (B['from'] + B['to']) / 2, B['to'] - B['from']
    def counter(k, r):  # a long round-ended shape, seen from above
        pts = []
        for i in range(41):
            t = i / 40
            z = -l / 2 + t * l
            e = min(1, min(t, 1 - t) * l / .45)
            pts.append(V(B['x'] - (B['deep'] / 2 + r) * math.sqrt(max(0, 1 - (1 - e) ** 2)) * k, 0, m + z))
        return pts
    line = counter(1, 0)
    body = lambda u, v: between(line, u) + V(0, .1 + v * (B['high'] - .16), 0)
    room.sheet(body, 40, 4, 'tuft', 9, 1, up(-1, 0, 0), (.85, .78, .9))
    edge = counter(1.12, .02)
    def slab(u, v):
        p = between(edge, u); return V(p[0] * (1 - v) + (B['x'] + B['deep'] / 2) * v, B['high'], p[2])
    room.sheet(slab, 40, 3, 'wood', 12, 1, up(0, 1, 0), (1.5, 1.3, 1.2))
    room.tube([p + V(0, B['high'] - .035, 0) for p in edge], .045, 8, 'gilt', 1, 20)
    room.tube([p + V(-.02, .1, 0) for p in counter(1.05, .02)], .05, 8, 'gilt', 1, 20)
    room.tube([p + V(-.1, .24, 0) for p in counter(1.1, .05)[3:-3]], .022, 8, 'gilt', 1, 20)
    room.sheet(lambda u, v: V(B['x'] + B['deep'] / 2, v * B['high'], B['from'] + u * l), 12, 3, 'wood', 6, 1, up(1, 0, 0))
    # Bottles along the glass, on a shelf.
    room.block((half - .2, 1.36, 0), (.3, .05, 6.9), 'wood', (1.4, 1.25, 1.2))
    lost = np.random.default_rng(7)
    shades = [(.35, .95, .6), (.95, .5, .25), (.55, .45, 1), (1, .8, .35), (.95, .3, .55), (.35, .75, 1)]
    for i in range(30):
        z = -3.25 + i * .224 + lost.random() * .05
        h, r, t = .24 + lost.random() * .2, .035 + lost.random() * .022, shades[int(lost.random() * 6)]
        room.lathe((half - .2, 1.385, z), [(.001, 0), (r, .005), (r, h * .55), (r * .35, h * .75), (r * .35, h), (.001, h)], 8, 'plain', tint=t)
    for x, z in PLAN['stools']:
        room.lathe((x, 0, z), [(.2, 0), (.2, .03), (.05, .06), (.035, .66), (.16, .68)], 14, 'gilt', 4, 1)
        room.lathe((x, 0, z), [(.18, .68), (.215, .72), (.2, .78), (.001, .8)], 16, 'tuft', 2, 1, (1.1, 1, 1.1))
    for i, (z, r) in enumerate(((-1.6, .05), (.35, .045), (1.5, .05))):  # glasses somebody has left
        room.lathe((B['x'] - .1, B['high'], z), [(.04, 0), (.008, .012), (.008, .09), (r, .15), (r * .8, .2)], 10, 'plain', tint=(.7, .75, .95))

    # ---- Small tables, each with its candle.
    for x, z in PLAN['tables']:
        room.lathe((x, 0, z), [(.26, 0), (.26, .03), (.05, .08), (.04, .68), (.12, .7)], 16, 'gilt', 4, 1)
        room.lathe((x, 0, z), [(.12, .7), (.42, .705), (.43, .73), (.42, .75), (.001, .752)], 24, 'wood', 6, 2, (1.5, 1.25, 1.2))
        candle(room, glow, V(x, .752, z), .16, .035)

    # ---- Candles on the walls and the arch.
    for at, out in sconces():
        o = V(*out); side = np.cross(V(0, 1, 0), o); p = V(*at)
        room.ball(p + o * .03, tuple(.05 + .07 * np.abs(side) + V(0, .15, 0)), 10, 8, 'gilt')
        for k in (-1, 0, 1):
            end_ = p + o * (.3 if k == 0 else .24) + side * k * .2 + V(0, .04 + (.05 if k == 0 else 0), 0)
            room.tube([p + o * .05 + V(0, -.05, 0), p + o * .14 + side * k * .07 + V(0, -.15, 0), end_ * .6 + (p + V(0, -.1, 0)) * .4 + o * .05, end_ + V(0, -.05, 0), end_], lambda v: .016 - .004 * v, 7, 'gilt')
            room.lathe(end_, [(.012, -.01), (.042, .01), (.046, .025), (.02, .03)], 10, 'gilt')
            candle(room, glow, end_ + V(0, .025, 0), .17, .019)

    # ---- The way out: a door with a star on it.
    D = PLAN['door']; w, h = D['wide'], D['high']
    picture(room, 'door', V(0, h / 2, south + .07), V(-1, 0, 0), w, h, cells=6, lit=True, tint=(1.15, 1.1, 1.1))
    for side in (-1, 1): room.block((side * (w / 2 + .07), h / 2, south + .07), (.14, h, .16), 'gilt', per=.4, skip='b')
    room.block((0, h + .07, south + .07), (w + .28, .14, .16), 'gilt', per=.4)
    for i in range(13): glow.ball((-.78 + i * .13, h + .07, south + .17), (.024, .024, .024), 6, 4, 'bulb', tint=(1, .84, .55), lit=False)

    # ---- The ball.
    Q = PLAN['ball']; c = V(*Q['at'])
    room.tube([c + V(0, Q['radius'] - .02, 0), c + V(0, 1.2, 0), c + V(0, 2.3, 0)], .018, 6, 'plain', tint=(.5, .45, .6))
    ball.ball((0, 0, 0), (Q['radius'],) * 3, 32, 16, 'facet', 4, 2, lit=True, smooth=False)
    return room, curtain, glow, ball


def sconces():
    half, A = PLAN['room']['half'], PLAN['arch']
    return [((side * (half - .36), 2.35, z), (-side, 0, 0)) for side in (-1, 1) for z in (-3.75, 3.75)] + [((side * (A['half'] + .24), 2.0, A['z'] - .62), (0, 0, -1)) for side in (-1, 1)] + [((side * 1.55, 2.0, PLAN['room']['south']), (0, 0, 1)) for side in (-1, 1)]


def candle(room, glow, foot, high, r):
    room.lathe(foot, [(r, 0), (r, high), (r * .8, high + .004), (.001, high - .004)], 10, 'plain', tint=(1, .93, .78))
    f = foot + V(0, high + .012, 0)
    glow.lathe(f, [(.001, 0), (r * .42, .018), (r * .45, .03), (r * .2, .062), (.001, .085)], 7, 'bulb', tint=(1, .78, .36), lit=False)


def picture(mesh, key, middle, across, wide, high, cells=1, lit=False, tint=(1, 1, 1)):
    """A flat picture. `across` is to the right of whoever looks at it, in a room whose x is to the right of whoever looks north."""
    x0, y0, x1, y1 = paint.spot(key)
    out = np.cross(V(0, 1, 0), across)  # toward whoever looks at it
    for i in range(cells):
        for j in range(cells):
            p, uv = [], []
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                a, b = a / cells, b / cells
                p.append(middle + across * (a - .5) * wide + V(0, (b - .5) * high, 0)); uv.append((x0 + (x1 - x0) * a, y1 - (y1 - y0) * b))
            mesh.quad(p, [out] * 4, uv, tint, lit)


def lamps():
    """place, color, way, cosine of the edge, size, reach."""
    rows = []
    def lamp(at, color, size=.1, reach=1.6, to=None, edge=-2):
        way = V(0, -1, 0) if to is None else V(*to) - V(*at)
        rows.append([*at, *color, *(way / np.linalg.norm(way)), edge, size, reach])
    for at, out in sconces():
        p = V(*at) + V(*out) * .28 + V(0, .3, 0); lamp(p, (1.5, .86, .4), .3, 1.5)
    for x, z in PLAN['tables']: lamp((x, 1.02, z), (1.0, .56, .26), .1, 1.1)
    for s in PLAN['spots']:
        x, y, z = s['at']; c = (1.5, 1.12, .72) if x < 0 else (1.35, .8, 1.3)
        lamp((x * 2.1, 5.6, 1.2), tuple(1.9 * v for v in c), .15, 4.2, (x, y, z), .965)
    for x in (-2.2, 0, 2.2): lamp((x, .75, 6.45), (1.5, .95, .45), .25, 2.2)
    lamp((0, 5.2, 6.4), (1.3, .8, .4), .5, 2.4)
    for z in (-.35, .35): lamp((5.95, 2.5, z), (1.35, .5, 1.0), .5, 2.0)
    lamp((0, 5.95, 5.0), (1.5, .35, .95), 1.6, 2.2)
    lamp((-5.2, 4.1, .3), (1.3, 1.02, .74), .3, 2.6, PLAN['sleeve']['at'], .8)
    lamp((0, 4.2, -6.2), (1.0, .72, .7), .3, 2.2, (0, 1.2, -7.5), .75)
    lamp((4.6, 4.0, -5.2), (.5, 1.0, .95), .4, 2.0)
    lamp((0, 6.0, -.6), (1.15, .92, .95), 1.2, 4.5)
    lamp((0, 4.6, -4.6), (.75, .6, .55), 1.2, 3.5)
    return np.array(rows, np.float32)


def bake(meshes, draft):
    folder = tempfile.mkdtemp()
    subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', os.path.join(HERE, 'light.c'), '-lm', '-o', folder + '/light.so'], check=True)
    L = ctypes.CDLL(folder + '/light.so')
    tris = []
    for m in meshes:
        if m.name in ('glow', 'ball'): continue
        q = np.array(m.at).reshape(-1, 4, 3); tris += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    T = np.concatenate(tris)
    big = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) > 2e-4
    T = T[big].astype(np.float32)
    # Near one another in the list when they are near in the room.
    g = ((T.mean(1) + 10) * 1.6).astype(int); code = sum(((g[:, k] >> b) & 1) << (b * 3 + k) for k in range(3) for b in range(6))
    T = T[np.argsort(code, kind='stable')]; T = np.concatenate([T, np.repeat(T[-1:], -len(T) % 8, 0)])
    G = T.reshape(-1, 24, 3); box = np.ascontiguousarray(np.c_[G.min(1), G.max(1)].astype(np.float32)); T = np.ascontiguousarray(T)
    lights, sky = lamps(), np.array([.46, .37, .52], np.float32)
    ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    for m in meshes:
        at, up, tint, lit = np.array(m.at, np.float32), np.array(m.up, np.float32), np.array(m.tint), np.array(m.lit)
        if m.name == 'ball': at = at + np.array(PLAN['ball']['at'], np.float32)
        key = np.round(np.c_[at, up * .5], 3); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
        a, u = np.ascontiguousarray(at[first]), np.ascontiguousarray(up[first]); out = np.zeros_like(a); n = len(a)
        if lit.any():
            edges = np.linspace(0, n, 65).astype(int)
            with ThreadPoolExecutor(os.cpu_count()) as pool:
                list(pool.map(lambda k: L.light(ptr(a), ptr(u), int(edges[k]), int(edges[k + 1]), ptr(lights), len(lights), ptr(T), len(T), ptr(box), ptr(sky), ptr(out)), range(64)))
        light = out[back]
        if m.name == 'ball': light = light * .6 + .42
        # Bright light bends over instead of stopping at white, and the picture is multiplied by it: 1 is half of what it can hold.
        light = 1.9 * (1 - np.exp(-light / 1.15))
        m.color = np.where(lit[:, None], light, 1.9) * tint / 1.9
        print(m.name, len(m.at) // 2, 'triangles', n, 'corners')


def write(meshes, path, image):
    chunks, views, access, nodes, parts = [], [], [], [], []
    def put(data, kind, comp, count, target=None, **more):
        at = sum(map(len, chunks)); raw = data.tobytes(); raw += b'\0' * (-len(raw) % 4); chunks.append(raw)
        views.append({'buffer': 0, 'byteOffset': at, 'byteLength': data.nbytes, **({'target': target} if target else {})})
        access.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': count, 'type': kind, **more}); return len(access) - 1
    for m in meshes:
        at = np.array(m.at) * (-1, 1, 1)  # the file is right-handed
        rows = np.c_[np.round(at, 4), np.round(np.array(m.uv), 5), np.round(np.clip(m.color, 0, 1) * 255)]
        rows, back = np.unique(rows, axis=0, return_inverse=True); q = back.ravel().reshape(-1, 4)
        faces = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]]); faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
        pos = rows[:, :3].astype('<f4'); wide = len(rows) > 65535
        ids = put(faces.ravel().astype('<u4' if wide else '<u2'), 'SCALAR', 5125 if wide else 5123, faces.size, 34963)
        prim = {'attributes': {'POSITION': put(pos, 'VEC3', 5126, len(rows), 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist()), 'TEXCOORD_0': put(rows[:, 3:5].astype('<f4'), 'VEC2', 5126, len(rows), 34962),
            'COLOR_0': put(np.c_[rows[:, 5:], np.full(len(rows), 255)].astype('u1'), 'VEC4', 5121, len(rows), 34962, normalized=True)}, 'indices': ids, 'material': 0}
        parts.append({'name': m.name, 'primitives': [prim]}); nodes.append({'name': m.name, 'mesh': len(parts) - 1, **({'translation': [-PLAN['ball']['at'][0], *PLAN['ball']['at'][1:]]} if m.name == 'ball' else {})})
    b = BytesIO(); image.save(b, 'JPEG', quality=90, subsampling=0); raw = b.getvalue(); at = sum(map(len, chunks))
    chunks.append(raw + b'\0' * (-len(raw) % 4)); views.append({'buffer': 0, 'byteOffset': at, 'byteLength': len(raw)})
    blob = b''.join(chunks)
    doc = {'asset': {'version': '2.0', 'generator': 'holodeck tools/velvet-crypt-set'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': parts, 'accessors': access, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
        'images': [{'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'textures': [{'source': 0, 'sampler': 0}],
        'materials': [{'name': 'crypt', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}]}
    text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + blob)
    print(path, os.path.getsize(path))


if __name__ == '__main__':
    made = build()
    bake(made, '--draft' in sys.argv)
    write(made, os.path.join(sys.argv[1], 'crypt.glb'), paint.atlas())
