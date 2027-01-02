"""The four co-pilots, each on the end of a pilot's console: Biscuit, Comet, Butter and Glitch,
from the cards the bridge had before (Kind Robots, public/space-princess-vr/bridge). One mesh
and one picture for all four. Their tails are what `wave` moves.
"""
import numpy as np

from clay import At, Clay, F, Tube, clamp, cone, egg, fbm, mix, noise, rgb, step, turn, unit
from piece import Piece

# CREW in packages/space-princess/plan.ts: degrees round, how far, how high the picture began; and which end of the console has the cat.
DECK = None
POSTS = {"comet": (-124, 3.15, 0.64, 1), "biscuit": (124, 3.15, 0.62, -1), "butter": (-153, 4.5, 0.72, 1), "glitch": (153, 4.5, 0.62, -1)}


class Moved:
    """Clay that was made at the origin, looking ahead, and stands somewhere else."""
    def __init__(self, clay, at, m, size):
        self.clay, self.at, self.m, self.size = clay, np.asarray(at, F), np.asarray(m, F), F(size)

    def own(self, p):
        return ((p - self.at) @ self.m / self.size).astype(F)

    def field(self, p, paint=False):
        if not paint: return self.clay.field(self.own(p)) * self.size
        d, c, e = self.clay.field(self.own(p), True); return d * self.size, c, e

    def normal(self, p, e=0.004):
        return self.clay.normal(self.own(p), float(e / self.size)) @ self.m.T

    def surface(self, low, high, size):
        v, f = self.clay.surface(low, high, float(size / self.size)); return v * self.size @ self.m.T + self.at, f


def limb(points):
    """Round all the way along, from ball to ball; for what a Tube would show its slices on."""
    p = np.asarray(points, F)
    def f(q):
        out = None
        for a, b in zip(p[:-1], p[1:]):
            d = b[:3] - a[:3]; h = clamp(((q - a[:3]) @ d) / (d @ d)); r = np.linalg.norm(q - a[:3] - h[..., None] * d, axis=-1) - mix(a[3], b[3], h)
            out = r if out is None else np.minimum(out, r) - np.log1p(np.exp(-np.abs(out - r) * 260)) / 260
        return out.astype(F)
    return f


