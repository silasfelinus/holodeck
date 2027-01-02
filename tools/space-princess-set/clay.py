"""Clay for the models of Space Princess VR: soft shapes that run into one another, cut,
scored and painted as one body, then cut down to what a headset can pay and painted again,
point by point, from the clay itself.

Everything is in the game's own axes: x right, y up, z ahead, in the flight's own units
(metres for what belongs to the bridge). Distances are in the same units.
"""
import numpy as np

F = np.float32


def rgb(color):
    return np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)], F) if isinstance(color, str) else np.asarray(color, F)


def mix(a, b, k):
    return a + (b - a) * k


def clamp(v, a=0.0, b=1.0):
    return np.minimum(np.maximum(v, a), b)


def step(a, b, v):
    k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k)


def unit(v):
    v = np.asarray(v, F); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# --- noise -----------------------------------------------------------------------------
def _hash(i):
    h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647).astype(np.int64) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff).astype(F) / 65535


def noise(p, scale=1.0):
    """Smooth value noise from 0 to 1."""
    p = p * F(scale); i = np.floor(p).astype(np.int64); f = (p - i).astype(F); f = f * f * (3 - 2 * f); out = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1):
                w = (f[..., 0] if x else 1 - f[..., 0]) * (f[..., 1] if y else 1 - f[..., 1]) * (f[..., 2] if z else 1 - f[..., 2])
                out = out + w * _hash(i + np.array([x, y, z]))
    return out


def fbm(p, scale=1.0, octaves=4):
    out, k, total = 0, 0.5, 0
    for _ in range(octaves):
        out = out + k * noise(p, scale); total += k; k *= 0.5; scale *= 2.03
    return out / total


# --- shapes ----------------------------------------------------------------------------
def turn(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = *(f(rx) for f in (np.cos, np.sin)), *(f(ry) for f in (np.cos, np.sin)), *(f(rz) for f in (np.cos, np.sin))
    return (np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])).astype(F)


def frame(way, up=(0, 1, 0)):
    """Columns: right, up, ahead."""
    z = unit(way); x = unit(np.cross(up, z)); return np.stack([x, np.cross(z, x), z], 1).astype(F)


class At:
    """A shape moved to a place, and turned."""
    def __init__(self, shape, at=(0, 0, 0), turned=None, size=1.0):
        self.shape, self.at, self.m, self.size = shape, np.asarray(at, F), turned, F(size)

    def __call__(self, p):
        q = p - self.at
        if self.m is not None:
            q = q @ self.m
        return self.shape(q / self.size) * self.size


def ball(r):
    return lambda p: np.linalg.norm(p, axis=-1) - F(r)


def egg(*r):
    r = np.array(r, F)
    def f(p):
        k0 = np.linalg.norm(p / r, axis=-1); k1 = np.linalg.norm(p / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f


def box(w, h, d, soft=0.05):
    half = np.array([w, h, d], F) / 2 - F(soft)
    def f(p):
        q = np.abs(p) - half; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - F(soft)
    return f


def rod(r, h, soft=0.03):
    """Upright, `h` tall, from its middle."""
    def f(p):
        a, b = np.hypot(p[..., 0], p[..., 2]) - F(r) + F(soft), np.abs(p[..., 1]) - F(h) / 2 + F(soft)
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - F(soft)
    return f


def ring(r, t, flat=1.0):
    """Lying on the ground; `flat` is how tall its tube is for its width."""
    return lambda p: np.hypot(np.hypot(p[..., 0], p[..., 2]) - F(r), p[..., 1] / F(flat)) * min(1.0, flat) - F(t)


def cone(r0, r1, h, soft=0.02):
    """Upright from y 0 to h."""
    slope = np.hypot(h, r0 - r1) / h
    def f(p):
        y = p[..., 1]; r = mix(F(r0), F(r1), clamp(y / h)); a = (np.hypot(p[..., 0], p[..., 2]) - r) / slope; b = np.maximum(-y, y - F(h))
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - F(soft)
    return f


def curve(points, n):
    """Catmull-Rom through rows of numbers."""
    p = np.asarray(points, float); t = np.linspace(0, len(p) - 1 - 1e-9, n); i = np.floor(t).astype(int); f = (t - i)[:, None]
    a, b, c, d = p[np.maximum(i - 1, 0)], p[i], p[i + 1], p[np.minimum(i + 2, len(p) - 1)]
    return (0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)).astype(F)


