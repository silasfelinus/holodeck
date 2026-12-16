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
            self.assertEqual(len(first["artifacts"]), 4)
            with self.assertRaises(FileExistsError):
                kit.build(a)
            for entry in first["artifacts"]:
                data = (a/(entry["name"]+".glb")).read_bytes()
                self.assertEqual(hashlib.sha256(data).hexdigest(), entry["sha256"])
                self.assertEqual(data, (b/(entry["name"]+".glb")).read_bytes())
                self.assertLess(entry["bytes"], 5*1024*1024)
                self.assertLess(entry["instanceTriangles"], 10000)
                doc, payload = unpack_glb(data)
                self.assertNotIn("images", doc)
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


if __name__ == "__main__":
    unittest.main()
