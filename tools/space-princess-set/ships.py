"""The squadron's four, and what a captain sees of the ship that the bridge is in. Cats second and machines first:
the ears are intakes, the paws are guns, the tail is a boom. The four look along +z and are about three units long;
the big one is in metres, round a captain whose eyes are 1.2 over the middle."""
import numpy as np

from clay import At, Clay, F, Tube, ball, box, clamp, cone, curve, egg, fbm, frame, mix, noise, rgb, ring, rod, step, turn, unit
from piece import Piece
from stuff import AMBER, CORAL, CORAL_DEEP, CORAL_LIGHT, CREAM, DARK, GLASS, GREY, dice, enamel, line

NAVY = rgb("#2a2f5e")


def plated(body, light, deep, k=1.7, grey=0.10):
    body, light, deep = rgb(body), rgb(light), rgb(deep)
    def paint(p, info=None):
        side = np.abs(p[..., 0]) * k; c, _ = enamel(p[..., 2] * k, side + p[..., 1] * k * 0.5, 0.05, body, light, deep, grey, 0.0); return c
    return paint


def glass(p, info=None):
    c = mix(rgb("#16122e"), rgb("#3c6f96"), step(-0.1, 0.9, unit(p * 0 + np.array([0, 1, 0], F))[..., 1] * step(0.15, 0.55, p[..., 1]))[..., None]); return mix(c, rgb("#ffb9a0"), (step(0.06, 0.0, np.abs(p[..., 0] + 0.10 + p[..., 2] * 0.1)) * 0.5)[..., None])


def ears(c, x, y, z, size, paint, inner="#3a2148"):
    for s in (-1, 1):
        m = turn(-0.15, s * 0.12, -s * 0.22); at = np.array([s * x, y, z], F)
        def ear(p, k=size): return np.maximum(np.abs(p[..., 2]) - 0.16 * k - 0.10 * (k - p[..., 1]), np.maximum(-p[..., 1] - 0.1 * k, (np.abs(p[..., 0]) * 1.55 + p[..., 1] - k) * 0.55)) - 0.02
        c.add(At(ear, at, m), paint, k=0.04); c.cut(At(lambda p, k=size: ear(p * 1.0 + np.array([0, 0.0, -0.34 * k], F), k * 0.72), at, m), rgb(inner), 0.02)


def flame(p, at, r, color="#9ffcf0"):
    x, y, z = at; p.sheet([[(x + np.sin(a) * q, y + np.cos(a) * q, z + (0.1 * r if i == 0 else 0)) for a in np.linspace(0, 2 * np.pi, 11)] for i, q in enumerate((0.0, r * 0.6, r))], lambda u, v, q: mix(rgb("#ffffff"), rgb(color), step(0.2, 0.9, u)[:, None]), glow=1.0)


def wing(c, line_, paint, thin=0.10, k=0.05):
    """A blade: (x, y, z, half its width) from root to tip; the other side too."""
    for s in (-1, 1):
        rows = np.array(line_, float); rows[:, 0] *= s; c.add(Blade(rows, thin), paint, k=k)


class Blade:
    """Flat, tapered, with a soft edge: rows of x, y, z and half a width along z."""
    def __init__(self, rows, thin):
        self.rows, self.thin = curve(rows, 24), thin

    def __call__(self, p):
        r = self.rows; x = r[:, 0]; o = np.argsort(x); k = clamp(p[..., 0], x.min(), x.max()); y, z, w = (np.interp(k, x[o], r[o, i]).astype(F) for i in (1, 2, 3)); over = np.abs(p[..., 0] - k); e = np.abs(p[..., 2] - z) / np.maximum(w, 1e-3); thick = self.thin * (1 - 0.75 * clamp(e) ** 2) * (0.35 + 0.65 * w / r[:, 3].max())
        a, b = np.maximum(np.abs(p[..., 2] - z) - w, 0), np.maximum(np.abs(p[..., 1] - y) - thick, 0); inside = np.minimum(np.maximum(np.abs(p[..., 2] - z) - w, np.abs(p[..., 1] - y) - thick), 0); return (np.sqrt(a * a + b * b + over * over) + inside) * 0.8 - 0.012


