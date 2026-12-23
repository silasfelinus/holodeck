"""Fit a separately generated garment onto a rigged character body.

    python tools/garment-fit.py BODY.glb GARMENT.glb OUT_DIR [--name NAME] [--cover torso,legs] [--placed]

BODY is a skinned humanoid GLB in its rest pose, in metres, Y up, facing +Z.
GARMENT is an unrigged, empty GLB sculpted in the same pose. Writes to OUT_DIR:

  NAME-garment.glb   the garment on the body's skeleton (same bones, same order)
  NAME-body.glb      the body with the skin the garment covers left out
  NAME-report.json   what was measured, for review

Steps: scale and place the garment, remove its inner lining, ease it outside the
skin, then copy bone weights from the nearest skin. A client swaps outfits by
binding the garment's mesh to the body's live bones by name.

Needs numpy and scipy. Runs offline; the inputs are never changed.
"""
import argparse
import copy
import json
from pathlib import Path
import re
import struct
import sys

import numpy as np
import scipy.sparse as sparse
from scipy.optimize import minimize
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

DTYPES = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
GROUPS = {
    "torso": r"hips|spine|chest|shoulder",
    "legs": r"leg|thigh|calf|shin",
    "shins": r"(?<!up)leg|calf|shin",
    "feet": r"foot|toe",
    "arms": r"arm",
    "hands": r"hand|finger|thumb",
    "neck": r"neck",
}
GAP = 0.006      # how far the garment sits off the skin, in metres
LOOSE = 0.02     # beyond this, loose areas are drawn in a little


class Glb:
    def __init__(self, path):
        data = Path(path).read_bytes()
        if len(data) < 28 or data[:4] != b"glTF" or data[16:20] != b"JSON":
            raise ValueError(f"{path} is not a binary glTF file")
        length = struct.unpack_from("<I", data, 12)[0]
        self.doc, self.bin = json.loads(data[20:20 + length]), data[28 + length:]
        if self.doc.get("extensionsRequired"):
            raise ValueError(f"{path} needs extensions: {self.doc['extensionsRequired']}")

    def view(self, index):
        view = self.doc["bufferViews"][index]
        start = view.get("byteOffset", 0)
        return self.bin[start:start + view["byteLength"]]

    def read(self, index):
        accessor = self.doc["accessors"][index]
        if "sparse" in accessor or "bufferView" not in accessor:
            raise ValueError("Sparse accessors are not supported")
        dtype, width = np.dtype(DTYPES[accessor["componentType"]]), WIDTHS[accessor["type"]]
        view = self.doc["bufferViews"][accessor["bufferView"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        values = np.ndarray((accessor["count"], width), dtype, self.bin, start,
                            (view.get("byteStride") or dtype.itemsize * width, dtype.itemsize)).copy()
        if accessor.get("normalized") and dtype.kind in "iu":
            values = values / np.iinfo(dtype).max
        return values

    def worlds(self):
        nodes, found = self.doc["nodes"], {}

        def local(node):
            if "matrix" in node:
                return np.array(node["matrix"], float).reshape(4, 4).T
            x, y, z, w = node.get("rotation", (0, 0, 0, 1))
            out = np.eye(4)
            out[:3, :3] = np.array([
                [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
            ]) * np.array(node.get("scale", (1, 1, 1)))
            out[:3, 3] = node.get("translation", (0, 0, 0))
            return out

        stack = [(root, np.eye(4)) for root in self.doc["scenes"][self.doc.get("scene", 0)]["nodes"]]
        while stack:
            index, parent = stack.pop()
            found[index] = parent @ local(nodes[index])
            stack += [(child, found[index]) for child in nodes[index].get("children", [])]
        return found

    def only_primitive(self):
        meshes = self.doc.get("meshes", [])
        if len(meshes) != 1 or len(meshes[0]["primitives"]) != 1:
            raise ValueError("Expected one mesh with one material")
        primitive = meshes[0]["primitives"][0]
        if primitive.get("mode", 4) != 4 or "indices" not in primitive:
            raise ValueError("Expected an indexed triangle mesh")
        return primitive


class Writer:
    """Writes only the buffers the new document uses, so files stay small."""

    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []

    def raw(self, data):
        self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data)})
        self.blob += data
        self.blob += b"\0" * (-len(self.blob) % 4)
        return len(self.views) - 1

    def add(self, values, kind, component):
        values = np.ascontiguousarray(values, DTYPES[component])
        accessor = {"bufferView": self.raw(values.tobytes()), "componentType": component,
                    "count": len(values), "type": kind}
        if kind == "VEC3":
            accessor["min"], accessor["max"] = values.min(0).tolist(), values.max(0).tolist()
        self.accessors.append(accessor)
        return len(self.accessors) - 1

    def save(self, path, doc):
        doc.update(bufferViews=self.views, accessors=self.accessors, buffers=[{"byteLength": len(self.blob)}])
        text = json.dumps(doc, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        Path(path).write_bytes(
            struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(self.blob))
            + struct.pack("<I4s", len(text), b"JSON") + text
            + struct.pack("<I4s", len(self.blob), b"BIN\0") + bytes(self.blob))


