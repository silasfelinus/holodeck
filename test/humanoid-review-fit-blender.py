"""Manual synthetic Blender fixture, called with the documented secure flags."""
import json
from pathlib import Path
import struct
import sys
import tempfile

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "blender"))
import humanoid_review_fit as fit


def mock(out, pose="T", detached=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p = {"pelvis": [0, 0, 0.94], "neck": [0, 0, 1.46], "head": [0, 0, 1.71]}
    pieces = []

    def ball(point, scales):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, location=point)
        ob = bpy.context.object
        ob.scale = scales
        pieces.append(ob)
        return ob

    def joint(a, b, radius):
        a, b = Vector(a), Vector(b)
        d = b - a
        ob = ball((a + b) * 0.5, (radius, radius, d.length * 0.5 + radius * 0.65))
        ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()

    ball((0, 0, 1.13), (0.21, 0.13, 0.31))
    ball((0, 0, 0.93), (0.16, 0.12, 0.18))
    joint((0, 0, 1.36), (0, 0, 1.57), 0.082)
    ball((0, 0, 1.625), (0.11, 0.105, 0.13))
    for side, sign in (("L", 1), ("R", -1)):
        shift = 0 if pose == "T" else -0.145
        side_points = {"shoulder": (0.18, 0, 1.38), "elbow": (0.39, 0, 1.38 + shift),
                       "wrist": (0.61, 0, 1.38 + 2 * shift), "hand": (0.70, 0, 1.38 + 2.7 * shift),
                       "hip": (0.105, 0, 0.94), "knee": (0.12, 0, 0.53),
                       "ankle": (0.13, 0, 0.125), "toe": (0.13, -0.145, 0.07)}
        q = {k: [x * sign, y, z] for k, (x, y, z) in side_points.items()}
        p.update({f"{key}.{side}": value for key, value in q.items()})
        for a, b, r in (("shoulder", "elbow", 0.075), ("elbow", "wrist", 0.063),
                        ("wrist", "hand", 0.051), ("hip", "knee", 0.089),
                        ("knee", "ankle", 0.076), ("ankle", "toe", 0.058)):
            joint(q[a], q[b], r)
    if detached:
        ball((0, 0.4, 1.35), (0.06, 0.06, 0.06))
    bpy.context.view_layer.objects.active = pieces[0]
    for ob in pieces:
        ob.select_set(True)
    bpy.ops.object.join()
    ob = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.remesh_voxel_size = 0.018
    bpy.ops.object.voxel_remesh()
    ob.data.update()
    for name, color in (("Jacket", (0.12, 0.24, 0.64, 1)), ("Trousers", (0.05, 0.08, 0.12, 1)),
                        ("Mannequin", (0.63, 0.57, 0.47, 1))):
        material = bpy.data.materials.new(name)
        material.diffuse_color = color
        ob.data.materials.append(material)
    for f in ob.data.polygons:
        f.material_index = 1 if f.center.z < 0.96 else 0 if f.center.z <= 1.45 else 2
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_animations=False)
    return {"schemaVersion": 1, "space": fit.AXIS, "pose": pose, "landmarks": p}


def reread(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objs = list(bpy.context.scene.objects)
    rigs = [o for o in objs if o.type == "ARMATURE"]
    meshes = [o for o in objs if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    assert len(rigs) == len(meshes) == 1
    rig, model = rigs[0], meshes[0]
    assert len(rig.data.bones) == 17
    assert len(model.data.materials) == 3 and any(m.type == "ARMATURE" for m in model.modifiers)
    assert all(0 < len(v.groups) <= 4 and abs(sum(g.weight for g in v.groups)-1) < 1e-5
               for v in model.data.vertices)
    moved = fit.measured_pose(model, rig)
    assert set(moved) == {"forearm.L", "forearm.R", "shin.L", "shin.R"}
    print("REIMPORT", json.dumps(moved, sort_keys=True))


def expect_reject(action, reason, out):
    try:
        action()
    except ValueError as exc:
        assert reason in str(exc), (reason, exc)
        assert not out.exists()
    else:
        raise AssertionError("Invalid input was accepted")


def inject_external_uri(source):
    jn = struct.unpack_from("<I", source, 12)[0]
    doc = json.loads(source[20:20 + jn])
    doc["buffers"][0]["uri"] = "reference-external.bin"
    updated = json.dumps(doc, separators=(",", ":")).encode()
    updated += b" " * (-len(updated) % 4)
    chunk = source[20 + jn:]
    return struct.pack("<4sIII4s", b"glTF", 2, 20 + len(updated) + len(chunk),
                       len(updated), b"JSON") + updated + chunk


def run():
    with tempfile.TemporaryDirectory(prefix="synthetic-rig-fit-") as tmp:
        root = Path(tmp).resolve()
        lm = root / "landmarks.json"
        src = root / "fixture.glb"
        save = lambda packet: lm.write_text(json.dumps(packet), encoding="utf-8")
        for pose in ("T", "A"):
            packet = mock(src, pose)
            save(packet)
            out = root / ("pass-" + pose)
            receipt = fit.fit(src, lm, out)
            assert receipt["status"] == "private-review-only" and receipt["bones"] == 17
            assert receipt["maxInfluences"] <= 4 and receipt["maxWeightError"] < 1e-5
            assert receipt["candidateSha256"] == fit.sha((out / "candidate.glb").read_bytes())
            assert receipt["sourceSha256"] == fit.sha(src.read_bytes())
            assert receipt["landmarksSha256"] == fit.sha(lm.read_bytes())
            reread(out / "candidate.glb")
            print("PASS", pose, json.dumps(receipt, sort_keys=True))
        bad = root / "reject"
        packet["landmarks"]["wrist.L"] = packet["landmarks"]["elbow.L"]
        save(packet)
        expect_reject(lambda: fit.fit(src, lm, bad), "distinct", bad)
        packet = mock(src, detached=True)
        save(packet)
        expect_reject(lambda: fit.fit(src, lm, bad), "Disconnected", bad)
        src.write_bytes(inject_external_uri(src.read_bytes()))
        expect_reject(lambda: fit.fit(src, lm, bad), "External URIs", bad)
        print("PASS reject duplicate landmark, detached component, external URI")


if __name__ == "__main__":
    run()