def petal_wing():
    """Maribel's: four swept swallowtail blades, rose-pink, with a radio mast that has been mended."""
    paint = plated("#dd7c86", "#ffb4ae", "#8a3c50"); dark = plated("#3a3a6c", "#5a5a9c", "#1c1c3c"); c = Clay()
    c.add(Tube([(0, 0, -1.25, 0.24), (0, 0.02, -0.8, 0.33), (0, 0.03, -0.1, 0.36), (0, 0.0, 0.7, 0.27), (0, -0.04, 1.35, 0.14), (0, -0.05, 1.75, 0.05)], 40, wide=1.15, tall=0.85), lambda p, info: np.where((p[..., 1] < -0.10)[..., None], dark(p), paint(p)))
    c.add(At(egg(0.24, 0.24, 0.62), (0, 0.24, 0.28)), lambda p, info=None: glass(p), k=0.02); wing(c, [(0.2, 0.02, -0.15, 0.55), (0.9, 0.16, -0.50, 0.38), (1.55, 0.34, -1.05, 0.10)], paint); wing(c, [(0.2, -0.06, -0.55, 0.42), (0.75, -0.24, -0.95, 0.28), (1.20, -0.44, -1.40, 0.08)], paint)
    ears(c, 0.24, 0.26, -0.32, 0.36, paint)
    for s in (-1, 1): c.add(At(rod(0.15, 0.85, 0.04), (s * 0.36, -0.06, -0.95), turn(1.5708)), GREY, k=0.04); c.add(Tube([(s * 0.72, 0.10, -0.2, 0.06), (s * 0.72, 0.10, 0.45, 0.05)], 6), GREY, k=0.02)
    c.add(At(box(0.34, 0.03, 0.30, 0.012), (0, 0.285, -0.68)), AMBER, k=0.01)
    p = Piece("petal-wing", 1024).clay(c, (-1.8, -0.8, -1.7), (1.8, 0.9, 1.9), 0.03, 2100); p.pipe([(0.1, 0.3, -0.75), (0.12, 0.62, -0.8), (0.10, 0.95, -0.9)], [0.018, 0.014, 0.008], GREY, around=4, steps=3)
    for s in (-1, 1): flame(p, (s * 0.36, -0.06, -1.385), 0.12)
    return p


def prism_lance():
    """Azure's: one long needle, ruled in gold, and nothing on it that is not needed."""
    paint = plated("#2f8fb4", "#8fe6f4", "#1c3f6c"); dark = plated("#26336a", "#4a5cae", "#141c40"); c = Clay()
    c.add(Tube([(0, 0, -1.35, 0.20), (0, 0.02, -0.9, 0.27), (0, 0.02, -0.1, 0.25), (0, 0, 0.9, 0.14), (0, -0.01, 1.8, 0.06), (0, -0.01, 2.3, 0.02)], 46, wide=1.05, tall=0.9), lambda p, info: np.where((np.abs(p[..., 0]) < 0.035)[..., None], rgb("#ffcf5a"), np.where((p[..., 1] < -0.05)[..., None], dark(p), paint(p))))
    c.add(At(egg(0.17, 0.18, 0.55), (0, 0.18, 0.10)), lambda p, info=None: glass(p), k=0.02); wing(c, [(0.15, 0.0, -0.55, 0.50), (0.7, -0.06, -0.95, 0.26), (1.25, -0.12, -1.45, 0.06)], paint, 0.07); wing(c, [(0.12, 0.02, 0.62, 0.20), (0.5, 0.06, 0.48, 0.05)], paint, 0.05)
    ears(c, 0.18, 0.20, -0.48, 0.34, paint); c.add(Tube([(0, 0.15, -0.95, 0.20), (0, 0.50, -1.20, 0.14), (0, 0.82, -1.50, 0.05)], 14, wide=0.22), lambda p, info: paint(p), k=0.05)
    c.add(At(rod(0.21, 0.5, 0.04), (0, 0, -1.3), turn(1.5708)), GREY, k=0.04); p = Piece("prism-lance", 1024).clay(c, (-1.5, -0.6, -1.9), (1.5, 1.1, 2.5), 0.03, 1900); flame(p, (0, 0, -1.56), 0.16); return p