def save_skinned(path, body, looks, name, attributes, faces):
    """One skinned mesh on the body's skeleton, with the materials of `looks`."""
    out = Writer()
    doc = {"asset": {"version": "2.0", "generator": "holodeck garment-fit"}, "scene": 0}
    doc["scenes"], doc["nodes"] = copy.deepcopy(body.doc["scenes"]), copy.deepcopy(body.doc["nodes"])
    doc["scene"] = body.doc.get("scene", 0)
    skin = copy.deepcopy(body.doc["skins"][0])
    skin["inverseBindMatrices"] = out.add(body.read(skin["inverseBindMatrices"]), "MAT4", 5126)
    doc["skins"] = [skin]
    kinds = {"POSITION": ("VEC3", 5126), "NORMAL": ("VEC3", 5126), "TEXCOORD_0": ("VEC2", 5126),
             "JOINTS_0": ("VEC4", 5123), "WEIGHTS_0": ("VEC4", 5126)}
    primitive = {"attributes": {key: out.add(value, *kinds[key]) for key, value in attributes.items()},
                 "indices": out.add(faces.reshape(-1, 1), "SCALAR", 5125)}
    if "material" in looks.only_primitive():
        primitive["material"] = looks.only_primitive()["material"]
    doc["meshes"] = [{"name": name, "primitives": [primitive]}]
    for key in ("materials", "textures", "samplers", "extensionsUsed"):
        if looks.doc.get(key):
            doc[key] = copy.deepcopy(looks.doc[key])
    if looks.doc.get("images"):
        if any("bufferView" not in image for image in looks.doc["images"]):
            raise ValueError("Textures must be embedded")
        doc["images"] = [{**image, "bufferView": out.raw(looks.view(image["bufferView"]))}
                         for image in looks.doc["images"]]
    out.save(path, doc)


def weld(points):
    _, first, back = np.unique(np.round(points, 5), axis=0, return_index=True, return_inverse=True)
    return first, back.ravel()


def edges(faces):
    return np.vstack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])


def unit(vectors):
    return vectors / (np.linalg.norm(vectors, axis=-1, keepdims=True) + 1e-12)


def normals(points, faces):
    face = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    vertex = np.zeros_like(points)
    for corner in range(3):
        np.add.at(vertex, faces[:, corner], face)
    return unit(face), unit(vertex)


class Skin:
    """The part of the body the garment covers, as a surface to measure from."""

    def __init__(self, points, directions):
        self.points, self.directions, self.tree = points, directions, cKDTree(points)

    def clearance(self, points):
        distance, near = self.tree.query(points, k=6)
        weight = 1 / (distance + 1e-4)
        weight = (weight / weight.sum(1, keepdims=True))[..., None]
        out = unit((self.directions[near] * weight).sum(1))
        return ((points - (self.points[near] * weight).sum(1)) * out).sum(1), out


def place(garment, skin):
    """Scale (per axis) and move the garment so it lies along the skin."""
    middle = (garment.min(0) + garment.max(0)) / 2
    centred = garment - middle
    sample = centred[np.random.default_rng(0).choice(len(centred), min(4000, len(centred)), replace=False)]
    low, high = skin.points.min(0), skin.points.max(0)
    best = None
    for share in (0.85, 0.95, 1.05):
        for lift in (-0.03, 0, 0.03):
            scale = share * (high[1] - low[1]) / np.ptp(garment[:, 1])
            start = np.array([scale, scale, scale, *((low + high) / 2)])
            start[4] += lift * (high[1] - low[1])
            simplex = np.vstack([start] + [start + step for step in
                                           np.diag([scale * 0.05] * 3 + [0.03] * 3)])
            result = minimize(
                lambda q: np.minimum(skin.tree.query(sample * q[:3] + q[3:])[0], 0.06).mean(),
                start, method="Nelder-Mead", options={"maxiter": 350, "initial_simplex": simplex})
            if best is None or result.fun < best.fun:
                best = result
    return centred * best.x[:3] + best.x[3:], float(best.fun)


