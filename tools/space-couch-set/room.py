"""The Space Couch living room, modelled and lit in Blender.

    python room.py FOLDER [--draft] [--look]

Writes space-couch.glb and its pictures. --draft is a quick, grainy bake;
--look also renders a few views beside the files. Places and sizes match
packages/space-couch/room.ts: change them in both.

Everything here is given in the game's own terms: metres, x to the right of
someone walking in, y up, z into the room. place() turns that into Blender's.
"""
import math
import sys
import time
from pathlib import Path

import bpy
import bmesh  # only there once bpy is
import numpy as np
from mathutils import Euler, Matrix, Vector

import stuff

OUT, DRAFT, LOOK = Path(sys.argv[1]), "--draft" in sys.argv, "--look" in sys.argv
OUT.mkdir(parents=True, exist_ok=True)
HALF, DEPTH, HIGH, DOOR, DOOR_HIGH = 4.0, 8.4, 3.0, 2.2, 2.9
COUCH = (-0.45, 0.0, 4.1)
SEATS, ARM, ARM_WIDE, ARM_HIGH = (-0.74, 0.0, 0.74), 1.25, 0.28, 0.66
LID_LONG, LID_Z = 0.56, 0.08
TV_AT, TV_SIZE = (-0.1, 1.53, DEPTH - 0.13), (2.3, 1.4375)
LAMP = (-2.35, 1.72, 3.75)
WINDOW = dict(y=1.6, z=4.9, wide=2.3, high=1.35)
RUG = (2.05, 1.12, 0.1)
RED, WALNUT, CREAM, BRASS, MUSTARD, TEAL, ORANGE = "#bb1029", "#6b3f24", "#efe3c8", "#c9973f", "#dba236", "#2f7f86", "#d9603f"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 2
scene.cycles.sample_clamp_indirect = 4
FLIP = Matrix(((-1, 0, 0), (0, 0, -1), (0, 1, 0)))
GROUPS = {}
group, origin = "things", (0.0, 0.0, 0.0)


def place(p):
    return Vector((-p[0], -p[2], p[1]))


def turned(pitch=0.0, yaw=0.0, roll=0.0):
    """The game's turn (roll, then pitch, then yaw, left-handed) in Blender's terms."""
    c, s = math.cos, math.sin
    rx = Matrix(((1, 0, 0), (0, c(pitch), -s(pitch)), (0, s(pitch), c(pitch))))
    ry = Matrix(((c(yaw), 0, s(yaw)), (0, 1, 0), (-s(yaw), 0, c(yaw))))
    rz = Matrix(((c(roll), -s(roll), 0), (s(roll), c(roll), 0), (0, 0, 1)))
    return (FLIP @ (ry @ rx @ rz) @ FLIP.inverted()).to_4x4()


# ----- Materials -----
_materials = {}


def material(key, build):
    if key not in _materials:
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        nodes.clear()
        end, skin = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeBsdfPrincipled")
        links.new(skin.outputs[0], end.inputs[0])
        build(nodes, links, skin)
        _materials[key] = m
    return _materials[key]


def tone(code):
    return (*stuff.linear(stuff.rgb(code)), 1)


def paint(code, rough=0.55, shine=0.3):
    def build(nodes, links, skin):
        skin.inputs["Base Color"].default_value = tone(code)
        skin.inputs["Roughness"].default_value = rough
        skin.inputs["Specular IOR Level"].default_value = shine
    return material(f"paint {code} {rough} {shine}", build)


def glow(code, power=1.0):
    def build(nodes, links, skin):
        skin.inputs["Base Color"].default_value = (0, 0, 0, 1)
        skin.inputs["Emission Color"].default_value = tone(code)
        skin.inputs["Emission Strength"].default_value = power
    return material(f"glow {code} {power}", build)


