import hashlib
import importlib.util
import json
import math
from pathlib import Path
import struct
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("house_kit", Path(__file__).parent.parent / "tools" / "house-kit.py")
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)


def unpack_glb(data):
    magic, version, size = struct.unpack_from("<4sII", data)
    assert (magic, version, size) == (b"glTF", 2, len(data))
    length, tag = struct.unpack_from("<I4s", data, 12)
    assert tag == b"JSON" and length % 4 == 0
    doc = json.loads(data[20:20+length])
    count, tag = struct.unpack_from("<I4s", data, 20+length)
    payload = data[28+length:]
    assert tag == b"BIN\0" and count == len(payload) and count % 4 == 0
    assert doc["buffers"] == [{"byteLength": count}]
    return doc, payload


class HouseKitTests(unittest.TestCase):
    def test_build_repeatable_and_exclusive(self):
        with tempfile.TemporaryDirectory() as root:
            a, b = Path(root)/"a", Path(root)/"b"
            first, second = kit.build(a), kit.build(b)
            self.assertEqual(first, second)
            self.assertEqual(first["thirdPartyInputs"], [])
            self.assertEqual(first["approval"], "candidate-only")
            self.assertEqual(len(first["artifacts"]), 12)
            with self.assertRaises(FileExistsError):
                kit.build(a)
            for entry in first["artifacts"]:
                data = (a/(entry["name"]+".glb")).read_bytes()
                self.assertEqual(hashlib.sha256(data).hexdigest(), entry["sha256"])
                self.assertEqual(data, (b/(entry["name"]+".glb")).read_bytes())
                self.assertLess(entry["bytes"], 5*1024*1024)
                self.assertLess(entry["instanceTriangles"], 150000 if entry["name"] == "nexus-lounge" else 10000)
                doc, payload = unpack_glb(data)
                self.assertNotIn("images", doc)
                self.assertEqual(len(doc["nodes"]), entry["instances"])
                counts = []
                for mesh in doc["meshes"]:
                    total = 0
                    for primitive in mesh["primitives"]:
                        p, n = [doc["accessors"][primitive["attributes"][k]] for k in ("POSITION", "NORMAL")]
                        self.assertEqual(p["count"], n["count"])
                        total += p["count"]//3
                        for acc in (p,n):
                            view = doc["bufferViews"][acc["bufferView"]]
                            start = view["byteOffset"]
                            vs = list(struct.iter_unpack("<3f",payload[start:start+view["byteLength"]]))
                            self.assertEqual(len(vs), acc["count"])
                            self.assertTrue(all(math.isfinite(v) for row in vs for v in row))
                            self.assertEqual(acc["min"], [min(v[i] for v in vs) for i in range(3)])
                            self.assertEqual(acc["max"], [max(v[i] for v in vs) for i in range(3)])
                    counts.append(total)
                self.assertEqual(sum(counts),entry["definitionTriangles"])
                self.assertEqual(sum(counts[n["mesh"]] for n in doc["nodes"]),entry["instanceTriangles"])
    def test_geometry_orientation_and_portal_clearance(self):
        for parts in kit.modules().values():
            for p in parts:
                for (a,b,c), normal in kit.triangles(p):
                    u, v = [b[i]-a[i] for i in range(3)], [c[i]-a[i] for i in range(3)]
                    cross = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
                    self.assertGreater(sum(x*y for x,y in zip(cross,normal)),0)
        parts = kit.modules()["portal"]
        # The central 1.8 m x 2.4 m path is clear of generated geometry.
        for p in parts:
            x,y,_ = p["center"]
            self.assertTrue(max(px+x for px,_ in p["profile"]) <= -.899 or
                            min(px+x for px,_ in p["profile"]) >= .899 or
                            min(py+y for _,py in p["profile"]) >= 2.4)


    def test_frame_joint_surface_offsets(self):
        parts = kit.modules()
        for module, rails in [("portal", ("lintel",)), ("window", ("base", "header"))]:
            by_name = {p["name"]: p for p in parts[module]}
            for rail in rails:
                beam, post = by_name[rail], by_name["right"]
                self.assertGreater(abs(beam["depth"] - post["depth"]), .01)
                beam_edge = max(x for x,_ in beam["profile"]) + beam["center"][0]
                post_edge = max(x for x,_ in post["profile"]) + post["center"][0]
                self.assertGreater(abs(beam_edge - post_edge), .005)

    def test_nexus_grid_rotations_and_clearance(self):
        parts = kit.modules()
        floor = [v for p in parts["floor"] for face, _ in kit.triangles(p) for v in face]
        self.assertEqual(max(v[1] for v in floor), 0)
        self.assertAlmostEqual(min(v[1] for v in floor), -.12)
        for axis in (0, 2):
            self.assertAlmostEqual(min(v[axis] for v in floor), -1.5)
            self.assertAlmostEqual(max(v[axis] for v in floor), 1.5)
        for p in parts["window"]:
            x, y, _ = p["center"]
            self.assertTrue(max(px+x for px,_ in p["profile"]) <= -1 or
                            min(px+x for px,_ in p["profile"]) >= 1 or
                            max(py+y for _,py in p["profile"]) <= 1 or
                            min(py+y for _,py in p["profile"]) >= 2.5)
        layout = kit.nexus_layout()
        self.assertEqual({(x,z) for name,x,_,z,*_ in layout if name == "floor"},
                         {(x,z) for x in (-3,0,3) for z in (-3,0,3)})
        doc, _ = unpack_glb(kit.glb(parts, layout))
        self.assertEqual(len(doc["nodes"]), 23)
        self.assertEqual(len(doc["meshes"]), 7)
        for node in doc["nodes"]:
            if "rotation" in node:
                _, y, _, w = node["rotation"]
                self.assertAlmostEqual(y*y+w*w, 1)
                self.assertAlmostEqual(2*y*w, -math.copysign(1, node["translation"][0]))
        # All above-floor geometry near the centerline is limited to the
        # rear portal header. Check the 1.8m x 2.4m approach analytically.
        for name,x,y,z,*turn in layout:
            if name == "floor":
                continue
            for p in parts[name]:
                vertices = [v for face,_ in kit.triangles(p) for v in face]
                angle = (turn[0] if turn else 0)*math.pi/2
                world = [(x+vx*math.cos(angle)+vz*math.sin(angle),y+vy,
                          z-vx*math.sin(angle)+vz*math.cos(angle)) for vx,vy,vz in vertices]
                self.assertTrue(max(v[0] for v in world) <= -.899 or
                                min(v[0] for v in world) >= .899 or
                                min(v[1] for v in world) >= 2.4)

    def test_organic_props_and_lounge(self):
        parts = kit.modules()
        for name in ("pod-seat", "seed-planter"):
            vertices = []
            for part in parts[name]:
                for face, normal in kit.triangles(part):
                    vertices.extend(face)
                    self.assertAlmostEqual(sum(n*n for n in normal), 1)
                    delta = [sum(v[i] for v in face)/3-part["center"][i] for i in range(3)]
                    self.assertGreater(sum(n*d for n,d in zip(normal,delta)), 0)
            self.assertAlmostEqual(min(v[1] for v in vertices), 0)
            self.assertLess(max(v[1] for v in vertices), 1.5)
        layout = kit.lounge_layout()
        self.assertEqual(layout[:23], kit.nexus_layout())
        doc, _ = unpack_glb(kit.glb(parts, layout))
        self.assertEqual(len(doc["nodes"]), 27)
        self.assertEqual(len(doc["meshes"]), 9)
        for name,x,y,z,*turn in layout[23:]:
            angle = (turn[0] if turn else 0)*math.pi/2
            for part in parts[name]:
                for face,_ in kit.triangles(part):
                    for vx,vy,vz in face:
                        wx = x+vx*math.cos(angle)+vz*math.sin(angle)
                        wz = z-vx*math.sin(angle)+vz*math.cos(angle)
                        self.assertGreater(abs(wx), .9)
                        self.assertLess(abs(wx), 4.2)
                        self.assertLess(abs(wz), 4.2)
                        self.assertGreaterEqual(y+vy, 0)


if __name__ == "__main__":
    unittest.main()