def lining(points, faces, skin, collar):
    """Faces of an inner wall: they point back at the skin, in sizeable patches."""
    middle = points[faces].mean(1)
    _, away = skin.clearance(middle)
    inward = ((normals(points, faces)[0] * away).sum(1) < -0.15) & (middle[:, 1] < collar)
    chosen, out = np.where(inward)[0], np.zeros(len(faces), bool)
    if len(chosen):
        touch = sparse.coo_matrix(
            (np.ones(len(chosen) * 3), (np.repeat(np.arange(len(chosen)), 3), faces[chosen].ravel())),
            (len(chosen), len(points))).tocsr()
        _, patch = connected_components(touch @ touch.T)
        out[chosen[np.bincount(patch)[patch] > 60]] = True
    return out


def ease(points, skin, collar, stiff):
    """Push the garment outside the skin with a smooth field, so it never tears."""
    distance, near = cKDTree(points).query(points, k=min(160, len(points)))
    weight = np.exp(-(distance / 0.03) ** 2)
    weight = (weight / weight.sum(1, keepdims=True))[..., None]
    points = points.copy()
    for _ in range(40):
        gap, out = skin.clearance(points)
        push = np.clip(GAP - gap, 0, None)
        push[gap < -0.12] = 0
        loose = (gap > LOOSE) & (points[:, 1] < collar - 0.09) & (not stiff)
        draw = np.where(loose, (LOOSE - gap) * 0.25, 0)
        points += ((out * (push + draw)[:, None])[near] * weight).sum(1) * 1.2
    return points


