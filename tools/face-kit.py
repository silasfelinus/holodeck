"""Give a rigged character a mouth that opens, eyelids, expressions and face layers.

    python tools/face-kit.py BODY.glb LANDMARKS.json OUT_DIR [--name NAME]

BODY is a skinned humanoid GLB in its rest pose, in metres, Y up, facing +Z, with
closed lips and painted eyes. LANDMARKS says where the lips and eyes are, in the
same metres (docs/face-kit.md). Writes to OUT_DIR:

  NAME-face.glb       the character with a cut mouth, teeth, tongue, lids and morphs
  NAME-<layer>.glb    one wearable layer each: makeup, freckles, tattoo, jewelry
  NAME-face.json      what was built, for review

Layers use the body's bones and the same morph names, so a client binds them like
a garment and drives every mesh with one set of weights.

Needs numpy, scipy and Pillow. Runs offline; the inputs are never changed.
"""
import argparse
import copy
import importlib.util
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator, PchipInterpolator, splev, splprep

_spec = importlib.util.spec_from_file_location("garment_fit", Path(__file__).with_name("garment-fit.py"))
fit = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(fit)

# jaw in degrees, the rest in metres except wide, which is a share of the width
MOUTHS = {
    "sil": {},
    "aa": {"jaw": 13, "up": 0.002},
    "ee": {"jaw": 4, "wide": 0.16, "up": 0.002, "low": -0.002},
    "ih": {"jaw": 6, "wide": 0.07, "up": 0.0015},
    "oh": {"jaw": 10, "wide": -0.26, "pucker": 0.005, "up": 0.001},
    "ou": {"jaw": 4.5, "wide": -0.36, "pucker": 0.008},
    "mbp": {"low": 0.0012, "up": -0.0012, "wide": 0.03, "pucker": -0.0012},
    "fv": {"jaw": 2, "low": 0.0035, "up": 0.0035},
    "smile": {"smile": 1.0},
    "grin": {"smile": 1.0, "jaw": 5, "up": 0.003, "wide": 0.05},
}
MORPHS = [*MOUTHS, "blinkLeft", "blinkRight", "browUp", "browDown"]
WINDOW = 0.2     # the square of face, in metres, that a painted layer covers
PIXELS = 1024
LIFT = 0.0005    # how far a painted layer floats off the skin


