"""Body sliders. Each is a smooth push through space, held to the bones it belongs to, so skin,
suit, boots and ink laid on one another all move together and nothing has to be fitted again.

`Shape(rig, marks...)` finds the places on one body; `moves(...)` gives, for any part worn on it,
how far each point goes with a slider at its end (10). At -10 it goes as far the other way.
"""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

SLIDERS = ["arms", "tone", "bust", "waist", "hips"]   # height is the whole figure's size, so no mesh carries it
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def bump(values, middle, width):
    return np.exp(-0.5 * ((values - middle) / width) ** 2)


def ramp(values, start, end):
    t = np.clip((values - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def welded(points, faces):
    """One id per place, so split texture seams count as one surface."""
    _, first, same = np.unique(points.round(6), axis=0, return_index=True, return_inverse=True)
    same = same.reshape(-1)
    return first, same, same[faces]


def facing(points, same, faces, count):
    """Smooth normals of the welded surface, one for each original point."""
    a, b, c = points[faces[:, 0]], points[faces[:, 1]], points[faces[:, 2]]
    turned, out = np.cross(b - a, c - a), np.zeros((count, 3))
    ids = same[faces]
    for corner in range(3):
        np.add.at(out, ids[:, corner], turned)
    return unit(out)[same]


class Shape:
    def __init__(self, points, faces, share, bones):
        """The undressed body: its points, faces, each bone's share of every point, and where the bones rest."""
        self.bones = bones
        trunk = share("Hips", "Spine", "Spine01", "Spine02") > 0.5
        self.spine = bones["Spine"]
        # The waist is where the trunk is narrowest between the hips and the ribs.
        heights = np.linspace(bones["Hips"][1] + 0.05, bones["Spine02"][1], 40)
        sides = [np.abs(points[trunk & (np.abs(points[:, 1] - y) < 0.012)][:, 0]).max(initial=9) for y in heights]
        self.waist = heights[int(np.argmin(sides))]
        chest = trunk & (points[:, 1] > self.waist + 0.08) & (points[:, 1] < bones["LeftArm"][1] - 0.02) & (np.abs(points[:, 0]) > 0.04)
        self.bust = []
        for side in (-1, 1):
            near = np.flatnonzero(chest & (points[:, 0] * side > 0))
            self.bust.append(points[near[np.argsort(points[near, 2])[-40:]]].mean(0))
        self.hips = (bones["LeftUpLeg"][1] + bones["RightUpLeg"][1]) / 2 - 0.02
        # Muscle definition: what is left of each arm when its fine relief is smoothed away.
        first, same, ids = welded(points, faces)
        base, arm = points[first], self.arm(points[first], share("LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftShoulder", "RightShoulder")[first])
        edges = np.vstack([ids[:, [0, 1]], ids[:, [1, 2]], ids[:, [2, 0]]])
        edges = np.vstack([edges, edges[:, ::-1]])
        net = coo_matrix((np.ones(len(edges)), edges.T), (len(base), len(base))).tocsr()
        net.data[:] = 1
        degree = np.asarray(net.sum(1)).ravel()[:, None]
        even = base.copy()
        for _ in range(130):                 # smooth, then swell back, so the arm keeps its thickness
            for pull in (0.5, -0.53):
                even += pull * (net @ even / np.maximum(degree, 1) - even)
        self.relief = cKDTree(base), (base - even) * arm[:, None]

    def arm(self, points, held):
        """1 along the upper arm, fading out at the shoulder and down the forearm."""
        out = np.zeros(len(points))
        for side in ("Left", "Right"):
            along, _, _ = self.limb(points, side)
            here = np.sign(points[:, 0]) == np.sign(self.bones[side + "Arm"][0])
            out = np.maximum(out, here * ramp(along, -0.1, 0.22) * (1 - ramp(along, 1.35, 1.9)))
        return out * ramp(held, 0.35, 0.8)

    def limb(self, points, side):
        """How far down the arm (0 shoulder, 1 elbow, 2 wrist), and the way out from its bone."""
        a, b, c = (self.bones[side + name] for name in ("Arm", "ForeArm", "Hand"))
        upper, lower = b - a, c - b
        t = (points - a) @ upper / (upper @ upper)
        s = (points - b) @ lower / (lower @ lower)
        on = np.where((t < 1)[:, None], a + np.clip(t, 0, 1)[:, None] * upper, b + np.clip(s, 0, 1)[:, None] * lower)
        return np.where(t < 1, t, 1 + np.maximum(s, 0)), points - on, t

    def moves(self, points, share):
        arms = share("LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand")
        trunk = share("Hips", "Spine", "Spine01", "Spine02", "LeftUpLeg", "RightUpLeg", "LeftShoulder", "RightShoulder")
        out = {name: np.zeros_like(points) for name in SLIDERS}
        for side in ("Left", "Right"):
            along, away, _ = self.limb(points, side)
            here = np.sign(points[:, 0]) == np.sign(self.bones[side + "Arm"][0])
            swell = 0.20 * bump(along, 0.52, 0.24) + 0.11 * bump(along, 1.25, 0.28)
            out["arms"] += away * (swell * here * ramp(arms, 0.4, 0.9) * ramp(along, 0.05, 0.3))[:, None]
        tree, relief = self.relief
        gap, near = tree.query(points, k=4)
        pull = 1 / np.maximum(gap, 1e-6)
        out["tone"] = (relief[near] * (pull / pull.sum(1, keepdims=True))[..., None]).sum(1) * ((gap[:, 0] < 0.012) * ramp(arms, 0.2, 0.6))[:, None]
        for peak in self.bust:
            root = peak * [0.8, 1, 0] + [0, 0.005, peak[2] - 0.13]
            far = np.linalg.norm((points - peak) / [0.075, 0.075, 0.09], axis=1)
            out["bust"] += unit(points - root) * (0.030 * np.exp(-0.5 * far ** 2) * trunk)[:, None]
        flat = (points - self.spine) * [1, 0, 1]
        out["waist"] = flat * (0.15 * bump(points[:, 1], self.waist, 0.062) * trunk)[:, None]
        fuller = 1 + 0.35 * ramp(-(points[:, 2] - self.spine[2]), 0, 0.1)
        out["hips"] = flat * (0.13 * bump(points[:, 1], self.hips, 0.085) * fuller * trunk)[:, None]
        return out


def turned(points, normals, faces, moves):
    """How the normals change with each slider, so light follows the new shape."""
    first, same, _ = welded(points, faces)
    out = {}
    for name, move in moves.items():
        more, less = (facing(points + sign * move, same, faces, len(first)) for sign in (1, -1))
        out[name] = (more - less) / 2 * (np.abs(move).max(1) > 1e-6)[:, None]
    return out
