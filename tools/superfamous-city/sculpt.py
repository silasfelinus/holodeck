"""What plain boxes and balls cannot show, modelled in Blender: the great cat, the
doughnut, the hero of the park, lucky cats, wool, trees and the cafe's furniture.

A model faces north (+Y) and stands on the ground, in metres. Each is a list of
painted pieces; `models` puts one wherever the plan has a place for it.
"""
import math

import bmesh
import bpy
import mathutils
import numpy as np

V = mathutils.Vector


def aim(way):
    return V(way).to_track_quat("-Z", "Y").to_euler()


def hexed(color):
    return tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))


def shade(color, k):
    c = np.array(hexed(color)) * k if k <= 1 else 1 - (1 - np.array(hexed(color))) / k
    return "#%02x%02x%02x" % tuple(np.clip(np.round(c * 255), 0, 255).astype(int))


class Model:
    """Pieces of one thing, each with a paint, made with Blender's own tools and cut down to size."""

    def __init__(self):
        self.pieces = []

    def keep(self, thing, color, glow=False, triangles=None, smooth=40):
        view = bpy.context.view_layer
        view.update()
        if triangles:
            count = sum(len(p.vertices) - 2 for p in thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh().polygons)
            if count > triangles:
                thin = thing.modifiers.new("thin", "DECIMATE"); thin.ratio = triangles / count
        made = thing.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = bpy.data.meshes.new_from_object(made)
        mesh.transform(thing.matrix_world)
        if thing.matrix_world.determinant() < 0:
            mesh.flip_normals()
        b = bmesh.new(); b.from_mesh(mesh); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(mesh); b.free()
        for p in mesh.polygons:
            p.use_smooth = True
        mesh.set_sharp_from_angle(angle=math.radians(smooth))
        points, normals, faces, known = [], [], [], {}
        for tri in mesh.polygons:
            row = []
            for loop in tri.loop_indices:
                v, n = mesh.loops[loop].vertex_index, mesh.corner_normals[loop].vector
                key = (v, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if key not in known:
                    known[key] = len(points); points.append(mesh.vertices[v].co[:]); normals.append(n[:])
                row.append(known[key])
            faces.append(row)
        self.pieces.append((np.array(points), np.array(normals), np.array(faces), color, glow))
        bpy.data.objects.remove(thing)

    # --- the pieces ---
    def ball(self, at, size, color, glow=False, turn=(0, 0, 0), detail=3, warp=None, **more):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=0.5, location=at, rotation=turn, scale=size)
        thing = bpy.context.object
        if warp:
            for v in thing.data.vertices:
                v.co = V(warp(*v.co))
        self.keep(thing, color, glow, **more)

    def box(self, at, size, color, glow=False, turn=(0, 0, 0), bevel=0.0, cuts=2, **more):
        bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=turn)
        thing = bpy.context.object; thing.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        if bevel:
            m = thing.modifiers.new("soft", "BEVEL"); m.width, m.segments = bevel, cuts
        self.keep(thing, color, glow, **more)

    def tube(self, points, radius, color, glow=False, sides=2, smooth=60, closed=False, steps=4, **more):
        """A pipe through these points; radius may be one number or one for each."""
        line = bpy.data.curves.new("line", "CURVE"); line.dimensions, line.bevel_depth, line.bevel_resolution, line.use_fill_caps, line.resolution_u = "3D", 1, sides, True, steps
        path = line.splines.new("BEZIER"); path.bezier_points.add(len(points) - 1); path.use_cyclic_u = closed
        for i, (p, q) in enumerate(zip(path.bezier_points, points)):
            p.co, p.handle_left_type, p.handle_right_type = q, "AUTO", "AUTO"
            p.radius = radius[i] if hasattr(radius, "__len__") else radius
        thing = bpy.data.objects.new("line", line); bpy.context.scene.collection.objects.link(thing)
        self.keep(thing, color, glow, smooth=smooth, **more)

    def lathe(self, outline, color, at=(0, 0, 0), glow=False, around=16, wave=None, **more):
        """A shape turned on its axis from (radius, height) points. `wave(angle, i)` moves a ring's points outward and up."""
        points, faces = [], []
        for i, (r, z) in enumerate(outline):
            for k in range(around):
                a = k / around * math.tau; dr, dz = wave(a, i) if wave else (0, 0)
                points.append((at[0] + math.sin(a) * (r + dr), at[1] + math.cos(a) * (r + dr), at[2] + z + dz))
        for i in range(len(outline) - 1):
            for k in range(around):
                a, b = i * around + k, i * around + (k + 1) % around
                faces.append((b, a, a + around, b + around))
        mesh = bpy.data.meshes.new("lathe"); mesh.from_pydata(points, [], faces)
        b = bmesh.new(); b.from_mesh(mesh); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(mesh); b.free()
        thing = bpy.data.objects.new("lathe", mesh); bpy.context.scene.collection.objects.link(thing)
        self.keep(thing, color, glow, **more)

    def blob(self, balls, color, size=0.12, triangles=None, **more):
        """Balls that run into one another, as clay would: (place, radius) or (place, radius, stretch)."""
        clay = bpy.data.metaballs.new("clay"); clay.resolution = clay.render_resolution = size; clay.threshold = 0.6
        for at, r, *stretch in balls:
            e = clay.elements.new(type="ELLIPSOID"); e.co, e.radius, e.stiffness = at, r * 1.32, 2
            e.size_x, e.size_y, e.size_z = stretch[0] if stretch else (1, 1, 1)
        thing = bpy.data.objects.new("clay", clay); bpy.context.scene.collection.objects.link(thing)
        bpy.context.view_layer.update()
        mesh = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(thing); bpy.data.metaballs.remove(clay)
        solid = bpy.data.objects.new("clay", mesh); bpy.context.scene.collection.objects.link(solid)
        self.keep(solid, color, triangles=triangles, smooth=80, **more)

    def ear(self, at, wide, tall, deep, color, inner, lean=0.0, turn=0.0):
        """A cat's ear: a rounded point, hollow at the front."""
        for scale, forward, paint in ((1, 0, color), (0.68, deep * 0.32, inner)):
            r = [(-0.5, 0), (-0.42, 0.42), (-0.2, 0.84), (0, 1), (0.2, 0.84), (0.42, 0.42), (0.5, 0)]
            points = [(x * wide * scale, y, z * tall * scale) for y in (-deep / 2 * scale, deep / 2 * scale * 0.4) for x, z in r]
            n = len(r); faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i + 1, i, i + n, i + n + 1) for i in range(n - 1)] + [(0, n - 1, 2 * n - 1, n)]
            mesh = bpy.data.meshes.new("ear"); mesh.from_pydata(points, [], faces); b = bmesh.new(); b.from_mesh(mesh); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(mesh); b.free()
            thing = bpy.data.objects.new("ear", mesh); bpy.context.scene.collection.objects.link(thing)
            thing.location, thing.rotation_euler = V(at) + V((0, forward, 0.03 * tall)), (0, lean, turn)
            soft = thing.modifiers.new("soft", "BEVEL"); soft.width, soft.segments, soft.limit_method = min(wide, deep) * 0.16, 2, "NONE"
            self.keep(thing, paint, triangles=90, smooth=60)


