"""Original Kind Robots house-style v1 GLB fixtures. No external assets or GPU."""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

STYLE = "kr-house-v1"
PALETTE = {
    "ink": "20283D", "teal": "146C79", "mint": "60E9C3",
    "coral": "FF796D", "gold": "FFC45E", "violet": "A38BFA", "ivory": "FFF3DB",
}


def linear(value):
    v = value / 255
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def rounded_profile(w, h, r):
    """Counterclockwise XY outline; dimensions and radius in meters."""
    if not 0 < r < min(w, h) / 2:
        raise ValueError("invalid corner radius")
    return [(cx + r * math.cos(a), cy + r * math.sin(a))
            for cx, cy, start in [(w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90),
                                  (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)]
            for a in (math.radians(start + i * 90 / 5) for i in range(6))]


def solid(w, h, depth, radius, x, y, z, material, name):
    return {"name": name, "profile": rounded_profile(w, h, radius),
            "depth": depth, "center": (x, y, z), "material": material}


def ellipsoid(rx, ry, rz, x, y, z, material, name, tilt=0):
    """Low-poly organic volume; radii in meters, tilt around Z in degrees."""
    return {"name": name, "radii": (rx, ry, rz), "center": (x, y, z),
            "material": material, "tilt": tilt}


def organic_triangles(part):
    rx, ry, rz = part["radii"]
    cx, cy, cz = part["center"]
    angle = math.radians(part["tilt"])
    co, si = math.cos(angle), math.sin(angle)
    segments, bands = 16, 8

    def point(theta, phi):
        x = rx * math.sin(theta) * math.cos(phi)
        y = ry * math.cos(theta)
        z = rz * math.sin(theta) * math.sin(phi)
        return (cx + co*x - si*y, cy + si*x + co*y, cz + z)

    def face(a, b, c):
        u = tuple(b[i]-a[i] for i in range(3))
        v = tuple(c[i]-a[i] for i in range(3))
        n = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
        length = math.sqrt(sum(k*k for k in n))
        return (a, b, c), tuple(k/length for k in n)

    rings = [[point(math.pi*i/bands, math.tau*j/segments) for j in range(segments)]
             for i in range(1, bands)]
    top, bottom = point(0, 0), point(math.pi, 0)
    for j in range(segments):
        k = (j+1) % segments
        yield face(top, rings[0][k], rings[0][j])
        for a, b in zip(rings, rings[1:]):
            yield face(a[j], a[k], b[k])
            yield face(a[j], b[k], b[j])
        yield face(bottom, rings[-1][j], rings[-1][k])