def smooth(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def curve(points):
    points = np.array(sorted(map(tuple, points)))
    return PchipInterpolator(points[:, 0], points[:, 1], extrapolate=True)


class Face:
    """The landmarks, and how each expression moves a point."""

    def __init__(self, marks):
        self.marks = marks
        self.lip = curve(marks["lipLine"])
        self.half = (marks["lipLine"][-1][0] - marks["lipLine"][0][0]) / 2
        self.mid = (marks["lipLine"][-1][0] + marks["lipLine"][0][0]) / 2
        self.height = float(self.lip(self.mid))
        self.hinge = np.array(marks["jawHinge"], float)

    def line(self, x):
        return self.lip(np.clip(x, self.mid - self.half, self.mid + self.half))

    def jaw_share(self, points, side):
        """1 for the chin, 0 for the skull, and a clean break between the lips."""
        x, y, z = points.T
        below = self.line(x) - y
        across = np.clip(1 - ((x - self.mid) / self.half) ** 2, 0, 1) ** 0.5
        firm = 1 - (1 - across) * np.exp(-(below / 0.013) ** 2)
        sign = np.where(side != 0, side, np.where(np.abs(below) < 1e-7, 0, np.sign(below)))
        outside = np.abs(x - self.mid) >= self.half
        firm = np.where(outside, 1 - np.exp(-(below / (0.013 + 0.5 * (np.abs(x - self.mid) - self.half).clip(0))) ** 2), firm)
        share = 0.5 + 0.5 * sign * firm
        chin = self.marks["chin"]
        return share * smooth(z, self.hinge[2] - 0.005, self.hinge[2] + 0.045) * smooth(y, chin - 0.04, chin + 0.002)

    def turn(self, points, share, degrees):
        angle = np.radians(degrees) * share
        y, z = points[:, 1] - self.hinge[1], points[:, 2] - self.hinge[2]
        moved = points.copy()
        moved[:, 1] = self.hinge[1] + y * np.cos(angle) - z * np.sin(angle)
        moved[:, 2] = self.hinge[2] + y * np.sin(angle) + z * np.cos(angle)
        return moved

    def move(self, points, side, share, pose):
        x, y, z = points.T
        front = smooth(z, self.hinge[2] + 0.02, self.hinge[2] + 0.05)
        dx, dy = x - self.mid, y - self.line(x)
        near = np.exp(-(dx / (self.half * 1.25)) ** 4 - (dy / 0.02) ** 2) * front
        out = self.turn(points, share, pose.get("jaw", 0))
        out[:, 0] += pose.get("wide", 0) * dx * near
        out[:, 2] += pose.get("pucker", 0) * near * np.exp(-(dx / self.half) ** 2)
        middle = np.clip(1 - (dx / self.half) ** 2, 0, 1)
        lower = np.where(side != 0, side > 0, dy < 0)
        out[:, 1] += near * middle * np.where(lower, pose.get("low", 0), pose.get("up", 0))
        if pose.get("smile"):
            for sign in (-1, 1):
                corner = np.exp(-(((dx - sign * self.half) / 0.02) ** 2 + (dy / 0.02) ** 2)) * front
                cheek = np.exp(-(((dx - sign * self.half * 1.25) / 0.018) ** 2 + ((dy - 0.026) / 0.016) ** 2)) * front
                out += pose["smile"] * (corner[:, None] * np.array([sign * 0.008, 0.0115, -0.004])
                                        + cheek[:, None] * np.array([sign * 0.001, 0.0045, 0.0035]))
        return out - points

    def brow(self, points, lift):
        x, y, z = points.T
        total = np.zeros_like(points)
        for brow in self.marks["brows"]:
            path = curve(brow)
            low, high = min(p[0] for p in brow), max(p[0] for p in brow)
            gap = y - path(np.clip(x, low, high))
            aside = np.maximum(np.maximum(low - x, x - high), 0)
            fall = np.where(gap < 0, np.exp(-(gap / 0.008) ** 2), np.exp(-(gap / 0.022) ** 2))
            weight = fall * np.exp(-(aside / 0.01) ** 2) * smooth(z, self.hinge[2] + 0.01, self.hinge[2] + 0.05)
            inner = 1 - np.clip(np.abs(x - self.mid) / 0.09, 0, 1)
            total[:, 1] += weight * (lift if lift > 0 else lift * (0.4 + inner))
            if lift < 0:
                total[:, 0] += weight * np.sign(x - self.mid) * lift * 0.5
        return total

    def deltas(self, points, side, share):
        made = {name: self.move(points, side, share, pose) for name, pose in MOUTHS.items()}
        made["blinkLeft"] = made["blinkRight"] = np.zeros_like(points)
        made["browUp"], made["browDown"] = self.brow(points, 0.007), self.brow(points, -0.0045)
        return {name: np.where(np.abs(value) < 2e-5, 0, value) for name, value in made.items()}


class Mesh:
    def __init__(self, data, faces):
        self.data, self.faces = data, faces

    def split(self, wanted):
        """Split every edge that `wanted` gives a share for, keeping seams closed."""
        faces = self.faces
        pairs = np.sort(np.vstack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1)
        pairs, back = np.unique(pairs, axis=0, return_inverse=True)
        back = back.reshape(3, -1).T
        points = self.data["points"]
        # Both copies of a seam edge must split at the same place, so order by position.
        a, b = points[pairs[:, 0]], points[pairs[:, 1]]
        flip = np.array([tuple(p) > tuple(q) for p, q in zip(a, b)])
        pairs[flip] = pairs[flip][:, ::-1]
        share = wanted(points[pairs[:, 0]], points[pairs[:, 1]])
        cut = np.flatnonzero(np.isfinite(share))
        if not len(cut):
            return False
        new = np.full(len(pairs), -1)
        new[cut] = len(points) + np.arange(len(cut))
        t = share[cut][:, None]
        for key, value in self.data.items():
            mixed = value[pairs[cut, 0]] * (1 - t) + value[pairs[cut, 1]] * t
            if key == "tangent":
                mixed[:, 3] = value[pairs[cut, 0], 3]
            self.data[key] = np.vstack([value, mixed])
        middle = new[back]
        out = [faces[(middle < 0).all(1)]]
        for face, mids in zip(faces[(middle >= 0).any(1)], middle[(middle >= 0).any(1)]):
            count = (mids >= 0).sum()
            if count == 3:
                a, b, c = face
                x, y, z = mids
                out.append([[a, x, z], [x, b, y], [z, y, c], [x, y, z]])
                continue
            first = np.flatnonzero(mids >= 0)[0] if count == 1 else (np.flatnonzero(mids < 0)[0] + 1) % 3
            face, mids = np.roll(face, -first), np.roll(mids, -first)
            a, b, c = face
            if count == 1:
                out.append([[a, mids[0], c], [mids[0], b, c]])
            else:
                # edges ab and bc are cut: a corner at b and a quad
                out.append([[mids[0], b, mids[1]], [a, mids[0], mids[1]], [a, mids[1], c]])
        self.faces = np.vstack([np.array(part, int).reshape(-1, 3) for part in out])
        return True


def refine(mesh, face):
    eyes = np.array([p for eye in face.marks["eyes"] for p in eye["top"]])

    def wanted(a, b):
        middle, length = (a + b) / 2, np.linalg.norm(a - b, axis=1)
        front = middle[:, 2] > face.hinge[2] + 0.02
        mouth = np.hypot((middle[:, 0] - face.mid) / 1.5, middle[:, 1] - face.height) < 0.026
        lids = np.min(np.hypot(*(middle[:, None, :2] - eyes[None]).transpose(2, 0, 1)), axis=1) < 0.012
        head = (middle[:, 1] > face.marks["chin"] - 0.01) & front
        limit = np.where(mouth & front, 0.0042, np.where(lids & front, 0.006, np.where(head, 0.011, np.inf)))
        return np.where(length > limit, 0.5, np.nan)

    for _ in range(4):
        if not mesh.split(wanted):
            break


def cut_mouth(mesh, face):
    """Slice along the lip line, then give the two lips their own vertices."""
    def height(points):
        value = points[:, 1] - face.lip(points[:, 0])
        return np.where(np.abs(value) < 1e-6, 0, value)

    def inside(points, slack=0.0):
        return (np.abs(points[:, 0] - face.mid) < face.half + slack) & (points[:, 2] > face.hinge[2] + 0.04)

    # Put a snug vertex on the line first, so no sliver triangles appear.
    points = mesh.data["points"]
    snap = inside(points) & (np.abs(height(points)) < 0.0007)
    points[snap, 1] = face.lip(points[snap, 0])

    def wanted(a, b):
        ha, hb = height(a), height(b)
        t = np.where(ha * hb < 0, ha / np.where(ha == hb, 1, ha - hb), np.nan)
        spot = a + np.nan_to_num(t)[:, None] * (b - a)
        return np.where(inside(spot) & inside(a, 0.01) & inside(b, 0.01), t, np.nan)

    mesh.split(wanted)
    points = mesh.data["points"]
    on = inside(points) & (np.abs(points[:, 1] - face.lip(points[:, 0])) < 2e-5)
    lower = height(points[mesh.faces].mean(1)) < 0
    copies = np.full(len(points), -1)
    copies[on] = len(points) + np.arange(on.sum())
    side = np.concatenate([np.where(on, -1, 0), np.ones(on.sum(), int)])
    mesh.data = {key: np.vstack([value, value[on]]) for key, value in mesh.data.items()}
    swap = lower[:, None] & on[mesh.faces]
    mesh.faces = np.where(swap, copies[mesh.faces.clip(max=len(copies) - 1)], mesh.faces)

    # Turn the cut edges inwards, so an open mouth has lips with some thickness.
    lines = np.vstack([mesh.faces[:, [0, 1]], mesh.faces[:, [1, 2]], mesh.faces[:, [2, 0]]])
    lines = lines[(side[lines] != 0).all(1)]
    base, start = np.unique(lines), len(side)
    inner = {key: value[base].copy() for key, value in mesh.data.items()}
    taper = np.clip(1 - ((inner["points"][:, 0] - face.mid) / face.half) ** 2, 0, 1) ** 0.5
    inner["points"] = inner["points"] + np.c_[np.zeros(len(base)), -side[base] * 0.0022 * taper, -0.001 - 0.0035 * taper]
    mesh.data = {key: np.vstack([value, inner[key]]) for key, value in mesh.data.items()}
    place = {old: start + i for i, old in enumerate(base)}
    rim = [[b, a, place[a]] for a, b in lines] + [[b, place[a], place[b]] for a, b in lines]
    mesh.faces = np.vstack([mesh.faces, np.array(rim, int).reshape(-1, 3)])
    anchor = np.concatenate([np.arange(start), base])
    return np.concatenate([side, side[base]]), anchor, len(lines)


def grid(points, flip=False):
    """Triangles for a rows-by-columns sheet of points."""
    rows, columns = points.shape[:2]
    index = np.arange(rows * columns).reshape(rows, columns)
    a, b, c, d = index[:-1, :-1].ravel(), index[:-1, 1:].ravel(), index[1:, :-1].ravel(), index[1:, 1:].ravel()
    faces = np.vstack([np.c_[a, c, b], np.c_[b, c, d]])
    return points.reshape(-1, 3), faces[:, ::-1] if flip else faces


def linear(color):
    value = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def join(parts):
    """Merge (points, faces, colours, extra...) tuples."""
    offset, faces = 0, []
    for part in parts:
        faces.append(part[1] + offset)
        offset += len(part[0])
    return [np.vstack([p[0] for p in parts]), np.vstack(faces), *[np.concatenate([p[i] for p in parts]) for i in range(2, len(parts[0]))]]


def mouth_parts(face, depth):
    """A dark pocket, two rows of teeth and a tongue, all behind the closed lips."""
    def behind(points, gap):
        points[..., 2] = np.minimum(points[..., 2], depth(points[..., 0], points[..., 1]) - gap)
        return points

    mid, half, y0 = face.mid, face.half, face.height
    z0 = float(depth(mid, y0))
    around, back = np.meshgrid(np.linspace(0, 2 * np.pi, 25), np.linspace(0, np.pi / 2, 7))
    pocket = np.stack([mid + half * 1.12 * np.cos(around) * np.cos(back), y0 + 0.017 * np.sin(around) * np.cos(back),
                       z0 - 0.006 - 0.04 * np.sin(back)], -1)
    points, faces = grid(behind(pocket, 0.0045))
    parts = [(points, faces, np.tile(linear("#38090f"), (len(points), 1)), np.clip(0.5 - (points[:, 1] - y0) / 0.012, 0, 1))]
    for top, bottom, width, inset, jaw in ((0.009, -0.0042, 1.0, 0.0075, 0), (-0.0035, -0.012, 0.9, 0.0095, 1)):
        across, down = np.meshgrid(np.linspace(-1, 1, 21), np.linspace(top, bottom, 4))
        x = mid + half * width * across
        teeth = np.stack([x, y0 + down, depth(x, np.full_like(x, y0)) - inset - 0.004 * across ** 4], -1)
        points, faces = grid(behind(teeth, 0.006))
        parts.append((points, faces, np.tile(linear("#f4ecdc"), (len(points), 1)), np.full(len(points), float(jaw))))
    around, up = np.meshgrid(np.linspace(0, 2 * np.pi, 17), np.linspace(-np.pi / 2, np.pi / 2, 9))
    tongue = np.stack([mid + half * 0.55 * np.cos(around) * np.cos(up), y0 - 0.0125 + 0.0045 * np.sin(up),
                       z0 - 0.03 + 0.017 * np.sin(around) * np.cos(up)], -1)
    points, faces = grid(behind(tongue, 0.012), flip=True)
    parts.append((points, faces, np.tile(linear("#b8434e"), (len(points), 1)), np.ones(len(points))))
    return join(parts)


def lids(face, depth, color, lift, lash="#1a1012", rows=9, columns=19):
    """Lids that wait folded at the top lash line and slide down to blink."""
    parts, blinks = [], []
    for eye in face.marks["eyes"]:
        top, bottom = curve(eye["top"]), curve(eye["bottom"])
        low, high = min(p[0] for p in eye["top"]) - 0.001, max(p[0] for p in eye["top"]) + 0.001
        x, t = np.meshgrid(np.linspace(low, high, columns), [*np.linspace(0, 0.86, rows - 2), 0.88, 1])
        start = top(np.clip(x, low + 0.001, high - 0.001)) + 0.001
        end = np.minimum(bottom(np.clip(x, low + 0.001, high - 0.001)) - 0.0014, start - 0.0004)
        shut = np.stack([x, start + (end - start) * t, np.zeros_like(x)], -1)
        # The painted eye is uneven, so the lid is a smooth bowl that clears all of it.
        under = depth(x, shut[..., 1])
        u, v = (x - x.mean()) / (high - low), (shut[..., 1] - shut[..., 1].mean()) / 0.02
        terms = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v, u ** 3, u * u * v], -1).reshape(-1, 8)
        bowl = (terms @ np.linalg.lstsq(terms, under.ravel(), rcond=None)[0]).reshape(x.shape)
        shut[..., 2] = np.maximum(bowl + np.percentile(under - bowl, 90), under) + lift
        rest = np.stack([x, start + 0.0002 * t, depth(x, start) - 0.0015], -1)
        points, faces = grid(shut)
        colors = np.tile(linear(color), (len(points), 1))
        colors[t.ravel() > 0.87] = linear(lash)
        parts.append((rest.reshape(-1, 3), faces, colors, fit.normals(points, faces)[1]))
        blinks.append(points - rest.reshape(-1, 3))
    empty = [np.zeros_like(blink) for blink in blinks]
    is_left = [np.mean([p[0] for p in eye["top"]]) > face.mid for eye in face.marks["eyes"]]
    moves = {name: np.vstack([blink if left == want else none for blink, none, left in zip(blinks, empty, is_left)])
             for name, want in (("blinkLeft", True), ("blinkRight", False))}
    return join(parts), moves