def halo_fin():
    """Solenne's: two rings round one steady middle, in old gold."""
    paint = plated("#d99a2b", "#ffe08a", "#7a4a1c"); navy = plated("#2a2f5e", "#4b539a", "#14163a"); c = Clay()
    def hoop(p, info=None): a = np.arctan2(p[..., 0], p[..., 2]); return enamel(a * 7 / np.pi, np.hypot(p[..., 0], p[..., 2]) * 3, 0.05, rgb("#d99a2b"), rgb("#ffe08a"), rgb("#7a4a1c"), 0.1, 0.05)[0]
    c.add(At(ring(1.28, 0.13, 0.6), (0, 0, -0.1)), hoop); c.add(At(ring(0.84, 0.085, 0.7), (0, 0.05, -0.1)), hoop, k=0.02); c.add(At(egg(0.52, 0.26, 0.60), (0, 0.03, -0.08)), lambda p, info=None: navy(p), k=0.05); c.add(At(egg(0.32, 0.30, 0.36), (0, 0.18, 0.06)), lambda p, info=None: glass(p), k=0.02)
    for a in (0.55, 2.3, -0.55, -2.3): c.add(Tube([(np.sin(a) * 0.4, 0, np.cos(a) * 0.4 - 0.1, 0.07), (np.sin(a) * 1.25, 0, np.cos(a) * 1.25 - 0.1, 0.09)], 8), GREY, k=0.05)
    ears(c, 0.30, 0.20, -0.30, 0.36, paint); c.add(Tube([(0, 0, 0.3, 0.15), (0, -0.02, 1.0, 0.12), (0, -0.02, 1.6, 0.05)], 12), lambda p, info: paint(p), k=0.08)
    for s in (-1, 1): c.add(At(rod(0.13, 0.42, 0.04), (s * 0.34, -0.02, -1.32), turn(1.5708)), GREY, k=0.05)
    p = Piece("halo-fin", 1024).clay(c, (-1.6, -0.5, -1.7), (1.6, 0.8, 1.8), 0.03, 2300)
    for s in (-1, 1): flame(p, (s * 0.34, -0.02, -1.54), 0.11)
    return p


def comet_crown():
    """Vivi's: a three-pointed star with patches on it, each of them somebody's name."""
    paint = plated("#8f6bd0", "#cdb0ff", "#4a2f7e"); c = Clay(); patch = lambda p: np.where((dice(p[..., 0] * 3.1, p[..., 2] * 3.1) > 0.90)[..., None], np.where((dice(p[..., 0] * 3.1 + 9, p[..., 2] * 3.1) > 0.5)[..., None], rgb("#ff8a72"), rgb("#ffcf5a")), paint(p))
    c.add(Tube([(0, 0, -1.0, 0.27), (0, 0.04, -0.3, 0.36), (0, 0.0, 0.6, 0.24), (0, -0.03, 1.5, 0.05)], 30, wide=1.2, tall=0.8), lambda p, info: patch(p)); c.add(At(egg(0.24, 0.23, 0.5), (0, 0.24, 0.22)), lambda p, info=None: glass(p), k=0.02)
    wing(c, [(0.2, 0.0, -0.45, 0.62), (0.9, 0.02, -0.62, 0.34), (1.65, 0.10, -0.95, 0.05)], lambda p, info=None: patch(p), 0.12); ears(c, 0.26, 0.24, -0.32, 0.38, lambda p, info=None: patch(p))
    c.add(Tube([(0, 0.2, -0.75, 0.10), (0, 0.62, -1.15, 0.07), (0, 0.95, -1.65, 0.02)], 14, wide=0.5), lambda p, info: patch(p), k=0.08)
    for s in (-1, 1): c.add(At(rod(0.17, 0.6, 0.05), (s * 0.34, -0.04, -1.05), turn(1.5708)), GREY, k=0.05); c.add(At(ring(0.16, 0.035), (s * 0.34, -0.04, -1.36), turn(1.5708)), AMBER, k=0.01)
    p = Piece("comet-crown", 1024).clay(c, (-1.9, -0.6, -1.9), (1.9, 1.2, 1.7), 0.03, 2000)
    for s in (-1, 1): flame(p, (s * 0.34, -0.04, -1.36), 0.14, "#ff9ce0")
    return p


PAWS = ((-3.5, -1.75, 11.5), (3.5, -1.75, 11.5))


