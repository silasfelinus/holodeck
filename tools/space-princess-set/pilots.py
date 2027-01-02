"""The four pilots in the round. Their models were made and rigged with Meshy, each from one front
view that was drawn after her portrait; this fits them to the bridge: metres, the place's own axes,
at most four bones to a corner by the names packages/choreography uses, and one picture in the
colors of TECHNICOLOR-SUBLIME.md.

    python pilots.py RIGGED_FOLDER OUT_FOLDER [name ...]      (RIGGED_FOLDER has azure-rigged.glb and so on)
"""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from clay import F, clamp, mix, step, unit
from piece import front

TALL = {"azure": 1.80, "maribel": 1.62, "solenne": 1.80, "vivi": 1.68}
# DANCE_BONES in packages/choreography/rig.ts, in order.
BONES = ["Hips", "Spine02", "Spine01", "Spine", "neck", "Head", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]
KINDS, WIDE = {5126: "<f4", 5121: "u1", 5123: "<u2", 5125: "<u4"}, {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read(path):
    """Everything as it stands in its rest pose: corners, which bones hold them, where each bone is, and the picture."""
    data = Path(path).read_bytes(); n = struct.unpack("<I", data[12:16])[0]; book = json.loads(data[20:20 + n]); blob = data[28 + n:]; nodes = book["nodes"]
    def rows(i):
        a = book["accessors"][i]; v = book["bufferViews"][a["bufferView"]]; at = v.get("byteOffset", 0) + a.get("byteOffset", 0); kind, wide = np.dtype(KINDS[a["componentType"]]), WIDE[a["type"]]; step = v.get("byteStride") or kind.itemsize * wide
        raw = np.frombuffer(blob, "u1", (a["count"] - 1) * step + kind.itemsize * wide, at); raw = np.lib.stride_tricks.as_strided(raw, (a["count"], kind.itemsize * wide), (step, 1)); return np.ascontiguousarray(raw).view(kind).reshape(-1, wide)
    def own(node):
        if "matrix" in node: return np.array(node["matrix"], float).reshape(4, 4).T
        x, y, z, w = node.get("rotation", (0, 0, 0, 1)); m = np.eye(4); m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(node.get("scale", (1, 1, 1)))
        m[:3, 3] = node.get("translation", (0, 0, 0)); return m
    world = {}
    def go(i, above):
        world[i] = above @ own(nodes[i])
        for c in nodes[i].get("children", []): go(c, world[i])
    for i in book["scenes"][book.get("scene", 0)]["nodes"]: go(i, np.eye(4))
    i = next(i for i, x in enumerate(nodes) if "skin" in x and i in world); skin = book["skins"][nodes[i]["skin"]]; prims = book["meshes"][nodes[i]["mesh"]]["primitives"]; assert len(prims) == 1
    has = prims[0]["attributes"]; v, nrm, uv = rows(has["POSITION"]).astype(float), rows(has["NORMAL"]).astype(float), rows(has["TEXCOORD_0"]).astype(float); j = rows(has["JOINTS_0"]).astype(int); g = rows(has["WEIGHTS_0"]).astype(float); g /= g.sum(1, keepdims=True); f = rows(prims[0]["indices"]).reshape(-1, 3).astype(np.int64)
    back = rows(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); m = (np.stack([world[k] for k in skin["joints"]]) @ back)[j]; m = (m * g[..., None, None]).sum(1); v = np.einsum("nij,nj->ni", m[:, :3, :3], v) + m[:, :3, 3]; nrm = unit(np.einsum("nij,nj->ni", m[:, :3, :3], nrm))
    view = book["bufferViews"][book["images"][0]["bufferView"]]; picture = Image.open(io.BytesIO(blob[view.get("byteOffset", 0):][:view["byteLength"]])).convert("RGB")
    return v, nrm, uv, f, j, g, [(nodes[k]["name"], world[k][:3, 3]) for k in skin["joints"]], picture


# Meshy lightens a face. This much of each color is left of the skin that her portrait has.
SKIN = {"azure": (0.97, 0.88, 0.82), "maribel": (0.97, 0.77, 0.65), "vivi": (0.96, 0.83, 0.74)}

PALE = {"maribel": (0.06, 0.12)}


def paint(picture, size, name):
    """Meshy's flat color, in this game's: nothing black, nothing neon, ink in plum, and a hand's small unevenness."""
    a = np.asarray(picture.resize((size, size), Image.LANCZOS)).astype(F) / 255
    if name in SKIN:
        high, low = a.max(-1), a.min(-1); hue = (a[..., 1] - a[..., 2]) / np.maximum(high - low, 1e-4); share = (high - low) / np.maximum(high, 1e-4)
        skin = (a[..., 0] >= high) * step(0.24, 0.32, hue) * step(0.78, 0.70, hue) * step(*PALE.get(name, (0.20, 0.28)), share) * step(0.62, 0.55, share) * step(0.55, 0.68, high); a = a * mix(np.ones(3, F), np.array(SKIN[name], F), skin[..., None])
    light = (a @ np.array([0.3, 0.59, 0.11], F))[..., None]
    a = light + (a - light) * 0.90; a = mix(np.array([0.085, 0.050, 0.125], F), np.array([0.985, 0.95, 0.94], F), a)
    y, x = np.mgrid[:size, :size].astype(F) / size; wash = sum(np.sin(x * k * 6.28 + p) * np.sin(y * k * 5.1 + p * 1.7) for k, p in ((3, 0.4), (7, 2.1), (13, 4.4))) / 3
    return clamp(a * (1 + 0.045 * wash[..., None] * np.array([1, 0.7, 0.9], F)))


def let_go(v, f, w):
    """A hand that hung beside a hip when the bones were put in took a little of the hip with it. What a forearm or a hand holds has to hang together with that hand."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, same = np.unique(np.round(v, 4), axis=0, return_inverse=True); same = same.ravel(); m = same.max() + 1; e = same[np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])]; lost = 0
    for side in ("Left", "Right"):
        own = [BONES.index(side + b) for b in ("ForeArm", "Hand")]; much = np.zeros(m); np.maximum.at(much, same, w[:, own].sum(1)); on = much > 0.05; k = on[e[:, 0]] & on[e[:, 1]]
        _, part = connected_components(coo_matrix((np.ones(k.sum()), (e[k, 0], e[k, 1])), (m, m)), directed=False); heavy = np.bincount(part, np.where(on, much, 0)); stray = (on & (part != heavy.argmax()))[same]
        lost += int(stray.sum()); w[np.ix_(stray, own)] = 0
        # The same for the arm, further up: nothing under the ribs is its business.
        arm = BONES.index(side + "Arm"); low = v[:, 1] < np.median(v[w[:, BONES.index("Spine01")] > 0.5][:, 1]); w[low & (w[:, arm] < 0.6), arm] = 0
    bare = w.sum(1) < 1e-3; w[bare, 0] = 1; print(f"  {lost} corners let go of"); return w / w.sum(1, keepdims=True)


def fit(path, name, size=1536):
    v, n, uv, f, j, g, bones, picture = read(path); k = TALL[name] / np.ptp(v[:, 1]); low = v[:, 1].min(); at = dict(bones); place = lambda p: (np.asarray(p, float) - [0, low, 0]) * k
    # What Meshy has past the head goes with the head.
    to = np.array([BONES.index(b) if b in BONES else BONES.index("Head") for b, _ in bones]); w = np.zeros((len(v), len(BONES))); np.add.at(w, (np.arange(len(v))[:, None].repeat(j.shape[1], 1), to[j]), g)
    w = let_go(v, f, w); who = np.argsort(-w, axis=1)[:, :4]; much = np.take_along_axis(w, who, 1); much /= much.sum(1, keepdims=True); whole = np.floor(much * 255).astype(int); whole[:, 0] += 255 - whole.sum(1); who = np.where(whole > 0, who, 0)
    v = place(v); flip = np.array([-1, 1, 1]); v, n = (v * flip).astype(F), (n * flip).astype(F); f = front(v, n, f, [len(v)]); return v, n, uv.astype(F), f, who.astype("u1"), whole.astype("u1"), [place(at[b]).round(5).tolist() for b in BONES], paint(picture, size, name)


def write(path, v, n, uv, f, who, whole, places, picture):
    pic = io.BytesIO(); Image.fromarray(np.round(picture * 255).astype("u1")).save(pic, "WEBP", quality=90, method=6); blob, views = b"", []
    # Along, free, glow, wave: a pilot has none of them, but the place reads every piece alike.
    for data, target in [(v.astype("<f4").tobytes(), 34962), (n.astype("<f4").tobytes(), 34962), (uv.astype("<f4").tobytes(), 34962), (np.zeros((len(v), 4), "u1").tobytes(), 34962), (f.astype("<u2").tobytes(), 34963), (pic.getvalue(), None), (who.tobytes(), 34962), (whole.tobytes(), 34962)]:
        blob += b"\0" * (-len(blob) % 4); views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), **({"target": target} if target else {})}); blob += data
    blob += b"\0" * (-len(blob) % 4); m = len(v); acc = lambda view, kind, count, type_, **more: {"bufferView": view, "componentType": kind, "count": count, "type": type_, **more}
    book = {"asset": {"version": "2.0", "generator": "holodeck tools/space-princess-set"}, "extensionsUsed": ["EXT_texture_webp"], "buffers": [{"byteLength": len(blob)}], "bufferViews": views,
            "accessors": [acc(0, 5126, m, "VEC3", min=v.min(0).tolist(), max=v.max(0).tolist()), acc(1, 5126, m, "VEC3"), acc(2, 5126, m, "VEC2"), acc(3, 5121, m, "VEC4", normalized=True), acc(4, 5123, f.size, "SCALAR"), acc(6, 5121, m, "VEC4"), acc(7, 5121, m, "VEC4", normalized=True)],
            "images": [{"bufferView": 5, "mimeType": "image/webp"}], "textures": [{"extensions": {"EXT_texture_webp": {"source": 0}}}], "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0}}],
            "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2, "COLOR_0": 3, "JOINTS_0": 5, "WEIGHTS_0": 6}, "indices": 4, "material": 0}]}], "nodes": [{"mesh": 0}], "scenes": [{"nodes": [0]}], "scene": 0, "extras": {"bones": places}}
    head = json.dumps(book, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4); Path(path).write_bytes(struct.pack("<III", 0x46546C67, 2, 28 + len(head) + len(blob)) + struct.pack("<II", len(head), 0x4E4F534A) + head + struct.pack("<II", len(blob), 0x004E4942) + blob)


if __name__ == "__main__":
    source, out, *names = sys.argv[1:]
    for name in names or TALL:
        made = fit(Path(source) / f"{name}-rigged.glb", name); path = Path(out) / f"pilot-{name}.glb"; write(path, *made); print(f"{path.name}: {len(made[3])} triangles, {len(made[0])} corners, {path.stat().st_size // 1024} KB")