def cat(fur, deep, pale, eyes, pattern, plump=1.0, jacket=False):
    fur, deep, pale, eyes = rgb(fur), rgb(deep), rgb(pale), rgb(eyes); HEAD = np.array([0, 0.300, 0.045], F)
    def coat(p, info=None):
        soft = noise(p * np.array([1, 0.35, 1], F), 190)[..., None] * 0.14 - 0.07; c = np.broadcast_to(fur, p.shape) * (1 + soft); q = p - HEAD
        if pattern == "tabby" or pattern == "faint":
            round_ = np.arctan2(np.abs(p[..., 0]), 0.02 - p[..., 2]); s = np.sin(p[..., 1] * 150 + 3.0 * np.cos(round_ * 2) + noise(p, 34) * 3.2); body = step(0.35, 0.62, s) * step(0.5, 0.9, round_ * 0 + 1) * (p[..., 1] < 0.235)
            brow = step(0.45, 0.75, np.cos(q[..., 0] * 210)) * step(0.022, 0.034, q[..., 1]) * step(0.045, 0.030, np.abs(q[..., 0])) * (p[..., 1] > 0.24); cheek = step(0.45, 0.75, np.sin(q[..., 1] * 230 + np.abs(q[..., 0]) * 60)) * step(0.050, 0.060, np.abs(q[..., 0])) * (p[..., 1] > 0.235) * step(0.03, 0.01, q[..., 1])
            c = mix(c, deep, (np.maximum(np.maximum(body, brow), cheek) * (0.92 if pattern == "tabby" else 0.42))[..., None])
        if pattern == "patches":
            patch = step(0.50, 0.53, fbm(p + np.array([0.31, 0, 0.13], F), 11, 2)) * np.maximum(step(0.03, -0.03, p[..., 2]), step(0.018, 0.035, q[..., 1])); c = mix(c, deep, patch[..., None])
        breast = step(0.055, 0.02, np.abs(p[..., 0])) * step(0.02, 0.055, p[..., 2]) * step(0.03, 0.08, p[..., 1]) * (p[..., 1] < 0.235); c = mix(c, pale, (breast * 0.85)[..., None])
        return c
    def muzzle(p, info=None):
        # The mouth is a pen's: down from the nose, and a curl to either side.
        x, y = np.abs(p[..., 0]), p[..., 1]; curl = step(0.0017, 0.0007, np.abs(y - 0.2688 - 34 * (x - 0.0095) ** 2)) * (x < 0.0205); down = step(0.0015, 0.0006, x) * (y > 0.2710) * (y < 0.2830)
        return mix(np.broadcast_to(pale, p.shape), rgb("#5c2038"), (np.maximum(curl, down) * 0.85 * (y > 0.2))[..., None])
    C = Clay(); k = plump
    C.add(At(egg(0.088 * k, 0.078, 0.098 * k), (0, 0.078, -0.05)), coat, free=0)
    C.add(limb([(0, 0.08, -0.05, 0.080 * k), (0, 0.155, -0.018, 0.070 * k), (0, 0.235, 0.022, 0.052 * k)]), coat, k=0.05)
    C.both(At(egg(0.042 * k, 0.058, 0.068), (0.068 * k, 0.062, -0.012), turn(0.15, 0.12, 0)), color=coat, k=0.025)
    C.both(At(egg(0.022, 0.016, 0.046), (0.076 * k, 0.015, 0.052)), color=coat, k=0.012)
    leg = limb([(0.036, 0.165, 0.030, 0.030), (0.037, 0.085, 0.058, 0.021), (0.037, 0.018, 0.072, 0.018)]); C.both(leg, color=coat, k=0.022); C.both(At(egg(0.023, 0.016, 0.031), (0.037, 0.016, 0.084)), color=muzzle if pattern == "patches" else coat, k=0.012)
    for x in (-1, 1):
        for t in (-0.5, 0.5): C.cut(At(egg(0.0016, 0.010, 0.010), (x * 0.037 + t * 0.014, 0.014, 0.114)), deep * 0.5, k=0.003)
    if jacket:
        black = lambda p, info=None: mix(rgb("#231d33"), rgb("#7d74a6"), (step(0.52, 0.72, fbm(p, 42, 3)) * 0.55)[..., None])
        C.add(limb([(0, 0.088, -0.046, 0.086), (0, 0.155, -0.016, 0.080), (0, 0.222, 0.018, 0.063)]), black, k=0.006); C.both(limb([(0.040, 0.178, 0.026, 0.038), (0.040, 0.10, 0.056, 0.029), (0.039, 0.062, 0.064, 0.027)]), color=black, k=0.010)
        C.add(At(egg(0.026, 0.050, 0.022), (0, 0.205, 0.066), turn(-0.34, 0, 0)), coat, k=0.006); C.both(At(egg(0.021, 0.044, 0.008), (0.033, 0.192, 0.074), turn(-0.36, 0.45, -0.42)), color=lambda p, info=None: black(p) * 1.7, k=0.004)
        for y in (0.105, 0.130, 0.155): C.both(At(egg(0.0052, 0.0052, 0.005), (0.027, y, 0.066 + (0.155 - y) * 0.05)), color="#ffd24a", k=0.002)
    # ---- the head
    C.add(At(egg(0.084, 0.071, 0.072), HEAD), coat, k=0.022); C.both(At(egg(0.040, 0.034, 0.036), (0.036, 0.278, 0.072)), color=coat, k=0.03)
    C.both(At(egg(0.019, 0.0155, 0.016), (0.0135, 0.2745, 0.108)), color=muzzle, k=0.008); C.add(At(egg(0.013, 0.012, 0.012), (0, 0.262, 0.103)), muzzle, k=0.008)
    for x in (-1, 1):
        m = turn(-0.10, x * 0.25, -x * 0.34); at = np.array([x * 0.051, 0.338, 0.036], F); ear = cone(0.036, 0.005, 0.078, 0.004); flat = lambda p, e=ear: e(p * np.array([1, 1, 2.0], F)) * 0.6; C.add(At(flat, at, m), coat, k=0.014)
        C.cut(At(lambda p: cone(0.025, 0.003, 0.058, 0.003)(p * np.array([1, 1, 1.7], F)) * 0.65, at + m @ np.array([0, 0.010, 0.016], F), m), rgb("#e8668f") if not jacket else rgb("#e2479c"), k=0.006)
    nose = rgb("#e0517f") if pattern != "tabby" else rgb("#5a2430"); C.add(At(egg(0.0082, 0.0058, 0.006), (0, 0.2855, 0.1215)), nose, k=0.003)
    for x in (-1, 1):
        at = np.array([x * 0.0365, 0.3060, 0.0965], F); m = turn(0.06, x * 0.36, 0)
        def iris(p, info=None, at=at, m=m, x=x):
            q = (p - at) @ m; r = np.hypot(q[..., 0], q[..., 1]) / 0.0255; c = mix(eyes * 1.25, eyes * 0.6, step(-0.4, 0.9, q[..., 1] / 0.0255)[..., None]); c = mix(c, rgb("#0c0714"), step(0.62, 0.55, np.hypot(q[..., 0] / 0.0125, q[..., 1] / 0.0175) * 0.62)[..., None]); c = mix(c, rgb("#0c0714"), step(0.84, 0.93, r)[..., None])
            a = np.hypot(q[..., 0] + 0.0075, q[..., 1] - 0.0090) / 0.0064; b = np.hypot(q[..., 0] - 0.0085, q[..., 1] + 0.0095) / 0.0032; return mix(c, rgb("#ffffff"), np.maximum(step(1.0, 0.8, a), step(1.0, 0.8, b))[..., None])
        C.add(At(egg(0.0280, 0.0285, 0.019), at - m @ np.array([0, 0, 0.0015], F), m), rgb("#140a1c"), k=0.004); C.add(At(egg(0.0255, 0.0258, 0.0195), at, m), iris, k=0.002)
    tail = Tube([(0.0, 0.035, -0.125 * k, 0.024), (0.055, 0.030, -0.165 * k, 0.023), (0.115, 0.050, -0.150 * k, 0.022), (0.145, 0.110, -0.110, 0.021), (0.135, 0.175, -0.100, 0.020), (0.160, 0.225, -0.115, 0.013)], 50)
    tip = lambda p, info: mix(coat(p), deep if pattern in ("tabby", "faint", "patches") else fur * 0.6, (step(0.80, 0.84, info[0]) if pattern != "tabby" else step(0.3, 0.6, np.sin(info[0] * 42)))[..., None]); C.add(tail, tip, k=0.02); C.tail = tail; return C