def cat_head(p):
    m, fur = Model(), p["color"]
    dark, cream = shade(fur, 0.72), "#ffe9cf"
    # Head, cheeks and brow in one, seventeen metres across.
    m.blob([((0, 0, 7), 7.4, (1.1, 1, 0.92)), ((-4.3, 2.0, 4.6), 3.9), ((4.3, 2.0, 4.6), 3.9), ((0, 0.4, 10.4), 4.6, (1.35, 1, 0.8)), ((0, -1.4, 3.4), 5.4, (1.2, 1, 0.7))], fur, 0.8, 1900)
    for s in (-1, 1):
        m.ball((s * 1.75, 6.9, 3.7), (4.3, 3.0, 3.3), cream, detail=3, triangles=200)
        m.ear((s * 5.0, -0.3, 11.2), 6.0, 7.4, 3.0, fur, "#ff9fb8", lean=s * 0.26, turn=s * -0.22)
        # Goggles rather than a mask: a rim, a lens with light behind it, a slit.
        ring = [(s * 3.6 + math.sin(a) * 2.75, 6.5 + math.cos(a * 1.0) * 0.0 - abs(math.sin(a)) * 0.35 * (1 if math.sin(a) * s > 0 else 0), 7.4 + math.cos(a) * 2.6) for a in np.linspace(0, math.tau, 13)[:-1]]
        m.tube(ring, 0.52, "#5a2ad0", closed=True, steps=2, sides=2)
        m.ball((s * 3.6, 6.15, 7.4), (5.1, 1.7, 4.9), "#8dffb0", True, detail=3, triangles=180)
        m.ball((s * 3.45, 6.92, 7.4), (0.85, 0.7, 3.9), "#160a2a", detail=2)
        m.ball((s * 3.05, 7.05, 8.7), (0.7, 0.3, 0.7), "#ffffff", True, detail=1)
        for k, drop in ((0, 0.9), (1, 0.0), (2, -1.0)):
            m.tube([(s * 3.2, 7.6, 3.9 + drop * 0.35), (s * 6.8, 8.4, 4.2 + drop * 0.9), (s * 11.2, 7.4, 4.0 + drop * 1.9)], [0.13, 0.11, 0.03], "#ffffff", True, sides=0, steps=3)
        # Stripes on the cheeks and the brow.
        for k in range(3):
            m.tube([(s * 8.0, 0.9 - k * 0.2, 4.4 + k * 1.7), (s * 7.6, 2.8, 4.9 + k * 1.55)], [0.12, 0.42], dark, sides=1, steps=2)
    m.tube([(-0.9, 6.95, 7.6), (0, 7.25, 7.9), (0.9, 6.95, 7.6)], 0.42, "#5a2ad0", sides=1)
    m.tube([(-6.1, 5.0, 7.7), (-8.5, 0.5, 7.9), (-6.0, -5.9, 8.0), (0, -7.8, 8.1), (6.0, -5.9, 8.0), (8.5, 0.5, 7.9), (6.1, 5.0, 7.7)], 0.55, "#3c1a9a", sides=1, steps=3)
    for x in (-1.5, 0, 1.5):
        m.tube([(x * 0.9, 4.6, 11.7), (x * 1.15, 2.3, 13.5)], [0.42, 0.14], dark, sides=1, steps=2)
    m.ball((0, 8.35, 4.75), (1.9, 1.1, 1.25), "#ff5f8a", detail=2, warp=lambda x, y, z: (x * (1 + z * 0.9), y, z))
    m.tube([(-1.9, 8.0, 2.75), (-0.95, 8.45, 2.45), (0, 8.2, 3.35), (0.95, 8.45, 2.45), (1.9, 8.0, 2.75)], 0.13, "#5a1a2a", sides=1, steps=4)
    m.lathe([(7.4, -0.1), (8.3, 0.3), (8.3, 1.4), (7.5, 1.8)], "#e8303f", around=26)
    m.ball((0, 8.3, 0.6), (2.3, 1.6, 2.3), "#ffd23f", True, detail=2)
    return m


