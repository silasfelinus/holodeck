"""Paints over the slivers of cushion that the bake left black.

    python mend.py FOLDER

Where cloth folds in on itself the light never reaches it, and a few of those
folds show. Any small dark patch of the couch with bright cloth all round it
takes the colour of that cloth instead. Run it after room.py, once.
"""
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

FOLDER = Path(sys.argv[1])
KINDS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def parts(path):
    data = path.read_bytes()
    long = struct.unpack_from("<I", data, 12)[0]
    head, start = json.loads(data[20:20 + long]), 20 + long + 8

    def read(index):
        a = head["accessors"][index]
        view = head["bufferViews"][a["bufferView"]]
        kind, wide = KINDS[a["componentType"]], WIDTH[a["type"]]
        at, step = start + view.get("byteOffset", 0) + a.get("byteOffset", 0), view.get("byteStride", 0) or kind().nbytes * wide
        rows = np.ndarray((a["count"], wide), kind, data, at, (step, kind().nbytes))
        return np.array(rows, dtype=np.float64) / (np.iinfo(kind).max if a.get("normalized") else 1)

    for node in head["nodes"]:
        if "mesh" in node:
            for piece in head["meshes"][node["mesh"]]["primitives"]:
                yield node["name"], read(piece["attributes"]["POSITION"]), read(piece["attributes"]["TEXCOORD_0"]), read(piece["indices"]).astype(int).reshape(-1, 3)


def main():
    file = FOLDER / "space-couch-couch.webp"
    image = np.asarray(Image.open(file).convert("RGB")).astype(np.float64) / 255
    high, wide = image.shape[:2]
    sample = lambda uv: image[np.clip((uv[..., 1] * high).astype(int), 0, high - 1), np.clip((uv[..., 0] * wide).astype(int), 0, wide - 1)]
    points = np.array([[a, b, 1 - a - b] for a, b in [(1 / 3, 1 / 3), (.6, .2), (.2, .6), (.2, .2), (.8, .1), (.1, .8), (.1, .1)]])
    out, mended = image.copy(), 0
    for name, xyz, uv, faces in parts(FOLDER / "space-couch.glb"):
        if name not in ("couch", "lid"):
            continue
        tones = sample(np.einsum("pk,fkc->fpc", points, uv[faces]))
        tone, light = tones.mean(1), tones.mean((1, 2))
        area = np.linalg.norm(np.cross(xyz[faces[:, 1]] - xyz[faces[:, 0]], xyz[faces[:, 2]] - xyz[faces[:, 0]]), axis=1) / 2
        _, weld = np.unique(np.round(xyz, 4), axis=0, return_inverse=True)
        corners = weld.reshape(-1)[faces]
        round_ = defaultdict(list)
        for f, three in enumerate(corners):
            for c in three:
                round_[c].append(f)
        near = lambda f: {g for c in corners[f] for g in round_[c]} - {f}
        # Dark, or partly so, beside something much brighter.
        dark = np.array([tones[f].mean(1).min() < 0.42 * np.median([light[g] for g in near(f)] or [0]) or light[f] < 0.05 for f in range(len(faces))])
        seen = np.zeros(len(faces), bool)
        for first in np.flatnonzero(dark):
            if seen[first]:
                continue
            patch, edge, todo = [], set(), [first]
            seen[first] = True
            while todo:
                f = todo.pop()
                patch.append(f)
                for g in near(f):
                    if dark[g] and not seen[g]:
                        seen[g] = True
                        todo.append(g)
                    elif not dark[g]:
                        edge.add(g)
            if not edge or area[patch].sum() > 0.012:
                continue
            around = list(edge)
            middle, at = tone[around], xyz[faces[around]].mean(1)
            if np.median(middle.mean(1)) < 0.12:
                continue
            for f in patch:
                corner = []
                for p in xyz[faces[f]]:
                    w = 1 / (np.linalg.norm(at - p, axis=1) ** 2 + 1e-5)
                    corner.append((middle * w[:, None]).sum(0) / w.sum())
                paint(out, uv[faces[f]] * [wide, high], np.array(corner))
                mended += 1
    Image.fromarray((out * 255 + .5).astype(np.uint8)).save(file, quality=90, method=6)
    print("mended", mended, "triangles")


def paint(out, tri, corner, margin=1.5):
    low, top = np.floor(tri.min(0) - margin).astype(int), np.ceil(tri.max(0) + margin).astype(int)
    x, y = np.meshgrid(np.arange(low[0], top[0] + 1), np.arange(low[1], top[1] + 1))
    a, b, c = tri
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9:
        return
    px, py = x + .5, y + .5
    u = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / d
    v = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / d
    w = 1 - u - v
    longest = max(np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a))
    slack = margin * longest / abs(d)
    inside = (np.minimum(np.minimum(u, v), w) > -slack) & (x >= 0) & (y >= 0) & (x < out.shape[1]) & (y < out.shape[0])
    k = np.clip(np.stack([u, v, w], -1), 0, 1)
    k /= k.sum(-1, keepdims=True)
    out[y[inside], x[inside]] = (k @ corner)[inside]


main()
