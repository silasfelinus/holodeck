"""Blender from the game's side: metres, x to the right, y up, z toward the window.

Everything is made in code. `turn` puts what is made next at one of the room's
twelve sides, in that side's own terms: right, up, and out from the middle.
"""
import math

import bpy
import bmesh  # only there once bpy is
import numpy as np
from mathutils import Matrix, Vector, noise

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
FLIP = Matrix(((-1, 0, 0), (0, 0, -1), (0, 1, 0)))
GROUPS = {}
now = {"group": "things", "yaw": 0.0, "at": (0.0, 0.0, 0.0)}


def turn(yaw=0.0, at=(0.0, 0.0, 0.0)):
    now["yaw"], now["at"] = yaw, at


def into(group):
    now["group"] = group


def room(p):
    c, s = math.cos(now["yaw"]), math.sin(now["yaw"])
    x, y, z = now["at"]
    return (x + s * p[2] + c * p[0], y + p[1], z + c * p[2] - s * p[0])


def place(p):
    return Vector((-p[0], -p[2], p[1]))


def turned(pitch=0.0, yaw=0.0, roll=0.0):
    c, s = math.cos, math.sin
    yaw += now["yaw"]
    rx = Matrix(((1, 0, 0), (0, c(pitch), -s(pitch)), (0, s(pitch), c(pitch))))
    ry = Matrix(((c(yaw), 0, s(yaw)), (0, 1, 0), (-s(yaw), 0, c(yaw))))
    rz = Matrix(((c(roll), -s(roll), 0), (s(roll), c(roll), 0), (0, 0, 1)))
    return (FLIP @ (ry @ rx @ rz) @ FLIP.inverted()).to_4x4()


# ----- Color -----
def rgb(code):
    return np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def linear(x):
    x = np.asarray(x, dtype=float)
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def display(x):
    x = np.clip(x, 0, None)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def tone(code, k=1.0):
    return (*np.minimum(1, linear(rgb(code)) * k), 1)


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


def _mottle(nodes, links, skin, code, scale, dark, light, stretch=(1, 1, 1), detail=5, distort=0.0):
    where = nodes.new("ShaderNodeNewGeometry")
    mapping, grain = nodes.new("ShaderNodeMapping"), nodes.new("ShaderNodeTexNoise")
    mapping.inputs["Scale"].default_value = [scale * s for s in stretch]
    grain.inputs["Scale"].default_value, grain.inputs["Detail"].default_value, grain.inputs["Distortion"].default_value = 1, detail, distort
    # Along the side it belongs to, whichever way that side faces.
    squared = nodes.new("ShaderNodeMapping")
    squared.inputs["Rotation"].default_value = (0, 0, now["yaw"] - math.pi)
    links.new(where.outputs["Position"], squared.inputs["Vector"])
    links.new(squared.outputs[0], mapping.inputs["Vector"])
    links.new(mapping.outputs[0], grain.inputs["Vector"])
    ramp, mix = nodes.new("ShaderNodeMapRange"), nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.32, 0.68
    mix.inputs["A"].default_value, mix.inputs["B"].default_value = tone(code, dark), tone(code, light)
    links.new(grain.outputs["Fac"], ramp.inputs["Value"])
    links.new(ramp.outputs[0], mix.inputs["Factor"])
    links.new(mix.outputs["Result"], skin.inputs["Base Color"])
    return where, grain