def lucky_cat(p):
    m, fur = Model(), p["color"]
    m.lathe([(0, 0), (1.05, 0), (1.05, 0.5), (0.86, 0.62), (0, 0.62)], "#c02a4a", around=18, smooth=30)
    m.blob([((0, 0, 1.35), 0.95, (1, 0.9, 1)), ((0, 0.05, 3.0), 0.92, (1.12, 0.95, 0.9)), ((-0.42, 0.5, 0.85), 0.42), ((0.42, 0.5, 0.85), 0.42), ((-0.4, 0.75, 2.75), 0.32), ((0.4, 0.75, 2.75), 0.32)], fur, 0.2, 620)
    for s in (-1, 1):
        m.ear((s * 0.52, 0, 3.55), 0.62, 0.72, 0.36, fur, "#ff9fb8", lean=s * 0.22)
        m.tube([(s * 0.52, 0.86, 3.12), (s * 0.36, 0.95, 3.22), (s * 0.2, 0.92, 3.12)], 0.05, "#1a1030", sides=1, steps=3)
    m.blob([((1.0, 0.15, 2.4), 0.34), ((1.16, 0.25, 2.95), 0.34), ((1.12, 0.42, 3.5), 0.42)], fur, 0.16, 180)
    m.blob([((-0.75, 0.55, 1.6), 0.34), ((-0.35, 0.85, 1.35), 0.34)], fur, 0.16, 120)
    m.ball((0, 1.0, 2.86), (0.17, 0.12, 0.12), "#ff5f8a", detail=1)
    m.lathe([(0.74, 2.05), (0.88, 2.12), (0.88, 2.28), (0.74, 2.35)], "#ff3b5c", around=18)
    m.ball((0, 0.92, 2.06), (0.42, 0.42, 0.42), "#ffd23f", True, detail=2)
    m.ball((-0.1, 1.02, 1.2), (0.95, 0.2, 1.25), "#ffd23f", detail=2, turn=(0.1, 0.12, 0))
    return m


