"""The Slime City room for Holodeck, modelled and lit in Blender.

    python tiles.py OUT_DIR
    python room.py OUT_DIR [--draft]

A brick drain under the city that somebody turned into a card den: the game's
table in the middle, specimen tanks on the left, a butcher's bar on the right,
something growing in the corner, and a broken wall that looks out over the
sewer. Needs `pip install bpy numpy pillow`; everything is original geometry.

Units and axes are the plan's (apps/client/src/slimeCityPlan.json): metres, x
right, y up, z away from the door. Blender's own axes are x, z, y of that.

Writes slime-room.glb and slime-light.webp. Every vertex keeps where it is on its
tile (first UV), where its light is (second UV), its paint (colour) and which
tile it is (alpha). The nodes: `solid` is everything that is lit, `flesh` the
part of it that breathes, `ink` the black outline of the furniture, `slime`
the goo, `glass` the tanks and jars.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import mathutils
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve()
PLAN = json.loads((HERE.parents[2] / "apps/client/src/slimeCityPlan.json").read_text())
OUT, DRAFT = Path(sys.argv[1]), "--draft" in sys.argv
TILES = ("brick", "slab", "plate", "metal", "wood", "flesh", "plaster", "meat")
# Metres one tile covers.
SPAN = {"brick": 1.7, "slab": 2.2, "plate": 1.5, "metal": 1.1, "wood": 0.9, "flesh": 1.3, "plaster": 1.0, "meat": 0.7}
W, D = PLAN["half"], PLAN["depth"]
TAU = math.tau
rng = np.random.default_rng(77)


def paint(text):
    return tuple(int(text[i:i + 2], 16) / 255 for i in (0, 2, 4))


BRICK, DEEP, STONE = paint("9a5580"), paint("4d6a78"), paint("76679c")
IRON, RUST, STEEL = paint("6f6b8a"), paint("b0603c"), paint("a7a5bd")
OAK, PINK, RAW, BONE = paint("9a6440"), paint("d65f88"), paint("cf2f4c"), paint("ddd6bf")
BLACKENED, LIME, HOT = paint("3a3346"), paint("a8d61f"), paint("e0287f")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
pieces = {"solid": [], "flesh": [], "slime": [], "glass": []}
found = {"eyes": [], "pustules": []}


def B(x, y, z):
    """The plan's axes to Blender's."""
    return (x, z, y)


def keep(thing, group, tile, tint, outline=0.0, uv=None):
    """Remember what a thing is made of. uv: 'tube' keeps the UVs it already has."""
    thing["group"], thing["tile"], thing["tint"], thing["outline"], thing["uv"] = group, tile, tint, outline, uv or ""
    pieces[group].append(thing)
    return thing


def mesh(name, points, faces, uvs=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([B(*p) for p in points], [], [tuple(reversed(f)) for f in faces])
    if uvs is not None:
        layer = data.uv_layers.new(name="tile")
        for poly in data.polygons:
            for loop in poly.loop_indices:
                layer.data[loop].uv = uvs[data.loops[loop].vertex_index]
    data.update()
    thing = bpy.data.objects.new(name, data)
    scene.collection.objects.link(thing)
    return thing


def use(thing):
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing


def modify(thing, kind, **settings):
    m = thing.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(m, key, value)
    use(thing)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return thing


def smooth(thing, angle=40):
    use(thing)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return thing


def box(size, at, yaw=0.0, bevel=0.0, tilt=0.0, roll=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    thing = bpy.context.object
    thing.scale = B(*size)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        modify(thing, "BEVEL", width=bevel, segments=2)
        smooth(thing)
    thing.rotation_euler = (tilt, roll, -yaw)
    thing.location = B(*at)
    use(thing)
    bpy.ops.object.transform_apply(location=True, rotation=True)
    return thing


def tube(path, radius, sides=14, caps=True, closed=False):
    """A pipe along a path in the plan's axes; radius may change along it."""
    p = np.asarray(path, float)
    n = len(p)
    r = np.broadcast_to(np.asarray(radius, float), (n,))
    way = np.gradient(p, axis=0) if not closed else np.roll(p, -1, 0) - np.roll(p, 1, 0)
    way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-12
    up = np.array([0.0, 1, 0]) if abs(way[0][1]) < 0.9 else np.array([1.0, 0, 0])
    points, uvs, faces, along = [], [], [], 0.0
    around = max(1, round(TAU * r.mean() / 1.1 * 2)) / 2
    for i in range(n):
        side = np.cross(way[i], up)
        side /= np.linalg.norm(side)
        up = np.cross(side, way[i])
        if i:
            along += np.linalg.norm(p[i] - p[i - 1])
        for k in range(sides + 1):
            a = TAU * k / sides
            points.append(p[i] + r[i] * (math.cos(a) * side + math.sin(a) * up))
            uvs.append((along, k / sides * around))
    ring = sides + 1
    for i in range(n if closed else n - 1):
        for k in range(sides):
            a, b = i * ring + k, ((i + 1) % n) * ring + k
            faces.append((a, b, b + 1, a + 1))
    if caps and not closed:
        for i, turn in ((0, -1), (n - 1, 1)):
            middle = len(points)
            points.append(p[i]); uvs.append((0, 0))
            faces += [(middle, i * ring + k + 1, i * ring + k)[::turn] for k in range(sides)]
    thing = mesh("tube", points, faces, uvs)
    return smooth(thing, 50)


def lathe(profile, at, sides=20, sweep=TAU, start=0.0):
    """profile: (radius, height), from the bottom up, turned about the vertical."""
    points, uvs, faces, along = [], [], [], 0.0
    ring = sides + 1
    big = max(r for r, _ in profile)
    for i, (r, y) in enumerate(profile):
        if i:
            along += math.dist(profile[i], profile[i - 1])
        for k in range(ring):
            a = start + sweep * k / sides
            points.append((at[0] + r * math.sin(a), at[1] + y, at[2] + r * math.cos(a)))
            uvs.append((k / sides * max(1, round(sweep * big / 1.1 * 2)) / 2, along))
    for i in range(len(profile) - 1):
        for k in range(sides):
            a, b = i * ring + k, (i + 1) * ring + k
            faces.append((a, a + 1, b + 1, b))
    return smooth(mesh("lathe", points, faces, uvs), 45)


def curve(points, steps=8):
    """A smooth line through points."""
    p = np.asarray(points, float)
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for f in np.linspace(0, 1, steps, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3))
    return np.array(out + [p[-1]])


def blob(balls, detail=0.09, name="blob", keep_=0.55):
    """Balls of (x, y, z, radius) run together, as goo and flesh do; keep_ is how many of its faces stay."""
    data = bpy.data.metaballs.new(name)
    data.resolution = detail * (1.6 if DRAFT else 1)
    data.threshold = 0.3
    thing = bpy.data.objects.new(name, data)
    scene.collection.objects.link(thing)
    for x, y, z, r in balls:
        e = data.elements.new()
        e.co, e.radius = B(x, y, z), r * 1.45
    bpy.context.view_layer.update()
    made = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(thing)
    out = bpy.data.objects.new(name, made)
    scene.collection.objects.link(out)
    if keep_ < 1:
        modify(out, "DECIMATE", ratio=keep_)
    use(out)
    bpy.ops.object.shade_smooth()
    return out


def cut(thing, tools):
    for tool in tools:
        m = thing.modifiers.new("cut", "BOOLEAN")
        m.operation, m.solver, m.object = "DIFFERENCE", "EXACT", tool
        use(thing)
        bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.data.objects.remove(tool)
    return thing