class Tube:
    """A body along a line: points are (x, y, z, radius) with, if wanted, an up. Knows how far along and how near its back everything is."""
    def __init__(self, points, n=40, wide=1.0, up=None, tall=1.0):
        rows = np.asarray(points, float); self.line = curve(rows[:, :4], n); self.wide, self.tall = wide, tall
        ahead = unit(np.gradient(self.line[:, :3], axis=0)); ups = curve(rows[:, 4:7], n) if rows.shape[1] >= 7 else np.broadcast_to(np.asarray(up if up is not None else (0, 1, 0), F), (n, 3))
        ups = unit(ups - ahead * (ups * ahead).sum(-1, keepdims=True)); self.ahead, self.up, self.side = ahead, ups, np.cross(ups, ahead)
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.line[:, :3], axis=0), axis=1))]); self.length = length[-1]; self.along = (length / length[-1]).astype(F)
        from scipy.spatial import cKDTree
        self.tree = cKDTree(self.line[:, :3])

    def near(self, p):
        """distance, how far along (0 to 1), across (-1 to 1) and up (-1 to 1) for points in rows."""
        flat = p.reshape(-1, 3).astype(F); L = self.line; n = len(L); best = np.full(len(flat), 1e9, F); t, a, b = (np.zeros(len(flat), F) for _ in range(3))
        # Only the stretches on either side of whichever knot is nearest, once its own girth is counted.
        far, who = self.tree.query(flat, k=min(10, n)); who = who[np.arange(len(flat)), np.argmin(far - L[who, 3], axis=1)]
        for back in (2, 1, 0, -1):
            i = np.clip(who - back, 0, n - 2); A, B = L[i, :3], L[i + 1, :3]; v = flat - A
            # It lies on the slice that is square to the line there, so that what is painted along it never jumps at a knot.
            g, e = (v * self.ahead[i]).sum(-1), ((flat - B) * self.ahead[i + 1]).sum(-1); inside = ((g >= 0) | (i == 0)) & ((e < 0) | (i == n - 2)); h = clamp(g / np.where(np.abs(g - e) < 1e-9, 1e-9, g - e)); r = mix(L[i, 3], L[i + 1, 3], h); q = v - h[:, None] * (B - A)
            s, u = unit(mix(self.side[i], self.side[i + 1], h[:, None])), unit(mix(self.up[i], self.up[i + 1], h[:, None])); x, y = (q * s).sum(-1), (q * u).sum(-1); z2 = np.maximum((q * q).sum(-1) - x * x - y * y, 0)
            d = np.sqrt((x / self.wide) ** 2 + (y / self.tall) ** 2 + z2) - r + np.where(inside, 0, 1e-3 + 0.5 * np.sqrt(z2)); m = d < best
            best = np.where(m, d, best); t = np.where(m, mix(self.along[i], self.along[i + 1], h), t); a = np.where(m, x / np.maximum(r * self.wide, 1e-6), a); b = np.where(m, y / np.maximum(r * self.tall, 1e-6), b)
        k = min(1.0, self.wide, self.tall); s = p.shape[:-1]
        return (best * k).reshape(s), t.reshape(s), a.reshape(s), b.reshape(s)

    def __call__(self, p):
        return self.near(p)[0]

    def at(self, t):
        i = float(np.interp(t, self.along, np.arange(len(self.along)))); j = min(int(i), len(self.line) - 2); f = i - j; g = lambda a: mix(a[j], a[j + 1], f)
        return g(self.line)[:3], float(g(self.line)[3]), unit(g(self.ahead)), unit(g(self.up)), unit(g(self.side))


def smooth(a, b, k):
    h = clamp(0.5 + 0.5 * (a - b) / k); return mix(a, b, h) - k * h * (1 - h), h