def doughnut(p):
    m, big = Model(), p["size"]
    # The dough stands upright, facing north and south, risen unevenly; icing runs on both sides.
    def ring(radius, tube, squeeze, wave, color, side=0, around=44, cut=12):
        points, faces = [], []
        for i in range(around):
            a = i / around * math.tau
            for k in range(cut):
                e = k / cut * math.tau if not side else (k / (cut - 1) - 0.5) * math.pi * wave[2](a) + math.pi / 2 * side
                r = radius + math.cos(e) * tube * (1 + wave[0] * math.sin(a * 3 + 1))
                points.append((math.cos(a) * r, math.sin(e) * tube * squeeze, math.sin(a) * r))
            for k in range(cut if not side else cut - 1):
                b, c = i * cut + k, i * cut + (k + 1) % cut; n = ((i + 1) % around) * cut
                faces.append((b, c, n + (k + 1) % cut, n + k))
        mesh = bpy.data.meshes.new("ring"); mesh.from_pydata(points, [], faces); b = bmesh.new(); b.from_mesh(mesh); bmesh.ops.recalc_face_normals(b, faces=b.faces)
        if side and sum(f.normal.y * side for f in b.faces) < 0:
            bmesh.ops.reverse_faces(b, faces=b.faces)
        b.to_mesh(mesh); b.free()
        thing = bpy.data.objects.new("ring", mesh); bpy.context.scene.collection.objects.link(thing)
        m.keep(thing, color, smooth=80)
    ring(big, 2.0, 0.95, (0.05,), "#d9924e")
    for s in (-1, 1):
        ring(big, 2.14, 0.97, (0.05, 0, lambda a: 0.82 + 0.13 * math.sin(a * 7 + s) + 0.09 * math.sin(a * 13)), p["color"], s, 64, 9)
    roll = np.random.default_rng(4)
    for i in range(54):
        a, e, s = roll.uniform(0, math.tau), roll.uniform(-0.75, 0.75), 1 if i % 2 else -1
        r = big + math.sin(e) * 2.2; at = V((math.cos(a) * r, s * math.cos(e) * 2.13, math.sin(a) * r)); t = roll.uniform(0, math.tau)
        way = V((math.cos(t), s * -0.3 * math.sin(e) * math.cos(t - a), math.sin(t))) * 0.42
        m.tube([at - way, at + way], 0.13, ("#ffd23f", "#5fe0e6", "#ffffff", "#7dff6a", "#ff7a3d")[i % 5], True, sides=0, steps=1)
    return m