def prism(outline, z0, z1):
    """A flat outline (x, y), counter-clockwise, pushed from z0 to z1."""
    n = len(outline)
    points = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    faces += [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    thing = mesh("prism", points, faces)
    use(thing)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return thing


def ellipse(half, spring, crown, n=24, rough=0.0):
    a = np.linspace(0, math.pi, n + 1)
    j = 1 + rough * rng.uniform(-1, 1, n + 1)
    return [(half * math.cos(t) * k, spring + (crown - spring) * math.sin(t) * k) for t, k in zip(a, j)]


# ----------------------------------------------------------------- the shell

def shell():
    vault, arch, door = PLAN["vault"], PLAN["arch"], PLAN["door"]
    # The floor, a little uneven, with a gutter that runs out to the sewer.
    floor = box((2 * W, 0.2, D), (0, -0.1, D / 2))
    keep(floor, "solid", "slab", STONE)
    over = [(-W, 0), (W, 0)] + ellipse(W, vault["spring"], vault["crown"], 28)
    outer = [(-W - 0.4, -0.2), (W + 0.4, -0.2), (W + 0.4, vault["crown"] + 0.5), (-W - 0.4, vault["crown"] + 0.5)]
    # Side walls and the barrel over them.
    rows, points, faces, uvs = [(-W, 0), *reversed(over[2:]), (W, 0)], [], [], []
    lines = np.linspace(0, D, 10)
    along = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(rows, rows[1:])])])
    for z in lines:
        for (x, y), v in zip(rows, along):
            points.append((x, y, z)); uvs.append((z, v))
    n = len(rows)
    for i in range(len(lines) - 1):
        for k in range(n - 1):
            a, b = i * n + k, (i + 1) * n + k
            faces.append((a, a + 1, b + 1, b))
    keep(smooth(mesh("barrel", points, faces, uvs), 35), "solid", "brick", BRICK, uv="tube")
    # Ribs of the vault.
    for z in (0.18, 3.0, 6.0, D - 0.18):
        rib = [(x * 0.965, y - 0.0) for x, y in rows]
        path = np.array([(x * (1 - 0.0), y, z) for x, y in rib])
        inner = []
        for (x, y), deep in ((p, 0.24) for p in rows):
            length = math.hypot(x, max(y - 1.2, 0.01))
            inner.append((x - deep * x / length if y > 0.01 else x - math.copysign(deep, x), y - (deep * max(y - 1.2, 0) / length if y > 0.01 else 0)))
        pts, fcs, uv = [], [], []
        for (ax, ay), (bx, by), v in zip(rows, inner, along):
            for (x, y), z_, u in (((ax, ay), z - 0.21, 0), ((bx, by), z - 0.21, 0.24), ((bx, by), z + 0.21, 0.66), ((ax, ay), z + 0.21, 0.9)):
                pts.append((x, y, z_)); uv.append((v, u))
        for k in range(n - 1):
            for j in range(3):
                a, b = k * 4 + j, (k + 1) * 4 + j
                fcs.append((a, a + 1, b + 1, b))
        keep(smooth(mesh("rib", pts, fcs, uv), 35), "solid", "brick", tuple(c * 0.8 for c in BRICK), uv="tube")
    # The wall to the hall, with its doorway, and the broken one to the sewer.
    face = [(-W, 0), (W, 0)] + ellipse(W, vault["spring"], vault["crown"], 28)
    near = prism(face, -0.06, 0.16)
    keep(cut(near, [box((2 * door["half"], 2 * door["height"], 2), (0, 0, 0))]), "solid", "brick", BRICK)
    far = prism(face, D - 0.08, D + 0.42)
    hole = [(arch["half"] * (1 + 0.0), arch["sill"])] + ellipse(arch["half"], arch["spring"], arch["crown"], 40, 0.035) + [(-arch["half"], arch["sill"])]
    hole = hole[::-1]
    far = cut(far, [prism(hole[::-1], D - 1, D + 2)])
    keep(far, "solid", "brick", BRICK)
    # Loose bricks round the hole, and a course of them on the sill.
    for x, y in ellipse(arch["half"] + 0.06, arch["spring"], arch["crown"] + 0.05, 34):
        if rng.random() < 0.82:
            keep(box((0.30, 0.15, 0.62), (x, y, D + 0.17), roll=math.atan2(y - arch["spring"], x) + rng.normal(0, 0.09), bevel=0.018), "solid", "plaster", tuple(c * rng.uniform(0.75, 1.1) for c in BRICK), 0.008)
    for x in np.arange(-arch["half"] + 0.18, arch["half"], 0.34):
        keep(box((0.32, 0.13, 0.66), (x, arch["sill"] + 0.05, D + 0.17), yaw=rng.normal(0, 0.05), bevel=0.02), "solid", "plaster", tuple(c * rng.uniform(0.7, 1.0) for c in STONE), 0.008)
    # An iron rail, bent where something came through it.
    top = arch["rail"]
    line = curve([(-arch["half"] - 0.05, top, D + 0.1), (-1.6, top, D + 0.1), (-0.4, top - 0.02, D + 0.16), (0.5, top - 0.13, D + 0.42), (1.2, top - 0.05, D + 0.2), (arch["half"] + 0.05, top, D + 0.1)], 7)
    keep(tube(line, 0.034, 10), "solid", "metal", RUST, 0.007, "tube")
    for k, p in enumerate(line[2::4]):
        if k != 6:
            keep(tube([(p[0], arch["sill"] + 0.05, D + 0.12), (p[0] + rng.normal(0, 0.02), (top + arch["sill"]) / 2, (p[2] + D + 0.12) / 2), tuple(p)], 0.017, 8), "solid", "metal", BLACKENED, 0.005, "tube")
    # The gutter's grating.
    for z in np.arange(7.15, D - 0.1, 0.16):
        keep(box((1.5, 0.05, 0.05), (0, 0.012, z)), "solid", "metal", IRON)
    for x in (-0.78, 0.78):
        keep(box((0.08, 0.07, D - 7.0), (x, 0.012, (7.0 + D) / 2)), "solid", "metal", IRON)


def pipes():
    """Along the walls and through them."""
    y = 3.05
    big = lambda pts, r, tint: keep(tube(curve(pts, 9), r, 16), "solid", "metal", tint, 0.011, "tube")
    big([(-5.25, y, 0.0), (-5.22, y, 3.0), (-5.22, y, 6.4), (-5.2, 3.2, 7.4), (-5.0, 4.3, 7.9)], 0.17, RUST)
    big([(-4.95, y + 0.42, 0.0), (-4.93, y + 0.42, 4.0), (-4.9, y + 0.4, 7.2), (-4.4, 4.6, 7.6)], 0.09, IRON)
    big([(5.25, 2.95, 0.0), (5.22, 2.95, 4.5), (5.22, 2.95, 7.0), (5.2, 2.4, 7.55), (5.2, 1.0, 7.6), (5.2, -0.1, 7.6)], 0.15, IRON)
    big([(4.95, 3.42, 0.0), (4.95, 3.42, 5.0), (4.95, 3.42, D)], 0.08, RUST)
    for x, z0, tint, r, yy in ((-5.23, (1.4, 3.65, 5.55), RUST, 0.17, y), (5.23, (1.6, 4.0, 6.2), IRON, 0.15, 2.95)):
        for z in z0:
            keep(tube([(x, yy, z - 0.07), (x, yy, z + 0.07)], r + 0.045, 16), "solid", "metal", tuple(c * 0.75 for c in tint), 0.009, "tube")
    # A valve nobody should turn.
    keep(tube([(math.cos(a) * 0.2 - 5.0, 2.62 + math.sin(a) * 0.2, 2.0) for a in np.linspace(0, TAU, 20, endpoint=False)], 0.022, 8, closed=True), "solid", "metal", HOT, 0.007, "tube")
    for a in (0, TAU / 3, 2 * TAU / 3):
        keep(tube([(-5.0, 2.62, 2.0), (-5.0 + 0.2 * math.cos(a), 2.62 + 0.2 * math.sin(a), 2.0)], 0.014, 6), "solid", "metal", HOT, 0, "tube")
    keep(tube([(-5.0, 2.62, 2.0), (-5.0, 2.62, 2.0 + 0.001), (-5.05, 2.85, 2.0)], 0.03, 8), "solid", "metal", IRON, 0.005, "tube")


# ------------------------------------------------------------- the furniture