def _dents(nodes, links, skin, where, scale, depth, strength=0.6, cells=False):
    marks = nodes.new("ShaderNodeTexVoronoi" if cells else "ShaderNodeTexNoise")
    marks.inputs["Scale"].default_value = scale
    links.new(where.outputs["Position"], marks.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = strength, depth
    links.new(marks.outputs["Distance" if cells else "Fac"], bump.inputs["Height"])
    links.new(bump.outputs[0], skin.inputs["Normal"])


def timber(code="#5a3a22", along="y", rough=0.5):
    """Carved wood: long grain, and the marks of the knife across it."""
    def build(nodes, links, skin):
        axis = {"x": (0.09, 1, 1), "y": (1, 1, 0.09), "z": (1, 0.09, 1)}[along]
        where, _ = _mottle(nodes, links, skin, code, 34, 0.42, 1.75, axis, 6, 0.7)
        _dents(nodes, links, skin, where, 38, 0.004, 0.55)
        skin.inputs["Roughness"].default_value = rough
        skin.inputs["Specular IOR Level"].default_value = 0.35
    return material(f"timber {code} {along} {rough} {0 if along == 'y' else round(now['yaw'], 3)}", build)


def clay(code, rough=0.65, lumps=30, light=1.3, dark=0.72):
    def build(nodes, links, skin):
        where, _ = _mottle(nodes, links, skin, code, 14, dark, light)
        _dents(nodes, links, skin, where, lumps, 0.004, 0.5)
        skin.inputs["Roughness"].default_value = rough
    return material(f"clay {code} {rough} {lumps} {light}", build)


def metal(code="#b08a3e", rough=0.34, dents=70):
    """Hammered: small flats all over, dull in the hollows."""
    def build(nodes, links, skin):
        where, _ = _mottle(nodes, links, skin, code, 22, 0.55, 1.45)
        _dents(nodes, links, skin, where, dents, 0.0025, 0.45, True)
        skin.inputs["Metallic"].default_value = 0.72
        skin.inputs["Roughness"].default_value = rough
    return material(f"metal {code} {rough} {dents}", build)


def felt(code, scale=1.0):
    def build(nodes, links, skin):
        where, _ = _mottle(nodes, links, skin, code, 60 * scale, 0.5, 1.6, (1, 1, 1), 8)
        _dents(nodes, links, skin, where, 240 * scale, 0.004, 0.8)
        skin.inputs["Roughness"].default_value = 0.95
        skin.inputs["Sheen Weight"].default_value = 0.4
    return material(f"felt {code} {scale}", build)


def glow(code, power=1.0):
    def build(nodes, links, skin):
        skin.inputs["Base Color"].default_value = (0, 0, 0, 1)
        skin.inputs["Emission Color"].default_value = tone(code)
        skin.inputs["Emission Strength"].default_value = power
    return material(f"glow {code} {power}", build)


# ----- Shapes -----
def keep(data, mat, smooth=True, angle=40, name="thing"):
    thing = bpy.data.objects.new(name, data) if not isinstance(data, bpy.types.Object) else data
    thing.data.materials.clear()
    thing.data.materials.append(mat)
    if thing.name not in scene.collection.objects:
        scene.collection.objects.link(thing)
    if smooth:
        thing.data.polygons.foreach_set("use_smooth", np.ones(len(thing.data.polygons), bool))
        thing.data.set_sharp_from_angle(angle=math.radians(angle))
    GROUPS.setdefault(now["group"], []).append(thing)
    return thing


def carved(work, much, seed):
    """Nothing here was made by a machine: every corner is a little off."""
    if much:
        for vert in work.verts:
            vert.co += noise.noise_vector(vert.co * 9 + Vector((seed, seed * 0.7, 0))) * much


def sheet(points, faces, mat, smooth=True, out=None, angle=40, wobble=0.0):
    data = bpy.data.meshes.new("sheet")
    data.from_pydata([place(room(p)) for p in points], [], faces)
    work = bmesh.new()
    work.from_mesh(data)
    bmesh.ops.remove_doubles(work, verts=work.verts, dist=1e-5)
    carved(work, wobble, 1.0)
    if out is None:
        bmesh.ops.recalc_face_normals(work, faces=work.faces)
    else:
        work.normal_update()
        c, s = math.cos(now["yaw"]), math.sin(now["yaw"])
        toward = FLIP @ Vector((s * out[2] + c * out[0], out[1], c * out[2] - s * out[0]))
        for face in work.faces:
            if face.normal.dot(toward) < 0:
                face.normal_flip()
    work.to_mesh(data)
    work.free()
    return keep(data, mat, smooth, angle)


_seed = [0]


def box(size, at, mat, bevel=0.006, steps=1, pitch=0.0, yaw=0.0, roll=0.0, wobble=0.003, open_back=False):
    _seed[0] += 1
    work = bmesh.new()
    bmesh.ops.create_cube(work, size=1)
    bmesh.ops.scale(work, vec=(size[0], size[2], size[1]), verts=work.verts)
    if open_back:
        # Nobody ever sees what stands against a wall.
        back = [f for f in work.faces if f.normal.y < -0.9]
        bmesh.ops.delete(work, geom=back, context="FACES_ONLY")
    if bevel:
        edges = [e for e in work.edges if len(e.link_faces) == 2]
        bmesh.ops.bevel(work, geom=edges, offset=min(bevel, min(size) * 0.45), segments=steps, profile=0.5, affect="EDGES")
    carved(work, wobble, _seed[0] * 3.1)
    work.transform(Matrix.Translation(place(room(at))) @ turned(pitch, yaw, roll))
    data = bpy.data.meshes.new("box")
    work.to_mesh(data)
    work.free()
    return keep(data, mat, True, 50)


def lathe(profile, at, mat, turns=24, angle=35, wobble=0.0, tilt=(0.0, 0.0), squash=1.0):
    """Turned on a wheel: (radius, height) pairs, bottom to top on the outside."""
    points, n = [], len(profile)
    tx, tz = tilt
    for i in range(turns):
        a = i / turns * 2 * math.pi
        for r, y in profile:
            x, z = math.cos(a) * r, math.sin(a) * r * squash
            points.append((at[0] + x + y * tx, at[1] + y - x * tx - z * tz, at[2] + z + y * tz))
    faces = [[i * n + k, i * n + k + 1, (i + 1) % turns * n + k + 1, (i + 1) % turns * n + k] for i in range(turns) for k in range(n - 1)]
    return sheet(points, faces, mat, True, None, angle, wobble)


def tube(points, radius, mat, sides=6, closed=False, thin=None):
    """A bent wire or a branch. `thin` is its radius at the far end."""
    pts = [Vector(p) for p in points]
    ring, faces, n = [], [], len(pts)
    up = Vector((0.13, 1, 0.21)).normalized()
    for i, p in enumerate(pts):
        ahead = (pts[(i + 1) % n] - pts[i - 1]) if closed else (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
        ahead.normalize()
        side = ahead.cross(up)
        side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
        over = side.cross(ahead)
        r = radius if thin is None else radius + (thin - radius) * i / max(1, n - 1)
        for k in range(sides):
            a = k / sides * 2 * math.pi
            ring.append(tuple(p + side * math.cos(a) * r + over * math.sin(a) * r))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        faces += [[i * sides + k, i * sides + (k + 1) % sides, j * sides + (k + 1) % sides, j * sides + k] for k in range(sides)]
    if not closed:
        faces += [list(range(sides)), [(n - 1) * sides + k for k in range(sides)][::-1]]
    return sheet(ring, faces, mat, True, None, 60)


def ball(at, radius, mat, steps=12, stretch=(1, 1, 1), wobble=0.0):
    rows = max(5, steps // 2 + 1)
    profile = [(math.sin(i / rows * math.pi) * radius * stretch[0], -math.cos(i / rows * math.pi) * radius * stretch[1]) for i in range(rows + 1)]
    return lathe(profile, at, mat, steps, 80, wobble, squash=stretch[2] / stretch[0])


def leaf(at, way, long, wide, mat, droop=0.35, folds=4):
    """One leaf of cut felt from `at` along `way` (x, z), hanging over as it goes."""
    d = Vector((way[0], 0, way[1]))
    d = d.normalized() if d.length else Vector((1, 0, 0))
    side, points = Vector((-d.z, 0, d.x)), []
    rise = way[2] if len(way) > 2 else 0.4
    for i in range(folds + 1):
        t = i / folds
        w = wide * math.sin(math.pi * min(1, t * 0.86 + 0.1)) ** 0.8 / 2
        mid = Vector(at) + d * long * t + Vector((0, long * (rise * t - (rise + droop) * t * t), 0))
        points += [tuple(mid - side * w + Vector((0, w * 0.35, 0))), tuple(mid), tuple(mid + side * w + Vector((0, w * 0.35, 0)))]
    faces = [[i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3] for i in range(folds) for k in range(2)]
    return sheet(points, faces, mat, True, (0, 1, 0), 80)


# ----- Joining, unwrapping, baking -----
def joined(name):
    things = GROUPS[name]
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    if len(things) > 1:
        bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    whole.name = whole.data.name = name
    whole.data.uv_layers.new(name="bake")
    GROUPS[name] = [whole]
    return whole


def unwrap(thing, margin, less=None, quick=False):
    """`less`: how much of its room in the picture a material gets, by the start of its name."""
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=margin, area_weight=0.3, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    if less:
        work = bmesh.from_edit_mesh(thing.data)
        layer = work.loops.layers.uv["bake"]
        for face in work.faces:
            k = less(thing.data.materials[face.material_index].name, face)
            if k != 1:
                for loop in face.loops:
                    loop[layer].uv *= k
        bmesh.update_edit_mesh(thing.data)
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method="AABB" if quick else "CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