def statue(p):
    m, bronze = Model(), p["color"]
    # Boots apart, fists on hips, chin up.
    body = [((0, 0, 3.6), 0.85, (1.1, 0.8, 1.3)), ((0, 0.06, 4.7), 1.05, (1.3, 0.85, 1)), ((-0.95, 0, 5.1), 0.55), ((0.95, 0, 5.1), 0.55), ((0, 0, 2.8), 0.75, (1.2, 0.85, 0.9)), ((0, 0, 5.75), 0.42)]
    for s in (-1, 1):
        body += [((s * (0.42 + k * 0.17), 0, 2.5 - k * 0.5), 0.52 - k * 0.035) for k in range(5)]
        body += [((s * 1.35, -0.05, 4.65), 0.4), ((s * 1.72, -0.05, 4.2), 0.36), ((s * 1.5, 0.12, 3.75), 0.33), ((s * 1.1, 0.25, 3.35), 0.36)]
    m.blob(body, bronze, 0.24, 1300)
    m.blob([((0, 0.05, 6.6), 0.72, (0.95, 1, 1.1)), ((0, 0.4, 6.3), 0.42)], bronze, 0.16, 300)
    for s in (-1, 1):
        m.ear((s * 0.42, 0, 7.1), 0.46, 0.62, 0.26, bronze, shade(bronze, 0.8), lean=s * 0.18)
        m.box((s * 1.12, 0.12, 0.18), (0.62, 1.15, 0.42), shade(bronze, 0.8), bevel=0.12)
    m.box((0, 0.72, 4.75), (0.85, 0.12, 0.75), "#ff5a52", turn=(0, math.pi / 4, 0), bevel=0.04)
    # The cape, always in a wind of its own.
    points, faces, n, h = [], [], 9, 8
    for k in range(h + 1):
        t = k / h
        for i in range(n + 1):
            u = i / n - 0.5
            points.append((u * (1.9 + t * 3.2) + t * t * 1.3, -0.62 - t * 1.0 - math.sin(u * 9 + t * 3) * 0.26 * t - t * t * 1.3, 5.45 - t * 4.9 + math.sin(u * 7) * 0.12 * t))
    for k in range(h):
        for i in range(n):
            a = k * (n + 1) + i; faces.append((a, a + 1, a + n + 2, a + n + 1))
    mesh = bpy.data.meshes.new("cape"); mesh.from_pydata(points, [], faces); thing = bpy.data.objects.new("cape", mesh); bpy.context.scene.collection.objects.link(thing)
    thick = thing.modifiers.new("thick", "SOLIDIFY"); thick.thickness = 0.09
    m.keep(thing, "#ff5a52", smooth=70)
    return m


def yarn(p):
    m, r = Model(), p["size"]
    m.ball((0, 0, 0), (r * 1.93, r * 1.93, r * 1.93), shade(p["color"], 0.86), detail=3)
    # Strands wound over it in a few directions, and one that has got away over the edge of the roof.
    for tilt, turn, count in ((0.3, 0.0, 6), (1.35, 0.8, 6), (0.95, 2.3, 5)):
        spin = mathutils.Euler((tilt, 0, turn)).to_matrix()
        for k in range(count):
            h = (k - (count - 1) / 2) * r * 0.17; ring = math.sqrt(max(0.1, r * r * 1.0 - h * h))
            m.tube([spin @ V((math.cos(a) * ring, math.sin(a) * ring, h)) for a in np.linspace(0, math.tau, 9)[:-1]], 0.36, p["color"] if (k + count) % 2 else shade(p["color"], 1.35), closed=True, sides=0, steps=3)
    m.tube([(r * 0.7, -r * 0.6, -3.4), (r * 1.0, -r * 1.0, -9.6), (r * 1.35, -r * 1.35, -9.9), (r * 1.62, -r * 1.5, -11.0), (r * 1.66, -r * 1.56, -17.0), (r * 1.6, -r * 1.7, -21.5)], 0.3, p["color"], sides=1, steps=4)
    return m


def tree(p):
    m, s = Model(), p["size"]
    m.tube([(0, 0, 0), (0.06 * s, 0.03 * s, 0.9 * s), (0, 0, 1.8 * s)], [0.2 * s, 0.13 * s, 0.1 * s], "#7a5138", sides=0, steps=1)
    roll = np.random.default_rng(int(abs(p["at"][0] * 97 + p["at"][2] * 13)) % 9999)
    lumps = [((0, 0, 2.45 * s), 1.02 * s)] + [((math.cos(a) * 0.72 * s, math.sin(a) * 0.72 * s, (2.2 + roll.uniform(-0.2, 0.55)) * s), roll.uniform(0.52, 0.74) * s) for a in np.arange(5) * math.tau / 5 + roll.uniform(0, 1)]
    m.blob(lumps, p["color"], 0.34 * s, 170 if s > 1.2 else 96)
    return m


def chair(p):
    m, c, iron = Model(), p["color"], "#3a2c48"
    # A bistro chair: bent iron, a round seat, a heart for a back.
    m.lathe([(0, 0.43), (0.2, 0.43), (0.225, 0.45), (0.2, 0.48), (0, 0.475)], c, around=14, smooth=50)
    for s in (-1, 1):
        m.tube([(s * 0.21, 0.2, 0), (s * 0.17, 0.15, 0.43)], 0.014, iron, sides=0, steps=1)
        m.tube([(s * 0.21, -0.23, 0), (s * 0.17, -0.17, 0.45), (s * 0.19, -0.22, 0.75), (s * 0.1, -0.25, 0.95), (0, -0.255, 0.98 - 0.05)], 0.014, iron, sides=0, steps=3)
        m.tube([(0, -0.235, 0.6), (s * 0.12, -0.245, 0.74), (s * 0.09, -0.25, 0.86), (0, -0.25, 0.8)], 0.012, c, sides=0, steps=3)
    return m