class Document:
    """A GLB on the body's skeleton holding any number of skinned meshes."""

    def __init__(self, body):
        self.out, self.body = fit.Writer(), body
        doc = {"asset": {"version": "2.0", "generator": "holodeck face-kit"}, "scene": body.doc.get("scene", 0)}
        doc["scenes"], doc["nodes"] = copy.deepcopy(body.doc["scenes"]), copy.deepcopy(body.doc["nodes"])
        skin = copy.deepcopy(body.doc["skins"][0])
        skin["inverseBindMatrices"] = self.out.add(body.read(skin["inverseBindMatrices"]), "MAT4", 5126)
        doc.update(skins=[skin], meshes=[], materials=[], images=[], textures=[], samplers=[{"wrapS": 33071, "wrapT": 33071}])
        self.doc = doc
        self.slot = next(i for i, node in enumerate(doc["nodes"]) if "mesh" in node)
        self.parent = next((node for node in doc["nodes"] if self.slot in node.get("children", [])), None)
        self.used = False
        bones = [doc["nodes"][joint].get("name", "") for joint in skin["joints"]]
        self.head = next(i for i, bone in enumerate(bones) if bone.lower().split(":")[-1] == "head")

    def image(self, data, mime="image/png"):
        self.doc["images"].append({"mimeType": mime, "bufferView": self.out.raw(data)})
        self.doc["textures"].append({"source": len(self.doc["images"]) - 1, "sampler": 0})
        return len(self.doc["textures"]) - 1

    def material(self, name, **looks):
        self.doc["materials"].append({"name": name, **looks})
        return len(self.doc["materials"]) - 1

    def body_material(self):
        material = copy.deepcopy(self.body.doc["materials"][self.body.only_primitive()["material"]])
        for holder in (material, material.get("pbrMetallicRoughness", {})):
            for key, value in holder.items():
                if key.endswith("Texture"):
                    source = self.body.doc["images"][self.body.doc["textures"][value["index"]]["source"]]
                    value["index"] = self.image(self.body.view(source["bufferView"]), source["mimeType"])
        self.doc["materials"].append(material)
        return len(self.doc["materials"]) - 1

    def add(self, name, points, faces, material, normals, weights=None, uv=None, colors=None, tangent=None, morphs=None):
        kept, faces = np.unique(faces, return_inverse=True)
        faces = faces.reshape(-1, 3)
        if weights is None:
            joints = np.zeros((len(kept), 4), int)
            joints[:, 0] = self.head
            shares = np.tile([1.0, 0, 0, 0], (len(kept), 1))
        else:
            joints = np.argsort(-weights[kept], axis=1)[:, :4]
            shares = np.take_along_axis(weights[kept], joints, axis=1)
            shares /= shares.sum(1, keepdims=True)
            joints = np.where(shares > 0, joints, 0)
        add = self.out.add
        attributes = {"POSITION": add(points[kept], "VEC3", 5126), "NORMAL": add(fit.unit(normals[kept]), "VEC3", 5126),
                      "JOINTS_0": add(joints, "VEC4", 5123), "WEIGHTS_0": add(shares, "VEC4", 5126)}
        if uv is not None:
            attributes["TEXCOORD_0"] = add(uv[kept], "VEC2", 5126)
        if tangent is not None:
            turned = tangent[kept].copy()
            turned[:, :3] = fit.unit(turned[:, :3])
            attributes["TANGENT"] = add(turned, "VEC4", 5126)
        if colors is not None:
            attributes["COLOR_0"] = add(np.c_[colors[kept], np.ones(len(kept))], "VEC4", 5126)
        primitive = {"attributes": attributes, "indices": add(faces.reshape(-1, 1), "SCALAR", 5125), "material": material}
        mesh = {"name": name, "primitives": [primitive]}
        if morphs is not None:
            none = None
            targets = []
            for key in MORPHS:
                value = morphs.get(key)
                if value is None or not np.abs(value[kept]).any():
                    none = add(np.zeros((len(kept), 3)), "VEC3", 5126) if none is None else none
                    targets.append({"POSITION": none})
                else:
                    targets.append({"POSITION": add(value[kept], "VEC3", 5126)})
            primitive["targets"] = targets
            mesh.update(weights=[0] * len(MORPHS), extras={"targetNames": MORPHS})
        self.doc["meshes"].append(mesh)
        node = {"name": name, "mesh": len(self.doc["meshes"]) - 1, "skin": 0}
        if not self.used:
            self.doc["nodes"][self.slot], self.used = node, True
            return
        self.doc["nodes"].append(node)
        holder = self.parent["children"] if self.parent else self.doc["scenes"][self.doc["scene"]]["nodes"]
        holder.append(len(self.doc["nodes"]) - 1)

    def save(self, path):
        for key in ("images", "textures", "materials"):
            if not self.doc[key]:
                del self.doc[key]
        if "textures" not in self.doc:
            del self.doc["samplers"]
        self.out.save(path, self.doc)


