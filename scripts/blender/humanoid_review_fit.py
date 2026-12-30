"""Offline, operator-assisted A/T-pose humanoid rig review. No network or catalog."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
import tempfile

import bmesh
import bpy
from mathutils import Matrix, Vector

MAX_GLB = 16 * 1024 * 1024
MAX_LANDMARKS = 16 * 1024
MAX_VERTICES = 40_000
MAX_TRIANGLES = 60_000
AXIS = "blender-z-up-meters"
CENTER = ("pelvis", "neck", "head")
SIDE = ("hip", "knee", "ankle", "toe", "shoulder", "elbow", "wrist", "hand")
KEYS = set(CENTER) | {f"{joint}.{side}" for joint in SIDE for side in "LR"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def strict_json(data):
    def decode(pairs):
        out = {}
        for key, value in pairs:
            require(key not in out, "Duplicate JSON member")
            out[key] = value
        return out

    def reject(_):
        raise ValueError("Nonfinite JSON number")

    return json.loads(data, object_pairs_hook=decode, parse_constant=reject)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def bytes_from(path, limit):
    require(path.is_file() and not path.is_symlink() and path.resolve() == path.absolute()
            and not path.anchor.startswith(chr(92) * 2), "Expected an ordinary local file")
    with path.open("rb") as f:
        data = f.read(limit + 1)
    require(0 < len(data) <= limit, "File outside size budget")
    return data


def preflight(data):
    require(len(data) >= 28 and struct.unpack_from("<4sII", data) == (b"glTF", 2, len(data)),
            "Expected GLB v2")
    size, tag = struct.unpack_from("<I4s", data, 12)
    require(tag == b"JSON" and 0 < size <= 512_000 and size % 4 == 0 and 28 + size < len(data),
            "Invalid GLB JSON")
    doc = strict_json(data[20:20 + size])
    bin_size, tag = struct.unpack_from("<I4s", data, 20 + size)
    require(tag == b"BIN\0" and bin_size % 4 == 0 and 28 + size + bin_size == len(data),
            "Expected one embedded GLB buffer")
    stack = [doc]
    while stack:
        obj = stack.pop()
        if isinstance(obj, dict):
            require(not set(obj) & {"uri", "extensions", "extensionsRequired", "extensionsUsed", "sparse"},
                    "External URIs and unsupported GLB features are not admitted")
            stack.extend(obj.values())
        elif isinstance(obj, list):
            stack.extend(obj)
    buffers = doc.get("buffers", [])
    require(len(buffers) == 1 and type(buffers[0].get("byteLength")) is int
            and 0 <= bin_size - buffers[0]["byteLength"] <= 3, "Invalid GLB buffer")
    require(not any(doc.get(x) for x in ("skins", "animations", "cameras", "images", "textures", "samplers")),
            "Fit only an untextured, unrigged static humanoid")
    nodes = doc.get("nodes", [])
    views = doc.get("bufferViews", [])
    require(len(nodes) <= 24 and len(views) <= 96 and len(doc.get("materials", [])) <= 8,
            "GLB outside structural budget")
    for view in views:
        start, length = view.get("byteOffset", 0), view.get("byteLength")
        require(view.get("buffer") == 0 and type(start) is int and type(length) is int
                and 0 <= start < bin_size and 0 < length <= bin_size - start, "Invalid buffer view")
    meshes = doc.get("meshes", [])
    require(len(meshes) == 1 and sum("mesh" in node for node in nodes) == 1,
            "Fit only a single humanoid mesh")
    primitives = meshes[0].get("primitives", [])
    acc = doc.get("accessors", [])
    require(0 < len(primitives) <= 8 and len(acc) <= 64, "GLB outside primitive budget")

    def count(idx, profile):
        require(type(idx) is int and 0 <= idx < len(acc), "Missing GLB accessor")
        item = acc[idx]
        require(item.get("type") == profile and type(item.get("count")) is int
                and item["count"] > 0, "Invalid GLB accessor")
        return item["count"]

    vertices = indices = 0
    for p in primitives:
        require(p.get("mode", 4) == 4 and not p.get("targets"), "Triangle mesh required")
        v = count(p.get("attributes", {}).get("POSITION"), "VEC3")
        n = count(p["indices"], "SCALAR") if "indices" in p else v
        require(n % 3 == 0, "Malformed triangles")
        vertices += v
        indices += n
    require(vertices <= MAX_VERTICES and indices // 3 <= MAX_TRIANGLES,
            "GLB outside geometry budget")


def landmarks(raw):
    packet = strict_json(raw)
    require(isinstance(packet, dict) and set(packet) == {"schemaVersion", "space", "pose", "landmarks"}
            and type(packet["schemaVersion"]) is int and packet["schemaVersion"] == 1
            and packet["space"] == AXIS and packet["pose"] in ("A", "T"), "Invalid landmark schema")
    p = packet["landmarks"]
    require(isinstance(p, dict) and set(p) == KEYS, "Missing, duplicate or unknown landmarks")
    out = {}
    for name, point in p.items():
        require(isinstance(point, list) and len(point) == 3
                and all(type(v) in (int, float) and math.isfinite(v) and abs(v) <= 3 for v in point),
                "Invalid landmark coordinate")
        out[name] = Vector(point)
    return packet["pose"], out


def enter_object(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def import_mesh(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [ob for ob in bpy.context.scene.objects if ob.type == "MESH"]
    require(len(meshes) == 1 and all(ob.type in ("MESH", "EMPTY") for ob in bpy.context.scene.objects),
            "Unsupported imported geometry")
    ob = meshes[0]
    matrix = ob.matrix_world.copy()
    ob.parent = None
    ob.matrix_world = Matrix.Identity(4)
    ob.data.transform(matrix)
    require(0 < len(ob.data.vertices) <= MAX_VERTICES and len(ob.data.polygons) <= MAX_TRIANGLES
            and not ob.data.shape_keys and all(math.isfinite(v) for x in ob.data.vertices for v in x.co),
            "Unsupported topology")
    bm = bmesh.new()
    try:
        bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00002)
        bm.verts.ensure_lookup_table()
        require(len(bm.verts) > 0 and all(e.is_manifold for e in bm.edges)
                and all(v.link_edges for v in bm.verts), "Expected closed manifold body")
        stack, seen = [bm.verts[0]], set()
        while stack:
            vertex = stack.pop()
            if vertex not in seen:
                seen.add(vertex)
                stack.extend(e.other_vert(vertex) for e in vertex.link_edges)
        require(len(seen) == len(bm.verts), "Disconnected body or garments need manual review")
        bm.to_mesh(ob.data)
    finally:
        bm.free()
    ob.data.update()
    return ob


def fit_points(ob, pose, p):
    lo = [min(v.co[a] for v in ob.data.vertices) for a in range(3)]
    hi = [max(v.co[a] for v in ob.data.vertices) for a in range(3)]
    h = hi[2] - lo[2]
    require(1.0 <= h <= 2.5 and abs(lo[2]) <= 0.13 and abs(lo[0] + hi[0]) < 0.24,
            "Expected an upright, centered body at metre scale")
    require(all(lo[a] - 0.015 <= q[a] <= hi[a] + 0.015 for q in p.values() for a in range(3)),
            "Landmark outside model bounds")
    require(p["head"].z - p["neck"].z > 0.035 and p["neck"].z - p["pelvis"].z > 0.25
            and all(abs(p[n].x) < 0.12 for n in CENTER), "Invalid centerline")
    require(len({tuple(v) for v in p.values()}) == len(p), "Landmarks must be distinct")
    for side, sign in (("L", 1), ("R", -1)):
        q = lambda name: p[f"{name}.{side}"]
        require(all(sign * q(name).x > 0.035 for name in SIDE), "Landmark on wrong body side")
        require(all(sign * (q(b).x - q(a).x) > 0.06 for a, b in
                    (("shoulder", "elbow"), ("elbow", "wrist"), ("wrist", "hand"))),
                "Unsupported arm alignment")
        delta = q("wrist").z - q("shoulder").z
        require(abs(delta) <= 0.17 if pose == "T" else -0.56 <= delta < -0.08,
                "Landmarks do not match the selected A/T pose")
        require((q("hip") - p["pelvis"]).length < 0.35
                and abs(q("shoulder").z - p["neck"].z) < 0.26
                and q("hip").z - q("knee").z > 0.18 and q("knee").z - q("ankle").z > 0.16
                and 0.05 < (q("ankle") - q("toe")).length < 0.35, "Invalid leg landmarks")


def armature(p):
    rig = bpy.data.objects.new("HumanoidReviewRig", bpy.data.armatures.new("HumanoidReviewRig"))
    bpy.context.collection.objects.link(rig)
    enter_object(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones

    def add(name, head, tail, parent=None):
        require((tail - head).length >= 0.035, "Collapsed bone")
        bone = bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = bones[parent]
            bone.use_connect = (bone.parent.tail - bone.head).length < 0.0001

    add("pelvis", p["pelvis"], p["pelvis"] + Vector((0, 0, 0.09)))
    add("spine", p["pelvis"] + Vector((0, 0, 0.09)), p["neck"], "pelvis")
    add("head", p["neck"], p["head"], "spine")
    for side in "LR":
        q = lambda joint: p[f"{joint}.{side}"]
        add(f"clavicle.{side}", p["neck"], q("shoulder"), "spine")
        add(f"upper_arm.{side}", q("shoulder"), q("elbow"), f"clavicle.{side}")
        add(f"forearm.{side}", q("elbow"), q("wrist"), f"upper_arm.{side}")
        add(f"hand.{side}", q("wrist"), q("hand"), f"forearm.{side}")
        add(f"thigh.{side}", q("hip"), q("knee"), "pelvis")
        add(f"shin.{side}", q("knee"), q("ankle"), f"thigh.{side}")
        add(f"foot.{side}", q("ankle"), q("toe"), f"shin.{side}")
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def normalize(ob, rig):
    names = {bone.name for bone in rig.data.bones}
    used = set()
    for vertex in ob.data.vertices:
        positive = sorted(((g.weight, g.group) for g in vertex.groups if g.weight > 1e-7
                           and ob.vertex_groups[g.group].name in names), reverse=True)[:4]
        total = sum(w for w, _ in positive)
        require(math.isfinite(total) and total > 0, "Automatic weighting left an unbound vertex")
        for group in [g.group for g in vertex.groups]:
            ob.vertex_groups[group].remove([vertex.index])
        for w, group in positive:
            ob.vertex_groups[group].add([vertex.index], w / total, "REPLACE")
            used.add(ob.vertex_groups[group].name)
    require({"forearm.L", "forearm.R", "shin.L", "shin.R"}.issubset(used), "Limbs are not bound")
    maximum, max_error = max(len(v.groups) for v in ob.data.vertices), max(
        abs(sum(g.weight for g in v.groups) - 1) for v in ob.data.vertices)
    require(maximum <= 4 and max_error < 1e-5, "Weights are not normalized")
    return maximum, max_error


def measured_pose(ob, rig):
    def points():
        bpy.context.view_layer.update()
        evaluated = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        return [v.co.copy() for v in evaluated.data.vertices]

    rest = points()
    moved = {}
    for name in ("forearm.L", "forearm.R", "shin.L", "shin.R"):
        group = ob.vertex_groups.get(name)
        require(group is not None, "Missing review joint")
        b = rig.pose.bones[name]
        b.rotation_mode = "XYZ"
        b.rotation_euler.x = 0.65
        bent = points()
        impact = [(a - c).length for i, (a, c) in enumerate(zip(rest, bent))
                  if any(g.group == group.index and g.weight > 0.3 for g in ob.data.vertices[i].groups)]
        moved[name] = round(max(impact, default=0), 5)
        b.rotation_euler.x = 0
        require(moved[name] >= 0.03, "Review joint did not deform weighted vertices")
    bpy.context.view_layer.update()
    return moved


def verify_export(path, names):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects = bpy.context.scene.objects
    rigs = [o for o in objects if o.type == "ARMATURE"]
    meshes = [o for o in objects if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    require(len(rigs) == len(meshes) == 1 and set(rigs[0].data.bones.keys()) == names,
            "Export did not preserve the humanoid rig")
    model = meshes[0]
    require(all(0 < len(v.groups) <= 4 and abs(sum(g.weight for g in v.groups) - 1) < 1e-5
                for v in model.data.vertices), "Export did not preserve normalized skin weights")
    return measured_pose(model, rigs[0])


def fit(input_path, landmark_path, output):
    require(not output.exists() and not output.is_symlink() and output.parent.is_dir()
            and output.parent.resolve() == output.parent.absolute()
            and not output.anchor.startswith(chr(92) * 2)
            and not output.absolute().is_relative_to(Path(__file__).resolve().parents[2]),
            "Use a new local review directory outside the checkout")
    src, raw = bytes_from(input_path, MAX_GLB), bytes_from(landmark_path, MAX_LANDMARKS)
    pose, p = landmarks(raw)
    preflight(src)
    with tempfile.TemporaryDirectory(prefix="rig-fit-", dir=output.parent) as tmp:
        stage = Path(tmp)
        fixture = stage / "input.glb"
        fixture.write_bytes(src)
        model = import_mesh(fixture)
        fit_points(model, pose, p)
        rig = armature(p)
        enter_object(rig)
        model.select_set(True)
        require("FINISHED" in bpy.ops.object.parent_set(type="ARMATURE_AUTO"), "Bone heat binding failed")
        require(any(m.type == "ARMATURE" and m.object == rig for m in model.modifiers),
                "Missing armature binding")
        mx, err = normalize(model, rig)
        names = set(rig.data.bones.keys())
        measured_pose(model, rig)
        final = stage / "candidate"
        final.mkdir()
        original_vertices = len(model.data.vertices)
        enter_object(rig)
        model.select_set(True)
        result = final / "candidate.glb"
        bpy.ops.export_scene.gltf(filepath=str(result), export_format="GLB", use_selection=True,
                                  export_animations=False, export_all_influences=False)
        data = bytes_from(result, MAX_GLB)
        movement = verify_export(result, names)
        receipt = {"schemaVersion": 1, "status": "private-review-only", "pose": pose,
                   "sourceSha256": sha(src), "landmarksSha256": sha(raw), "candidateSha256": sha(data),
                   "blenderVersion": bpy.app.version_string, "vertices": original_vertices,
                   "bones": len(names), "maxInfluences": mx, "maxWeightError": err,
                   "reviewJointDisplacementMeters": movement}
        (final / "receipt.json").write_text(json.dumps(receipt, sort_keys=True) + "\n", encoding="utf-8")
        require(not output.exists(), "Review output already exists")
        final.rename(output)
    return receipt


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("source", type=Path)
    args.add_argument("landmarks", type=Path)
    args.add_argument("output", type=Path)
    require("--disable-autoexec" in sys.argv and "--factory-startup" in sys.argv,
            "Use Blender factory startup with autoexec disabled")
    a = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
    print(json.dumps(fit(a.source.absolute(), a.landmarks.absolute(), a.output.absolute()), sort_keys=True))