def modules():
    # Y up, front +Z, ground pivot at (0,0,0), 3 m wall/portal pitch.
    return {
        "wall": [solid(2.98, 2.96, .22, .16, 0, 1.50, 0, "ink", "shell"),
                 solid(2.72, 2.62, .10, .29, 0, 1.52, .14, "teal", "ceramic"),
                 solid(2.38, .15, .06, .065, 0, 2.55, .22, "mint", "light-seam"),
                 solid(.72, 1.32, .12, .32, 0, 1.47, .23, "ivory", "seed-panel"),
                 solid(.34, .82, .10, .15, 0, 1.47, .31, "violet", "seed-core")],
        "portal": [solid(.58, 2.96, .52, .24, x, 1.50, 0, "teal", side)
                   for x, side in [(-1.19, "left"), (1.19, "right")]] + [
                   solid(2.98, .54, .56, .25, 0, 2.71, 0, "ink", "lintel"),
                   solid(1.72, .20, .10, .085, 0, 2.71, .30, "gold", "header-light")] + [
                   solid(.18, 1.66, .09, .08, x, 1.45, .30, "mint", name)
                   for x, name in [(-1.19, "left-seam"), (1.19, "right-seam")]],
        "terminal": [solid(.84, .16, .66, .07, 0, .08, 0, "ink", "foot"),
                     solid(.34, .92, .28, .15, 0, .59, 0, "teal", "stem"),
                     solid(.94, .62, .32, .22, 0, 1.16, .04, "teal", "pod"),
                     solid(.74, .38, .08, .15, 0, 1.22, .24, "ink", "screen-frame"),
                     solid(.61, .26, .04, .11, 0, 1.22, .29, "mint", "screen"),
                     solid(.12, .12, .06, .055, -.24, .96, .24, "coral", "control-left"),
                     solid(.12, .12, .06, .055, .24, .96, .24, "gold", "control-right")],
        "floor": [dict(solid(3, 3, .12, .015, 0, -.06, 0, "ink", "deck"), floor=True)],
        "corner": [solid(.58, 2.96, .58, .24, 0, 1.50, 0, "teal", "junction"),
                   solid(.44, .32, .62, .15, 0, 2.55, 0, "ivory", "collar"),
                   solid(.20, 1.25, .08, .085, 0, 1.48, .31, "mint", "status-vein")],
        "window": [solid(.42, 2.96, .30, .18, x, 1.50, 0, "teal", side)
                   for x, side in [(-1.28, "left"), (1.28, "right")]] + [
                   solid(2.96, .90, .32, .22, 0, .47, 0, "ink", "base"),
                   solid(2.96, .42, .32, .19, 0, 2.77, 0, "teal", "header"),
                   solid(2.10, .12, .09, .05, 0, .78, .19, "mint", "sill-light"),
                   solid(2.10, .12, .09, .05, 0, 2.75, .19, "gold", "header-light")],
        "light": [solid(.66, .16, .60, .07, 0, .08, 0, "ink", "foot"),
                  solid(.24, 1.68, .24, .10, 0, .94, 0, "teal", "stem"),
                  solid(.78, .74, .54, .33, 0, 1.99, 0, "ivory", "petal-shell"),
                  solid(.49, .49, .12, .22, 0, 1.99, .28, "mint", "luminous-core")],
        "pod-seat": [ellipsoid(.43, .14, .43, 0, .14, 0, "ink", "foot"),
                     ellipsoid(.50, .19, .46, 0, .34, 0, "teal", "seed-shell"),
                     ellipsoid(.43, .13, .38, 0, .48, .08, "coral", "cushion"),
                     ellipsoid(.48, .46, .17, 0, .83, -.31, "ivory", "petal-back")] + [
                     ellipsoid(.13, .18, .35, x, .60, .04, "teal", name)
                     for x, name in [(-.41, "left-arm"), (.41, "right-arm")]],
        "seed-planter": [ellipsoid(.34, .25, .34, 0, .25, 0, "teal", "seed-vessel"),
                         ellipsoid(.26, .08, .26, 0, .47, 0, "ink", "soil"),
                         ellipsoid(.07, .35, .07, 0, .79, 0, "teal", "stem"),
                         ellipsoid(.14, .31, .09, -.19, .80, .01, "mint", "left-leaf", 42),
                         ellipsoid(.14, .31, .09, .19, .91, .02, "mint", "right-leaf", -42),
                         ellipsoid(.16, .23, .16, 0, 1.20, 0, "violet", "bud"),
                         ellipsoid(.08, .11, .08, 0, 1.32, .12, "gold", "bud-core")],
    }


def triangles(part):
    if "radii" in part:
        yield from organic_triangles(part)
        return
    # Rotate floor geometry +90 degrees around X about its own center.
    # Rotate normals identically, preserving winding and meter units.
    if not part.get("floor"):
        yield from upright_triangles(part)
        return
    cx, cy, cz = part["center"]
    for vertices, (nx, ny, nz) in upright_triangles(part):
        yield tuple((x, cy - (z-cz), cz + (y-cy)) for x, y, z in vertices), (nx, -nz, ny)


def upright_triangles(part):
    outline = part["profile"]
    cx, cy, cz = part["center"]
    z0, z1 = cz - part["depth"]/2, cz + part["depth"]/2
    def point(p, z):
        return (p[0] + cx, p[1] + cy, z)
    for i, a in enumerate(outline):
        b = outline[(i + 1) % len(outline)]
        yield ((cx, cy, z1), point(a, z1), point(b, z1)), (0, 0, 1)
        yield ((cx, cy, z0), point(b, z0), point(a, z0)), (0, 0, -1)
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        normal = (dy/length, -dx/length, 0)
        yield (point(a,z0), point(b,z0), point(b,z1)), normal
        yield (point(a,z0), point(b,z1), point(a,z1)), normal