def cloth(code, scale=1.0, depth=0.35):
    """Velvety upholstery: a slow drift in the pile, a fine weave and a pale edge."""
    def build(nodes, links, skin):
        where = nodes.new("ShaderNodeNewGeometry")
        drift, weave = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeTexNoise")
        drift.inputs["Scale"].default_value, weave.inputs["Scale"].default_value = 7 * scale, 260 * scale
        drift.inputs["Detail"].default_value = 4
        mix, ramp = nodes.new("ShaderNodeMix"), nodes.new("ShaderNodeMapRange")
        mix.data_type = "RGBA"
        c = np.array(tone(code))
        mix.inputs["A"].default_value, mix.inputs["B"].default_value = (*(c[:3] * 0.84), 1), (*np.minimum(1, c[:3] * 1.16), 1)
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.32, 0.7
        for node in (drift, weave):
            links.new(where.outputs["Position"], node.inputs["Vector"])
        links.new(drift.outputs["Fac"], ramp.inputs["Value"])
        links.new(ramp.outputs[0], mix.inputs["Factor"])
        links.new(mix.outputs["Result"], skin.inputs["Base Color"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = depth, 0.002
        links.new(weave.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs[0], skin.inputs["Normal"])
        skin.inputs["Roughness"].default_value = 0.8
        skin.inputs["Sheen Weight"].default_value = 0.35
        skin.inputs["Sheen Roughness"].default_value = 0.4
        skin.inputs["Sheen Tint"].default_value = (*np.minimum(1, c[:3] * 2 + 0.12), 1)
    return material(f"cloth {code} {scale} {depth}", build)


def timber(code=WALNUT, along=0, rough=0.38):
    """Grain along one of the game's axes."""
    def build(nodes, links, skin):
        where, stretch, grain = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeMapping"), nodes.new("ShaderNodeTexNoise")
        scale = [26, 26, 26]
        scale[{0: 0, 1: 2, 2: 1}[along]] = 1.6
        stretch.inputs["Scale"].default_value = scale
        grain.inputs["Scale"].default_value, grain.inputs["Detail"].default_value, grain.inputs["Distortion"].default_value = 1, 5, 0.6
        links.new(where.outputs["Position"], stretch.inputs["Vector"])
        links.new(stretch.outputs[0], grain.inputs["Vector"])
        mix, ramp = nodes.new("ShaderNodeMix"), nodes.new("ShaderNodeMapRange")
        mix.data_type = "RGBA"
        c = np.array(tone(code))
        mix.inputs["A"].default_value, mix.inputs["B"].default_value = (*(c[:3] * 0.45), 1), (*np.minimum(1, c[:3] * 1.7), 1)
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.3, 0.7
        links.new(grain.outputs["Fac"], ramp.inputs["Value"])
        links.new(ramp.outputs[0], mix.inputs["Factor"])
        links.new(mix.outputs["Result"], skin.inputs["Base Color"])
        skin.inputs["Roughness"].default_value = rough
    return material(f"timber {code} {along}", build)


def picture(key, pixels):
    """A picture as a colour, by the mesh's first UVs."""
    h, w = pixels.shape[:2]
    image = bpy.data.images.new(key, w, h, float_buffer=False)
    image.pixels.foreach_set(np.concatenate([pixels[::-1], np.ones((h, w, 1))], -1).astype("f4").ravel())
    image.pack()

    def build(nodes, links, skin):
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        uv = nodes.new("ShaderNodeUVMap")
        uv.uv_map = "tile"
        links.new(uv.outputs[0], tex.inputs[0])
        links.new(tex.outputs[0], skin.inputs["Base Color"])
        skin.inputs["Roughness"].default_value = 0.6
    return material(key, build)


# ----- Shapes -----
def keep(thing, mat=None, smooth=True, angle=40):
    if mat is not None:
        thing.data.materials.clear()
        thing.data.materials.append(mat)
    if thing.name not in scene.collection.objects:
        scene.collection.objects.link(thing)
    if smooth:
        thing.data.polygons.foreach_set("use_smooth", np.ones(len(thing.data.polygons), bool))
        thing.data.set_sharp_from_angle(angle=math.radians(angle))
    GROUPS.setdefault(group, []).append(thing)
    return thing


def at_origin(p):
    return tuple(a + b for a, b in zip(p, origin))


def sheet(name, points, faces, mat, smooth=True, out=None, angle=40):
    """Points in the game's terms. `out` is a point the faces look away from, or None to work it out."""
    data = bpy.data.meshes.new(name)
    data.from_pydata([place(at_origin(p)) for p in points], [], faces)
    work = bmesh.new()
    work.from_mesh(data)
    bmesh.ops.remove_doubles(work, verts=work.verts, dist=1e-5)
    if out is None:
        bmesh.ops.recalc_face_normals(work, faces=work.faces)
    else:
        toward = FLIP @ Vector(out)
        for face in work.faces:
            if face.normal.dot(toward) < 0:
                face.normal_flip()
    work.to_mesh(data)
    work.free()
    return keep(bpy.data.objects.new(name, data), mat, smooth, angle)


def box(size, at, mat, bevel=0.008, steps=2, pitch=0.0, yaw=0.0, roll=0.0, name="box"):
    work = bmesh.new()
    bmesh.ops.create_cube(work, size=1)
    bmesh.ops.scale(work, vec=(size[0], size[2], size[1]), verts=work.verts)
    if bevel:
        bmesh.ops.bevel(work, geom=work.edges[:], offset=min(bevel, min(size) * 0.49), segments=steps, profile=0.5, affect="EDGES")
    data = bpy.data.meshes.new(name)
    work.transform(Matrix.Translation(place(at_origin(at))) @ turned(pitch, yaw, roll))
    work.to_mesh(data)
    work.free()
    return keep(bpy.data.objects.new(name, data), mat, True, 50)


def lathe(profile, at, mat, turns=32, name="lathe", angle=35):
    points, faces, n = [], [], len(profile)
    for i in range(turns):
        a = i / turns * 2 * math.pi
        points += [(at[0] + math.cos(a) * r, at[1] + y, at[2] + math.sin(a) * r) for r, y in profile]
    for i in range(turns):
        j = (i + 1) % turns
        for k in range(n - 1):
            quad = [i * n + k, i * n + k + 1, j * n + k + 1, j * n + k]
            faces.append(quad)
    return sheet(name, points, faces, mat, True, None, angle)


def tube(points, radius, mat, sides=8, closed=False, name="tube"):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = "3D", radius, max(1, sides // 4), True
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for spot, p in zip(line.points, points):
        spot.co = (*place(at_origin(p)), 1)
    line.use_cyclic_u = closed
    source = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(source)
    bpy.context.view_layer.update()
    data = bpy.data.meshes.new_from_object(source.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(source)
    return keep(bpy.data.objects.new(name, data), mat, True, 60)


_cushions = {}


def sewn(size, seed, plump, cells=22):
    """A cushion as cloth: a slack box blown up from inside, so the seams pull and the faces crease."""
    key = (size, seed, plump)
    if key in _cushions:
        return _cushions[key]
    longest = max(size)
    work = bmesh.new()
    counts = [max(3, round(s / longest * cells)) for s in size]
    seen = {}
    for axis in range(3):
        u, v = [k for k in range(3) if k != axis]
        for side in (0, counts[axis]):
            grid = {}
            for i in range(counts[u] + 1):
                for j in range(counts[v] + 1):
                    cell = [0, 0, 0]
                    cell[axis], cell[u], cell[v] = side, i, j
                    spot = tuple(cell)
                    if spot not in seen:
                        seen[spot] = work.verts.new([(c / n - 0.5) * s for c, n, s in zip(spot, counts, size)])
                    grid[i, j] = seen[spot]
            for i in range(counts[u]):
                for j in range(counts[v]):
                    work.faces.new([grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]])
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    rng = np.random.default_rng(seed)
    for vert in work.verts:
        vert.co += Vector(rng.normal(0, 0.0012, 3))
    data = bpy.data.meshes.new("sewn")
    work.to_mesh(data)
    work.free()
    thing = bpy.data.objects.new("sewn", data)
    scene.collection.objects.link(thing)
    seams = thing.vertex_groups.new(name="seams")
    for vert in data.vertices:
        ends = sum(abs(abs(c) - s / 2) < 0.006 for c, s in zip(vert.co, size))
        if ends >= 3:
            seams.add([vert.index], 1, "REPLACE")
    puff = thing.modifiers.new("cloth", "CLOTH")
    puff.settings.quality = 8
    puff.settings.mass = 0.25
    puff.settings.tension_stiffness = puff.settings.compression_stiffness = 26
    puff.settings.bending_stiffness = 0.12
    puff.settings.use_pressure = True
    puff.settings.uniform_pressure_force = plump
    puff.settings.shrink_min = -0.055
    puff.settings.vertex_group_mass = "seams"
    puff.settings.effector_weights.gravity = 0
    puff.collision_settings.use_collision = False
    puff.point_cache.frame_end = 45
    for frame in range(1, 40):
        scene.frame_set(frame)
    smooth = thing.modifiers.new("fine", "SUBSURF")
    smooth.levels = smooth.render_levels = 1
    bpy.context.view_layer.update()
    result = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(thing)
    scene.frame_set(1)
    points = np.zeros(len(result.vertices) * 3, "f4")
    result.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    # The folds are the point; the size is the couch's. The thin way keeps a little of its belly.
    grown = points.max(0) - points.min(0)
    want = np.array([s * (1.42 if s == min(size) else 1.03) for s in size])
    points = (points - (points.max(0) + points.min(0)) / 2) * (want / grown)
    result.vertices.foreach_set("co", points.ravel().astype("f4"))
    result.update()
    _cushions[key] = result
    return result


def cushion(size, at, mat, seed=1, plump=3.0, pitch=0.0, yaw=0.0, roll=0.0, triangles=1900, seam=True):
    data = sewn((size[0], size[2], size[1]), seed, plump).copy()
    data.transform(Matrix.Translation(place(at_origin(at))) @ turned(pitch, yaw, roll))
    thing = bpy.data.objects.new("cushion", data)
    scene.collection.objects.link(thing)
    thin = thing.modifiers.new("thin", "DECIMATE")
    thin.ratio = min(1, triangles / (len(data.polygons) * 2))
    bpy.context.view_layer.update()
    final = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(thing)
    return keep(bpy.data.objects.new("cushion", final), mat, True, 80)


def pad(size, at, mat, bevel, puff=0.012, cuts=8, **turn):
    """Upholstery over a frame: a rounded box whose faces swell a little."""
    work = bmesh.new()
    bmesh.ops.create_cube(work, size=1)
    bmesh.ops.scale(work, vec=(size[0], size[2], size[1]), verts=work.verts)
    bmesh.ops.bevel(work, geom=work.edges[:], offset=bevel, segments=4, profile=0.5, affect="EDGES")
    big = [f for f in work.faces if f.calc_area() > 0.25 * max(f.calc_area() for f in work.faces)]
    edges = list({e for f in big for e in f.edges})
    bmesh.ops.subdivide_edges(work, edges=edges, cuts=cuts, use_grid_fill=True)
    half = (size[0] / 2, size[2] / 2, size[1] / 2)
    for vert in work.verts:
        k = [min(1, abs(c) / h) for c, h in zip(vert.co, half)]
        axis = max(range(3), key=lambda i: k[i])
        others = [i for i in range(3) if i != axis]
        swell = math.prod(1 - k[i] ** 4 for i in others)
        vert.co[axis] += math.copysign(puff * swell, vert.co[axis])
    data = bpy.data.meshes.new("pad")
    work.transform(Matrix.Translation(place(at_origin(at))) @ turned(turn.get("pitch", 0), turn.get("yaw", 0), turn.get("roll", 0)))
    work.to_mesh(data)
    work.free()
    return keep(bpy.data.objects.new("pad", data), mat, True, 70)


# ----- The couch, and what flies with it -----
def couch():
    global group, origin
    group, origin = "couch", COUCH
    red, deep, brass = cloth(RED), cloth("#7d0b1d"), paint(BRASS, 0.25, 0.8)
    for x in (-1.22, 1.22):
        for z in (-0.36, 0.38):
            lathe([(0, 0.0), (0.017, 0.0), (0.03, 0.13), (0, 0.13)], (x, 0.02, z), timber(WALNUT, 1), 14)
    pad((2.5, 0.2, 0.86), (0, 0.23, 0), deep, 0.03, 0.006)
    for i, x in enumerate(SEATS):
        cushion((0.72, 0.17, 0.78), (x, 0.395, 0.07), red, 3 + i, 1.5)
        cushion((0.72, 0.53, 0.17), (x, 0.735, -0.27), red, 11 + i, 1.5, pitch=0.17)
    pad((2.6, 0.84, 0.13), (0, 0.6, -0.42), deep, 0.05, 0.012, pitch=0.1)
    pad((ARM_WIDE, ARM_HIGH - 0.14, 0.92), (-ARM, 0.14 + (ARM_HIGH - 0.14) / 2, 0), red, 0.07, 0.014)
    # Piping where the panels meet.
    for side in (-1, 1):
        x, w, high = side * ARM, ARM_WIDE / 2 - 0.02, ARM_HIGH - (0.02 if side < 0 else 0.095)
        for z in (0.452,):
            tube([(x - w, 0.17, z), (x - w, high - 0.03, z), (x - w + 0.03, high, z), (x + w - 0.03, high, z), (x + w, high - 0.03, z), (x + w, 0.17, z)], 0.0065, deep)
    tube([(-1.08, 0.325, 0.435), (1.08, 0.325, 0.435)], 0.006, deep)
    # The right arm is a box with its top off.
    top, dark = ARM_HIGH - 0.075, paint("#23262e", 0.4)
    pad((ARM_WIDE, top - 0.14, 0.92), (ARM, 0.14 + (top - 0.14) / 2, 0), red, 0.026, 0.008)
    pad((ARM_WIDE, 0.075, 0.12), (ARM, ARM_HIGH - 0.0375, 0.4), red, 0.028, 0.002, 2)
    pad((ARM_WIDE, 0.075, 0.26), (ARM, ARM_HIGH - 0.0375, -0.33), red, 0.028, 0.002, 2)
    for side in (-1, 1):
        box((0.018, 0.068, LID_LONG), (ARM + side * (ARM_WIDE / 2 - 0.009), ARM_HIGH - 0.041, LID_Z), deep, 0.004)
    box((ARM_WIDE - 0.034, 0.012, LID_LONG), (ARM, top + 0.002, LID_Z), dark, 0.002)
    lathe([(0.1, 0), (0.098, 0.014), (0.08, 0.018), (0.076, 0.004)], (ARM, top + 0.006, 0.25), brass, 32)
    for x in (-0.115, 0.115):
        for z in (-0.17, 0.05, 0.33):
            lathe([(0, 0.004), (0.006, 0.003), (0.007, 0)], (ARM + x, top + 0.008, z), brass, 10)
    cushion((0.4, 0.4, 0.12), (-0.98, 0.64, -0.03), cloth(MUSTARD, 1.6), 31, 1.5, yaw=0.5, roll=-0.35, pitch=-0.1, triangles=900)
    # A knitted throw over the left arm.
    points, faces, rows, cols = [], [], 30, 22
    for i in range(rows + 1):
        t = i / rows * 1.2 - 0.6
        for j in range(cols + 1):
            z = -0.2 + 0.5 * j / cols + 0.012 * math.sin(i * 0.8)
            wide, high = ARM_WIDE / 2 + 0.02, ARM_HIGH + 0.018
            if abs(t) < 0.11:
                x, y = t / 0.11 * (wide - 0.035), high
            else:
                k = min(1, (abs(t) - 0.11) / 0.07)
                x, y = math.copysign(wide - 0.035 * (1 - math.sin(k * math.pi / 2)), t), high - 0.035 * (1 - math.cos(k * math.pi / 2)) - max(0, abs(t) - 0.18)
            ripple = 0.007 * math.sin(j * 1.15 + i * 0.1) * min(1, max(0, abs(t) - 0.1) * 6)
            points.append((-ARM + x + math.copysign(ripple, x), y, z))
    faces = [[i * (cols + 1) + j, i * (cols + 1) + j + 1, (i + 1) * (cols + 1) + j + 1, (i + 1) * (cols + 1) + j] for i in range(rows) for j in range(cols)]
    throw = sheet("throw", points, faces, striped(), True, None, 80)
    thick = throw.modifiers.new("thick", "SOLIDIFY")
    thick.thickness, thick.offset = 0.008, 0
    # Rug: a launch pad to anyone who looks twice.
    rx, rz, rug_at = RUG
    n, rings = 72, 7
    around = [(math.cos(i / n * 2 * math.pi), math.sin(i / n * 2 * math.pi)) for i in range(n)]
    points, faces = [(0, 0.022, rug_at)], [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
    for k in range(1, 5):
        points += [(c * rx * k / 4, 0.022, rug_at + s * rz * k / 4) for c, s in around]
    for k in range(3):
        faces += [[1 + k * n + i, 1 + k * n + (i + 1) % n, 1 + (k + 1) * n + (i + 1) % n, 1 + (k + 1) * n + i] for i in range(n)]
    sheet("rug", points, faces, rug(), True, (0, 1, 0))
    hull = [(1, 0.022), (1.002, 0.004), (0.995, -0.09), (0.86, -0.17), (0.5, -0.32), (0, -0.34)]
    points, faces = [], []
    for k, y in hull:
        points += [(c * rx * k, y, rug_at + s * rz * k) for c, s in around]
    for k in range(len(hull) - 1):
        faces += [[k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i] for i in range(n)]
    sheet("hull", points, faces, paint("#8d929c", 0.45), True, None, 25)
    # The lamp, and the table with the mug.
    lx, ly, lz = (a - b for a, b in zip(LAMP, COUCH))
    lathe([(0, 0), (0.17, 0), (0.165, 0.018), (0.05, 0.03), (0.02, 0.06), (0, 0.06)], (lx, 0.024, lz - 0.05), brass, 36)
    tube([(lx, 0.05, lz - 0.05), (lx, 0.9, lz - 0.05), (lx, 1.5, lz - 0.035), (lx, 1.62, lz), (lx, 1.78, lz)], 0.012, brass, 10)
    lathe([(0.205, -0.135), (0.142, 0.135), (0.139, 0.135), (0.201, -0.135), (0.205, -0.135)], (lx, ly, lz), glow("#ffd9a0", 1.15), 40)
    for y, r in ((-0.135, 0.205), (0.135, 0.142)):
        tube([(lx + math.cos(i / 32 * 2 * math.pi) * r, ly + y, lz + math.sin(i / 32 * 2 * math.pi) * r) for i in range(32)], 0.004, brass, 4, True)
    tx, tz = -1.72, -0.1
    for a in (0.5, 2.6, 4.7):
        tube([(tx + math.cos(a) * 0.2, 0.02, tz + math.sin(a) * 0.2), (tx + math.cos(a) * 0.1, 0.475, tz + math.sin(a) * 0.1)], 0.013, timber(WALNUT, 1), 10)
    lathe([(0, 0.47), (0.24, 0.47), (0.26, 0.482), (0.26, 0.492), (0.25, 0.5), (0, 0.5)], (tx, 0, tz), timber("#8c5833", 0), 44)
    lathe([(0, 0.502), (0.034, 0.502), (0.04, 0.512), (0.042, 0.592), (0.038, 0.594), (0.036, 0.52), (0, 0.518)], (tx + 0.09, 0, tz + 0.06), paint(CREAM, 0.25, 0.6), 28)
    lathe([(0, 0.578), (0.037, 0.578)], (tx + 0.09, 0, tz + 0.06), paint("#3a1f12", 0.2, 0.6), 24)
    tube([(tx + 0.09, 0.578 - 0.03 + 0.024 * math.cos(a), tz + 0.1 + 0.026 * math.sin(a)) for a in np.linspace(0, math.pi, 9)], 0.006, paint(CREAM, 0.25, 0.6), 8)
    for (w, h, d, dx, y, dz, code, turn) in ((0.15, 0.028, 0.21, -0.07, 0.516, -0.05, TEAL, 0.1), (0.14, 0.024, 0.2, -0.065, 0.543, -0.045, ORANGE, -0.18)):
        box((w, h, d), (tx + dx, y, tz + dz), paint(code, 0.5), 0.003, yaw=turn)
        box((w - 0.004, h - 0.008, d - 0.006), (tx + dx + 0.004, y, tz + dz), paint("#f1ead8", 0.8), 0.001, yaw=turn)
    # Its top, hinged at the outer edge. It is lit on its own, as if open.
    group = "lid"
    pad((ARM_WIDE, 0.07, LID_LONG), (ARM, ARM_HIGH - 0.035, LID_Z), red, 0.027, 0.002, 6)
    for i in range(12):
        long = (LID_LONG - 0.08) / 12
        box((ARM_WIDE - 0.07, 0.005, long), (ARM, ARM_HIGH - 0.0747, LID_Z - LID_LONG / 2 + 0.04 + long * (i + 0.5)), paint("#f5bd1e" if i % 2 else "#1d1a18", 0.45), 0)
    origin = (0.0, 0.0, 0.0)


def striped():
    def build(nodes, links, skin):
        where, split, wave = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeValToRGB")
        links.new(where.outputs["Position"], split.inputs[0])
        scale = nodes.new("ShaderNodeMath")
        scale.operation, scale.inputs[1].default_value = "MULTIPLY_ADD", -4.2
        scale.inputs[2].default_value = -4.2 * (COUCH[2] - 0.3) % 1
        part = nodes.new("ShaderNodeMath")
        part.operation = "FRACT"
        links.new(split.outputs["Y"], scale.inputs[0])
        links.new(scale.outputs[0], part.inputs[0])
        ramp = wave.color_ramp
        ramp.interpolation = "CONSTANT"
        ramp.elements[0].color, ramp.elements[1].position, ramp.elements[1].color = tone(CREAM), 0.28, tone(ORANGE)
        for at, code in ((0.42, MUSTARD), (0.56, TEAL), (0.72, CREAM)):
            ramp.elements.new(at).color = tone(code)
        links.new(part.outputs[0], wave.inputs[0])
        knit, bump = nodes.new("ShaderNodeTexWave"), nodes.new("ShaderNodeBump")
        knit.inputs["Scale"].default_value, knit.inputs["Distortion"].default_value = 60, 1.5
        links.new(where.outputs["Position"], knit.inputs["Vector"])
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.7, 0.004
        links.new(knit.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs[0], skin.inputs["Normal"])
        links.new(wave.outputs[0], skin.inputs["Base Color"])
        skin.inputs["Roughness"].default_value = 0.95
    return material("throw", build)


def rug():
    tones = ("#a3302a", CREAM, "#1f7f88", "#e3a42f", "#a3302a", CREAM, "#df5530")

    def build(nodes, links, skin):
        where, shift, far, ramp = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeMapping"), nodes.new("ShaderNodeVectorMath"), nodes.new("ShaderNodeValToRGB")
        centre = place((COUCH[0], 0.022, COUCH[2] + RUG[2]))
        shift.vector_type = "POINT"
        shift.inputs["Location"].default_value = (-centre[0] / RUG[0], -centre[1] / RUG[1], 0)
        shift.inputs["Scale"].default_value = (1 / RUG[0], 1 / RUG[1], 0)
        far.operation = "LENGTH"
        wobble, push = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeMath")
        wobble.inputs["Scale"].default_value = 90
        push.operation, push.inputs[1].default_value = "MULTIPLY_ADD", 0.012
        links.new(where.outputs["Position"], shift.inputs[0])
        links.new(shift.outputs[0], far.inputs[0])
        links.new(where.outputs["Position"], wobble.inputs["Vector"])
        links.new(wobble.outputs["Fac"], push.inputs[0])
        links.new(far.outputs["Value"], push.inputs[2])
        links.new(push.outputs[0], ramp.inputs[0])
        strip = ramp.color_ramp
        strip.interpolation = "CONSTANT"
        strip.elements[0].color, strip.elements[1].position, strip.elements[1].color = tone(tones[0]), 1 / 7 + 0.006, tone(tones[1])
        for i, code in enumerate(tones[2:], 2):
            strip.elements.new(i / 7 + 0.006).color = tone(code)
        pile, bump, shade = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeBump"), nodes.new("ShaderNodeMix")
        pile.inputs["Scale"].default_value, pile.inputs["Detail"].default_value = 150, 3
        links.new(where.outputs["Position"], pile.inputs["Vector"])
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.9, 0.01
        links.new(pile.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs[0], skin.inputs["Normal"])
        shade.data_type, shade.blend_type = "RGBA", "MULTIPLY"
        shade.inputs["Factor"].default_value = 0.45
        links.new(ramp.outputs[0], shade.inputs["A"])
        links.new(pile.outputs["Fac"], shade.inputs["B"])
        gain = nodes.new("ShaderNodeBrightContrast")
        gain.inputs["Bright"].default_value = 0.0
        links.new(shade.outputs["Result"], gain.inputs[0])
        links.new(gain.outputs[0], skin.inputs["Base Color"])
        skin.inputs["Roughness"].default_value = 1
    return material("rug", build)


# ----- The room -----
def panel(name, a, b, y0, y1, facing, mat, long=0.0):
    """A flat piece of wall from a to b (x, z), with its picture running on along the wall."""
    points = [(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])]
    thing = sheet(name, points, [[0, 1, 2, 3]], mat, False, facing)
    wide = math.dist(a, b)
    uv = thing.data.uv_layers.new(name="tile")
    for loop in thing.data.loops:
        p = thing.data.vertices[loop.vertex_index].co
        along = math.dist((-p.x, -p.y), a)
        # Someone in the room sees the wall run from their left to their right.
        uv.data[loop.index].uv = ((long + (along if reads_right(a, b, facing) else wide - along)) / 1.5, (p.z - 0.95) / 2.05)
    return thing


def reads_right(a, b, facing):
    right = (-facing[2], facing[0])  # to the right of someone looking at the wall
    return (b[0] - a[0]) * right[0] + (b[1] - a[1]) * right[1] > 0


def shell():
    global group
    group = "walls"
    papered = picture("paper", stuff.paper())
    wz, ww = WINDOW["z"], WINDOW["wide"]
    low, high = WINDOW["y"] - WINDOW["high"] / 2, WINDOW["y"] + WINDOW["high"] / 2
    runs = [((-HALF, 0), (-HALF, DEPTH), 0.95, HIGH, (1, 0, 0)), ((-HALF, DEPTH), (HALF, DEPTH), 0.95, HIGH, (0, 0, -1)),
            ((HALF, 0), (HALF, wz - ww / 2), 0.95, HIGH, (-1, 0, 0)), ((HALF, wz + ww / 2), (HALF, DEPTH), 0.95, HIGH, (-1, 0, 0)), ((HALF, wz - ww / 2), (HALF, wz + ww / 2), high, HIGH, (-1, 0, 0)),
            ((-HALF, 0), (-DOOR / 2, 0), 0.95, HIGH, (0, 0, 1)), ((DOOR / 2, 0), (HALF, 0), 0.95, HIGH, (0, 0, 1)), ((-DOOR / 2, 0), (DOOR / 2, 0), DOOR_HIGH, HIGH, (0, 0, 1))]
    for i, (a, b, y0, y1, facing) in enumerate(runs):
        panel("wall", a, b, y0, y1, facing, papered, a[1] + a[0])
    group = "floor"
    oak = picture("oak", stuff.planks())
    points = [(-HALF - 0.1, 0, -0.4), (HALF + 0.1, 0, -0.4), (HALF + 0.1, 0, DEPTH + 0.1), (-HALF - 0.1, 0, DEPTH + 0.1)]
    floor = sheet("floor", points, [[0, 1, 2, 3]], oak, False, (0, 1, 0))
    uv = floor.data.uv_layers.new(name="tile")
    for loop in floor.data.loops:
        p = floor.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (-p.x / 2, -p.y / 2)
    group = "ceiling"
    points = [(-HALF, HIGH, 0), (HALF, HIGH, 0), (HALF, HIGH, DEPTH), (-HALF, HIGH, DEPTH)]
    sheet("ceiling", points, [[0, 1, 2, 3]], paint(CREAM, 0.9), False, (0, -1, 0))
    # The hub is through the doorway, not the garden: no sun from there.
    for a, b in (((-3, -1.4), (3, -1.4)), ((3, -1.4), (3, -0.05)), ((-3, -1.4), (-3, -0.05))):
        sheet("hall", [(a[0], -0.2, a[1]), (b[0], -0.2, b[1]), (b[0], 4, b[1]), (a[0], 4, a[1])], [[0, 1, 2, 3]], paint(CREAM, 0.9), False, (0, 0, 1))


def moulded(a, b, facing, mat_rail, mat_board):
    """Wainscot along one wall: skirting, raised walnut panels and a rail."""
    along = np.array([b[0] - a[0], b[1] - a[1]], float)
    long = float(np.hypot(*along))
    along /= long
    across = np.array([facing[0], facing[2]], float)
    # A left-handed turn that lays the game's x along the wall.
    yaw = math.atan2(-along[1], along[0])
    middle = (np.array(a) + np.array(b)) / 2

    def put(size, at, y, out, mat, bevel):
        spot = np.array(a) + along * at + across * out
        box((size[0], size[1], size[2]), (spot[0], y, spot[1]), mat, bevel, 2, yaw=yaw)
    put((long, 0.95, 0.012), long / 2, 0.475, 0.006, mat_board, 0)
    put((long, 0.13, 0.03), long / 2, 0.065, 0.015, mat_rail, 0.008)
    put((long, 0.05, 0.045), long / 2, 0.965, 0.022, mat_rail, 0.012)
    count = max(1, round(long / 0.62))
    wide = long / count
    for i in range(count):
        if wide < 0.2:
            continue
        spot = wide * (i + 0.5)
        put((wide - 0.13, 0.6, 0.014), spot, 0.54, 0.014, mat_board, 0.012)
        for dy in (-0.33, 0.33):
            put((wide - 0.07, 0.022, 0.022), spot, 0.54 + dy, 0.017, mat_board, 0.007)
        for dx in (-1, 1):
            put((0.022, 0.68, 0.022), spot + dx * (wide / 2 - 0.046), 0.54, 0.017, mat_board, 0.007)
    return middle


def trims():
    cream, boards = paint(CREAM, 0.45, 0.4), timber(WALNUT, 1)
    wz, ww = WINDOW["z"], WINDOW["wide"]
    low, high = WINDOW["y"] - WINDOW["high"] / 2, WINDOW["y"] + WINDOW["high"] / 2
    for a, b, facing in (((-HALF, 0), (-HALF, DEPTH), (1, 0, 0)), ((-HALF, DEPTH), (HALF, DEPTH), (0, 0, -1)), ((HALF, 0), (HALF, DEPTH), (-1, 0, 0)), ((-HALF, 0), (-DOOR / 2 - 0.1, 0), (0, 0, 1)), ((DOOR / 2 + 0.1, 0), (HALF, 0), (0, 0, 1))):
        moulded(a, b, facing, cream, boards)
    for side in (-1, 1):
        box((0.12, DOOR_HIGH + 0.02, 0.1), (side * (DOOR / 2 + 0.06), DOOR_HIGH / 2, 0.02), boards, 0.012)
    box((DOOR + 0.3, 0.1, 0.13), (0, DOOR_HIGH + 0.05, 0.02), boards, 0.014)
    # Cornice.
    for size, at in (((0.06, 0.07, DEPTH), (-HALF + 0.03, HIGH - 0.035, DEPTH / 2)), ((0.06, 0.07, DEPTH), (HALF - 0.03, HIGH - 0.035, DEPTH / 2)), ((2 * HALF, 0.07, 0.06), (0, HIGH - 0.035, DEPTH - 0.03)), ((2 * HALF, 0.07, 0.06), (0, HIGH - 0.035, 0.03))):
        box(size, at, cream, 0.025, 3)
    # Window: a deep frame, a cross of bars and a sill.
    for y, t, d in ((low, 0.07, 0.17), (high, 0.07, 0.13), (WINDOW["y"], 0.035, 0.05)):
        box((d, t, ww + (0.14 if t > 0.05 else 0)), (HALF - (0.03 if t > 0.05 else -0.03), y, wz), cream, 0.01)
    for z, t, d in ((wz - ww / 2, 0.07, 0.13), (wz + ww / 2, 0.07, 0.13), (wz, 0.035, 0.05)):
        box((d, WINDOW["high"], t), (HALF - (0.03 if t > 0.05 else -0.03), WINDOW["y"], z), cream, 0.01)
    for z in (wz - ww / 2, wz + ww / 2):
        box((0.3, WINDOW["high"], 0.02), (HALF + 0.15, WINDOW["y"], z), cream, 0)
    box((0.3, 0.02, ww), (HALF + 0.15, low, wz), cream, 0)
    brass = paint(BRASS, 0.25, 0.8)
    rod = (HALF - 0.13, high + 0.17)
    tube([(rod[0], rod[1], wz - ww / 2 - 0.45), (rod[0], rod[1], wz + ww / 2 + 0.45)], 0.014, brass, 10)
    for z in (wz - ww / 2 - 0.47, wz + ww / 2 + 0.47):
        lathe([(0, -0.03), (0.026, -0.015), (0.03, 0.0), (0.026, 0.015), (0, 0.03)], (rod[0], rod[1], z), brass, 14)
    linen = cloth("#c96a2c", 1.3, 0.5)
    for side in (-1, 1):
        points, faces, rows, cols = [], [], 16, 58
        for i in range(rows + 1):
            v = i / rows
            y = low - 0.62 + (rod[1] + 0.02 - low + 0.62) * v
            gather = 0.72 + 0.28 * abs(v - 0.42) * 2 if v < 0.42 else 0.72 + 0.28 * min(1, (v - 0.42) * 2.4)
            for j in range(cols + 1):
                u = j / cols
                fold = math.sin(u * 2 * math.pi * 8 + 0.5 * math.sin(v * 3 + u * 5)) * (0.022 + 0.022 * (1 - v))
                points.append((rod[0] + fold, y, wz + side * (ww / 2 + 0.4 - u * 0.62 * gather)))
        faces = [[i * (cols + 1) + j, i * (cols + 1) + j + 1, (i + 1) * (cols + 1) + j + 1, (i + 1) * (cols + 1) + j] for i in range(rows) for j in range(cols)]
        hung = sheet("curtain", points, faces, linen, True, (-1, 0, 0), 80)
        hung.modifiers.new("thick", "SOLIDIFY").thickness = 0.004
        points = [(rod[0] - 0.055 * math.cos(a), low - 0.62 + (rod[1] + 0.64 - low) * 0.42 + 0.02 * math.sin(a * 0.5), wz + side * (ww / 2 + 0.4 - 0.225 + 0.235 * math.sin(a))) for a in np.linspace(-math.pi / 2, math.pi / 2, 13)]
        tube(points, 0.012, brass, 8)


def furniture():
    global origin
    brass, d = paint(BRASS, 0.25, 0.8), DEPTH
    teak, pale = timber(WALNUT, 0), timber("#93602f", 0)
    # The low sideboard under the TV.
    origin = (TV_AT[0], 0, d - 0.28)
    for y in (0.2, 0.6):
        box((3.2, 0.028, 0.44), (0, y, 0), teak, 0.008)
    for x in (-1.586, 1.586):
        box((0.028, 0.4, 0.44), (x, 0.4, 0), teak, 0.008)
    box((3.16, 0.38, 0.02), (0, 0.4, 0.2), teak, 0)
    for i, x in enumerate((-1.18, -0.394, 0.394, 1.18)):
        if i in (0, 3):
            for k in range(26):  # sliding doors with reeded fronts
                box((0.022, 0.365, 0.016), (x - 0.37 + 0.0295 * (k + 0.5), 0.4, -0.19), pale, 0.006, 1)
            box((0.77, 0.365, 0.01), (x, 0.4, -0.18), pale, 0)
        else:
            for y in (0.31, 0.49):
                box((0.765, 0.172, 0.02), (x, y, -0.195), pale, 0.006)
                lathe([(0, -0.016), (0.012, -0.014), (0.016, 0), (0.012, 0.014), (0, 0.016)], (x, y, -0.215), brass, 14)
    for x in (-1.42, 1.42):
        for z in (-0.15, 0.15):
            tube([(x * 1.03, 0.0, z * 1.15), (x, 0.19, z)], 0.015, timber(WALNUT, 1), 10)
    # A record player with its lid up and a sleeve leaning behind it.
    box((0.44, 0.1, 0.34), (-1.32, 0.664, 0), paint(ORANGE, 0.35, 0.5), 0.016, 3)
    box((0.42, 0.012, 0.32), (-1.32, 0.716, 0), paint(CREAM, 0.4), 0.004)
    lathe([(0, 0.0), (0.142, 0.0), (0.142, 0.007), (0, 0.007)], (-1.36, 0.722, 0), paint("#101013", 0.18, 0.8), 48)
    lathe([(0, 0.0), (0.046, 0.0), (0.046, 0.001), (0, 0.001)], (-1.36, 0.7295, 0), paint(MUSTARD, 0.5), 28)
    tube([(-1.15, 0.74, 0.11), (-1.155, 0.748, -0.02), (-1.25, 0.735, -0.075)], 0.005, brass, 8)
    lathe([(0, 0), (0.018, 0), (0.018, 0.03), (0, 0.03)], (-1.15, 0.72, 0.11), brass, 16)
    # The model rocket.
    rx = 1.42
    lathe([(0, 0), (0.026, 0), (0.05, 0.07), (0.058, 0.15), (0.052, 0.24), (0.034, 0.31)], (rx, 0.7, 0), paint(CREAM, 0.25, 0.6), 28)
    lathe([(0.034, 0.31), (0.018, 0.36), (0.004, 0.4), (0, 0.44)], (rx, 0.7, 0), paint(RED, 0.25, 0.6), 24)
    lathe([(0.0585, 0.142), (0.06, 0.15), (0.0575, 0.17)], (rx, 0.7, 0), paint(RED, 0.25, 0.6), 28)
    for a in (0.5, 0.5 + 2.094, 0.5 + 4.189):
        c, s = math.cos(a), math.sin(a)
        sheet("fin", [(rx + c * r + s * t, 0.7 + y, s * r - c * t) for t in (-0.004, 0.004) for r, y in ((0.03, 0.03), (0.1, -0.05), (0.104, 0.0), (0.05, 0.11))], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], paint(RED, 0.25, 0.6))
    lathe([(0, 0), (0.07, 0), (0.06, 0.02), (0.014, 0.026), (0.012, 0.1), (0, 0.1)], (rx, 0.614, 0), brass, 24)
    origin = (0.0, 0.0, 0.0)
    box((TV_SIZE[0] + 0.1, TV_SIZE[1] + 0.1, 0.09), (TV_AT[0], TV_AT[1], d - 0.055), paint("#131418", 0.3, 0.6), 0.014, 3)
    box((TV_SIZE[0] + 0.004, TV_SIZE[1] + 0.004, 0.004), (TV_AT[0], TV_AT[1], d - 0.101), paint("#050506", 0.2), 0)
    # Left wall: books, a globe and a sunburst clock.
    rng = np.random.default_rng(12)
    origin = (-HALF + 0.19, 0, 6.35)
    for y in (0.16, 0.56, 0.98, 1.4, 1.84):
        box((0.32, 0.03, 1.5), (0, y, 0), timber(WALNUT, 2), 0.006)
    for z in (-0.765, 0.765):
        box((0.32, 1.86, 0.03), (0, 0.93, z), timber(WALNUT, 1), 0.006)
    box((0.012, 1.7, 1.52), (-0.155, 1.0, 0), timber("#50301c", 2), 0)
    tones = [paint(c, 0.6, 0.25) for c in (RED, TEAL, MUSTARD, CREAM, "#4b4978", ORANGE, "#5d7a4c", "#2a4a63", "#8c3b4a")]
    foil = paint("#d8b25c", 0.3, 0.7)
    for y in (0.175, 0.575, 0.995, 1.415):
        z = -0.735
        while z < 0.66:
            thick, tall, deep = 0.018 + rng.random() * 0.036, 0.22 + rng.random() * 0.13, 0.17 + rng.random() * 0.06
            if rng.random() < 0.1:
                z += 0.07
                continue
            lean = 0.0
            cover = tones[int(rng.integers(len(tones)))]
            box((deep, tall, thick), (0.12 - deep / 2, y + tall / 2, z + thick / 2), cover, 0.004, 1, pitch=lean)
            if rng.random() < 0.6:
                for k in ((0.2, 0.26), (0.78,))[int(rng.integers(2))]:
                    box((0.002, 0.007, thick * 0.96), (0.1205, y + tall * k, z + thick / 2), foil, 0)
            z += thick + 0.002
    lathe([(0, 0), (0.075, 0), (0.07, 0.012), (0.014, 0.022), (0.012, 0.05), (0, 0.05)], (0.02, 1.855, -0.35), brass, 28)
    globe((0.02, 2.05, -0.35), 0.135)
    tube([(0.02, 2.05 + 0.15 * math.cos(a), -0.35 + 0.15 * math.sin(a)) for a in np.linspace(0.35, math.pi + 0.35, 20)], 0.005, brass, 8)
    lathe([(0, 0), (0.05, 0.0), (0.075, 0.06), (0.05, 0.17), (0.025, 0.21), (0.032, 0.24), (0.027, 0.24), (0.02, 0.21), (0, 0.2)], (0.02, 1.855, 0.32), paint("#e8dcbb", 0.3, 0.5), 30)
    lathe([(0, 0), (0.035, 0.0), (0.045, 0.08), (0.03, 0.12), (0, 0.12)], (0.03, 1.855, 0.5), paint(TEAL, 0.3, 0.5), 26)
    origin = (-HALF + 0.03, 2.05, 2.7)
    for i in range(16):
        a = i / 16 * 2 * math.pi
        far = 0.42 if i % 2 else 0.3
        tube([(0.01, math.cos(a) * 0.12, math.sin(a) * 0.12), (0.01, math.cos(a) * far, math.sin(a) * far)], 0.006, brass, 8)
        ball((0.01, math.cos(a) * far, math.sin(a) * far), 0.018 if i % 2 else 0.012, brass, 10)
    ball((0, 0, 0), 0.14, timber("#8c5833", 2), 28, (0.3, 1, 1))
    ball((0.004, 0, 0), 0.115, paint(CREAM, 0.3), 28, (0.36, 1, 1))
    box((0.006, 0.075, 0.009), (0.047, 0.03, 0), paint("#1a1614", 0.4), 0.002)
    box((0.006, 0.009, 0.055), (0.049, 0.0, 0.022), paint("#1a1614", 0.4), 0.002)
    origin = (0.0, 0.0, 0.0)
    frame((-HALF + 0.03, 1.85, 4.2), (1, 0, 0), (0.6, 0.8), planet_print())
    frame((2.45, 1.85, d - 0.03), (0, 0, -1), (0.6, 0.8), moon_print())
    frame((-2.6, 1.8, 0.03), (0, 0, 1), (0.8, 0.6), hills_print())
    plant((3.42, 0, 7.45), 1.25, 15, "#3f7f43", 1)
    plant((-3.4, 0, 0.75), 0.9, 9, "#5b8c46", 2)
    # Under the rug: the bay the couch goes up from. It is its own light.
    rx, rz, at = RUG
    n = 56
    ring = lambda k, i: (COUCH[0] + math.cos(i / n * 2 * math.pi) * rx * k, 0.012, COUCH[2] + at + math.sin(i / n * 2 * math.pi) * rz * k)
    sheet("bay", [ring(0.9, i) for i in range(n)], [list(range(n))], glow("#14161f", 1), False, (0, 1, 0))
    for kind, code in ((0, "#f5bd1e"), (1, "#1a1817")):
        faces, points = [], []
        for i in range(kind, n, 2):
            faces.append([len(points) + k for k in range(4)])
            points += [ring(0.9, i), ring(0.985, i), ring(0.985, i + 1), ring(0.9, i + 1)]
        sheet("stripes", points, faces, glow(code, 0.7), False, (0, 1, 0))


def ball(at, radius, mat, steps=20, stretch=(1, 1, 1)):
    work = bmesh.new()
    bmesh.ops.create_uvsphere(work, u_segments=steps, v_segments=max(6, steps // 2), radius=radius)
    bmesh.ops.scale(work, vec=(stretch[0], stretch[2], stretch[1]), verts=work.verts)
    work.transform(Matrix.Translation(place(at_origin(at))))
    data = bpy.data.meshes.new("ball")
    work.to_mesh(data)
    work.free()
    return keep(bpy.data.objects.new("ball", data), mat, True, 80)


def globe(at, radius):
    def build(nodes, links, skin):
        where, noise, ramp = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeValToRGB")
        noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 9, 5
        links.new(where.outputs["Position"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], ramp.inputs[0])
        strip = ramp.color_ramp
        strip.interpolation = "CONSTANT"
        strip.elements[0].color, strip.elements[1].position, strip.elements[1].color = tone("#3b7fb5"), 0.52, tone("#c9b064")
        strip.elements.new(0.58).color = tone("#6fa35c")
        links.new(ramp.outputs[0], skin.inputs["Base Color"])
        skin.inputs["Roughness"].default_value = 0.2
    ball(at, radius, material("globe", build), 30)


def frame(at, facing, size, art):
    """A picture on a wall, in a slim walnut frame with a cream mount."""
    yaw = math.atan2(facing[0], facing[2])
    right = np.array([math.cos(yaw), 0, -math.sin(yaw)])
    out = np.array(facing, float)

    def spot(x, y, z):
        return tuple(np.array(at) + right * x + np.array([0, y, 0]) + out * z)
    w, h = size
    for dx in (-1, 1):
        box((0.03, h + 0.06, 0.035), spot(dx * (w / 2 + 0.015), 0, 0), timber(WALNUT, 1), 0.006, yaw=yaw)
    for dy in (-1, 1):
        box((w, 0.03, 0.035), spot(0, dy * (h / 2 + 0.015), 0), timber(WALNUT, 0), 0.006, yaw=yaw)
    box((w, h, 0.006), spot(0, 0, 0), paint(CREAM, 0.7), 0, yaw=yaw)
    thing = sheet("art", [spot(x * (w / 2 - 0.05), y * (h / 2 - 0.05), 0.0045) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [[0, 1, 2, 3]], art, False, facing)
    uv = thing.data.uv_layers.new(name="tile")
    for loop in thing.data.loops:
        p = thing.data.vertices[loop.vertex_index].co
        local = np.array([-p.x, p.z, -p.y]) - np.array(at)
        # Seen from the room, the picture's right is the wall's left.
        uv.data[loop.index].uv = (0.5 - float(local @ right) / (w - 0.1), 0.5 + local[1] / (h - 0.1))


def poster(key, w, h, draw_it):
    from PIL import Image, ImageDraw
    over = 3
    image = Image.new("RGB", (w * over, h * over))
    draw_it(ImageDraw.Draw(image), w * over, h * over)
    return picture(key, np.asarray(image.resize((w, h), Image.LANCZOS)) / 255)


def bands(d, w, h, codes):
    for i, code in enumerate(codes):
        d.rectangle([0, h * i / len(codes), w, h * (i + 1) / len(codes) + 1], fill=code)


def planet_print():
    def draw(d, w, h):
        d.rectangle([0, 0, w, h], fill="#1d2a4a")
        rng = np.random.default_rng(3)
        for _ in range(60):
            x, y, r = rng.random() * w, rng.random() * h, 1 + rng.random() * 4
            d.ellipse([x - r, y - r, x + r, y + r], fill="#e8dcbb")
        x, y, r = w * 0.5, h * 0.42, w * 0.27
        for i in range(9):
            y0, y1 = y - r + 2 * r * i / 9, y - r + 2 * r * (i + 1) / 9
            for line in range(int(y0), int(y1)):
                half = math.sqrt(max(0, r * r - (line - y) ** 2))
                d.line([(x - half, line), (x + half, line)], fill=(ORANGE, MUSTARD)[i % 2])
        d.arc([x - r * 1.7, y - r * 0.42, x + r * 1.7, y + r * 0.42], -20, 200, fill="#e8dcbb", width=int(r * 0.13))
        d.rectangle([0, h * 0.83, w, h], fill=ORANGE)
        d.rectangle([w * 0.1, h * 0.88, w * 0.9, h * 0.905], fill="#1d2a4a")
        d.rectangle([w * 0.1, h * 0.935, w * 0.62, h * 0.95], fill="#1d2a4a")
    return poster("planet print", 512, 717, draw)


def moon_print():
    def draw(d, w, h):
        bands(d, w, h * 0.8, ("#2b1f4d", "#4a2a5e", "#7a3560", "#a84a56", "#d0694a", "#e59a55"))
        d.ellipse([w * 0.28, h * 0.12, w * 0.66, h * 0.12 + w * 0.38], fill="#f1e6cc")
        for x, y, r in ((0.4, 0.2, 0.045), (0.53, 0.27, 0.06), (0.42, 0.32, 0.03)):
            d.ellipse([w * (x - r), h * y - w * r, w * (x + r), h * y + w * r], fill="#dccba8")
        for k, code in ((0, "#6d5a86"), (1, "#4b3a68"), (2, "#2a2145")):
            points = [(w * i / 40, h * (0.66 + k * 0.1 + 0.035 * math.sin(i * 0.33 + k * 2) + 0.02 * math.sin(i * 0.8 + k))) for i in range(41)]
            d.polygon(points + [(w, h), (0, h)], fill=code)
    return poster("moon print", 512, 717, draw)


def hills_print():
    def draw(d, w, h):
        bands(d, w, h * 0.7, ("#f1dcae", "#f0c987", "#eaa865"))
        d.ellipse([w * 0.6, h * 0.16, w * 0.6 + h * 0.3, h * 0.46], fill=ORANGE)
        for k, code in ((0, "#86a07a"), (1, "#4f7f73"), (2, "#25505a")):
            points = [(w * i / 40, h * (0.5 + k * 0.15 + 0.06 * math.sin(i * 0.22 + k * 2.4) + 0.02 * math.sin(i * 0.7))) for i in range(41)]
            d.polygon(points + [(w, h), (0, h)], fill=code)
    return poster("hills print", 717, 512, draw)


def plant(at, size, leaves, code, seed):
    rng = np.random.default_rng(seed)
    pot = [(0, 0), (0.12, 0), (0.17, 0.27), (0.185, 0.28), (0.185, 0.32), (0.165, 0.32), (0.155, 0.27), (0, 0.27)]
    lathe([(r * size, y * size) for r, y in pot], at, paint("#c9683f", 0.7), 36)

    def build(nodes, links, skin):
        skin.inputs["Base Color"].default_value = tone(code)
        skin.inputs["Roughness"].default_value = 0.35
        skin.inputs["Transmission Weight"].default_value = 0.0
    green = material("leaf " + code, build)
    for i in range(leaves):
        a, reach, high = i * 2.4 + rng.random() * 0.4, 0.28 + rng.random() * 0.34, 0.55 + rng.random() * 0.75
        points, faces, rows, cols = [], [], 12, 6
        for r in range(rows + 1):
            t = r / rows
            wide = 0.115 * math.sin(math.pi * min(1, max(0, (t - 0.18) / 0.82)) ** 0.8) + 0.004
            out, up = reach * t * t + 0.02, 0.24 + high * math.sin(t * 2) * 0.8
            for c in range(cols + 1):
                v = c / cols * 2 - 1
                notch = 1 - 0.16 * (abs(v) > 0.6) * (r % 2)
                side, dip = wide * v * notch, 0.035 * abs(v) ** 1.5 - 0.012 * math.sin(r * 2.2) * abs(v)
                points.append((at[0] + size * (math.cos(a) * out - math.sin(a) * side), at[1] + size * (up + dip * (wide * 8)), at[2] + size * (math.sin(a) * out + math.cos(a) * side)))
        faces = [[r * (cols + 1) + c, r * (cols + 1) + c + 1, (r + 1) * (cols + 1) + c + 1, (r + 1) * (cols + 1) + c] for r in range(rows) for c in range(cols)]
        leaf = sheet("leaf", points, faces, green, True, (0, 1, 0), 80)
        leaf.modifiers.new("thick", "SOLIDIFY").thickness = 0.003


# ----- Light -----
def lamp(kind, at, power, tint, size=0.1, toward=None, **more):
    data = bpy.data.lights.new("lamp", kind)
    data.energy, data.color = power, tint
    if kind == "AREA":
        data.shape, data.size, data.size_y = "RECTANGLE", *size
    elif kind == "SUN":
        data.angle = size
    else:
        data.shadow_soft_size = size
    thing = bpy.data.objects.new("lamp", data)
    thing.location = place(at)
    if toward is not None:
        thing.rotation_euler = (place(toward) - place(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(thing)
    return thing


def light():
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes["Background"]
    sky.inputs[0].default_value, sky.inputs[1].default_value = (0.55, 0.7, 1, 1), 0.7
    lamp("POINT", (LAMP[0], LAMP[1] - 0.03, LAMP[2]), 62, (1, 0.64, 0.34), 0.06)
    # A low sun through the window, across the floor to the couch's right.
    lamp("SUN", (9, 5, 3), 5.5, (1, 0.8, 0.56), 0.012, (9 - 0.78, 5 - 0.52, 3 + 0.34))
    lamp("AREA", (HALF + 0.35, WINDOW["y"], WINDOW["z"]), 95, (0.8, 0.88, 1), (2.2, 1.3), (0, 1.0, WINDOW["z"]))
    # The hall behind the doorway, the TV's own glow, and a little everywhere: this is a room to see in.
    lamp("AREA", (0, 1.7, -0.5), 26, (1, 0.9, 0.76), (2.1, 2.6), (0, 1.4, 4))
    lamp("AREA", (TV_AT[0], TV_AT[1], DEPTH - 0.16), 9, (0.62, 0.5, 1), TV_SIZE, (TV_AT[0], 1.2, 0))
    lamp("AREA", (0, HIGH - 0.06, 4.2), 60, (1, 0.93, 0.84), (7, 7.6), (0, 0, 4.2))


# ----- Unwrapping, baking and writing -----
def joined(name):
    """Everything of one group as one object, with its modifiers done."""
    things = GROUPS[name]
    for thing in things:
        if thing.modifiers:
            data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            thing.modifiers.clear()
            thing.data = data
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        if "tile" not in thing.data.uv_layers:
            thing.data.uv_layers.new(name="tile")
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    if len(things) > 1:
        bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    whole.name = whole.data.name = name
    whole.data.uv_layers.new(name="bake")
    whole.data.uv_layers.active = whole.data.uv_layers["bake"]
    GROUPS[name] = [whole]
    return whole


def unwrap(things, margin, angle=62):
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
        for layer in thing.data.uv_layers:
            layer.active = layer.name == "bake"
    bpy.context.view_layer.objects.active = things[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.3, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    # Nobody looks at the hull for long: it gives most of its room to the cushions.
    for thing in things:
        plain = [i for i, m in enumerate(thing.data.materials) if m.name.startswith("paint #8d929c")]
        if plain:
            work = bmesh.from_edit_mesh(thing.data)
            layer = work.loops.layers.uv["bake"]
            for face in work.faces:
                if face.material_index in plain:
                    for loop in face.loops:
                        loop[layer].uv *= 0.3
            bmesh.update_edit_mesh(thing.data)
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method="CONCAVE" if not DRAFT else "AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(name, things, size, samples, light_only=False):
    start = time.time()
    size = size // 4 if DRAFT else size
    samples = 24 if DRAFT else samples
    image = bpy.data.images.new("bake " + name, size, size, float_buffer=True, alpha=True)
    image.generated_color = (0, 0, 0, 0)
    for mat in {m for thing in things for m in thing.data.materials}:
        node = mat.node_tree.nodes.get("bake") or mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.name, node.image = "bake", image
        mat.node_tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    scene.cycles.samples = samples
    settings = scene.render.bake
    settings.margin, settings.margin_type = max(3, size // 170), "EXTEND"
    if light_only:
        settings.use_pass_direct, settings.use_pass_indirect, settings.use_pass_color = True, True, False
        bpy.ops.object.bake(type="DIFFUSE", use_clear=True)
    else:
        settings.use_pass_direct = settings.use_pass_indirect = settings.use_pass_diffuse = settings.use_pass_glossy = settings.use_pass_emit = settings.use_pass_transmission = True
        bpy.ops.object.bake(type="COMBINED", use_clear=True)
    pixels = np.empty(size * size * 4, "f4")
    image.pixels.foreach_get(pixels)
    print("baked", name, size, samples, round(time.time() - start), "s", flush=True)
    return pixels.reshape(size, size, 4)[::-1, :, :3]


def shoulder(x):
    """Lifts the middle and rolls the brightest off, so a lamp stays a lamp."""
    x = np.maximum(0, x)
    return np.where(x < 0.6, x, 0.6 + 0.4 * (1 - np.exp(-(x - 0.6) / 0.4)))


def calm(pixels):
    """Takes the last grain out of a light map."""
    for axis in (0, 1):
        pixels = (np.roll(pixels, 1, axis) + 2 * pixels + np.roll(pixels, -1, axis)) / 4
    return pixels


def save(name, pixels, quality=88):
    from PIL import Image
    image = Image.fromarray((np.clip(pixels, 0, 1) * 255 + 0.5).astype("u1"))
    image.save(OUT / f"{name}.webp", quality=quality, method=6)
    print(name, image.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def look(name, eye, to, wide=75):
    data = bpy.data.cameras.new(name)
    data.angle, data.clip_start = math.radians(wide), 0.02
    thing = bpy.data.objects.new(name, data)
    thing.location = place(eye)
    thing.rotation_euler = (place(to) - place(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(thing)
    scene.camera = thing
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = str(OUT / f"look-{name}.png")
    bpy.ops.render.render(write_still=True)


def main():
    global group
    couch()
    shell()
    group = "things"
    trims()
    furniture()
    light()
    if LOOK:
        # The game's picture is left-handed; Blender's is turned back by looking from the same place.
        look("door", (0.3, 1.65, 1.1), (-0.2, 1.0, 6))
        look("seat", (COUCH[0] + 0.74, 1.2, COUCH[2] + 0.02), (0.2, 1.3, 8))
        look("couch", (1.6, 1.5, 6.6), (-0.7, 0.45, 4.0), 60)
        if "--only" in sys.argv:
            return
    names = ("walls", "floor", "things", "couch", "lid")
    whole = {name: joined(name) for name in names}
    whole["couch"].data.transform(Matrix.Translation(-place(COUCH)))
    whole["couch"].location = place(COUCH)
    hinge = (COUCH[0] + ARM + ARM_WIDE / 2, ARM_HIGH, COUCH[2] + LID_Z)
    whole["lid"].data.transform(Matrix.Translation(-place(hinge)))
    whole["lid"].location = place(hinge)
    unwrap([whole["walls"], whole["floor"]], 0.004, 80)
    unwrap([whole["things"]], 0.0012)
    unwrap([whole["couch"], whole["lid"]], 0.0014)
    for thing in whole.values():
        print(thing.name, sum(len(p.vertices) - 2 for p in thing.data.polygons), "triangles")
    # The lid is lit in the open air, standing up from the arm; the couch is lit with it gone.
    whole["lid"].hide_render = True
    lit = bake("things", [whole["things"]], 2048, 110)
    save("space-couch-things", stuff.display(shoulder(lit * 1.25)))
    red = bake("couch", [whole["couch"]], 2048, 110)
    whole["lid"].hide_render = False
    whole["lid"].location = place((hinge[0] + 0.35, hinge[1] + 0.5, hinge[2]))
    bpy.context.view_layer.update()
    top = bake("lid", [whole["lid"]], 2048, 110)
    red = np.where(top.max(-1, keepdims=True) > 0, top, red)
    whole["lid"].location = place(hinge)
    save("space-couch-couch", stuff.display(shoulder(red * 1.25)))
    whole["lid"].hide_render = True
    flat = bake("light", [whole["walls"], whole["floor"]], 1024, 500, True)
    # Half of what a picture can hold is full light: the game doubles it back.
    save("space-couch-light", stuff.display(np.clip(calm(flat.astype("f4")) * 1.25, 0, 3)) / 2, 92)
    save("space-couch-paper", stuff.paper())
    save("space-couch-oak", stuff.planks())
    bpy.ops.object.select_all(action="DESELECT")
    for thing in whole.values():
        thing.select_set(True)
        thing.data.materials.clear()
        for layer in list(thing.data.uv_layers):
            if layer.name not in ("tile", "bake") or (layer.name == "tile" and thing.name in ("things", "couch", "lid")):
                thing.data.uv_layers.remove(layer)
    bpy.ops.export_scene.gltf(filepath=str(OUT / "space-couch.glb"), export_format="GLB", use_selection=True, export_materials="NONE", export_yup=True, export_apply=True, export_texcoords=True, export_normals=True, export_animations=False)
    print("space-couch.glb", (OUT / "space-couch.glb").stat().st_size // 1024, "KB")


main()
