"""Makes one plain mesh with one picture out of an outside hairstyle, ready for wig.py.

    python gather.py CHARACTER.glb|.vrm OUT.glb [--mesh Hair] [--turn 180] [--drop MATERIAL ...]

Takes every mesh whose name holds --mesh, lays its pictures side by side in one, and drops skeletons
and everything else. A part without a picture gets plain pale paint, lightest at the top of each lock.
Only use hair whose licence allows changing it and passing it on; wigs.json says where each came from.
"""
import argparse
import io
import sys

import numpy as np
from PIL import Image

from build import KINDS, fit, webp


class Loose(fit.Glb):
    """Reads what garment-fit.py would refuse: avatar files that ask for extensions this never uses."""

    def __init__(self, path):
        import json, struct
        data = open(path, "rb").read()
        length = struct.unpack_from("<I", data, 12)[0]
        self.doc, self.bin = json.loads(data[20:20 + length]), data[28 + length:]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("out")
    parser.add_argument("--mesh", default="")
    parser.add_argument("--turn", type=float, default=0)
    parser.add_argument("--drop", nargs="*", default=[], help="material names to leave out")
    args = parser.parse_args()
    glb = Loose(args.source)
    worlds, pieces, pictures = glb.worlds(), [], []
    for index, node in enumerate(glb.doc["nodes"]):
        if "mesh" not in node or index not in worlds:
            continue
        mesh = glb.doc["meshes"][node["mesh"]]
        if args.mesh not in mesh.get("name", "") + node.get("name", ""):
            continue
        world = np.eye(4) if "skin" in node else worlds[index]
        for primitive in mesh["primitives"]:
            material = glb.doc["materials"][primitive["material"]] if "material" in primitive else {}
            if any(name in material.get("name", "") for name in args.drop):
                continue
            at = primitive["attributes"]
            points = glb.read(at["POSITION"]).astype(float) @ world[:3, :3].T + world[:3, 3]
            normals = glb.read(at["NORMAL"]).astype(float) @ np.linalg.inv(world[:3, :3])
            faces = glb.read(primitive["indices"]).reshape(-1, 3).astype(int)
            if np.linalg.det(world[:3, :3]) < 0:
                faces = faces[:, ::-1]
            used, faces = np.unique(faces, return_inverse=True)
            faces = faces.reshape(-1, 3)
            texture = material.get("pbrMetallicRoughness", {}).get("baseColorTexture")
            if texture and "TEXCOORD_0" in at:
                source = glb.doc["textures"][texture["index"]]["source"]
                if source not in pictures:
                    pictures.append(source)
                uv, sheet = glb.read(at["TEXCOORD_0"]).astype(float)[used] % 1.0000001, pictures.index(source)
            else:
                # Unpainted parts are often stored face by face; joined up, they can be simplified.
                _, first, same = np.unique(points[used].round(5), axis=0, return_index=True, return_inverse=True)
                same = same.reshape(-1)
                joined = np.zeros((len(first), 3))
                np.add.at(joined, same, normals[used])
                normals[used[first]] = fit.unit(joined)
                used, faces = used[first], same[faces]
                if None not in pictures:
                    pictures.append(None)
                height = points[used][:, 1]
                uv = np.c_[np.full(len(used), 0.5), 1 - (height - height.min()) / max(np.ptp(height), 1e-6)]
                sheet = pictures.index(None)
            pieces.append((points[used], normals[used], uv, faces, sheet))
    if not pieces:
        sys.exit("no such mesh")
    wide, sheets = 2048 // len(pictures), []
    clear = 0
    for source in pictures:
        if source is None:
            light = np.linspace(225, 130, 2048).astype("uint8")
            sheets.append(Image.fromarray(np.repeat(np.repeat(light[:, None, None], wide, 1), 3, 2)))
            continue
        picture = Image.open(io.BytesIO(glb.view(glb.doc["images"][source]["bufferView"]))).convert("RGBA")
        clear = max(clear, float((np.asarray(picture)[..., 3] < 128).mean()))
        sheets.append(picture.convert("RGB").resize((wide, 2048), Image.LANCZOS))
    whole = Image.new("RGB", (wide * len(pictures), 2048))
    for i, sheet in enumerate(sheets):
        whole.paste(sheet, (wide * i, 0))
    count = np.cumsum([0] + [len(p[0]) for p in pieces])
    points = np.vstack([p[0] for p in pieces])
    normals = np.vstack([p[1] for p in pieces])
    uv = np.vstack([np.c_[(p[2][:, 0] * 0.998 + 0.001 + p[4]) / len(pictures), p[2][:, 1]] for p in pieces])
    faces = np.vstack([p[3] + n for p, n in zip(pieces, count)])
    angle = np.radians(args.turn)
    spin = np.array([[np.cos(angle), 0, np.sin(angle)], [0, 1, 0], [-np.sin(angle), 0, np.cos(angle)]])
    points, normals = points @ spin.T, fit.unit(normals @ spin.T)
    points *= 1.9 / np.ptp(points, 0).max()      # the size the generated wigs come in
    out = fit.Writer()
    data = io.BytesIO()
    whole.save(data, "PNG")
    attributes = {key: out.add(value, *KINDS[key]) for key, value in (("POSITION", points), ("NORMAL", normals), ("TEXCOORD_0", uv))}
    doc = {"asset": {"version": "2.0", "generator": "holodeck sisters-set"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
           "meshes": [{"primitives": [{"attributes": attributes, "indices": out.add(faces.reshape(-1, 1), "SCALAR", 5125), "material": 0}]}],
           "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}}}],
           "textures": [{"source": 0}], "images": [{"mimeType": "image/png", "bufferView": out.raw(data.getvalue())}]}
    out.save(args.out, doc)
    print(args.out, len(faces), "triangles,", len(pictures), "pictures, clear part", round(clear, 3), "size", np.ptp(points, 0).round(2).tolist())


if __name__ == "__main__":
    main()
