"""Writes an egg-shaped textured "head" on a two-bone skeleton, and its landmarks, for face-kit.test.mjs."""
import importlib.util
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location("fit", Path(__file__).parents[2] / "tools" / "garment-fit.py")
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)

root, middle, size = Path(sys.argv[1]), np.array([0, 1.6, 0]), np.array([0.09, 0.13, 0.11])
rows, sides = 40, 60
turn, rise = np.meshgrid(np.linspace(0, 2 * np.pi, sides + 1), np.linspace(-np.pi / 2, np.pi / 2, rows))
ball = np.stack([np.sin(turn) * np.cos(rise), np.sin(rise), -np.cos(turn) * np.cos(rise)], -1).reshape(-1, 3)
index = np.arange(rows * (sides + 1)).reshape(rows, sides + 1)
a, b, c, d = index[:-1, :-1].ravel(), index[:-1, 1:].ravel(), index[1:, :-1].ravel(), index[1:, 1:].ravel()
faces = np.vstack([np.c_[a, c, b], np.c_[b, c, d]])
points = middle + ball * size
if (fit.normals(points, faces)[1] * ball).sum() < 0:
    faces = faces[:, ::-1]

out, picture = fit.Writer(), io.BytesIO()
Image.new("RGB", (8, 8), "#c08a60").save(picture, "PNG")
binds = np.stack([np.eye(4)] * 2)
binds[1, 3, 1] = -1.5  # column-major translation
joints, weights = np.zeros((len(points), 4), int), np.tile([1.0, 0, 0, 0], (len(points), 1))
joints[:, 0] = 1
primitive = {"material": 0, "indices": out.add(faces.reshape(-1, 1), "SCALAR", 5125), "attributes": {
    "POSITION": out.add(points, "VEC3", 5126), "NORMAL": out.add(fit.unit(ball / size), "VEC3", 5126),
    "TEXCOORD_0": out.add(np.c_[turn.ravel() / 2 / np.pi, rise.ravel() / np.pi + 0.5], "VEC2", 5126),
    "JOINTS_0": out.add(joints, "VEC4", 5123), "WEIGHTS_0": out.add(weights, "VEC4", 5126)}}
out.save(root / "body.glb", {
    "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0, 1]}],
    "nodes": [{"mesh": 0, "skin": 0}, {"name": "Hips", "children": [2]}, {"name": "Head", "translation": [0, 1.5, 0]}],
    "skins": [{"joints": [1, 2], "inverseBindMatrices": out.add(binds.reshape(2, 16), "MAT4", 5126)}],
    "meshes": [{"primitives": [primitive]}], "textures": [{"source": 0}],
    "images": [{"mimeType": "image/png", "bufferView": out.raw(picture.getvalue())}],
    "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}}}]})


def both(path):
    return [path, [[-x, y] for x, y in path][::-1]]


tops = both([[-0.055, 1.62], [-0.038, 1.628], [-0.02, 1.618]])
bottoms = both([[-0.055, 1.62], [-0.038, 1.61], [-0.02, 1.618]])
marks = {
    "lipLine": [[-0.03, 1.552], [0, 1.55], [0.03, 1.552]],
    "lips": {"top": [[-0.01, 1.558], [0, 1.556], [0.01, 1.558]], "bottom": [[-0.01, 1.54], [0, 1.538], [0.01, 1.54]]},
    "eyes": [{"top": top, "bottom": bottom} for top, bottom in zip(tops, bottoms)],
    "brows": both([[-0.06, 1.645], [-0.04, 1.65], [-0.015, 1.645]]),
    "chin": 1.5, "jawHinge": [0, 1.6, -0.01],
    "look": {"skin": "#c08a60", "lips": "#8c1f33", "shadow": "#8a5cb8", "shadowHeight": 0.01, "blush": "#c8553d", "freckles": True,
             "jewelry": [{"name": "hoop", "at": [0.1, 1.55, 0], "radius": 0.02, "tube": 0.003, "axis": [0, 0, 1], "color": "#e0a63a"}]},
}
(root / "marks.json").write_text(json.dumps(marks))
marks["lipLine"] = [[x, y - 1] for x, y in marks["lipLine"]]
(root / "wrong.json").write_text(json.dumps(marks))