class Canvas:
    """Paint in face metres; two canvas pixels make one texture pixel."""

    def __init__(self, centre, size=WINDOW, base="#c08050"):
        self.centre, self.size, self.n = np.array(centre, float), size, PIXELS * 2
        # Clear pixels keep a paint colour, so soft edges do not pick up a black fringe.
        self.image = Image.new("RGBA", (self.n, self.n), base + "00")

    def pixels(self, points):
        points = (np.asarray(points, float) - self.centre) / self.size
        return np.c_[(points[:, 0] + 0.5) * self.n, (0.5 - points[:, 1]) * self.n]

    def fill(self, points, color, alpha=1.0, blur=0.0):
        points, soft = self.pixels(points), blur / self.size * self.n
        low = np.clip(np.floor(points.min(0) - 3 * soft - 2), 0, self.n).astype(int)
        high = np.clip(np.ceil(points.max(0) + 3 * soft + 2), 0, self.n).astype(int)
        if (high <= low).any():
            return
        # Only the touched part is repainted: a face has well over a hundred freckles.
        box = (*low.tolist(), *high.tolist())
        mask = Image.new("L", tuple((high - low).tolist()), 0)
        ImageDraw.Draw(mask).polygon([tuple(p) for p in points - low], fill=round(255 * alpha))
        if blur:
            mask = mask.filter(ImageFilter.GaussianBlur(soft))
        paint = np.asarray(self.image.crop(box), float) / 255
        over = np.asarray(mask, float)[..., None] / 255
        rgb = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)]) / 255
        total = over + paint[..., 3:] * (1 - over)
        mixed = np.where(total > 0, (rgb * over + paint[..., :3] * paint[..., 3:] * (1 - over)) / np.maximum(total, 1e-6), paint[..., :3])
        self.image.paste(Image.fromarray((np.dstack([mixed, total]) * 255).round().astype("uint8"), "RGBA"), box)

    def png(self):
        data = io.BytesIO()
        self.image.resize((PIXELS, PIXELS), Image.LANCZOS).save(data, "PNG")
        return data.getvalue()