def table():
    """A mortuary slab on iron legs, with a tank let into its top for the game."""
    (x, y, z), wide, tilt = PLAN["table"]["at"], PLAN["table"]["width"], PLAN["table"]["tilt"]
    high = wide / 1.6
    # The frame lies in the picture's own plane: u across, v up the picture, w out of it.
    def lay(u, v, w):
        return (x + u, y + v * math.sin(tilt) + w * math.cos(tilt), z + v * math.cos(tilt) - w * math.sin(tilt))

    def plank(size, u, v, w, tile, tint, bevel=0.018, outline=0.009):
        thing = box((size[0], size[2], size[1]), (0, 0, 0), bevel=bevel)
        thing.rotation_euler = (tilt, 0, 0)
        thing.location = B(*lay(u, v, w))
        use(thing)
        bpy.ops.object.transform_apply(location=True, rotation=True)
        return keep(thing, "solid", tile, tint, outline)

    rim = 0.11
    plank((wide + 2 * rim, high + 2 * rim, 0.16), 0, 0, -0.095, "plate", IRON, 0.03)
    for v in (-1, 1):
        plank((wide + 2 * rim + 0.04, rim, 0.075), 0, v * (high / 2 + rim / 2 + 0.006), 0.012, "metal", RUST, 0.022)
    for u in (-1, 1):
        plank((rim, high + 0.01, 0.07), u * (wide / 2 + rim / 2 + 0.006), 0, 0.01, "metal", RUST, 0.022)
    # Bolts.
    for u in np.linspace(-1, 1, 7):
        for v in (-1, 1):
            keep(lathe([(0, 0.03), (0.018, 0.026), (0.026, 0.01), (0.028, -0.01)][::-1], lay(u * (wide / 2 + rim / 2), v * (high / 2 + rim / 2), 0.05), 8), "solid", "metal", STEEL, 0.004, "tube")
    # Legs like the feet of something.
    for sx in (-1, 1):
        for back in (0, 1):
            top = lay(sx * (wide / 2 + 0.0), (0.42 if back else -0.42) * high * 2 / 2, -0.14)
            foot = (x + sx * (wide / 2 + 0.16), 0.05, z + (0.52 if back else -0.42))
            middle = ((top[0] + foot[0]) / 2 + sx * 0.10, top[1] * 0.45, (top[2] + foot[2]) / 2 + (0.07 if back else -0.05))
            keep(tube(curve([top, middle, foot], 8), np.linspace(0.075, 0.045, 17), 12), "solid", "metal", BLACKENED, 0.01, "tube")
            for toe in (-0.6, 0, 0.6):
                a = math.atan2(sx, 0.9 if back else -0.9) + toe
                keep(tube(curve([foot, (foot[0] + 0.09 * math.sin(a), 0.055, foot[2] + 0.09 * math.cos(a)), (foot[0] + 0.17 * math.sin(a), 0.005, foot[2] + 0.17 * math.cos(a))], 4), np.linspace(0.04, 0.008, 9), 8), "solid", "plaster", BONE, 0.006, "tube")
    # What feeds it: a fat hose out of the floor, and two jars of the stuff on its shoulders.
    keep(tube(curve([(x, 0.62, z + 0.1), (x + 0.05, 0.42, z + 0.16), (x - 0.1, 0.22, z + 0.05), (x - 0.02, 0.0, z + 0.2), (x, -0.1, z + 0.2)], 9), 0.11 + 0.016 * np.sin(np.arange(37) * 1.6), 14), "solid", "metal", HOT, 0.01, "tube")
    keep(lathe([(0.34, 0), (0.33, 0.05), (0.2, 0.09), (0.14, 0.12)], (x, 0, z + 0.2), 18), "solid", "metal", IRON, 0.009, "tube")
    for sx in (-1, 1):
        at = lay(sx * (wide / 2 + 0.27), 0.30, -0.10)
        keep(box((0.2, 0.05, 0.2), (at[0] - sx * 0.03, at[1] - 0.02, at[2]), bevel=0.012), "solid", "metal", IRON, 0.007)
        keep(lathe([(0.072, 0), (0.078, 0.02), (0.078, 0.035)], (at[0], at[1] + 0.005, at[2]), 14), "solid", "metal", RUST, 0.006, "tube")
        keep(lathe([(0.062, 0.03), (0.066, 0.05), (0.066, 0.24), (0.05, 0.28), (0.0, 0.295)], at, 14), "glass", "metal", LIME, 0, "tube")
        keep(tube(curve([(at[0], at[1] + 0.29, at[2]), (at[0], at[1] + 0.37, at[2]), (at[0] - sx * 0.10, at[1] + 0.36, at[2]), (at[0] - sx * 0.16, at[1] + 0.14, at[2] + 0.02)], 7), 0.014, 8), "solid", "metal", HOT, 0.005, "tube")
    # Slime that has found its way over the front edge.
    drops = []
    for u in np.linspace(-0.78, 0.78, 15):
        run = rng.uniform(0.05, 0.30) * (1.3 if abs(u) > 0.4 else 0.8)
        px, py, pz = lay(u, -(high / 2 + rim + 0.012), 0.02)
        drops += [(px, py - run * t, pz - 0.012 * t, 0.045 - 0.02 * math.sin(t * 2.6)) for t in np.linspace(0, 1, max(3, int(run / 0.022)))] + [(px, py - run, pz - 0.012, 0.036)]
        q = lay(u + 0.05, -(high / 2 + rim * 0.7), 0.046)
        drops.append((*q, 0.05))
    keep(blob(drops, 0.022, keep_=0.4), "slime", "flesh", LIME)


def stools():
    for i, (x, z) in enumerate(PLAN["stools"]):
        keep(lathe([(0.0, 0.56), (0.17, 0.56), (0.205, 0.585), (0.205, 0.635), (0.16, 0.665), (0, 0.672)], (x, 0, z), 20), "solid", "flesh", (HOT, PINK, RAW, PINK)[i], 0.01, "tube")
        keep(lathe([(0.24, 0.0), (0.225, 0.03), (0.06, 0.06), (0.036, 0.1), (0.034, 0.56)], (x, 0, z), 16), "solid", "metal", BLACKENED, 0.009, "tube")
        keep(tube([(x + 0.17 * math.cos(a), 0.24, z + 0.17 * math.sin(a)) for a in np.linspace(0, TAU, 18, endpoint=False)], 0.013, 6, closed=True), "solid", "metal", STEEL, 0.004, "tube")


def tanks():
    """Things the lab lost track of."""
    r, low, high = PLAN["tank"]["radius"], PLAN["tank"]["low"], PLAN["tank"]["high"]
    for i, (x, z) in enumerate(PLAN["tanks"]):
        keep(lathe([(r + 0.17, 0), (r + 0.17, 0.12), (r + 0.10, 0.17), (r + 0.10, low - 0.09), (r + 0.15, low - 0.06), (r + 0.15, low + 0.03), (r - 0.02, low + 0.03), (0, low + 0.02)], (x, 0, z), 26), "solid", "plate", IRON, 0.013, "tube")
        keep(lathe([(0, high - 0.03), (r - 0.02, high - 0.03), (r + 0.14, high - 0.03), (r + 0.14, high + 0.07), (r + 0.06, high + 0.12), (r * 0.66, high + 0.3), (0.16, high + 0.38), (0.14, high + 0.55), (0.14, high + 1.1)], (x, 0, z), 26), "solid", "plate", IRON, 0.013, "tube")
        for a in np.linspace(0, TAU, 10, endpoint=False):
            for y in (low + 0.03, high - 0.05):
                keep(box((0.045, 0.05, 0.045), (x + (r + 0.09) * math.sin(a), y, z + (r + 0.09) * math.cos(a)), yaw=a, bevel=0.008), "solid", "metal", STEEL)
        for a in (0.5, 0.5 + TAU / 3, 0.5 + 2 * TAU / 3):
            keep(tube([(x + (r + 0.06) * math.sin(a), low, z + (r + 0.06) * math.cos(a)), (x + (r + 0.06) * math.sin(a), high, z + (r + 0.06) * math.cos(a))], 0.024, 8), "solid", "metal", RUST, 0.006, "tube")
        keep(lathe([(r, low + 0.02), (r, high - 0.02)], (x, 0, z), 32), "glass", "metal", (LIME, PINK, LIME)[i], 0, "tube")
        middle = (low + high) / 2
        if i == 0:
            # A brain that grew itself some legs.
            balls = [(x + 0.16 * math.cos(a) * (1 + 0.1 * k), middle + 0.42 + 0.11 * k, z + 0.17 * math.sin(a), 0.115) for k in (-1, 0, 1) for a in np.linspace(k, k + TAU, 7, endpoint=False)]
            keep(blob(balls + [(x, middle + 0.42, z, 0.2)], 0.045), "solid", "flesh", PINK, 0.009)
            for k, a in enumerate(np.linspace(0, TAU, 7, endpoint=False)):
                s, c = math.sin(a), math.cos(a)
                w = rng.uniform(-0.12, 0.12, 4)
                keep(tube(curve([(x + 0.1 * s, middle + 0.3, z + 0.1 * c), (x + 0.2 * s + w[0], middle - 0.05, z + 0.2 * c), (x + 0.16 * s, middle - 0.4, z + 0.16 * c + w[1]), (x + 0.3 * s + w[2] * 0.5, middle - 0.72, z + 0.3 * c), (x + 0.2 * s, middle - 0.86, z + 0.2 * c)], 6), np.linspace(0.045, 0.01, 25), 8), "solid", "flesh", PINK, 0.007, "tube")
        elif i == 1:
            # A hand far too large, still trying the glass.
            palm = [(x, middle - 0.25, z, 0.23), (x, middle - 0.05, z, 0.23), (x, middle - 0.6, z, 0.15), (x, middle - 0.85, z, 0.14)]
            keep(blob(palm + [(x + 0.12 * k, middle + 0.12, z, 0.1) for k in (-1.5, -0.5, 0.5, 1.5)], 0.05), "solid", "flesh", LIME, 0.01)
            for k, long in ((-1.5, 0.42), (-0.5, 0.56), (0.5, 0.54), (1.5, 0.4)):
                fx = x + 0.115 * k
                keep(tube(curve([(fx, middle + 0.1, z), (fx * 1.0 + 0.03 * k, middle + 0.12 + long * 0.5, z - 0.05), (fx + 0.05 * k, middle + 0.1 + long * 0.85, z + 0.06), (fx + 0.05 * k, middle + 0.12 + long, z + 0.17)], 6), [0.07, 0.072, 0.068, 0.06, 0.056, 0.058, 0.064, 0.068, 0.062, 0.056, 0.052, 0.05, 0.05, 0.05, 0.047, 0.042, 0.036, 0.028, 0.012], 10), "solid", "flesh", LIME, 0.008, "tube")
                keep(tube(curve([(fx + 0.05 * k, middle + 0.13 + long, z + 0.13), (fx + 0.05 * k, middle + 0.17 + long, z + 0.2), (fx + 0.05 * k, middle + 0.13 + long, z + 0.27)], 4), np.linspace(0.024, 0.004, 9), 6), "solid", "plaster", BONE, 0.005, "tube")
            keep(tube(curve([(x + 0.18, middle - 0.3, z), (x + 0.32, middle - 0.18, z + 0.05), (x + 0.34, middle + 0.02, z + 0.12), (x + 0.26, middle + 0.14, z + 0.2)], 6), np.linspace(0.085, 0.035, 19), 10), "solid", "flesh", LIME, 0.008, "tube")
        else:
            # A fish with a grudge and legs.
            keep(blob([(x, middle + 0.2, z + 0.12, 0.27), (x, middle + 0.12, z - 0.1, 0.22), (x, middle + 0.05, z - 0.26, 0.14), (x, middle + 0.05, z + 0.24, 0.2)], 0.05), "solid", "flesh", paint("5aa6a0"), 0.01)
            for k in np.linspace(-1, 1, 9):
                keep(lathe([(0.018, 0), (0.0, 0.10 - 0.03 * abs(k))], (x + 0.17 * math.sin(k * 1.3), middle - 0.03, z + 0.22 + 0.17 * math.cos(k * 1.3)), 5), "solid", "plaster", BONE, 0.004, "tube")
            for s in (-1, 1):
                keep(tube(curve([(x + s * 0.14, middle - 0.02, z), (x + s * 0.24, middle - 0.3, z + 0.06), (x + s * 0.17, middle - 0.55, z - 0.06), (x + s * 0.19, middle - 0.82, z), (x + s * 0.2, middle - 0.85, z + 0.17)], 6), np.linspace(0.07, 0.03, 25), 9), "solid", "flesh", paint("5aa6a0"), 0.008, "tube")
            keep(tube(curve([(x, middle + 0.42, z + 0.1), (x, middle + 0.7, z + 0.05), (x, middle + 0.76, z + 0.26), (x, middle + 0.6, z + 0.36)], 6), np.linspace(0.02, 0.01, 19), 6), "solid", "flesh", paint("5aa6a0"), 0.004, "tube")
            keep(lathe([(0, -0.05), (0.035, -0.035), (0.05, 0), (0.035, 0.035), (0, 0.05)], (x, middle + 0.56, z + 0.37), 10), "slime", "flesh", LIME, 0, "tube")


