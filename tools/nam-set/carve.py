"""Shapes for the Nam Edition sets, and the file they are saved in.

Everything is in the units and axes of glTF: metres, y up, and the audience
at minus z. A Body is patches of surface, each with a material by name; it
becomes one mesh per material. Colour on a vertex is light, not paint.
"""
import json
import struct

import numpy as np

TAU = np.pi * 2


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def turned(points, yaw=0.0, pitch=0.0, roll=0.0, at=(0, 0, 0), size=1.0):
    """Roll about z, pitch about x, yaw about y, then move."""
    cz, sz, cx, sx, cy, sy = np.cos(roll), np.sin(roll), np.cos(pitch), np.sin(pitch), np.cos(yaw), np.sin(yaw)
    m = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return np.asarray(points, float) * size @ m.T + np.asarray(at, float)


class Body:
    def __init__(self):
        self.parts = {}

    def patch(self, material, points, uv=None, closed=False, flip=False, flat=False):
        """A sheet of points [rows, columns, 3]. closed: the columns run round and meet."""
        p = np.asarray(points, float)
        m, n = p.shape[:2]
        if uv is None:
            uv = np.stack(np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m)), -1)
        uv = np.asarray(uv, float)
        i = np.arange(m * n).reshape(m, n)
        a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
        faces = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
        self.tris(material, p.reshape(-1, 3), uv.reshape(-1, 2), faces, flip, flat, seam=i if closed else None)

    def tris(self, material, points, uv, faces, flip=False, flat=False, seam=None):
        p, uv, f = np.asarray(points, float), np.asarray(uv, float), np.asarray(faces, int)
        if flip:
            f = f[:, ::-1]
        if flat:
            p, uv, f = p[f].reshape(-1, 3), uv[f].reshape(-1, 2), np.arange(f.size).reshape(-1, 3)
        face = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        live = np.linalg.norm(face, axis=1) > 1e-10
        f, face = f[live], face[live]
        n = np.zeros_like(p)
        for k in range(3):
            np.add.at(n, f[:, k], face)
        if seam is not None:
            both = n[seam[:, 0]] + n[seam[:, -1]]
            n[seam[:, 0]] = n[seam[:, -1]] = both
        self.parts.setdefault(material, []).append((p, unit(n), uv, f))

    def add(self, other, **place):
        """Another body, turned and moved."""
        turn = {k: v for k, v in place.items() if k in ("yaw", "pitch", "roll")}
        for material, patches in other.parts.items():
            for p, n, uv, f in patches:
                self.parts.setdefault(material, []).append((turned(p, **place), turned(n, **turn), uv, f))
        return self

    def meshes(self):
        out = {}
        for material, patches in self.parts.items():
            base, P, N, U, F = 0, [], [], [], []
            for p, n, uv, f in patches:
                P.append(p); N.append(n); U.append(uv); F.append(f + base)
                base += len(p)
            P, N, U, F = map(np.concatenate, (P, N, U, F))
            used = np.unique(F)
            swap = np.zeros(len(P), int)
            swap[used] = np.arange(len(used))
            out[material] = [P[used], N[used], U[used], swap[F]]
        return out

    @property
    def triangles(self):
        return sum(len(f) for patches in self.parts.values() for *_, f in patches)

    # ---- everyday shapes
    def box(self, material, size, at=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0, tile=1.0, skip=""):
        w, h, d = (np.array(size, float) / 2)
        sides = {"f": ((-w, -h, d), (w, -h, d), (w, h, d), (-w, h, d)), "b": ((w, -h, -d), (-w, -h, -d), (-w, h, -d), (w, h, -d)),
                 "l": ((-w, -h, -d), (-w, -h, d), (-w, h, d), (-w, h, -d)), "r": ((w, -h, d), (w, -h, -d), (w, h, -d), (w, h, d)),
                 "t": ((-w, h, d), (w, h, d), (w, h, -d), (-w, h, -d)), "u": ((-w, -h, -d), (w, -h, -d), (w, -h, d), (-w, -h, d))}
        for name, (a, b, c, e) in sides.items():
            if name in skip:
                continue
            a, b, c, e = map(np.array, (a, b, c, e))
            wide, high = np.linalg.norm(b - a) / tile, np.linalg.norm(e - a) / tile
            self.patch(material, turned(np.array([[a, b], [e, c]]), yaw, pitch, roll, at), [[[0, 0], [wide, 0]], [[0, high], [wide, high]]])

    def tube(self, material, path, radius, sides=8, closed=False, tile=1.0, caps=True):
        path = np.asarray(path, float)
        m = len(path)
        r = np.broadcast_to(radius, m) if np.ndim(radius) else np.full(m, float(radius))
        way = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else unit(np.gradient(path, axis=0))
        up = np.array([0, 1, 0]) if abs(way[0][1]) < 0.9 else np.array([1, 0, 0])
        rows = []
        for i in range(m):
            side = unit(np.cross(way[i], up))
            up = unit(np.cross(side, way[i]))
            a = np.linspace(0, TAU, sides + 1)
            rows.append(path[i] + r[i] * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up))
        if closed:
            rows.append(rows[0])
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([path, path[:1]]) if closed else path, axis=0), axis=1))])
        uv = np.stack(np.meshgrid(np.linspace(0, 1, sides + 1), along / tile), -1)
        self.patch(material, rows, uv, closed=True, flip=True)
        if caps and not closed:
            for row, flip in ((rows[0], False), (rows[-1], True)):
                self.tris(material, np.concatenate([[row.mean(0)], row]), np.full((sides + 2, 2), 0.5), [(0, k + 1, k + 2) for k in range(sides)], flip=flip)

    def lathe(self, material, profile, at=(0, 0, 0), sides=24, sweep=TAU, tile=None, **turn):
        """profile: (radius, height) from the bottom up, seen from outside."""
        profile = np.asarray(profile, float)
        a = np.linspace(0, sweep, sides + 1)
        rows = np.stack([np.stack([r * np.sin(a), np.full_like(a, y), r * np.cos(a)], -1) for r, y in profile])
        uv = None
        if tile:
            along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(profile, axis=0), axis=1))]) / tile
            uv = np.stack(np.meshgrid(a * profile[:, 0].max() / tile, along), -1)
        self.patch(material, turned(rows, at=at, **turn), uv, closed=sweep >= TAU - 1e-6)

    def ball(self, material, size, at=(0, 0, 0), sides=10, rows=6, **turn):
        t = np.linspace(-np.pi / 2, np.pi / 2, rows + 1)
        sx, sy, sz = np.broadcast_to(size, 3)
        a = np.linspace(0, TAU, sides + 1)
        p = np.stack([np.stack([sx * np.cos(k) * np.sin(a), np.full_like(a, sy * np.sin(k)), sz * np.cos(k) * np.cos(a)], -1) for k in t])
        self.patch(material, turned(p, at=at, **turn), closed=True)

    def sweep(self, path, inward, bands, tile=1.0, closed=False):
        """A moulding along a level path. bands: (material, [(in, up), ...], (v0, v1) or None).
        Points run so that the surface faces inward and up."""
        path, inward = np.asarray(path, float), np.asarray(inward, float)
        step = np.linalg.norm(np.diff(path, axis=0), axis=1)
        along = np.concatenate([[0], np.cumsum(step)])
        for material, profile, span in bands:
            profile = np.asarray(profile, float)
            rows = np.stack([path + inward * i + np.array([0, u, 0]) for i, u in profile])
            deep = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(profile, axis=0), axis=1))])
            v = deep / tile if span is None else span[0] + (span[1] - span[0]) * deep / deep[-1]
            wide = tile if span is None else 1.7
            self.patch(material, rows, np.stack(np.meshgrid(along / wide, v), -1), closed=closed)