def spline(points, closed=True, count=160):
    points = np.array(points, float)
    if closed:
        points = np.vstack([points, points[:1]])
    knots, _ = splprep(points.T, s=0, per=closed, k=min(3, len(points) - 1))
    return np.array(splev(np.linspace(0, 1, count), knots)).T


def paint_makeup(face, look):
    canvas = Canvas([face.mid, face.height + 0.04], base=look["lips"])
    lips, line = face.marks["lips"], np.linspace(face.mid - face.half, face.mid + face.half, 60)
    over = curve([face.marks["lipLine"][0], *lips["top"], face.marks["lipLine"][-1]])
    under = curve([face.marks["lipLine"][0], *lips["bottom"], face.marks["lipLine"][-1]])
    canvas.fill(np.vstack([np.c_[line, over(line)], np.c_[line, under(line)][::-1]]), look["lips"], 0.95, 0.0003)
    for eye in face.marks["eyes"]:
        top, bottom = curve(eye["top"]), curve(eye["bottom"])
        xs = np.array([p[0] for p in eye["top"]])
        outer = xs[np.argmax(np.abs(xs - face.mid))]
        inner = xs[np.argmin(np.abs(xs - face.mid))]
        out, width = np.sign(outer - face.mid), abs(outer - inner)
        t = np.linspace(0, 1, 50)                       # 0 at the inner corner
        x = inner + (outer - inner) * t
        wing = np.array([outer + out * 0.0085, float(top(outer)) + 0.0065])
        # shadow: lash line up to a soft arch below the brow
        arch = np.c_[x, top(x) + 0.0002 + look["shadowHeight"] * np.sin(np.pi * np.clip(t * 0.9 + 0.08, 0, 1)) ** 0.7]
        canvas.fill(np.vstack([np.c_[x, top(x) - 0.0003], [wing + [0, 0.001]], arch[::-1]]), look["shadow"], 0.92, 0.0005)
        thick = 0.0005 + 0.0016 * t ** 1.2
        canvas.fill(np.vstack([np.c_[x, top(x) + thick], [wing], [[outer, float(top(outer)) - 0.0012]],
                               np.c_[x, top(x) - 0.0006][::-1]]), "#140c10", 1, 0.0001)
        for k in (0.74, 0.87):                          # two extra lash flicks
            root = np.array([inner + (outer - inner) * k, float(top(inner + (outer - inner) * k))])
            tip = root + [out * 0.005, 0.0056]
            canvas.fill([root + [-0.0011, 0], tip, root + [0.0011, 0]], "#140c10", 1, 0.0001)
        half = t > 0.45
        canvas.fill(np.vstack([np.c_[x, bottom(x) + 0.0002][half], np.c_[x, bottom(x) - 0.0006][half][::-1]]), "#140c10", 0.8, 0.0001)
        cheek = np.array([face.mid + out * 0.056, face.height + 0.034])
        turn = np.linspace(0, 2 * np.pi, 40)
        canvas.fill(cheek + np.c_[0.012 * np.cos(turn), 0.007 * np.sin(turn)], look["blush"], 0.32, 0.005)
    return canvas