def bar():
    """The Meat Exchange's worst branch."""
    b = PLAN["bar"]
    x, z0, z1, top, deep = b["x"], b["from"], b["to"], b["top"], b["deep"]
    long, middle = z1 - z0, (z0 + z1) / 2
    keep(box((deep, 0.09, long + 0.16), (x, top - 0.045, middle), bevel=0.02), "solid", "wood", OAK, 0.012)
    keep(box((deep - 0.16, top - 0.09, long), (x + 0.03, (top - 0.09) / 2, middle), bevel=0.012), "solid", "plate", tuple(c * 0.8 for c in IRON), 0.012)
    keep(tube([(x - deep / 2 - 0.05, 0.2, z0), (x - deep / 2 - 0.05, 0.2, z1)], 0.026, 10), "solid", "metal", STEEL, 0.006, "tube")
    # Shelves of jars behind it.
    for y in (1.55, 2.05):
        keep(box((0.3, 0.05, long - 0.3), (W - 0.2, y, middle), bevel=0.01), "solid", "wood", OAK, 0.009)
        for z in np.arange(z0 + 0.35, z1 - 0.2, 0.31):
            z += rng.uniform(-0.04, 0.04)
            r, h = rng.uniform(0.07, 0.105), rng.uniform(0.18, 0.3)
            at = (W - 0.2, y + 0.025, z)
            keep(lathe([(0, 0.0), (r, 0.0), (r, h * 0.8), (r * 0.72, h * 0.93), (r * 0.72, h)], at, 14), "glass", "metal", (LIME, PINK, paint("3fd0c0"), paint("f0a030"))[rng.integers(4)], 0, "tube")
            keep(lathe([(r * 0.8, h), (r * 0.8, h + 0.035), (0, h + 0.04)], at, 12), "solid", "metal", RUST, 0.005, "tube")
            what = rng.integers(4)
            if what == 0:
                for k in range(4):
                    keep(lathe([(0, -0.032), (0.022, -0.022), (0.032, 0), (0.022, 0.022), (0, 0.032)], (at[0] + rng.uniform(-0.3, 0.3) * r, at[1] + 0.035 + k * 0.045, z + rng.uniform(-0.3, 0.3) * r), 8), "solid", "plaster", BONE, 0, "tube")
            elif what == 1:
                keep(blob([(at[0], at[1] + 0.05 + 0.03 * k, z + 0.02 * math.sin(k * 2), 0.04) for k in range(5)], 0.028), "solid", "flesh", PINK)
            elif what == 2:
                keep(tube(curve([(at[0], at[1] + 0.02, z - 0.03), (at[0] + 0.03, at[1] + 0.09, z + 0.02), (at[0] - 0.02, at[1] + 0.14, z), (at[0], at[1] + 0.18, z + 0.03)], 5), np.linspace(0.022, 0.006, 16), 7), "solid", "flesh", RAW, 0, "tube")
    # A rail of hooks, and what hangs from them.
    rail = 2.72
    keep(tube([(x - 0.55, rail, z0 - 0.5), (x - 0.55, rail, z1 + 0.5)], 0.03, 10), "solid", "metal", STEEL, 0.007, "tube")
    for z in (z0 - 0.45, middle, z1 + 0.45):
        keep(tube([(x - 0.55, rail, z), (x - 0.55, 4.6, z)], 0.014, 6), "solid", "metal", BLACKENED, 0.004, "tube")
    for k, z in enumerate(np.linspace(z0 - 0.15, z1 + 0.1, 6)):
        hx = x - 0.55
        keep(tube(curve([(hx, rail + 0.045, z), (hx + 0.045, rail, z), (hx, rail - 0.12, z), (hx, rail - 0.26, z), (hx + 0.06, rail - 0.34, z), (hx + 0.1, rail - 0.27, z)], 6), 0.011, 7), "solid", "metal", STEEL, 0.004, "tube")
        y = rail - 0.32
        if k in (0, 3):
            # A side of ribs.
            keep(blob([(hx + 0.02, y - 0.12, z, 0.1), (hx, y - 0.34, z + 0.05, 0.16), (hx, y - 0.6, z + 0.04, 0.17), (hx, y - 0.84, z, 0.12)], 0.05), "solid", "meat", RAW, 0.01)
            for j in range(5):
                yy = y - 0.24 - j * 0.12
                keep(tube(curve([(hx - 0.13, yy, z - 0.12), (hx - 0.19, yy + 0.01, z + 0.04), (hx - 0.12, yy + 0.03, z + 0.2)], 5), 0.018, 7), "solid", "plaster", BONE, 0.005, "tube")
        elif k in (1, 5):
            # A leg. It has a boot on.
            keep(blob([(hx, y - 0.08, z, 0.09), (hx, y - 0.28, z, 0.15), (hx, y - 0.5, z + 0.01, 0.13), (hx, y - 0.72, z + 0.02, 0.09), (hx, y - 0.92, z + 0.02, 0.075)], 0.05), "solid", "meat", paint("d9566a") if k == 1 else paint("7fae4a"), 0.01)
            keep(lathe([(0.0, 0.0), (0.085, 0.0), (0.088, 0.13), (0.075, 0.26), (0.09, 0.3)], (hx, y - 1.16, z + 0.02), 12), "solid", "wood", BLACKENED, 0.009, "tube")
            keep(box((0.15, 0.09, 0.26), (hx, y - 1.13, z + 0.11), bevel=0.035), "solid", "wood", BLACKENED, 0.009)
        elif k == 2:
            # Sausages.
            for j in range(4):
                a = curve([(hx, y - 0.02 - j * 0.21, z), (hx + 0.05 * (-1) ** j, y - 0.12 - j * 0.21, z + 0.06), (hx, y - 0.23 - j * 0.21, z)], 6)
                keep(tube(a, 0.045 * np.sin(np.linspace(0.12, math.pi - 0.12, 13)) ** 0.5, 9), "solid", "meat", paint("c0504a"), 0.007, "tube")
        else:
            # A tongue as long as an arm.
            keep(tube(curve([(hx, y, z), (hx + 0.02, y - 0.3, z + 0.03), (hx - 0.03, y - 0.62, z - 0.02), (hx + 0.06, y - 0.88, z + 0.06)], 8), 0.10 * np.sin(np.linspace(0.45, math.pi - 0.35, 25)) ** 0.7, 12), "solid", "flesh", HOT, 0.009, "tube")
    # On the counter: the block, the cleaver, the scale, tonight's special.
    keep(box((0.42, 0.12, 0.5), (x - 0.02, top + 0.06, z0 + 0.65), bevel=0.02), "solid", "wood", paint("b98a5a"), 0.009)
    keep(box((0.012, 0.2, 0.3), (x - 0.05, top + 0.2, z0 + 0.62), bevel=0.003, tilt=0.25), "solid", "metal", STEEL, 0.006)
    keep(tube([(x - 0.05, top + 0.31, z0 + 0.78), (x - 0.05, top + 0.38, z0 + 0.98)], 0.022, 8), "solid", "wood", BLACKENED, 0.006, "tube")
    keep(blob([(x + 0.08, top + 0.15, z0 + 0.5, 0.075), (x + 0.02, top + 0.14, z0 + 0.43, 0.06)], 0.035), "solid", "meat", RAW, 0.006)
    keep(lathe([(0.17, 0), (0.16, 0.05), (0.05, 0.1), (0.04, 0.3), (0.06, 0.32)], (x, top, middle + 0.5), 16), "solid", "metal", HOT, 0.009, "tube")
    keep(lathe([(0.0, 0.33), (0.15, 0.34), (0.2, 0.39), (0.19, 0.39), (0.14, 0.355), (0, 0.35)], (x, top, middle + 0.5), 18), "solid", "metal", STEEL, 0.007, "tube")
    brain = [(x + 0.07 * math.cos(a) * s, top + 0.43 + 0.035 * k, middle + 0.5 + 0.08 * math.sin(a), 0.052) for k, s in ((0, 1.2), (1, 0.9)) for a in np.linspace(k, k + TAU, 7, endpoint=False)]
    keep(blob(brain, 0.03), "solid", "flesh", PINK, 0.006)
    keep(lathe([(0.055, 0), (0.06, 0.02), (0.06, 0.19), (0.022, 0.25), (0.02, 0.33), (0.026, 0.34)], (x + 0.12, top, z1 - 0.45), 12), "glass", "metal", LIME, 0, "tube")
    keep(lathe([(0.05, 0), (0.055, 0.02), (0.055, 0.17), (0.02, 0.23), (0.018, 0.3), (0.024, 0.31)], (x + 0.02, top, z1 - 0.3), 12), "glass", "metal", PINK, 0, "tube")
    for k, z in enumerate((z1 - 0.75, z1 - 0.95)):
        keep(lathe([(0.03, 0), (0.042, 0.1), (0.04, 0.1), (0.028, 0.012), (0, 0.01)], (x - 0.1 + 0.05 * k, top, z), 10), "glass", "metal", LIME, 0, "tube")