HULL = plated("#dd7c86", "#ffb4ae", "#8a3c50", 0.42, 0.12)


def bow():
    """The ship, from its own captain's chair: two paws and a prow ahead. What is behind is another piece, since nobody sees both at once."""
    c = Clay(); base = HULL
    def paws(p, info=None): a = (p[..., 2] - 9) * 0.9; band = (np.floor(a) % 3 == 0) & (p[..., 2] < 9.6); return np.where(band[..., None], mix(CORAL_DEEP, CORAL, 0.35), base(p))
    for x, y, z in PAWS:
        c.add(Tube([(x * 0.92, y - 0.55, 2.2, 1.0), (x, y - 0.1, 6.4, 0.94), (x, y, 9.4, 0.98), (x, y + 0.02, 10.8, 1.12), (x, y, 11.75, 0.80)], 40), lambda p, info: paws(p), k=0.1)
        for k in (-1, 0, 1): c.add(At(egg(0.40, 0.50, 0.62), (x + k * 0.62, y + 0.28 - abs(k) * 0.20, 11.35)), lambda p, info=None: CORAL_LIGHT * np.ones_like(p), k=0.10); c.cut(At(rod(0.16, 1.2, 0.02), (x + k * 0.60, y + 0.20 - abs(k) * 0.20, 11.9), turn(1.5708)), DARK, 0.03)
        for z1 in (7.6, 9.9): c.add(At(ring(1.02, 0.10), (x, y, z1), turn(1.5708)), GREY, k=0.04)
        c.add(At(box(0.9, 0.10, 1.5, 0.04), (x, y + 0.98, 8.6)), AMBER, k=0.03); c.add(At(box(0.62, 0.14, 0.9, 0.04), (x, y + 1.02, 8.5)), DARK, k=0.02)
    # The prow: low, so that it is under the view and not in it.
    c.add(Tube([(0, -2.9, 1.5, 1.6), (0, -2.55, 4.5, 1.15), (0, -2.15, 7.0, 0.72), (0, -2.0, 8.6, 0.30)], 30, wide=1.5, tall=0.8), lambda p, info: base(p), k=0.5); c.add(At(box(0.8, 0.08, 0.9, 0.03), (0, -1.62, 6.5), turn(0.16)), rgb("#e5af43"), k=0.02); c.add(At(ring(0.26, 0.05), (0, -1.53, 6.5), turn(0.16)), DARK, k=0.01)
    p = Piece("bow", 1024, smooth=2, fixed=True).clay(c, (-5.5, -5.5, 0.5), (5.5, 0.4, 12.9), 0.10, 4200); p.pipe([(0, -1.5, 7.4), (0.02, -0.9, 7.5), (0, -0.35, 7.6)], [0.05, 0.035, 0.012], GREY, around=4, steps=3)
    for x, y, z in PAWS: p.sheet([[(x + np.sin(a) * r, y + 1.10, 8.5 + np.cos(a) * r) for a in np.linspace(0, 2 * np.pi, 9)] for r in (0.0, 0.2)], lambda u, v, q: np.broadcast_to(mix(AMBER, CREAM, 0.5), q.shape), glow=1.0)
    return p