def paint_freckles(face, color="#a8522a", count=150, seed=7):
    canvas, rng = Canvas([face.mid, face.height + 0.04], base=color), np.random.default_rng(seed)
    eyes = [(curve(eye["bottom"]), min(p[0] for p in eye["top"]) - 0.002, max(p[0] for p in eye["top"]) + 0.002) for eye in face.marks["eyes"]]
    turn, placed = np.linspace(0, 2 * np.pi, 14), []
    while len(placed) < count:
        x = face.mid + rng.normal(0, 0.034)
        y = face.height + 0.042 - 0.10 * abs(x - face.mid) ** 1.1 + rng.normal(0, 0.0075)
        if any(low < x < high and y > under(x) - 0.003 for under, low, high in eyes) or abs(x - face.mid) > 0.062:
            continue
        size = rng.uniform(0.00055, 0.00125)
        if any(np.hypot(x - a, y - b) < size + c + 0.0006 for a, b, c in placed):
            continue
        placed.append((x, y, size))
        canvas.fill([x, y] + np.c_[size * np.cos(turn), size * rng.uniform(0.75, 1) * np.sin(turn)], color, rng.uniform(0.6, 0.9), 0.00015)
    return canvas


def paint_flaming_heart(size):
    """Drawn in a unit square, y up, then scaled to the patch."""
    canvas = Canvas([0, 0], size, base="#7a1420")
    s = size * 0.46
    flame = [(-.42, -.02), (-.60, .22), (-.50, .52), (-.40, .34), (-.30, .62), (-.12, .98), (-.10, .62), (.02, .80), (.16, .60),
             (.26, .86), (.36, .50), (.46, .62), (.60, .30), (.42, -.02), (0, -.2)]

    def shape(points, grow=1.0, shift=0.0):
        return np.array(points) * s * grow + [0, shift * s]
    turn = np.linspace(0, 2 * np.pi, 120)
    heart = np.c_[16 * np.sin(turn) ** 3, 13 * np.cos(turn) - 5 * np.cos(2 * turn) - 2 * np.cos(3 * turn) - np.cos(4 * turn)] / 17
    heart = heart * [0.56, 0.6] + [0, -0.34]
    ink = "#2a0d10"
    outline = spline(shape(flame))
    middle = outline.mean(0)
    canvas.fill(middle + (outline - middle) * 1.07, ink)
    canvas.fill(outline, "#e2431e")
    canvas.fill(spline(shape(flame, 0.74, 0.0)), "#f59a23")
    canvas.fill(spline(shape(flame, 0.48, 0.06)), "#ffd95a")
    centre = heart.mean(0)
    canvas.fill((centre + (heart - centre) * 1.1) * s, ink)
    canvas.fill(heart * s, "#c81e2d")
    shine = np.c_[-0.27 + 0.10 * np.cos(turn), -0.13 + 0.055 * np.sin(turn)]
    canvas.fill(shine * s, "#f08a86", 0.9, 0.0004)
    return canvas