class Clay:
    """Shapes put on, or cut out of, one another in order. What is painted is asked of `paint(p, info)`, where info has whatever a Tube knows."""
    def __init__(self):
        self.ops = []

    def add(self, shape, color="#ffffff", k=0.08, swell=None, free=0.0, glow=0.0):
        """`swell(p, d)` changes the distance; `free` is how much of the spectrum it can wear."""
        self.ops.append(("add", shape, color, k, swell, free, glow)); return self

    def cut(self, shape, color=None, k=0.03):
        self.ops.append(("cut", shape, color, k, None, 0.0, 0.0)); return self

    def both(self, shape, **more):
        """The same again on the other side."""
        flip = np.array([-1, 1, 1], F); self.add(lambda p: np.minimum(shape(p), shape(p * flip)), **more); return self

    def near(self, p):
        """Which shapes matter to which points: most are far from most. Judged a small block of points at a time."""
        if len(p) < 2500 or len(self.ops) < 3:
            return None
        size = float(np.ptp(p, axis=0).max()) / 20 + 1e-6; key = np.floor(p / F(size)).astype(np.int64); key = (key[:, 0] * 73856093) ^ (key[:, 1] * 19349663) ^ (key[:, 2] * 83492791); _, block = np.unique(key, return_inverse=True); n = block.max() + 1; many = np.bincount(block, minlength=n)
        mid = np.stack([np.bincount(block, p[:, i], n) / many for i in range(3)], 1).astype(F); r = np.zeros(n, F); np.maximum.at(r, block, np.linalg.norm(p - mid[block], axis=1).astype(F)); at = [np.broadcast_to(op[1](mid), (n,)).astype(F) for op in self.ops]; best = np.min([v for v, op in zip(at, self.ops) if op[0] == "add"], axis=0)
        return [(v - r <= (best if op[0] == "add" else np.maximum(-best, 0)) + r * 1.3 + op[3] + (0.12 * size * 20 if op[4] is not None else 0.02 * size))[block] for v, op in zip(at, self.ops)]

    def field(self, p, paint=False):
        shape_ = p.shape[:-1]; p = p.reshape(-1, 3).astype(F); close = self.near(p); D = np.full(len(p), 1e3, F); C = np.ones(p.shape, F) if paint else None; E = np.zeros(p.shape, F) if paint else None  # along, free, glow
        for i, (how, shape, color, k, swell, free, glow) in enumerate(self.ops):
            at = slice(None) if close is None or close[i].all() else np.flatnonzero(close[i])
            if not isinstance(at, slice) and not len(at):
                continue
            q, d, info = p[at], D[at], None
            if isinstance(shape, Tube):
                n, t, a, b = shape.near(q); info = (t, a, b)
            else:
                n = shape(q).astype(F)
            if swell is not None:
                n = n + (swell(q, info) if info else swell(q)).astype(F)
            if how == "add":
                d, h = smooth(d, n, k)
            else:
                h = clamp(0.5 - 0.5 * (d + n) / k); d = mix(d, -n, h) + k * h * (1 - h)
            D[at] = d
            if paint and color is not None:
                # A seam between two paints is sharper than the seam between two shapes.
                h = clamp((h - 0.5) * 4 + 0.5)[..., None]; on = np.flatnonzero(h[:, 0] > 0)
                if len(on):
                    sub = tuple(x[on] for x in info) if info else None; own = color(q[on], sub) if callable(color) else np.broadcast_to(rgb(color), (len(on), 3)); at = (np.arange(len(p)) if isinstance(at, slice) else at)[on]; C[at] = mix(C[at], own.astype(F), h[on]); E[at] = mix(E[at], np.stack(np.broadcast_arrays(sub[0] if sub else E[at, 0], F(free), F(glow)), -1), h[on])
        return (D.reshape(shape_), C.reshape(*shape_, 3), E.reshape(*shape_, 3)) if paint else D.reshape(shape_)

    def normal(self, p, e=0.004):
        k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F); return unit(sum(self.field(p + v * F(e))[..., None] * v for v in k))

    def surface(self, low, high, size):
        """Its skin as triangles, looked for only where it can be."""
        from skimage.measure import marching_cubes
        low, high = np.asarray(low, F), np.asarray(high, F); n = np.ceil((high - low) / size).astype(int) + 1; B = 16; field = np.full(n, 1.0, F)
        axes = [low[i] + np.arange(n[i]) * F(size) for i in range(3)]; starts = [np.arange(0, n[i], B) for i in range(3)]
        mids = np.stack(np.meshgrid(*[low[i] + (starts[i] + B / 2) * F(size) for i in range(3)], indexing="ij"), -1).astype(F); far = self.field(mids); reach = size * B * 1.05
        for a, b, c in np.argwhere(np.abs(far) < reach * 1.25):
            s = [slice(starts[i][v], min(starts[i][v] + B, n[i])) for i, v in enumerate((a, b, c))]; p = np.stack(np.meshgrid(*[axes[i][s[i]] for i in range(3)], indexing="ij"), -1); field[tuple(s)] = self.field(p)
        for a, b, c in np.argwhere(far <= -reach * 1.25):
            field[tuple(slice(starts[i][v], min(starts[i][v] + B, n[i])) for i, v in enumerate((a, b, c)))] = -1.0
        v, f, _, _ = marching_cubes(field, 0.0, spacing=(size,) * 3); v = v.astype(F) + low
        for _ in range(2):
            v -= self.field(v)[:, None] * self.normal(v, size * 0.5) * F(0.9)
        return v, f.astype(np.int64)