def stern():
    """A long striped back with fins, lit hatches and a foot with an engine in it on either side."""
    c = Clay(); base = HULL
    def back(p, info):
        t, a, b = info; c = base(p); wave = np.sin(t * 40 + np.abs(a) * 2.2); stripe = step(0.35, 0.50, wave) * step(-0.25, 0.05, b); c = mix(c, mix(rgb("#8f2f55"), rgb("#c0506c"), 0.3), (stripe * 0.85)[..., None]); return mix(c, CORAL_DEEP * 0.7, (step(-0.3, -0.8, b) * 0.7)[..., None])
    c.add(Tube([(0, -3.9, -4.6, 3.2), (0, -4.1, -11, 3.6), (0, -4.1, -19, 3.75), (0, -3.7, -27, 3.0), (0, -3.1, -33, 1.7), (0, -2.9, -35.6, 0.7)], 60, wide=1.25), back, k=0.3, swell=lambda p, info: 0.05 * line(info[0] * 15, 0.03))
    for z in (-9.5, -15.5, -21.5): c.add(At(box(1.5, 0.3, 2.4, 0.12), (0, -0.52 + (0.28 if z < -20 else 0) * -1, z)), GREY, k=0.1); c.cut(At(box(1.0, 0.3, 1.8, 0.05), (0, -0.34 + (0.28 if z < -20 else 0) * -1, z)), DARK, 0.03)
    for s in (-1, 1):
        c.add(Tube([(s * 4.0, -4.6, -19, 1.4), (s * 5.6, -4.3, -24.5, 1.5), (s * 6.3, -3.9, -29.5, 1.35), (s * 6.4, -3.8, -32.6, 1.15)], 26), lambda p, info: np.where((p[..., 2] < -31.2)[..., None], GREY, base(p)), k=0.4)
        for z1 in (-28.5, -31.4): c.add(At(ring(1.34, 0.16), (s * 6.35, -3.87, z1), turn(1.5708)), GREY, k=0.06)
        for k, (x, z, high) in enumerate(((2.9, -13.0, 5.2), (2.3, -24.0, 3.6))):
            m = turn(0, 0, -s * 0.55); at = np.array([s * x, -1.7, z], F)
            def fin(p, high=high): y = p[..., 1]; u = clamp(y / high); w = mix(2.3, 0.55, u) * high / 5; mid = -1.5 * u * u * high / 5; d = np.abs(p[..., 2] - mid) - w; return np.maximum(np.maximum(d * 0.85, np.abs(p[..., 0]) - 0.20 * (1 - 0.5 * u)), np.maximum(-y - 1, y - high)) - 0.08
            c.add(At(fin, at, m), lambda p, info=None: np.where((p[..., 1] > 1.2)[..., None], CORAL_LIGHT, base(p)), k=0.25)
    p = Piece("stern", 1024, fixed=True).clay(c, (-9, -8.2, -37.5), (9, 4.5, -1), 0.17, 5200)
    for z in (-9.5, -15.5, -21.5): p.sheet([[(x, -0.45 - (0.28 if z < -20 else 0), z + d) for d in (-0.8, 0.8)] for x in (-0.42, 0.42)], lambda u, v, q: np.broadcast_to(mix(AMBER, CREAM, 0.4), q.shape), glow=1.0, normal=(0, 1, 0))
    for s in (-1, 1): p.sheet([[(s * 6.4 + np.sin(a) * r, -3.8 + np.cos(a) * r, -33.3) for a in np.linspace(0, 2 * np.pi, 15)] for r in (0.0, 0.6, 1.0)], lambda u, v, q: mix(rgb("#ffffff"), rgb("#7fe9f0"), u[:, None]), glow=1.0)
    return p


def tail():
    """It sways by how far along it is."""
    tube = Tube([(0, -2.5, -31, 0.95), (0, -1.3, -35, 0.86), (0, 2.4, -38, 0.80), (0, 6.4, -37.4, 0.78), (0, 8.9, -34.6, 0.84), (0, 9.0, -32.2, 0.74), (0, 8.35, -31.0, 0.30)], 70); base = plated("#dd7c86", "#ffb4ae", "#8a3c50", 0.42, 0.12)
    def paint(p, info): t = info[0]; c, _ = enamel(t * 22, np.arctan2(info[1], info[2]) + 3, 0.05, CORAL, CORAL_LIGHT, CORAL_DEEP, 0.1, 0.0); c = mix(c, rgb("#8f2f55"), (step(0.3, 0.45, np.sin(t * 44)) * 0.85)[..., None]); return mix(c, CREAM, step(0.84, 0.86, t)[..., None])
    c = Clay().add(tube, paint, swell=lambda p, info: 0.06 * line(info[0] * 22, 0.06)); p = Piece("tail", 512).clay(c, (-1.4, -4, -39.5), (1.4, 10.5, -29.5), 0.11, 1200)
    # How far along each corner is, is also how much it sways.
    k, cl, v, n, f, e, more = p.parts[0]; p.parts[0] = (k, cl, v, n, f, np.column_stack([e[:, :3], e[:, 0]]), more); return p


PIECES = {"petal-wing": petal_wing, "prism-lance": prism_lance, "halo-fin": halo_fin, "comet-crown": comet_crown, "bow": bow, "stern": stern, "tail": tail}