# ------------------------------------------------------------------ the file

FLOAT, SHORT, INT, BYTE, UBYTE = 5126, 5123, 5125, 5120, 5121


def write_glb(target, nodes, extras=None):
    """nodes: {name: {material: (points, normals, uv, faces, light or None)}}. Returns its triangle count."""
    blob, views, accessors, meshes, scene, names, count = bytearray(), [], [], [], [], [], 0

    def put(data, kind, shape, target_, normalized=False, bounds=False):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": data.nbytes, "target": target_, **({"byteStride": data.nbytes // len(data)} if target_ == 34962 else {})})
        blob.extend(data.tobytes())
        entry = {"bufferView": len(views) - 1, "componentType": kind, "count": data.size if shape == "SCALAR" else len(data), "type": shape}
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry["min"], entry["max"] = data.min(0).tolist(), data.max(0).tolist()
        accessors.append(entry)
        return len(accessors) - 1

    for name, parts in nodes.items():
        primitives = []
        for material, (p, n, uv, f, light) in parts.items():
            if material not in names:
                names.append(material)
            attributes = {"POSITION": put(p.astype("<f4"), FLOAT, "VEC3", 34962, bounds=True)}
            packed = np.zeros((len(n), 4), "i1")
            packed[:, :3] = np.round(n * 127)
            attributes["NORMAL"] = put(packed, BYTE, "VEC3", 34962, normalized=True)
            attributes["TEXCOORD_0"] = put(uv.astype("<f4"), FLOAT, "VEC2", 34962)
            if light is not None:
                attributes["COLOR_0"] = put(np.round(np.clip(light, 0, 1) * 255).astype("u1"), UBYTE, "VEC4", 34962, normalized=True)
            index = put(f.astype("<u2" if len(p) < 65536 else "<u4").ravel(), SHORT if len(p) < 65536 else INT, "SCALAR", 34963)
            primitives.append({"attributes": attributes, "indices": index, "material": names.index(material)})
            count += len(f)
        meshes.append({"name": name, "primitives": primitives})
        scene.append({"name": name, "mesh": len(meshes) - 1})
    while len(blob) % 4:
        blob.append(0)
    doc = {"asset": {"version": "2.0", "generator": "holodeck tools/nam-set"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
           "scene": 0, "scenes": [{"nodes": list(range(len(scene)))}], "nodes": scene, "meshes": meshes,
           "materials": [{"name": n, "pbrMetallicRoughness": {"baseColorFactor": [0.6, 0.45, 0.3, 1], "roughnessFactor": 0.7, "metallicFactor": 0}} for n in names],
           "buffers": [{"byteLength": len(blob)}], "bufferViews": views, "accessors": accessors, **({"extras": extras} if extras else {})}
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    target.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
    return count