def fit(body_path, garment_path, out_dir, name, cover, placed=False):
    body, garment = Glb(body_path), Glb(garment_path)
    primitive, cloth = body.only_primitive(), garment.only_primitive()
    if len(body.doc.get("skins", [])) != 1 or "JOINTS_0" not in primitive["attributes"]:
        raise ValueError("The body has no skeleton")
    skin_doc = body.doc["skins"][0]
    bones = [body.doc["nodes"][joint].get("name", "") for joint in skin_doc["joints"]]
    points = body.read(primitive["attributes"]["POSITION"]).astype(float)
    directions = body.read(primitive["attributes"]["NORMAL"]).astype(float)
    faces = body.read(primitive["indices"]).reshape(-1, 3).astype(int)
    joints = body.read(primitive["attributes"]["JOINTS_0"]).astype(int)
    weights = body.read(primitive["attributes"]["WEIGHTS_0"]).astype(float)

    worlds = body.worlds()
    inverse = body.read(skin_doc["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    pose = np.stack([worlds[joint] @ inverse[slot] for slot, joint in enumerate(skin_doc["joints"])])
    posed = np.einsum("vk,vkij,vj->vi", weights, pose[joints], np.c_[points, np.ones(len(points))])[:, :3]
    if np.abs(posed - points).max() > 0.01 or not 0.5 < np.ptp(points[:, 1]) < 4:
        raise ValueError("The body must be in its rest pose and in metres")

    dense = np.zeros((len(points), len(bones)))
    for slot in range(4):
        np.add.at(dense, (np.arange(len(points)), joints[:, slot]), weights[:, slot])

    def part_of(bone, groups):
        return any(re.search(GROUPS[key], bone, re.IGNORECASE) for key in groups)
    wanted = np.array([part_of(bone, cover) for bone in bones])
    if not wanted.any():
        raise ValueError(f"No bones match {sorted(cover)}")
    covered = dense[:, wanted].sum(1) > 0.5
    skin = Skin(points[covered], directions[covered])
    necks = [slot for slot, bone in enumerate(bones) if part_of(bone, ["neck"])]
    neck = points[dense[:, necks].sum(1) > 0.5][:, 1] if necks else []
    collar = (neck.min() if len(neck) else points[:, 1].max()) - 0.03

    node = next(i for i, item in enumerate(garment.doc["nodes"]) if "mesh" in item)
    shape = garment.read(cloth["attributes"]["POSITION"]).astype(float)
    shape = (np.c_[shape, np.ones(len(shape))] @ garment.worlds()[node].T)[:, :3]
    cloth_faces = garment.read(cloth["indices"]).reshape(-1, 3).astype(int)
    shape, miss = (shape, None) if placed else place(shape, skin)

    first, back = weld(shape)
    joined, joined_faces = shape[first], back[cloth_faces]
    inner = lining(joined, joined_faces, skin, collar)
    cloth_faces, joined_faces = cloth_faces[~inner], joined_faces[~inner]
    used = np.unique(joined_faces)
    before = float((skin.clearance(joined[used])[0] < 0).mean())
    joined[used] = ease(joined[used], skin, collar, placed)
    gap = skin.clearance(joined[used])[0]

    # Bone weights come from the nearest covered skin, then get smoothed.
    distance, near = skin.tree.query(joined, k=8)
    share = 1 / (distance + 0.003) ** 2
    share = (share / share.sum(1, keepdims=True))[..., None]
    moved = (dense[covered][near] * share).sum(1) * wanted
    pairs = edges(joined_faces)
    link = sparse.coo_matrix((np.ones(len(pairs) * 2), (np.r_[pairs[:, 0], pairs[:, 1]],
                                                      np.r_[pairs[:, 1], pairs[:, 0]])),
                             (len(joined), len(joined))).tocsr()
    link.data[:] = 1
    average = sparse.diags(1 / np.maximum(np.asarray(link.sum(1)).ravel(), 1)) @ link
    for _ in range(4):
        moved = np.where(np.asarray(link.sum(1)) > 0, 0.5 * moved + 0.5 * (average @ moved), moved)
    strongest = np.argsort(-moved, 1)[:, :4]
    top = np.take_along_axis(moved, strongest, 1)
    short = 4 - strongest.shape[1]  # a skeleton of fewer than four bones
    if short > 0:
        strongest, top = np.pad(strongest, ((0, 0), (0, short))), np.pad(top, ((0, 0), (0, short)))
    top /= top.sum(1, keepdims=True)

    # Leave out skin under the garment, keeping a margin at every opening.
    under = (cKDTree(joined[used]).query(points + directions * GAP)[0] < 0.03) & covered
    body_first, body_back = weld(points)
    hidden = np.ones(len(body_first), bool)
    np.logical_and.at(hidden, body_back, under)
    body_pairs = edges(body_back[faces])
    for _ in range(3):
        smaller = hidden.copy()
        np.logical_and.at(smaller, body_pairs[:, 0], hidden[body_pairs[:, 1]])
        np.logical_and.at(smaller, body_pairs[:, 1], hidden[body_pairs[:, 0]])
        hidden = smaller
    kept = faces[~hidden[body_back][faces].all(1)]

    keep = np.unique(cloth_faces)
    renumber = np.zeros(len(shape), int)
    renumber[keep] = np.arange(len(keep))
    source = back[keep]
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    suit = {"POSITION": joined[source], "NORMAL": normals(joined, joined_faces)[1][source],
            "JOINTS_0": strongest[source], "WEIGHTS_0": top[source]}
    if "TEXCOORD_0" in cloth["attributes"]:
        suit["TEXCOORD_0"] = garment.read(cloth["attributes"]["TEXCOORD_0"])[keep]
    save_skinned(out / f"{name}-garment.glb", body, garment, name, suit, renumber[cloth_faces])
    person = {"POSITION": points, "NORMAL": directions, "JOINTS_0": joints, "WEIGHTS_0": weights}
    if "TEXCOORD_0" in primitive["attributes"]:
        person["TEXCOORD_0"] = body.read(primitive["attributes"]["TEXCOORD_0"])
    save_skinned(out / f"{name}-body.glb", body, body, f"{name} body", person, kept)
    report = {
        "bones": bones, "cover": sorted(cover),
        "placementMissMetres": None if placed else round(miss, 4),
        "liningFacesRemoved": int(inner.sum()), "garmentTriangles": len(cloth_faces),
        "insideSkinBefore": round(before, 4), "insideSkinAfter": round(float((gap < 0).mean()), 4),
        "deepestInsideMetres": round(float(max(0, -gap.min())), 4),
        "bodyTrianglesHidden": round(1 - len(kept) / len(faces), 4),
    }
    (out / f"{name}-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description="Fit a generated garment onto a rigged body.")
    parser.add_argument("body")
    parser.add_argument("garment")
    parser.add_argument("out_dir")
    parser.add_argument("--name", default="outfit")
    parser.add_argument("--cover", default="torso,legs", help=f"any of {','.join(GROUPS)}")
    parser.add_argument("--placed", action="store_true",
                        help="the garment is already in place and keeps its shape, as shoes do")
    args = parser.parse_args(argv)
    cover = set(args.cover.split(","))
    if not cover <= set(GROUPS) or not re.fullmatch(r"[a-z0-9][a-z0-9-]*", args.name):
        parser.error("unknown --cover group, or a --name that is not lowercase-with-dashes")
    try:
        report = fit(args.body, args.garment, args.out_dir, args.name, cover, args.placed)
    except (ValueError, OSError) as problem:
        sys.exit(f"garment-fit: {problem}")
    print(json.dumps({key: value for key, value in report.items() if key != "bones"}, indent=2))


if __name__ == "__main__":
    main()