def toilet():
    """It is in use."""
    x, z = PLAN["toilet"]
    keep(lathe([(0.21, 0), (0.19, 0.06), (0.13, 0.15), (0.15, 0.23), (0.27, 0.36), (0.285, 0.41), (0.23, 0.415), (0.20, 0.38), (0.12, 0.3)], (x - 0.15, 0, z), 24), "solid", "plaster", BONE, 0.014, "tube")
    keep(tube([(x - 0.15 + 0.255 * math.cos(a), 0.43, z + 0.255 * math.sin(a)) for a in np.linspace(0, TAU, 26, endpoint=False)], 0.034, 8, closed=True), "solid", "wood", OAK, 0.008, "tube")
    keep(box((0.2, 0.42, 0.46), (x + 0.27, 0.72, z), bevel=0.03), "solid", "plaster", BONE, 0.012)
    keep(box((0.24, 0.05, 0.5), (x + 0.27, 0.95, z), bevel=0.02), "solid", "plaster", BONE, 0.009)
    keep(box((0.05, 0.44, 0.4), (x + 0.13, 0.7, z), bevel=0.02, roll=-0.12), "solid", "wood", OAK, 0.009)
    keep(tube([(x + 0.3, 0.95, z + 0.15), (x + 0.3, 2.9, z + 0.15)], 0.022, 8), "solid", "metal", RUST, 0.005, "tube")
    cx, cz = x - 0.15, z
    goo = [(cx + 0.15 * math.cos(a), 0.42, cz + 0.15 * math.sin(a), 0.085) for a in np.linspace(0, TAU, 9, endpoint=False)] + [(cx, 0.42, cz, 0.12)]
    for a, thick in ((2.5, 0.04), (3.7, 0.05), (1.6, 0.035)):
        goo += [(cx + 0.24 * math.cos(a), 0.46, cz + 0.24 * math.sin(a), 0.06)]
        for t in np.linspace(0, 1, 12):
            out = 0.31 - 0.13 * math.sin(math.pi * min(1, t * 1.25)) ** 2 + 0.03 * t
            goo.append((cx + out * math.cos(a), 0.45 - 0.44 * t, cz + out * math.sin(a), thick + 0.035 * t ** 3))
    keep(blob(goo, 0.035, keep_=0.4), "slime", "flesh", LIME)
    keep(tube(curve([(cx, 0.3, cz), (cx - 0.03, 0.62, cz + 0.02), (cx - 0.14, 0.92, cz - 0.05), (cx - 0.05, 1.18, cz - 0.18), (cx + 0.1, 1.14, cz - 0.26), (cx + 0.1, 1.0, cz - 0.24)], 8), np.linspace(0.085, 0.014, 41), 12), "flesh", "flesh", HOT, 0.009, "tube")
    for t in np.linspace(0.15, 0.8, 7):
        c = curve([(cx, 0.3, cz), (cx - 0.03, 0.62, cz + 0.02), (cx - 0.14, 0.92, cz - 0.05), (cx - 0.05, 1.18, cz - 0.18), (cx + 0.1, 1.14, cz - 0.26), (cx + 0.1, 1.0, cz - 0.24)], 8)[int(t * 40)]
        r = 0.085 - 0.07 * t
        keep(lathe([(0.0, -0.01), (r * 0.5, -0.008), (r * 0.5, 0.008), (0, 0.004)], (c[0] - r * 0.9, c[1], c[2] - r * 0.3), 8), "flesh", "plaster", BONE, 0, "tube")


def barrels():
    for i, (x, z) in enumerate(PLAN["barrels"]):
        lying = i == 1
        profile = [(0.0, 0.01), (0.27, 0.0), (0.285, 0.02), (0.285, 0.27), (0.3, 0.285), (0.285, 0.3), (0.285, 0.57), (0.3, 0.585), (0.285, 0.6), (0.285, 0.86), (0.27, 0.88), (0.265, 0.85), (0, 0.85)]
        thing = lathe(profile, (0, 0, 0), 22)
        if lying:
            thing.rotation_euler = (math.pi / 2, 0, 0.7)
            thing.location = B(x, 0.29, z)
        else:
            thing.rotation_euler = (0, 0, i)
            thing.location = B(x, 0, z)
        use(thing)
        bpy.ops.object.transform_apply(location=True, rotation=True)
        keep(thing, "solid", "plate", (HOT, RUST, paint("c9a21a"))[i], 0.012, "tube")
        if not lying:
            goo = [(x + 0.2 * math.cos(a), 0.86, z + 0.2 * math.sin(a), 0.11) for a in np.linspace(0, TAU, 8, endpoint=False)] + [(x, 0.87, z, 0.16)]
            for a in rng.uniform(0, TAU, 5):
                run = rng.uniform(0.2, 0.7)
                goo += [(x + 0.3 * math.cos(a), 0.86 - run * t, z + 0.3 * math.sin(a), 0.05 + 0.02 * t) for t in np.linspace(0, 1, 5)]
            keep(blob(goo, 0.04, keep_=0.4), "slime", "flesh", LIME)


def lamp():
    x, _, z = PLAN["table"]["at"]
    keep(lathe([(0.40, 0.0), (0.385, 0.012), (0.20, 0.17), (0.085, 0.22), (0.06, 0.30), (0.0, 0.31)], (x, 3.36, z + 0.1), 26), "solid", "metal", HOT, 0.011, "tube")
    keep(lathe([(0.0, 0.305), (0.055, 0.29), (0.075, 0.21), (0.19, 0.16), (0.385, 0.004)], (x, 3.36, z + 0.1), 26), "solid", "metal", STEEL, 0, "tube")
    keep(tube([(x, 3.64, z + 0.1), (x + 0.02, 4.1, z + 0.1), (x, 4.7, z + 0.1)], 0.013, 6), "solid", "metal", BLACKENED, 0.004, "tube")
    keep(lathe([(0, -0.07), (0.05, -0.05), (0.066, 0), (0.045, 0.06), (0.03, 0.11)], (x, 3.44, z + 0.1), 14), "slime", "flesh", paint("f4ffc0"), 0, "tube")


# --------------------------------------------------------------- what it grew