def glb(parts, placements):
    binary = bytearray()
    views, accessors, meshes, nodes = [], [], [], []
    def accessor(values):
        data = b"".join(struct.pack("<3f", *v) for v in values)
        values = list(struct.iter_unpack("<3f", data))
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(data), "target": 34962})
        binary.extend(data)
        accessors.append({"bufferView": len(views)-1, "componentType": 5126, "count": len(values),
                          "type": "VEC3", "min": [min(v[i] for v in values) for i in range(3)],
                          "max": [max(v[i] for v in values) for i in range(3)]})
        return len(accessors)-1
    mats = []
    for name, color in PALETTE.items():
        rgb = [linear(int(color[i:i+2], 16)) for i in (0, 2, 4)]
        mat = {"name": name, "pbrMetallicRoughness": {"baseColorFactor": rgb+[1],
               "metallicFactor": .1, "roughnessFactor": .6}}
        if name == "mint":
            mat["emissiveFactor"] = [v*.35 for v in rgb]
        mats.append(mat)
    ids = {}
    for name in dict.fromkeys(p[0] for p in placements):
        primitives = []
        for part in parts[name]:
            pos, norms = [], []
            for verts, normal in triangles(part):
                pos.extend(verts)
                norms.extend([normal]*3)
            primitives.append({"attributes": {"POSITION": accessor(pos), "NORMAL": accessor(norms)},
                               "material": list(PALETTE).index(part["material"]), "mode": 4,
                               "extras": {"part": part["name"]}})
        ids[name] = len(meshes)
        meshes.append({"name": name, "primitives": primitives})
    for name, x, y, z, *turn in placements:
        node = {"name": name, "mesh": ids[name], "translation": [x,y,z]}
        if turn:
            half_angle = turn[0] * math.pi / 4
            node["rotation"] = [0, math.sin(half_angle), 0, math.cos(half_angle)]
        nodes.append(node)
    doc = {"asset": {"version": "2.0", "generator": STYLE}, "scene": 0,
           "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": meshes,
           "materials": mats, "buffers": [{"byteLength": len(binary)}],
           "bufferViews": views, "accessors": accessors}
    meta = json.dumps(doc, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    meta += b" " * (-len(meta) % 4)
    total = 12 + 8 + len(meta) + 8 + len(binary)
    return (struct.pack("<4sII", b"glTF", 2, total) + struct.pack("<I4s", len(meta), b"JSON") + meta
            + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def nexus_layout():
    """Open-front 9m x 9m study with a central 1.8m portal and clear approach."""
    return [("floor", x, 0, z) for x in (-3, 0, 3) for z in (-3, 0, 3)] + [
        ("wall", -3, 0, -4.5), ("portal", 0, 0, -4.5), ("wall", 3, 0, -4.5),
        ("corner", -4.5, 0, -4.5), ("corner", 4.5, 0, -4.5),
    ] + [(name, x, 0, z, turn) for x, turn in [(-4.5, 1), (4.5, -1)]
         for name, z in [("window", -3), ("wall", 0), ("window", 3)]] + [
        ("light", -3, 0, -2), ("light", 3, 0, -2), ("terminal", 2, 0, 1),
    ]


def lounge_layout():
    """Keep the architectural study unchanged; furnish a separate variation."""
    return nexus_layout() + [
        ("pod-seat", -3, 0, 2.5, 1), ("pod-seat", 3, 0, 2.5, -1),
        ("seed-planter", -3.5, 0, -3.2), ("seed-planter", 3.5, 0, -3.2),
    ]


def build(output):
    """New staging directory only; no writes to existing assets or catalog."""
    output.mkdir(parents=False, exist_ok=False)
    parts = modules()
    plans = {name: [(name,0,0,0)] for name in parts}
    plans["assembly"] = [("wall", -3,0,0), ("portal",0,0,0), ("wall",3,0,0), ("terminal",2,0,1)]
    plans["nexus-port"] = nexus_layout()
    plans["nexus-lounge"] = lounge_layout()
    receipts = []
    for name, placements in plans.items():
        data = glb(parts, placements)
        target = output / (name+".glb")
        with target.open("xb") as stream:
            stream.write(data)
        receipts.append({"name": name, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data),
                         "instances": len(placements),
                         "definitionTriangles": sum(sum(1 for _ in triangles(p)) for n in set(v[0] for v in placements) for p in parts[n]),
                         "instanceTriangles": sum(sum(1 for _ in triangles(p)) for n,*_ in placements for p in parts[n])})
    receipt = {"schemaVersion": 1, "style": STYLE, "source": "original procedural geometry",
               "thirdPartyInputs": [], "generatorSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
               "approval": "candidate-only", "units": "meters", "up": "+Y", "front": "+Z",
               "artifacts": receipts}
    (output / "receipt.json").write_text(json.dumps(receipt, indent=2)+"\n", encoding="utf-8")
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new local staging directory")
    print(json.dumps(build(parser.parse_args().output), indent=2))
