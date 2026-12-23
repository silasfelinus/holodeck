"""Writes a three-bone pillar "body" and a lined tube "garment" for garment-fit.test.mjs."""
import importlib.util
from pathlib import Path
import sys

import numpy as np

spec = importlib.util.spec_from_file_location("fit", Path(__file__).parents[2] / "tools" / "garment-fit.py")
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)


def tube(radius, low, high, rows, inward=False, sides=48):
    turn = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    points = np.array([[radius * np.cos(a), y, 0.8 * radius * np.sin(a)]
                       for y in np.linspace(low, high, rows) for a in turn])
    faces = []
    for row in range(rows - 1):
        for side in range(sides):
            a, b = row * sides + side, row * sides + (side + 1) % sides
            faces += [[a, a + sides, b], [b, a + sides, b + sides]]
    faces = np.array(faces)
    return points, faces[:, ::-1] if inward else faces


def write(path, points, faces, skinned):
    out = fit.Writer()
    attributes = {"POSITION": out.add(points, "VEC3", 5126),
                  "NORMAL": out.add(fit.normals(points, faces)[1], "VEC3", 5126)}
    doc = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}]}
    if skinned:
        heights = np.array([0.0, 0.8, 1.4])
        doc["nodes"] = [{"mesh": 0, "skin": 0}, {"name": "Hips", "children": [2]},
                        {"name": "Spine", "translation": [0, 0.8, 0], "children": [3]},
                        {"name": "Head", "translation": [0, 0.6, 0]}]
        doc["scenes"] = [{"nodes": [0, 1]}]
        binds = np.stack([np.eye(4)] * 3)
        binds[:, 3, 1] = -heights  # column-major translation
        doc["skins"] = [{"joints": [1, 2, 3], "inverseBindMatrices": out.add(binds.reshape(3, 16), "MAT4", 5126)}]
        joints, weights = np.zeros((len(points), 4), int), np.zeros((len(points), 4))
        joints[:, 0], weights[:, 0] = np.searchsorted(heights, points[:, 1], "right") - 1, 1
        attributes.update(JOINTS_0=out.add(joints, "VEC4", 5123), WEIGHTS_0=out.add(weights, "VEC4", 5126))
    doc["meshes"] = [{"primitives": [{"attributes": attributes, "indices": out.add(faces.reshape(-1, 1), "SCALAR", 5125)}]}]
    out.save(path, doc)


root = Path(sys.argv[1])
write(root / "body.glb", *tube(0.2, 0, 1.8, 90), True)
outer, outer_faces = tube(0.31, 0, 2.1, 60)
inner, inner_faces = tube(0.29, 0, 2.1, 60, inward=True)
write(root / "garment.glb", np.vstack([outer, inner]), np.vstack([outer_faces, inner_faces + len(outer)]), False)