def growth():
    """Whatever it is, it has the corner by the window, and it is watching the game."""
    balls = []
    for t in np.linspace(0, 1, 26):
        x, z = -W + 0.12 + 1.9 * max(0, t - 0.45) / 0.55, D - 0.15 - 2.0 * max(0, 0.45 - t) / 0.45
        for y in np.arange(0.1, 3.9 - 1.6 * abs(t - 0.45), 0.34):
            balls.append((x + rng.normal(0, 0.05), y + rng.normal(0, 0.06), z + rng.normal(0, 0.05), rng.uniform(0.18, 0.30)))
    body = blob(balls, 0.085, "growth")
    modify(body, "DECIMATE", ratio=0.55)
    use(body)
    bpy.ops.object.shade_smooth()
    keep(body, "flesh", "flesh", PINK, 0.014)
    # Eyes and pustules sit where its skin came out, on the line the plan gives them.
    def skin(at):
        start = mathutils.Vector(B(-0.6, at[1], 4.6))
        way = (mathutils.Vector(B(*at[:3])) - start).normalized()
        hit, where, _, _ = body.ray_cast(start, way)
        if not hit:
            raise SystemExit(f"nothing grew at {at}")
        return where, way
    for e in PLAN["eyes"]:
        where, way = skin(e["at"])
        x, z, y = where + way * e["size"] * 0.10
        found["eyes"].append([round(v, 3) for v in (x, y, z, e["size"])])
    for at in PLAN["pustules"]:
        where, way = skin(at)
        x, z, y = where + way * at[3] * 0.15
        found["pustules"].append([round(v, 3) for v in (x, y, z, at[3])])
    # Lids.
    for x, y, z, size in found["eyes"]:
        r = size / 2
        yaw = math.atan2(-x, 4.2 - z)
        for low, high, turn in ((0.55, 1.6, 1), (0.5, 1.35, -1)):
            pts, fcs = [], []
            for i, up in enumerate(np.linspace(low, high, 6)):
                for k, side in enumerate(np.linspace(-1.5, 1.5, 15)):
                    k_ = up * math.cos(side * 0.62)
                    v = mathutils.Vector((math.sin(side) * math.cos(k_), turn * math.sin(k_), math.cos(side) * math.cos(k_)))
                    v = v * (r * (1.16 if 0 < i < 5 else 1.05))
                    pts.append((x + v.x * math.cos(yaw) + v.z * math.sin(yaw), y + v.y, z - v.x * math.sin(yaw) + v.z * math.cos(yaw)))
            for i in range(5):
                for k in range(14):
                    a = i * 15 + k
                    fcs.append((a, a + 1, a + 16, a + 15) if turn > 0 else (a, a + 15, a + 16, a + 1))
            keep(smooth(mesh("lid", pts, fcs), 80), "flesh", "flesh", HOT, 0.01)
    # Roots feeling their way out over the floor and the wall.
    for a, b, c, r in (((-3.6, 0.1, 8.3), (-2.9, 0.06, 8.0), (-2.2, 0.03, 8.35), 0.12), ((-4.6, 0.08, 7.4), (-4.2, 0.05, 6.9), (-3.5, 0.02, 7.2), 0.11), ((-3.3, 2.6, 8.85), (-2.9, 3.3, 8.8), (-1.9, 3.9, 8.8), 0.09), ((-5.4, 2.4, 7.0), (-5.35, 2.5, 6.2), (-5.35, 2.1, 5.6), 0.1), ((-3.5, 0.6, 8.8), (-3.0, 0.75, 8.75), (-2.5, 0.62, 8.95), 0.08)):
        keep(tube(curve([a, b, c], 9), np.linspace(r, 0.012, 19), 10), "flesh", "flesh", PINK, 0.009, "tube")
    # The drain in the ceiling. It has teeth.
    x, y, z = PLAN["maw"]
    keep(tube([(x + 0.33 * math.cos(a), y + 0.02 * math.sin(3 * a), z + 0.33 * math.sin(a)) for a in np.linspace(0, TAU, 28, endpoint=False)], 0.13, 12, closed=True), "flesh", "flesh", HOT, 0.012, "tube")
    keep(lathe([(0.34, 0.0), (0.27, 0.12), (0.2, 0.3)], (x, y, z), 20), "flesh", "flesh", tuple(c * 0.25 for c in RAW), 0, "tube")
    for k, a in enumerate(np.linspace(0, TAU, 13, endpoint=False)):
        long = 0.26 if k % 2 else 0.18
        s, c = math.sin(a), math.cos(a)
        keep(tube(curve([(x + 0.3 * c, y - 0.05, z + 0.3 * s), (x + 0.24 * c, y - 0.05 - long * 0.6, z + 0.24 * s), (x + 0.15 * c, y - 0.05 - long, z + 0.15 * s)], 4), np.linspace(0.036, 0.004, 9), 7), "flesh", "plaster", BONE, 0.006, "tube")


def goo():
    """Runs of slime down the walls, out of cracks and joints."""
    runs = [(-W + 0.03, 3.0, 1.9, "x", 1.3), (-W + 0.03, 3.05, 5.55, "x", 0.9), (W - 0.03, 2.9, 1.55, "x", 1.0), (W - 0.03, 2.95, 6.9, "x", 1.5),
            (-2.4, 2.75, 0.17, "z", 1.7), (2.1, 3.3, 0.17, "z", 1.3), (4.7, 3.0, 0.17, "z", 2.0), (-1.4, 3.62, D - 0.1, "z", 0.8), (0.9, 3.72, D - 0.1, "z", 0.55), (2.4, 3.0, D - 0.1, "z", 1.6), (-4.6, 3.2, 0.17, "z", 1.5), (3.35, 1.8, D - 0.1, "z", 1.3)]
    for x, y, z, along, long in runs:
        balls = []
        for k in range(-3, 4):
            px, pz = (x, z + k * 0.09) if along == "x" else (x + k * 0.09, z)
            run = long * rng.uniform(0.3, 1.0) * (1 - 0.12 * abs(k))
            balls.append((px, y + rng.uniform(0, 0.06), pz, 0.11))
            for t in np.linspace(0, 1, max(5, int(run / 0.045))):
                balls.append((px, y - run * t, pz, 0.052 - 0.014 * t + 0.008 * math.sin(t * 9 + k)))
            balls.append((px, y - run, pz, 0.062))
        thing = blob(balls, 0.034, keep_=0.3)
        thing.scale = (0.45, 1, 1) if along == "x" else (1, 0.45, 1)
        thing.location = ((x * 0.55, 0, 0) if along == "x" else (0, z * 0.55, 0))
        use(thing)
        bpy.ops.object.transform_apply(location=True, scale=True)
        keep(thing, "slime", "flesh", LIME)


# ------------------------------------------------------------------ the sewer