def table(p):
    m, r = Model(), p["size"] / 2
    m.lathe([(0, 0.0), (0.3, 0.0), (0.3, 0.03), (0.06, 0.09), (0.045, 0.3), (0.075, 0.36), (0.045, 0.42), (0.05, 0.66), (0.2, 0.7), (0, 0.7)], "#3a2c48", around=14)
    m.lathe([(0, 0.7), (r - 0.02, 0.7), (r, 0.73), (r - 0.02, 0.76), (0, 0.76)], p["color"], around=28, smooth=30)
    m.lathe([(r - 0.012, 0.712), (r + 0.012, 0.73), (r - 0.012, 0.755)], "#ffd23f", around=28)
    return m


def parasol(p):
    m, r = Model(), p["size"] / 2
    m.tube([(0, 0, 0), (0, 0, 1.0), (0, 0, 2.35)], 0.03, "#ffffff", sides=1, steps=1)
    # Eight panels, white and colour, with a scalloped edge that hangs.
    for k in range(8):
        points, faces = [], []
        for i, (t, z) in enumerate(((0.02, 2.34), (0.35, 2.2), (0.7, 1.98), (1, 1.72))):
            for j in range(5):
                a = (k + j / 4) * math.tau / 8; sag = math.sin(j / 4 * math.pi)
                points.append((math.sin(a) * r * t, math.cos(a) * r * t, z - sag * 0.05 * t))
        for j in range(5):
            a = (k + j / 4) * math.tau / 8; points.append((math.sin(a) * r * 1.0, math.cos(a) * r * 1.0, 1.72 - 0.05 * math.sin(j / 4 * math.pi) - 0.1 - 0.09 * math.sin(j / 4 * math.pi)))
        for i in range(4):
            for j in range(4):
                a = i * 5 + j; faces.append((a, a + 5, a + 6, a + 1))
        mesh = bpy.data.meshes.new("shade"); mesh.from_pydata(points, [], faces); thing = bpy.data.objects.new("shade", mesh); bpy.context.scene.collection.objects.link(thing)
        thick = thing.modifiers.new("thick", "SOLIDIFY"); thick.thickness = 0.02
        m.keep(thing, "#fff6ec" if k % 2 else p["color"], smooth=50)
    m.ball((0, 0, 2.38), (0.12, 0.12, 0.14), "#ffd23f", True, detail=1)
    return m


KINDS = {"cat-head": cat_head, "lucky-cat": lucky_cat, "doughnut": doughnut, "statue": statue, "yarn": yarn, "tree": tree, "chair": chair, "table": table, "parasol": parasol}


def square(at, half=113, edge=41):
    if max(abs(at[0]), abs(at[2])) > half:
        return "far"
    third = lambda v: 0 if v < -edge else 2 if v > edge else 1
    return "square-%d%d" % (third(at[0]), third(at[2]))


def models(places):
    """(square, body) for every place, in Blender's axes, with the same columns the plan's own parts have."""
    out = []
    for p in places:
        made = KINDS[p["kind"]](p)
        c, s = math.cos(-p["yaw"]), math.sin(-p["yaw"]); turn = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); at = np.array([p["at"][0], p["at"][2], p["at"][1]])
        points, normals, paint, faces, base = [], [], [], [], 0
        looks = []
        for co, no, tri, color, glow in made.pieces:
            points.append(co @ turn.T + at); normals.append(no @ turn.T); paint.append(np.tile(hexed(color), (len(co), 1))); faces.append(tri + base); base += len(co)
            looks.append(np.tile((0, 0, 4 if glow else 0, 0), (len(co), 1)))
        # The cafe's furniture is a piece of its own: nobody sees a chair leg from a rooftop.
        out.append(("cafe" if p["kind"] in ("chair", "table", "parasol") else square(p["at"]), dict(p=np.concatenate(points), n=np.concatenate(normals), c=np.concatenate(paint), f=np.concatenate(looks).astype("f8"), i=np.concatenate(faces))))
    return out