def painted(body, path, name, canvas, points, faces, normals, weights, uv, morphs=None, lid=None):
    doc = Document(body)
    image = doc.image(canvas.png())
    looks = {"pbrMetallicRoughness": {"baseColorTexture": {"index": image}, "metallicFactor": 0, "roughnessFactor": 0.55}, "alphaMode": "BLEND"}
    doc.add(name, points + fit.unit(normals) * LIFT, faces, doc.material(name, **looks), normals, weights, uv, morphs=morphs)
    if lid:
        (at, sheet, colors, facing), moves = lid
        doc.add(name + "-lids", at, sheet, doc.material(name + "-lids", pbrMetallicRoughness={"metallicFactor": 0, "roughnessFactor": 0.6}, doubleSided=True),
                facing, colors=colors, morphs=moves)
    doc.save(path)


def ring(centre, radius, tube, axis, squash=1.0):
    """A torus around `axis`."""
    axis = fit.unit(np.array([axis], float))[0]
    side = fit.unit(np.cross(axis, [0, 1, 0] if abs(axis[1]) < 0.9 else [1, 0, 0])[None])[0]
    up = np.cross(side, axis)
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 33), np.linspace(0, 2 * np.pi, 11))
    spoke = np.cos(a)[..., None] * side + np.sin(a)[..., None] * up * squash
    normal = np.cos(b)[..., None] * spoke + np.sin(b)[..., None] * axis
    points, faces = grid(np.array(centre) + spoke * radius + normal * tube)
    normal = normal.reshape(-1, 3)
    facing = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    if (facing * normal[faces[:, 0]]).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces, normal