def sewer():
    s = PLAN["sewer"]
    half, canal, walk, water, spring, crown, end = (s[k] for k in ("half", "canal", "walk", "water", "spring", "crown", "end"))
    z0 = D + 0.42
    section = [(-canal, water - 0.4), (-canal, walk), (-half, walk), *reversed(ellipse(half, spring, crown, 22)), (half, walk), (canal, walk), (canal, water - 0.4)]
    along = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(section, section[1:])])])
    lines = np.linspace(z0, end, 16)
    points, uvs, faces, n = [], [], [], len(section)
    for z in lines:
        for (x, y), v in zip(section, along):
            points.append((x, y, z)); uvs.append((z, v))
    for i in range(len(lines) - 1):
        for k in range(n - 1):
            a, b = i * n + k, (i + 1) * n + k
            faces.append((a, a + 1, b + 1, b))
    keep(smooth(mesh("tunnel", points, faces, uvs), 35), "solid", "brick", DEEP, uv="tube")
    # The back of the den's own wall, above and beside the hole.
    back = [(-half, water - 0.4), (half, water - 0.4)] + ellipse(half, spring, crown, 22)
    wall = prism(back, z0 - 0.02, z0 + 0.03)
    arch = PLAN["arch"]
    hole = [(arch["half"] + 0.1, arch["sill"])] + ellipse(arch["half"] + 0.1, arch["spring"], arch["crown"] + 0.1, 24) + [(-arch["half"] - 0.1, arch["sill"])]
    keep(cut(wall, [prism(hole, z0 - 1, z0 + 1)]), "solid", "brick", DEEP)
    for z in np.arange(z0 + 4.4, end, 6.5):
        pts, fcs, uv = [], [], []
        ring = [(-half, walk), *reversed(ellipse(half, spring, crown, 22)), (half, walk)]
        for (x, y) in ring:
            length = math.hypot(x, y - spring) if y > spring else half
            dx, dy = (x / length, (y - spring) / length) if y > spring else (math.copysign(1, x), 0)
            for deep, dz in ((0, -0.35), (0.38, -0.35), (0.38, 0.35), (0, 0.35)):
                pts.append((x - dx * deep, y - dy * deep, z + dz)); uv.append((len(pts) // 4 * 0.6, deep + dz))
        for k in range(len(ring) - 1):
            for j in range(3):
                a, b = k * 4 + j, (k + 1) * 4 + j
                fcs.append((a, a + 1, b + 1, b))
        keep(smooth(mesh("rib", pts, fcs, uv), 35), "solid", "brick", tuple(c * 0.75 for c in DEEP), uv="tube")
    for o in s["outfalls"]:
        x, r = o["side"] * half, o["radius"]
        inward = -o["side"]
        keep(tube([(x - inward * 0.4, o["y"], o["z"]), (x + inward * 0.7, o["y"], o["z"])], r, 20, caps=False), "solid", "metal", RUST, 0.02, "tube")
        keep(tube([(x + inward * 0.7, o["y"], o["z"]), (x - inward * 0.3, o["y"], o["z"])], r - 0.07, 20), "solid", "metal", BLACKENED, 0, "tube")
        keep(tube([(x + inward * 0.62, o["y"], o["z"]), (x + inward * 0.74, o["y"], o["z"])], r + 0.07, 20, caps=False), "solid", "metal", IRON, 0.02, "tube")
        # Slime over the lip, down past the walkway and into the canal.
        fall, lip = [], o["y"] - r * 0.55
        for k in np.linspace(-1, 1, 9):
            far, thick = rng.uniform(1.0, 1.7), rng.uniform(0.09, 0.17)
            for t in np.linspace(0, 1, 26):
                fall.append((x + inward * (0.45 + far * t ** 0.8), lip + (water - lip) * t * t, o["z"] + k * r * (0.62 + 0.25 * t), thick * (1 - 0.3 * t)))
        fall += [(x + inward * 0.6, lip - 0.02, o["z"] + k * r * 0.6, 0.2) for k in np.linspace(-1, 1, 7)]
        thing = blob(fall, 0.10, keep_=0.35)
        keep(thing, "slime", "flesh", LIME)
    # Rubbish on the walkways, and a skull that somebody left looking in.
    for k in range(16):
        side = rng.choice((-1, 1))
        keep(box(tuple(rng.uniform(0.15, 0.5, 3)), (side * rng.uniform(4.4, 5.7), walk + 0.12, rng.uniform(z0 + 1, 34)), yaw=rng.uniform(0, 3), tilt=rng.uniform(-0.4, 0.4), bevel=0.03), "solid", "slab", tuple(c * 0.8 for c in STONE), 0.014)
    x, y, z = 1.95, arch["sill"] + 0.24, D + 0.18
    keep(blob([(x, y + 0.02, z, 0.13), (x, y + 0.03, z + 0.05, 0.12), (x, y - 0.07, z - 0.06, 0.075)], 0.03), "solid", "plaster", BONE, 0.008)
    for s_ in (-1, 1):
        keep(lathe([(0, -0.035), (0.03, -0.02), (0.036, 0), (0.03, 0.02), (0, 0.035)], (x + s_ * 0.048, y + 0.01, z - 0.115), 10), "solid", "metal", (0.02, 0.02, 0.02), 0, "tube")
    keep(lathe([(0.0, 0), (0.02, 0), (0.0, 0.035)], (x, y - 0.06, z - 0.135), 6), "solid", "metal", (0.02, 0.02, 0.02), 0, "tube")


def posters():
    for p in PLAN["posters"]:
        x, y, z = p["at"]
        s, c = math.sin(p["yaw"]), math.cos(p["yaw"])
        w, h = p["width"], p["height"]
        for u, v, size in ((0, h / 2 + 0.04, (w + 0.16, 0.08)), (0, -h / 2 - 0.04, (w + 0.16, 0.08)), (w / 2 + 0.04, 0, (0.08, h)), (-w / 2 - 0.04, 0, (0.08, h))):
            keep(box((size[0], size[1], 0.05), (x + u * c, y + v, z - u * s), yaw=p["yaw"], bevel=0.012), "solid", "metal", RUST, 0.007)


# ------------------------------------------------------------------ the light

def light(kind, at, colour, power, size=0.3, to=None, spread=1.2):
    data = bpy.data.lights.new("light", kind)
    data.color, data.energy = colour, power
    if kind == "AREA":
        data.shape = "RECTANGLE"
        data.size, data.size_y = size if isinstance(size, tuple) else (size, size)
    else:
        data.shadow_soft_size = size
    if kind == "SPOT":
        data.spot_size, data.spot_blend = spread, 0.5
    thing = bpy.data.objects.new("light", data)
    thing.location = B(*at)
    if to is not None:
        thing.rotation_euler = (mathutils.Vector(B(*to)) - thing.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(thing)


def lights():
    lime, pink, amber, violet = (0.50, 1.0, 0.04), (1.0, 0.05, 0.42), (1.0, 0.42, 0.08), (0.34, 0.12, 1.0)
    x, y, z = PLAN["table"]["at"]
    light("SPOT", (x, 3.38, z + 0.1), (0.86, 1.0, 0.45), 400, 0.08, (x, 0, z - 0.05), 1.6)
    light("POINT", (x, 1.35, z - 0.2), lime, 9, 0.35)
    light("AREA", (0, 4.05, D - 0.55), pink, 46, (2.4, 0.3), (0, 2.0, 4.5))
    light("POINT", (0, 4.0, D - 0.4), pink, 24, 0.2)
    for tx, tz in PLAN["tanks"]:
        light("POINT", (tx + 0.1, 1.6, tz), lime if tz != PLAN["tanks"][1][1] else pink, 38, 0.3)
    light("POINT", (4.6, 2.55, 3.3), amber, 60, 0.10)
    light("POINT", (4.6, 2.55, 5.5), amber, 60, 0.10)
    light("POINT", (-3.2, 1.9, 6.6), (1.0, 0.45, 0.5), 30, 0.2)
    light("AREA", (0, 2.6, 0.35), violet, 14, (3.0, 1.2), (0, 1.2, 5))
    light("POINT", (3.9, 2.0, 1.5), lime, 26, 0.15)
    s = PLAN["sewer"]
    for z in np.arange(D + 2.5, s["end"], 4.5):
        light("AREA", (0, s["water"] + 0.12, z), lime, (120 if int(z) % 2 else 60), (5.0, 2.2), (0, 9, z))
    light("AREA", (0, 3.5, s["end"] + 3), (0.75, 0.3, 1.0), 9000, (12, 7), (0, 1.0, 10))
    for o in s["outfalls"]:
        light("POINT", (o["side"] * 3.6, 0.4, o["z"]), lime, 120, 0.4)
    light("POINT", (-3.5, 3.2, D + 3.2), pink, 110, 0.3)
    light("POINT", (4.6, 0.6, D + 9), amber, 120, 0.2)
    world = bpy.data.worlds.new("dim")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.30, 0.16, 0.55, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.02
    scene.world = world


# ------------------------------------------------------------------- the files

def settle(thing):
    """Its points, faces, tile UVs and shading, in the plan's axes, one entry for each corner that differs."""
    data = thing.data
    data.calc_loop_triangles()
    tris = np.array([t.loops for t in data.loop_triangles]).reshape(-1, 3)
    loops = np.array([l.vertex_index for l in data.loops])
    co = np.array([thing.matrix_world @ v.co for v in data.vertices])[loops][:, [0, 2, 1]]
    normal = np.array([n.vector[:] for n in data.corner_normals])[:, [0, 2, 1]]
    span = SPAN[thing["tile"]]
    if thing["uv"] == "tube":
        uv = np.array([d.uv[:] for d in data.uv_layers["tile"].data]) / span
    else:
        # Pasted on from whichever side the surface faces most.
        uv = np.zeros((len(co), 2))
        for poly in data.polygons:
            n = np.abs(np.array(poly.normal[:])[[0, 2, 1]])
            i = list(poly.loop_indices)
            p = co[i]
            uv[i] = (p[:, [0, 2]] if n[1] >= n[0] and n[1] >= n[2] else p[:, [2, 1]] if n[0] >= n[2] else p[:, [0, 1]]) / span
    return co, normal, uv, tris


def weld(*columns, tris):
    """One vertex for all corners that agree."""
    table = np.concatenate([np.round(c, 5) for c in columns], 1)
    _, first, back = np.unique(table, axis=0, return_index=True, return_inverse=True)
    return [c[first] for c in columns], back.reshape(-1)[tris]


def outline(co, tris, width):
    """The same shape a little larger, seen from inside: the ink round it."""
    key = np.round(co, 4)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    p, f = co[first], back.reshape(-1)[tris]
    face = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    n = np.zeros_like(p)
    for k in range(3):
        np.add.at(n, f[:, k], face)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return p, n, f, np.full(len(p), width)


def write_glb(target, nodes):
    """nodes: {name: {attribute: array}, 'index'}. Attributes named as glTF names them."""
    blob_, views, accessors, meshes = bytearray(), [], [], []
    kinds = {"f4": 5126, "u4": 5125, "u2": 5123, "u1": 5121, "i1": 5120}

    def put(data, shape, goal, normalized=False, bounds=False):
        while len(blob_) % 4:
            blob_.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob_), "byteLength": data.nbytes, "target": goal, **({"byteStride": data.nbytes // len(data)} if goal == 34962 else {})})
        blob_.extend(data.tobytes())
        entry = {"bufferView": len(views) - 1, "componentType": kinds[data.dtype.str[1:]], "count": data.size if shape == "SCALAR" else len(data), "type": shape}
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry["min"], entry["max"] = data.min(0).tolist(), data.max(0).tolist()
        accessors.append(entry)
        return len(accessors) - 1

    for name, parts in nodes.items():
        attributes = {}
        for key, data in parts.items():
            if key == "index":
                continue
            if key == "NORMAL":
                data = np.concatenate([np.round(np.clip(data, -1, 1) * 127), np.zeros((len(data), 1))], 1).astype("i1")
                attributes[key] = put(data, "VEC3", 34962, True)
            elif key == "COLOR_0":
                attributes[key] = put(np.round(np.clip(data, 0, 1) * 255).astype("u1"), "VEC4", 34962, True)
            else:
                attributes[key] = put(data.astype("<f4"), {2: "VEC2", 3: "VEC3"}[data.shape[1]], 34962, bounds=key == "POSITION")
        meshes.append({"name": name, "primitives": [{"attributes": attributes, "indices": put(parts["index"].astype("<u4" if parts["index"].max() > 65534 else "<u2").ravel(), "SCALAR", 34963)}]})
    while len(blob_) % 4:
        blob_.append(0)
    doc = {"asset": {"version": "2.0", "generator": "holodeck tools/slime-set"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0,
           "scenes": [{"nodes": list(range(len(meshes)))}], "nodes": [{"name": m["name"], "mesh": i} for i, m in enumerate(meshes)], "meshes": meshes,
           "buffers": [{"byteLength": len(blob_)}], "bufferViews": views, "accessors": accessors}
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    target.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob_)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob_), b"BIN\0") + bytes(blob_))


def bake(size, samples):
    """Joins what is lit, gives it one light picture, and works the light out."""
    lit = []
    for group in ("solid", "flesh"):
        for thing in pieces[group]:
            # Remember, on every corner, what it was before they were joined.
            co, normal, uv, tris = settle(thing)
            data = thing.data
            for layer in list(data.uv_layers):
                data.uv_layers.remove(layer)
            layer = data.uv_layers.new(name="tile")
            layer.data.foreach_set("uv", uv.astype("f4").ravel())
            tint = data.attributes.new("paint", "FLOAT_COLOR", "CORNER")
            tint.data.foreach_set("color", np.tile([*thing["tint"], (TILES.index(thing["tile"]) + 0.5) / 16], (len(uv), 1)).astype("f4").ravel())
            extra = data.attributes.new("extra", "FLOAT_VECTOR", "CORNER")
            extra.data.foreach_set("vector", np.tile([thing["outline"], float(group == "flesh"), 0], (len(uv), 1)).astype("f4").ravel())
            lit.append(thing)
    # Slime and glass give a little light of their own and throw no shadow.
    for group in ("slime", "glass"):
        for thing in pieces[group]:
            thing.hide_render = True
    diffuse = bpy.data.materials.new("lit")
    diffuse.use_nodes = True
    nodes, links = diffuse.node_tree.nodes, diffuse.node_tree.links
    nodes.clear()
    surface, end, colour, picture = (nodes.new(k) for k in ("ShaderNodeBsdfDiffuse", "ShaderNodeOutputMaterial", "ShaderNodeAttribute", "ShaderNodeTexImage"))
    colour.attribute_name = "paint"
    links.new(colour.outputs["Color"], surface.inputs["Color"])
    links.new(surface.outputs[0], end.inputs[0])
    for thing in lit:
        thing.data.materials.clear()
        thing.data.materials.append(diffuse)
    use(lit[0])
    for thing in lit:
        thing.select_set(True)
    bpy.ops.object.join()
    whole = bpy.context.object
    data = whole.data
    light_uv = data.uv_layers.new(name="light")
    data.uv_layers.active = light_uv
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    # What is far off, and small, needs less of the picture.
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(data.loops) * 2, "f4")
    light_uv.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    where = np.array([data.vertices[l.vertex_index].co.y for l in data.loops])
    shrink = np.where(where > D + 0.45, np.clip(5.0 / np.maximum(where - 4.5, 1), 0.10, 1), 1.0)
    # One size for each island, or it would shear: by polygon neighbours would be exact, by its middle is near enough.
    for poly in data.polygons:
        i = list(poly.loop_indices)
        shrink[i] = shrink[i].min()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.pack_islands(rotate=False, margin_method="FRACTION", margin=0.6 / size * 2, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")
    image = bpy.data.images.new("light", size, size, float_buffer=True)
    picture.image = image
    nodes.active = picture
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 3
    scene.cycles.sample_clamp_indirect = 4
    b = scene.render.bake
    b.use_pass_direct, b.use_pass_indirect, b.use_pass_color, b.margin = True, True, False, 4
    use(whole)
    bpy.ops.object.bake(type="DIFFUSE")
    pixels = np.array(image.pixels[:], "f4").reshape(size, size, 4)[..., :3]
    # A light touch over the grain, kept inside what was baked.
    covered = (pixels.sum(-1, keepdims=True) > 1e-7).astype("f4")
    total, weight = np.zeros_like(pixels), np.zeros_like(covered)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            k = (2 - abs(dx)) * (2 - abs(dy))
            total += k * np.roll(pixels * covered, (dy, dx), (0, 1)); weight += k * np.roll(covered, (dy, dx), (0, 1))
    pixels = total / np.maximum(weight, 1e-6)
    return whole, pixels


def main():
    for make in (shell, pipes, table, stools, tanks, bar, toilet, barrels, lamp, growth, goo, sewer, posters, lights):
        make()
    size, samples = (1024, 12) if DRAFT else (2048, 96)
    whole, pixels = bake(size, samples)
    data = whole.data
    level = float(np.percentile(pixels[pixels.sum(-1) > 1e-6], 99.3))
    picture = (np.sqrt(np.clip(pixels / level, 0, 1)) * 255 + 0.5).astype("uint8")
    Image.fromarray(picture[::-1]).save(OUT / "slime-light.webp", quality=90, method=6)

    count = len(data.loops)
    read = lambda name, key, n: (lambda a: (data.attributes[name].data.foreach_get(key, a), a.reshape(-1, n))[1])(np.zeros(count * n, "f4"))
    def uvs(name):
        a = np.zeros(count * 2, "f4")
        data.uv_layers[name].data.foreach_get("uv", a)
        return a.reshape(-1, 2)
    loops = np.zeros(count, "i4")
    data.loops.foreach_get("vertex_index", loops)
    co = np.zeros(len(data.vertices) * 3, "f4")
    data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)[loops][:, [0, 2, 1]]
    normal = np.array([n.vector[:] for n in data.corner_normals])[:, [0, 2, 1]]
    tile, spot, tint, extra = uvs("tile"), uvs("light"), read("paint", "color", 4), read("extra", "vector", 3)
    data.calc_loop_triangles()
    # Swapping two axes turned every face over: turn them back.
    tris = np.array([t.loops for t in data.loop_triangles])[:, ::-1]
    area = np.linalg.norm(np.cross(co[tris[:, 1]] - co[tris[:, 0]], co[tris[:, 2]] - co[tris[:, 0]]), axis=1)
    tris = tris[area > 1e-9]
    nodes = {}

    def node(name, co, normal, tile, spot, tint, tris):
        used, tris = np.unique(tris, return_inverse=True)
        tris = tris.reshape(-1, 3)
        co, normal, tile, spot, tint = (a[used] for a in (co, normal, tile, spot, tint))
        (co, normal, tile, spot, tint), index = weld(co, normal, tile, spot, tint, tris=tris)
        # glTF looks down -z: mirror, and the faces come right again.
        nodes[name] = {"POSITION": co * [1, 1, -1], "NORMAL": normal * [1, 1, -1], "TEXCOORD_0": tile, "TEXCOORD_1": spot * [1, -1] + [0, 1], "COLOR_0": tint, "index": index[:, ::-1]}

    breathing = extra[tris[:, 0], 1] > 0.5
    for name, some in (("solid", ~breathing), ("flesh", breathing)):
        node(name, co, normal, tile, spot, tint, tris[some])
    # Ink. The outline is a separate, larger, inside-out shell.
    P, N, F, WIDE, base = [], [], [], [], 0
    for name, some in (("solid", ~breathing), ("flesh", breathing)):
        wide = extra[tris[:, 0], 0]
        for w in np.unique(np.round(wide[some], 4)):
            if w <= 0:
                continue
            p, n, f, k = outline(co, tris[some & (np.abs(wide - w) < 5e-5)], w)
            used = np.unique(f)
            swap = np.zeros(len(p), int); swap[used] = np.arange(len(used))
            P.append(p[used]); N.append(n[used]); F.append(swap[f] + base); WIDE.append(np.stack([k[used], np.full(len(used), float(name == "flesh"))], 1)); base += len(used)
    P, N, F, WIDE = map(np.concatenate, (P, N, F, WIDE))
    nodes["ink"] = {"POSITION": P * [1, 1, -1], "NORMAL": N * [1, 1, -1], "TEXCOORD_0": WIDE, "index": F}
    for name in ("slime", "glass"):
        C, M, U, T, F, base = [], [], [], [], [], 0
        for thing in pieces[name]:
            c, n, u, f = settle(thing)
            C.append(c); M.append(n); U.append(u); T.append(np.tile([*thing["tint"], 1], (len(c), 1))); F.append(f[:, ::-1] + base); base += len(c)
        C, M, U, T, F = map(np.concatenate, (C, M, U, T, F))
        node(name, C, M, U, np.zeros_like(U), T, F)
    write_glb(OUT / "slime-room.glb", nodes)
    (OUT / "slime-room.json").write_text(json.dumps({"version": 1, "light": round(level, 4), "tiles": list(TILES), **found}) + "\n")
    for name, parts in nodes.items():
        print(name, len(parts["index"]), "triangles", len(parts["POSITION"]), "points")
    print("light level", level, "files", {p.name: p.stat().st_size for p in OUT.glob("slime-*")})
    if "--blend" in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "slime-room.blend"))


main()