CATS = {
    "biscuit": dict(fur="#f6a02c", deep="#d4422a", pale="#ffdf9e", eyes="#3fb6c8", pattern="tabby"),
    "comet": dict(fur="#f3ecf2", deep="#4cb9de", pale="#ffffff", eyes="#2f86c4", pattern="patches"),
    "butter": dict(fur="#eda63a", deep="#c4711f", pale="#ffe2a4", eyes="#4fa6bd", pattern="faint", plump=1.16),
    "glitch": dict(fur="#a883dc", deep="#6c4bb0", pale="#cdb2f2", eyes="#f2dc4a", pattern="plain", jacket=True),
}
SIZE = 0.86


def cats(only=None):
    import re
    from pathlib import Path
    plan = (Path(__file__).resolve().parents[2] / "packages/space-princess/plan.ts").read_text(); deck = float(re.search(r"DECK = (-?[\d.]+)", plan).group(1)); piece = Piece("cats", 2048, smooth=2)
    for name, (az, far, foot, end) in POSTS.items():
        if only and name not in only: continue
        a = np.radians(az); at = np.array([np.sin(a) * far, deck, np.cos(a) * far]); to = unit([-at[0], 0, -at[2]]); right = unit(np.cross([0, 1, 0], to)); turned = end * 1.16
        # On the bench, a quarter of the way round it, and looking at the captain.
        here = at + (right * np.sin(turned) + to * np.cos(turned)) * 0.445; here[1] = deck + foot + 0.14 + 0.045; look = unit(np.array([-here[0], 0, -here[2]])); m = np.stack([unit(np.cross([0, 1, 0], look)), [0, 1, 0], look], 1).astype(F)
        if only: here, m = np.zeros(3), np.eye(3)
        own = cat(**CATS[name]); c = Moved(own, here, m, SIZE); piece.clay(c, (-0.20, -0.005, -0.26), (0.21, 0.45, 0.15), 0.0036, 1900); kind, _, v, _, _, e, _ = piece.parts[-1]
        d, t, _, _ = own.tail.near(c.own(v)); on = d < 0.012; e[:, 0] = np.where(on, t, 0); e[:, 3] = np.where(on, step(0.25, 1.0, t), 0); e[:, 1] = 0
    return piece


PIECES = {"cats": cats}