def build(body_path, marks_path, out_dir, name):
    body, marks = fit.Glb(body_path), json.loads(Path(marks_path).read_text())
    source, face = body.only_primitive(), Face(marks)
    if len(body.doc.get("skins", [])) != 1:
        raise ValueError("Expected a body with one skeleton")
    if "TEXCOORD_0" not in source["attributes"] or "material" not in source:
        raise ValueError("Expected a textured body")

    def read(key):
        return body.read(source["attributes"][key]).astype(float)

    points, joints, shares = read("POSITION"), read("JOINTS_0").astype(int), read("WEIGHTS_0")
    weights = np.zeros((len(points), len(body.doc["skins"][0]["joints"])))
    np.add.at(weights, (np.arange(len(points))[:, None], joints), shares)
    data = {"points": points, "normal": read("NORMAL"), "uv": read("TEXCOORD_0"), "weights": weights}
    if "TANGENT" in source["attributes"]:
        data["tangent"] = read("TANGENT")
    mesh = Mesh(data, body.read(source["indices"]).reshape(-1, 3).astype(int))
    before = len(mesh.faces)

    refine(mesh, face)
    side, anchor, rims = cut_mouth(mesh, face)
    if rims < 12:
        raise ValueError("The lip line in the landmarks does not cross the face")
    points, faces, normal = mesh.data["points"], mesh.faces, mesh.data["normal"]
    fronted = (normal[:, 2] > 0.1) & (points[:, 2] > face.hinge[2] + 0.02) & (points[:, 1] > marks["chin"] - 0.01) & (anchor == np.arange(len(points)))
    near = LinearNDInterpolator(points[fronted][:, :2], points[fronted][:, 2])
    spare = NearestNDInterpolator(points[fronted][:, :2], points[fronted][:, 2])

    def depth(x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        value = near(x, y)
        return np.where(np.isfinite(value), value, spare(x, y))

    # The inner edge of a lip moves with the outer edge it belongs to.
    share = face.jaw_share(points[anchor], side)
    morphs = {key: value for key, value in face.deltas(points[anchor], side, share).items()}
    moving = np.any([np.abs(value).max(1) > 0 for value in morphs.values()], axis=0)
    front = (normal[faces].mean(1)[:, 2] > 0.12) & (points[faces][:, :, 2].min(1) > face.hinge[2]) & (points[faces][:, :, 1].min(1) > marks["chin"] - 0.005)
    live = moving[faces].any(1) | front

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    made = []
    look = marks["look"]
    doc = Document(body)
    skin = doc.body_material()
    shared = dict(weights=mesh.data["weights"], uv=mesh.data["uv"], tangent=mesh.data.get("tangent"))
    doc.add("body", points, faces[~live], skin, normal, **shared)
    doc.add("face", points, faces[live], skin, normal, morphs=morphs, **shared)
    at, sheet, colors, jaw = mouth_parts(face, depth)
    inner = {}
    for key, pose in MOUTHS.items():
        inner[key] = face.turn(at, jaw, pose.get("jaw", 0)) - at
        lips = {part: value for part, value in pose.items() if part in ("smile", "wide")}
        inner[key] += face.move(at, np.zeros(len(at)), np.zeros(len(at)), lips)
    doc.add("mouth", at, sheet, doc.material("mouth", pbrMetallicRoughness={"metallicFactor": 0, "roughnessFactor": 0.85}, doubleSided=True),
            fit.normals(at, sheet)[1], colors=colors, morphs=inner)
    (at, sheet, colors, facing), moves = lids(face, depth, look["skin"], 0.0009)
    doc.add("lids", at, sheet, doc.material("lids", pbrMetallicRoughness={"metallicFactor": 0, "roughnessFactor": 0.6}, doubleSided=True),
            facing, colors=colors, morphs=moves)
    doc.save(out_dir / f"{name}-face.glb")
    made.append("face")

    centre = np.array([face.mid, face.height + 0.04])
    uv = (points[anchor][:, :2] - centre) / WINDOW * [1, -1] + 0.5
    flat = live & front & ((uv[faces] > 0) & (uv[faces] < 1)).all((1, 2))
    flat[len(faces) - rims * 2:] = True
    layer = (points, faces[flat], normal, mesh.data["weights"], uv, morphs)
    if "lips" in look:
        painted(body, out_dir / f"{name}-makeup.glb", "makeup", paint_makeup(face, look), *layer,
                lid=lids(face, depth, look["shadow"], 0.0016, "#140c10"))
        made.append("makeup")
    if look.get("freckles"):
        painted(body, out_dir / f"{name}-freckles.glb", "freckles", paint_freckles(face), *layer)
        made.append("freckles")
    if look.get("tattoo"):
        spot = look["tattoo"]
        bones = [body.doc["nodes"][joint].get("name", "") for joint in body.doc["skins"][0]["joints"]]
        worlds = body.worlds()
        ends = [worlds[body.doc["skins"][0]["joints"][bones.index(bone)]][:3, 3] for bone in spot["between"]]
        up = fit.unit((ends[0] - ends[1])[None])[0]
        out = np.array(spot["facing"], float)
        out = fit.unit((out - up * (out @ up))[None])[0]
        right, middle, size = np.cross(up, out), ends[0] + (ends[1] - ends[0]) * spot["along"], spot["size"]
        local = points - middle
        uv2 = np.c_[local @ right / size + 0.5, 0.5 - local @ up / size]
        arm = mesh.data["weights"][:, [bones.index(bone) for bone in spot["between"]]].sum(1) > 0.3
        facing_out = normal @ out > 0.05
        patch = arm[faces].all(1) & facing_out[faces].all(1) & (uv2[faces].max(1) > 0).all(1) & (uv2[faces].min(1) < 1).all(1)
        painted(body, out_dir / f"{name}-tattoo.glb", "tattoo", paint_flaming_heart(size), points, faces[patch], normal, mesh.data["weights"], uv2)
        made.append("tattoo")
    if look.get("jewelry"):
        doc = Document(body)
        for index, piece in enumerate(look["jewelry"]):
            at, sheet, facing = ring(piece["at"], piece["radius"], piece["tube"], piece["axis"], piece.get("squash", 1))
            metal = piece.get("metal", 0)
            looks = {"baseColorFactor": [*linear(piece["color"]), 1], "metallicFactor": metal, "roughnessFactor": 0.3 if metal else 0.45}
            doc.add(f"jewelry-{index}", at, sheet, doc.material(piece["name"], pbrMetallicRoughness=looks), facing)
        doc.save(out_dir / f"{name}-jewelry.glb")
        made.append("jewelry")

    # Largest gap the mouth opens to, and proof that closed lips stay closed.
    aa = points + morphs["aa"]
    centred = np.abs(points[:, 0] - face.mid) < face.half * 0.3
    report = {"body": Path(body_path).name, "layers": made, "morphs": MORPHS,
              "triangles": {"before": before, "after": int(len(faces)), "moving": int(live.sum())},
              "lipEdges": int(rims), "openMetres": round(float(aa[(side == -1) & centred][:, 1].min() - aa[(side == 1) & centred & (anchor == np.arange(len(anchor)))][:, 1].max()), 4)}
    (out_dir / f"{name}-face.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description="Add a mouth, lids, expressions and face layers to a rigged character.")
    parser.add_argument("body")
    parser.add_argument("landmarks")
    parser.add_argument("out_dir")
    parser.add_argument("--name")
    args = parser.parse_args(argv)
    try:
        print(json.dumps(build(args.body, args.landmarks, args.out_dir, args.name or Path(args.body).stem), indent=2))
    except (OSError, ValueError) as error:
        print(f"face-kit: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
