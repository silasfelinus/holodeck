"""Writes meshes as one plain GLB, and a picture as WebP."""
import json
import struct

import numpy as np

KINDS = {"f4": 5126, "u1": 5121, "u4": 5125}


def write(path, meshes, plan):
    """meshes: (name, {attribute: array}, triangles). Positions stay in the game's own axes."""
    book = {"asset": {"version": "2.0", "generator": "holodeck tools/superfamous-city", "extras": {"plan": plan}}, "buffers": [{}], "bufferViews": [], "accessors": [], "meshes": [], "nodes": [], "scenes": [{"nodes": list(range(len(meshes)))}], "scene": 0}
    blob = b""

    def keep(array, target, **more):
        nonlocal blob
        # Every row starts on a fourth byte.
        rows = array if array.itemsize == 4 else np.column_stack([array, np.full(len(array), 255, "u1")]) if array.shape[1] == 3 else array
        data = rows.tobytes()
        book["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
        book["accessors"].append({"bufferView": len(book["bufferViews"]) - 1, "componentType": KINDS[rows.dtype.str[1:]], "count": len(rows), "type": {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}[rows.shape[1] if rows.ndim > 1 else 1], **more})
        blob += data
        return len(book["accessors"]) - 1

    for i, (name, attributes, triangles) in enumerate(meshes):
        kept = {k: keep(a, 34962, **({"normalized": True} if a.dtype == np.uint8 else {}), **({"min": a.min(0).tolist(), "max": a.max(0).tolist()} if k == "POSITION" else {})) for k, a in attributes.items()}
        book["meshes"].append({"name": name, "primitives": [{"attributes": kept, "indices": keep(triangles.ravel(), 34963)}]})
        book["nodes"].append({"name": name, "mesh": i})
    book["buffers"][0]["byteLength"] = len(blob)
    head = json.dumps(book, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    path.write_bytes(struct.pack("<III", 0x46546C67, 2, 28 + len(head) + len(blob)) + struct.pack("<II", len(head), 0x4E4F534A) + head + struct.pack("<II", len(blob), 0x004E4942) + blob)


def webp(path, picture, quality=88):
    """picture: rows from the south up, 0 to 1."""
    from PIL import Image
    Image.fromarray(np.round(picture[::-1] * 255).astype("u1")).save(path, quality=quality, method=6)
