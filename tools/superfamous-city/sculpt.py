"""What plain boxes and balls cannot show, modelled in Blender: Slimmy on his tower,
the Eye, the Jaws, the lipstick, the founder and what was done to him, the lungs of
the city, Prime Cuts, and the Sommelier's furniture.

A model faces north (+Y) and stands on the ground, in metres. Each is a list of
painted pieces; `models` puts one wherever the plan has a place for it.
"""
import math

import bmesh
import bpy
import mathutils
import numpy as np

V = mathutils.Vector
# In the order of LOOKS in packages/superfamous/plan.ts.
PLAIN, GLOW, PLATE, FLESH, GOO, STONE = 0, 4, 7, 8, 9, 10
INK, BONE, BRASS, GILT, STEEL, RUST, GUM, SLIME = "#1d1226", "#f2e4c4", "#dba63a", "#ffcf5a", "#8a83a6", "#a5532e", "#e0607e", "#a6dd18"


def aim(way):
    return V(way).to_track_quat("-Z", "Y").to_euler()


def hexed(color):
    return tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))


def shade(color, k):
    c = np.array(hexed(color)) * k if k <= 1 else 1 - (1 - np.array(hexed(color))) / k
    return "#%02x%02x%02x" % tuple(np.clip(np.round(c * 255), 0, 255).astype(int))


class Model:
    """Pieces of one thing, each with a paint, made with Blender's own tools and cut down to size."""

    def __init__(self, lean=1.0):
        """`lean` thins out every piece by as much, where a thing is only seen from the street."""
        self.pieces, self.lean = [], lean

    def keep(self, thing, color, glow=False, triangles=None, smooth=40, look=PLAIN):
        view = bpy.context.view_layer
        view.update()
        if triangles or self.lean < 1:
            count = sum(len(p.vertices) - 2 for p in thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh().polygons)
            triangles = max(48, (triangles or count) * self.lean)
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
        points, normals, faces, on, known = [], [], [], [], {}
        for tri in mesh.polygons:
            row = []
            # What it is made of is drawn on from the side it most faces, in metres.
            side = max(range(3), key=lambda k: abs(tri.normal[k]))
            for loop in tri.loop_indices:
                v, n = mesh.loops[loop].vertex_index, mesh.corner_normals[loop].vector
                key = (v, side, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if key not in known:
                    x, y, z = mesh.vertices[v].co
                    known[key] = len(points); points.append((x, y, z)); normals.append(n[:]); on.append(((y, z), (x, z), (x, y))[side])
                row.append(known[key])
            faces.append(row)
        self.pieces.append((np.array(points), np.array(normals), np.array(faces), color, GLOW if glow else look, np.array(on)))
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

    def drips(self, places, color=SLIME, look=GOO, around=6):
        """Tongues of slime: (place, length, radius) each, hanging from a place and fat at the end."""
        for (x, y, z), long, r in places:
            self.lathe([(0, 0.25 * r), (r * 1.25, 0), (r * 0.8, -long * 0.3), (r * 0.62, -long * 0.72), (r * 0.95, -long * 0.9), (r * 0.7, -long * 0.98), (0, -long)], color, at=(x, y, z), around=around, look=look, smooth=80)

    def torus(self, ring, thick, color, wave=None, around=36, cut=10, **more):
        """A ring standing up, facing north and south. `wave(angle, round)` swells it."""
        points, faces = [], []
        for i in range(around):
            a = i / around * math.tau
            for k in range(cut):
                e = k / cut * math.tau; q = thick * (1 + (wave(a, e) if wave else 0)); r = ring + math.cos(e) * q
                points.append((math.cos(a) * r, math.sin(e) * q, math.sin(a) * r)); n = ((i + 1) % around) * cut
                faces.append((i * cut + k, i * cut + (k + 1) % cut, n + (k + 1) % cut, n + k))
        mesh = bpy.data.meshes.new("ring"); mesh.from_pydata(points, [], faces); b = bmesh.new(); b.from_mesh(mesh); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(mesh); b.free()
        thing = bpy.data.objects.new("ring", mesh); bpy.context.scene.collection.objects.link(thing)
        self.keep(thing, color, smooth=80, **more)


def slimmy(p):
    """The council's mascot, seventeen metres across, some years after the budget for him ran out."""
    m, skin = Model(0.72), p["color"]
    dark = shade(skin, 0.7)
    m.blob([((0, 0, 7.4), 7.2, (1.12, 1, 0.9)), ((-5.6, 1.2, 4.6), 3.5), ((5.7, 1.4, 5.0), 3.6), ((0, 1.4, 1.9), 4.6, (1.3, 0.95, 0.5)), ((-1.2, 0, 11.4), 3.9, (1.3, 1, 0.8)), ((-6.4, 2.2, 1.2), 1.9), ((4.6, 3.8, 0.8), 1.5)], skin, 0.75, 2100, look=FLESH)
    # A smile that was paid for by the tooth: a dark, a gum, eleven teeth, one of them gold and one out on loan.
    curve = lambda t, z=0.0, out=0.0: V((math.sin(t) * 6.3, 1.2 + math.cos(t) * (6.6 + out), 4.6 + abs(t) ** 1.7 * 1.9 + z))
    span = np.linspace(-0.95, 0.95, 9)
    m.tube([curve(t, -0.4, -0.7) for t in span], [0.7, 1.5, 1.9, 2.1, 2.15, 2.1, 1.9, 1.5, 0.7], INK, sides=2, steps=2)
    m.tube([curve(t, 1.45 - abs(t) * 0.7, 0.75) for t in span], [0.3] + [0.62] * 7 + [0.3], GUM, sides=2, steps=2, look=FLESH)
    m.tube([curve(t, -2.15 + abs(t) * 1.3, 0.55) for t in span], [0.3] + [0.55] * 7 + [0.3], GUM, sides=2, steps=2, look=FLESH)
    for i in range(11):
        t = (i - 5) * 0.165
        if i == 7:
            continue
        at = curve(t, 0.35 - abs(t) * 0.5, 1.35)
        m.box(at, (1.02, 0.55, 1.75 - abs(t) * 0.6), BRASS if i == 3 else BONE, turn=(0, (i % 3 - 1) * 0.07, -t), bevel=0.2, triangles=60)
        if i % 2:
            m.box(curve(t, -1.35 + abs(t) * 0.7, 1.15), (0.95, 0.5, 1.0), shade(BONE, 0.86), turn=(0, 0, -t), bevel=0.18, triangles=44)
    # One eye still sells it. The other is on its way down, and has left a mark.
    for s, z in ((1, 9.4), (-1, 6.1)):
        y = 6.0 if s > 0 else 6.9
        m.ball((s * 3.5, y - 0.6, z), (5.0, 3.6, 5.3), INK, detail=3, triangles=150); m.ball((s * 3.5, y - 0.35, z), (4.5, 3.6, 4.8), "#fff8e0", detail=3, triangles=200)
        m.ball((s * 3.2, y + 1.2, z - 0.35), (2.0, 0.9, 2.6), INK, detail=2); m.ball((s * 3.6, y + 1.55, z + 0.4), (0.7, 0.4, 0.8), "#ffffff", True, detail=1)
    m.tube([(1.2, 6.6, 12.0), (3.4, 7.2, 12.9), (6.2, 5.8, 12.3)], [0.35, 0.55, 0.3], "#2f5a4a", sides=1); m.tube([(-1.4, 6.6, 11.6), (-3.6, 6.9, 11.2), (-6.0, 5.6, 10.4)], [0.35, 0.55, 0.3], "#2f5a4a", sides=1)
    m.blob([((-3.6, 6.2, 10.4), 1.5, (1.2, 0.5, 0.8)), ((-3.8, 6.9, 8.9), 1.0, (1, 0.5, 1.3))], SLIME, 0.4, 120, look=GOO)
    m.drips([((-5.4, 6.5, 4.9), 5.4, 0.62), ((-4.4, 8.3, 3.9), 3.6, 0.5)])
    for s in (-1, 1):
        m.ball((s * 6.4, 4.6, 6.2), (2.6, 1.2, 1.9), "#f08aa0", detail=2, turn=(0.2, 0, -s * 0.6), look=FLESH)
    # What he has been out in: slime over the crown, running where the hair was drawn on.
    m.blob([((0.4, 0.6, 13.6), 4.2, (1.35, 1.2, 0.34)), ((4.1, 2.6, 12.5), 2.0, (1, 1, 0.5)), ((-3.8, 1.4, 13.2), 2.2, (1, 1, 0.5)), ((1.2, 5.0, 12.7), 1.5, (1.2, 0.7, 0.8))], SLIME, 0.7, 420, look=GOO)
    m.drips([((1.2, 6.0, 12.6), 3.2, 0.62), ((6.2, 3.6, 12.2), 6.0, 0.7), ((7.2, 1.2, 11.4), 8.2, 0.62), ((-6.6, 1.2, 12.4), 5.0, 0.66), ((-7.3, -1.4, 11.6), 8.6, 0.6), ((3.6, 5.4, 12.3), 1.9, 0.45), ((-2.4, -6.2, 12.0), 7.5, 0.7), ((2.8, -6.4, 11.6), 5.4, 0.6)])
    # The scissors he did it with, open over his head like a pair of ears.
    for s in (-1, 1):
        loop = [(s * 5.4 + math.sin(a) * 2.15, -1.5, 15.6 + math.cos(a) * 2.7) for a in np.linspace(0, math.tau, 11)[:-1]]
        m.tube(loop, 0.62, "#ff299e", sides=2, closed=True, steps=2)
        m.tube([(s * 4.2, -1.5, 13.4), (s * 2.2, -1.5, 11.6), (s * 0.4, -1.5, 10.2)], [0.6, 0.7, 0.6], STEEL, sides=1, steps=2, look=PLATE)
    m.ball((0, -1.5, 13.6), (1.3, 1.5, 1.3), BRASS, detail=2, look=PLATE)
    # Cracks, a patch, and a rat's front door.
    m.box((-6.6, 5.0, 8.7), (2.4, 0.3, 2.0), shade(skin, 1.25), turn=(0.1, 0.3, 0.85), bevel=0.08)
    for k in (-1, 0, 1):
        m.tube([(-6.2 + k * 0.6, 5.7 - k * 0.5, 9.9), (-6.1 + k * 0.6, 5.75 - k * 0.5, 9.3)], 0.09, INK, sides=0, steps=1)
    m.ball((6.2, 5.0, 2.7), (1.7, 1.2, 1.6), dark, detail=2); m.ball((6.3, 5.35, 2.65), (1.3, 1.0, 1.3), INK, detail=2)
    return m


def eye(p):
    """The Eye of KSLM, but for its iris, which the headset turns."""
    m, r = Model(0.62), p["size"]
    m.ball((0, 0, 0), (r * 2, r * 2, r * 2), p["color"], detail=4, triangles=900, look=PLAIN)
    roll = np.random.default_rng(66)
    skin = lambda a, e, out=0.02: V((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * (r + out)
    # Red with it: vessels that start at the back and top and give up on the way round.
    for i in range(22):
        a, e = i / 22 * math.tau, 0.86 if i % 2 else -0.62; way = -1 if e > 0 else 1; line = [skin(a, e)]
        for _ in range(4):
            a += roll.uniform(-0.16, 0.16); e += way * roll.uniform(0.09, 0.2); line.append(skin(a, e))
        m.tube(line, [0.17, 0.14, 0.11, 0.08, 0.03], "#d8304a", sides=0, steps=2)
        m.tube([line[2], skin(a + 0.16, e - way * 0.05), skin(a + 0.24, e + way * 0.1)], [0.09, 0.07, 0.02], "#d8304a", sides=0, steps=1)
    # A lid that it has not used in years, and lashes to match.
    rows = [(math.cos(e) * (r + 0.42), math.sin(e) * (r + 0.42)) for e in np.linspace(math.pi / 2, 0.92, 6)]
    m.lathe([(0, rows[0][1]), *rows[1:], (rows[-1][0] - 0.1, rows[-1][1] - 0.42), (rows[-1][0] - 0.5, rows[-1][1] - 0.3)], "#b8607a", around=28, wave=lambda a, i: (0, 0.22 * math.sin(a * 5) if i > 3 else 0), look=FLESH, smooth=70)
    for i in range(18):
        a = i / 18 * math.tau; at = V((math.sin(a) * rows[-1][0], math.cos(a) * rows[-1][0], rows[-1][1] - 0.1))
        m.tube([at, at + V((math.sin(a) * 1.3, math.cos(a) * 1.3, 0.15)), at + V((math.sin(a + 0.06) * 2.0, math.cos(a + 0.06) * 2.0, 1.0))], [0.24, 0.17, 0.03], INK, sides=0, steps=2)
    # The cradle: a steel collar, four clamps with rubber feet, and the nerve, spliced into the mains.
    m.lathe([(r * 0.84, -r * 0.66), (r * 1.02, -r * 0.62), (r * 1.06, -r * 0.5), (r * 1.0, -r * 0.42), (r * 0.9, -r * 0.46)], STEEL, around=28, look=PLATE, smooth=30)
    m.lathe([(r * 0.62, -r * 0.98), (r * 0.9, -r * 0.95), (r * 0.9, -r * 0.8), (r * 0.66, -r * 0.78)], RUST, around=20, look=PLATE, smooth=30)
    for k in range(4):
        a = (k + 0.5) * math.pi / 2; s, c = math.sin(a), math.cos(a); at = lambda out, up: (s * r * out, c * r * out, r * up)
        m.tube([at(0.8, -0.95), at(1.12, -0.6), at(1.16, -0.2), at(1.02, 0.08)], [0.5, 0.46, 0.4, 0.34], STEEL, sides=1, steps=3, look=PLATE); m.ball(at(0.99, 0.1), (1.1, 1.1, 1.1), "#ff3b5c", detail=2)
        m.tube([(s * r * 0.25, c * r * 0.25, -r * 0.93), (s * r * 0.4, c * r * 0.4, -r * 1.25), (s * r * 0.62, c * r * 0.62, -r * 1.5)], [0.55, 0.42, 0.3], "#c0405a", sides=1, steps=3, look=FLESH)
    m.drips([((math.sin(a) * r * 1.0, math.cos(a) * r * 1.0, -r * 0.56), long, 0.32) for a, long in ((0.3, 2.6), (0.52, 1.4), (2.0, 3.1), (3.4, 2.2), (3.7, 3.4), (5.2, 1.9), (5.5, 2.9))])
    return m


def jaws(p):
    """The Ironjaws' own steel smile, wide enough to fly through."""
    m, ring = Model(0.75), p["size"]
    m.torus(ring, 2.0, "#9f9ac0", wave=lambda a, e: 0.05 * math.sin(a * 3) + 0.04 * math.sin(e * 2 + a), around=40, cut=12, look=PLATE)
    for s in (-1, 1):
        # Gums, swollen between every tooth.
        points = [(math.cos(a) * (4.75 + 0.12 * math.sin(a * 14)), s * 1.35, math.sin(a) * (4.75 + 0.12 * math.sin(a * 14))) for a in np.linspace(0, math.tau, 29)[:-1]]
        m.tube(points, 0.8, GUM, closed=True, sides=1, steps=1, look=FLESH)
        for i in range(14):
            a = i * math.pi / 7 + 0.22; at = V((math.cos(a), 0, math.sin(a))); fang = i in (2, 4, 9, 11)
            m.box(at * (3.75 if not fang else 3.55) + V((0, s * 1.35, 0)), (1.16, 0.86, 1.5 if not fang else 1.9), GILT if i % 5 == 2 else BONE, turn=(0, -a - math.pi / 2, 0), bevel=0.26 if not fang else 0.4, triangles=60)
    # A seam of rivets, two hinges with springs in, and the grease.
    for i in range(16):
        a = (i + 0.5) / 16 * math.tau; m.ball((math.cos(a) * 7.5, 0, math.sin(a) * 7.5), (0.55, 0.55, 0.55), RUST, detail=1)
    for s in (-1, 1):
        m.lathe([(0, -1.7), (1.15, -1.6), (1.15, 1.6), (0, 1.7)], RUST, at=(s * 7.7, 0, 0), around=12, look=PLATE, smooth=30)
        for k in (-1.0, -0.33, 0.33, 1.0):
            m.lathe([(1.15, k - 0.14), (1.36, k), (1.15, k + 0.14)], BRASS, at=(s * 7.7, 0, 0), around=12, look=PLATE)
    m.drips([((x, s * 1.7, 4.0 + z), long, 0.3) for s in (-1, 1) for x, z, long in ((-2.6, 0.3, 2.4), (-0.4, 0.9, 1.7), (2.2, 0.5, 3.0), (3.2, -0.3, 1.5))])
    return m


def lipstick(p):
    """Twenty-four metres of Gutter Glam's best red, half used."""
    m, red = Model(), p["color"]
    m.lathe([(7.2, 0), (7.6, 0.3), (7.6, 5.6), (7.2, 6.1), (6.9, 6.7), (6.6, 6.75)], INK, around=28, look=PLATE, smooth=30)
    for z in (1.2, 4.7):
        m.lathe([(7.55, z - 0.35), (7.95, z), (7.55, z + 0.35)], GILT, around=28)
    # A brass collar, fluted.
    m.lathe([(6.6, 6.7), (6.6, 13.0), (6.9, 13.1), (6.9, 13.7), (6.2, 13.8), (5.2, 13.6)], BRASS, around=48, wave=lambda a, i: (0.16 * math.cos(a * 24) if i < 2 else 0, 0), look=PLATE, smooth=25)
    # The bullet: cut on a slant, and softened by somebody very large.
    lean = lambda a, i: (0, (math.cos(a - 0.5) * 2.6 - 0.6 + 0.25 * math.sin(a * 3)) * (1 if i >= 3 else 0))
    m.lathe([(5.0, 13.4), (5.05, 16.0), (4.95, 18.0), (4.7, 20.4), (4.2, 21.3), (2.6, 21.6), (0, 21.5)], red, around=26, wave=lambda a, i: lean(a, i) if i < 6 else (0, 0), look=GOO, smooth=70)
    m.blob([((math.cos(k * 1.26) * 5.6, math.sin(k * 1.26) * 5.6, 13.9), 1.5, (1.2, 1.2, 0.5)) for k in range(5)], red, 0.55, 260, look=GOO)
    m.drips([((math.sin(a) * 6.95, math.cos(a) * 6.95, 13.7), long, 0.62) for a, long in ((0.1, 5.2), (0.42, 8.4), (0.75, 3.6), (1.7, 7.0), (2.05, 4.1), (3.0, 9.2), (3.3, 5.0), (4.3, 6.4), (4.65, 10.2), (5.6, 4.4))], red)
    return m


def statue(p):
    """The founder: a stiff coat, a pair of shears, and what people have done to him since."""
    m, bronze = Model(0.7), p["color"]
    dark = shade(bronze, 0.72)
    # A long coat, buttoned to the throat over not very much.
    m.lathe([(0, 1.5), (1.25, 1.45), (1.18, 2.2), (0.86, 3.2), (0.92, 4.1), (1.02, 4.7), (0.62, 5.1), (0.36, 5.3), (0, 5.3)], bronze, around=18, wave=lambda a, i: (0.1 * math.sin(a * 6) if i < 3 else 0, 0), look=PLATE, smooth=60)
    for s in (-1, 1):
        m.tube([(s * 0.5, 0.02, 1.7), (s * 0.55, 0.05, 0.9), (s * 0.58, 0.05, 0.3)], [0.4, 0.34, 0.3], bronze, sides=1, steps=2, look=PLATE); m.box((s * 0.6, 0.26, 0.17), (0.5, 1.05, 0.34), dark, bevel=0.1)
    for k in range(5):
        m.ball((0.06, 0.93 - 0.02 * k, 2.3 + k * 0.48), (0.17, 0.12, 0.17), BRASS, detail=1)
    m.box((0, 0.66, 4.86), (0.95, 0.3, 0.42), dark, turn=(0.3, 0, 0), bevel=0.06)
    # One hand behind him. The other opens the shears.
    m.tube([(-0.85, 0, 4.7), (-1.4, -0.25, 3.8), (-0.75, -0.95, 3.3)], [0.36, 0.3, 0.24], bronze, sides=1, look=PLATE)
    m.tube([(0.85, 0, 4.7), (1.65, 0.25, 4.5), (2.4, 0.4, 5.1)], [0.36, 0.3, 0.24], bronze, sides=1, look=PLATE); m.ball((2.55, 0.42, 5.25), (0.6, 0.5, 0.6), bronze, detail=2, look=PLATE)
    for s in (-1, 1):
        m.tube([(2.55 + s * 0.3 + math.sin(a) * 0.24, 0.42, 5.0 + math.cos(a) * 0.3) for a in np.linspace(0, math.tau, 8)[:-1]], 0.07, STEEL, closed=True, sides=0, steps=2)
        m.box((2.62 + s * 0.42, 0.42, 6.6), (0.34, 0.09, 2.4), STEEL, turn=(0, s * 0.27, 0), bevel=0.03, look=PLATE)
    m.blob([((0, 0.05, 6.05), 0.66, (0.92, 0.98, 1.15)), ((0, 0.42, 5.65), 0.36), ((0, 0.72, 6.0), 0.17, (0.7, 1.2, 1))], bronze, 0.15, 340, look=PLATE)
    # A cone, a bone, a scarf, and eyes that somebody walked up here to give him.
    m.lathe([(0.98, 6.62), (0.98, 6.72), (0.72, 6.74), (0.2, 8.5), (0, 8.55)], "#ff6a1f", around=14, smooth=30); m.lathe([(0.56, 7.25), (0.44, 7.8), (0.42, 7.8)], BONE, around=14)
    for s, tone in ((-1, 0.3), (1, -0.25)):
        m.ball((s * 0.31, 0.62, 6.25), (0.56, 0.3, 0.56), "#ffffff", detail=2); m.ball((s * 0.31 + 0.07, 0.77, 6.2 + tone * 0.3), (0.24, 0.12, 0.24), INK, detail=2)
    m.lathe([(0.62, 4.95), (0.86, 5.1), (0.82, 5.42), (0.5, 5.5)], "#ff299e", around=16, wave=lambda a, i: (0.05 * math.sin(a * 5), 0.04 * math.sin(a * 3)))
    m.tube([(0.42, 0.75, 5.2), (0.56, 1.08, 4.3), (0.5, 1.12, 3.3), (0.72, 1.2, 2.5)], [0.17, 0.24, 0.24, 0.27], "#ff299e", sides=1)
    m.tube([(-0.2, 0.82, 5.62), (0.3, 1.2, 5.72)], 0.05, BONE, sides=0, steps=1); m.ball((0.32, 1.22, 5.72), (0.1, 0.1, 0.1), "#ff8a2a", True, detail=1)
    m.drips([((-0.45, 0.45, 6.9), 1.5, 0.12), ((0.1, 0.66, 6.8), 0.9, 0.1), ((0.9, 0.3, 4.95), 1.4, 0.12), ((-0.7, 0.62, 4.9), 2.1, 0.14)])
    return m


def lungs(p):
    """What the city plants in place of trees."""
    m, s = Model(0.7), p["size"]
    pink = p["color"]; roll = np.random.default_rng(int(abs(p["at"][0] * 97 + p["at"][2] * 13)) % 9999)
    m.tube([(0, 0, 0), (0.05 * s, 0.03 * s, 1.0 * s), (0, 0, 2.3 * s), (0, 0, 3.1 * s)], [0.26 * s, 0.17 * s, 0.15 * s, 0.17 * s], "#f0d8c0", sides=1, steps=2, look=FLESH)
    for k in range(4):
        z = (0.75 + k * 0.62) * s; m.lathe([(0.15 * s, z - 0.09 * s), (0.225 * s, z), (0.15 * s, z + 0.09 * s)], "#d8a890", around=8)
    for k in range(3):
        a = k * 2.1 + 0.4; m.tube([(0, 0, 0.25 * s), (math.cos(a) * 0.4 * s, math.sin(a) * 0.4 * s, 0.1 * s), (math.cos(a) * 0.8 * s, math.sin(a) * 0.8 * s, -0.05 * s)], [0.13 * s, 0.1 * s, 0.05 * s], "#d8a890", sides=0, steps=2)
    for k in (-1, 1):
        m.tube([(0, 0, 2.6 * s), (k * 0.42 * s, 0, 2.55 * s), (k * 0.7 * s, 0, 2.2 * s)], [0.12 * s, 0.1 * s, 0.06 * s], "#f0d8c0", sides=0, steps=2)
        lobes = [((k * 0.74 * s, 0, 3.0 * s), 0.62 * s, (0.86, 0.9, 1.2)), ((k * 0.92 * s, 0.03 * s, 2.15 * s), 0.72 * s, (0.9, 0.95, 1.1)), ((k * 0.96 * s, 0, 1.55 * s), 0.6 * s, (1, 1, 0.8))]
        m.blob(lobes, pink if k > 0 else shade(pink, 0.92), 0.26 * s, 150, look=FLESH)
        # Vessels over the outside, and one bad patch.
        for side in (-1, 1):
            m.tube([(k * 0.5 * s, side * 0.5 * s, 3.1 * s), (k * 0.9 * s, side * 0.66 * s, 2.3 * s), (k * (1.0 + 0.2 * side) * s, side * 0.56 * s, 1.5 * s)], [0.035 * s, 0.05 * s, 0.02 * s], "#8a5ac0" if side > 0 else "#c02a4a", sides=0, steps=2)
    x = roll.uniform(-1, 1); m.ball((math.copysign(1.35, x) * s, 0.2 * s, 2.3 * s), (0.5 * s, 0.6 * s, 0.7 * s), "#7a4a5a", detail=2, look=FLESH)
    m.drips([((0.95 * s, 0.2 * s, 1.28 * s), 0.5 * s, 0.045 * s), ((-0.95 * s, 0.1 * s, 1.28 * s), 0.65 * s, 0.05 * s)])
    return m


def waver(p):
    """Prime Cuts. It is one person's job to mean it."""
    m, pig = Model(0.55), p["color"]
    m.lathe([(0, 0), (1.05, 0), (1.05, 0.55), (0.92, 0.7), (0, 0.7)], "#5a1420", around=18, smooth=30, look=PLATE); m.lathe([(1.0, 0.3), (1.1, 0.4), (1.0, 0.5)], GILT, around=18)
    m.blob([((0, 0, 1.6), 1.0, (1.02, 0.92, 1.1)), ((0, 0.12, 1.1), 0.9), ((-0.5, 0.35, 0.8), 0.42), ((0.5, 0.35, 0.8), 0.42)], pig, 0.2, 420, look=FLESH)
    m.blob([((0, 0.02, 3.15), 0.86, (1.12, 0.98, 0.94)), ((-0.45, 0.45, 2.85), 0.4), ((0.45, 0.45, 2.85), 0.4)], pig, 0.18, 420, look=FLESH)
    # An apron, tied on tight and long past white, with the cuts marked over it.
    m.blob([((0, 0.42, 1.55), 0.86, (1.0, 0.8, 1.15))], "#fff0dc", 0.2, 190); m.tube([(-0.62, 0.62, 2.35), (0, 1.02, 2.3), (0.62, 0.62, 2.35)], 0.06, "#c02a3a", sides=0)
    for a, b in (((-0.62, 1.0, 1.8), (0.6, 1.06, 1.95)), ((-0.3, 1.13, 2.1), (-0.16, 1.16, 0.95)), ((0.34, 1.1, 1.9), (0.44, 1.08, 0.95))):
        m.tube([a, tuple((u + v) / 2 + (0.1 if i == 1 else 0) for i, (u, v) in enumerate(zip(a, b))), b], 0.035, "#c02a3a", sides=0, steps=2)
    for x, z, size in ((-0.42, 1.2, 0.34), (0.1, 0.95, 0.26), (0.48, 1.4, 0.2)):
        m.ball((x, 1.04, z), (size, 0.12, size * 1.2), "#c02a3a", detail=1)
    # The snout, the grin and the eyes, which are not in on it.
    m.lathe([(0, -0.14), (0.4, -0.14), (0.44, 0), (0.38, 0.16), (0, 0.16)], "#e06a86", at=(0, 0, 0), around=14)
    co, no, tri, color, look, on = m.pieces.pop(); m.pieces.append((np.stack([co[:, 0], co[:, 2] * -1 + 1.02, co[:, 1] * 0.8 + 3.02], 1), np.stack([no[:, 0], -no[:, 2], no[:, 1]], 1), tri, color, look, on))
    for s in (-1, 1):
        m.ball((s * 0.15, 1.17, 3.04), (0.12, 0.1, 0.2), INK, detail=1)
        m.ball((s * 0.42, 0.68, 3.5), (0.46, 0.3, 0.5), "#fffbe8", detail=2); m.ball((s * 0.36, 0.83, 3.46), (0.12, 0.1, 0.14), INK, detail=1)
        m.tube([(s * 0.18, 0.74, 3.92), (s * 0.62, 0.62, 3.84)], [0.05, 0.03], INK, sides=0, steps=1)
        ear = [(s * 0.62, 0, 3.7), (s * 0.95, 0.1, 4.1), (s * 1.12, 0.35, 3.75)]; m.tube(ear, [0.3, 0.24, 0.05], pig, sides=1, look=FLESH)
    m.tube([(-0.62, 0.72, 2.75), (-0.3, 1.02, 2.5), (0, 1.08, 2.44), (0.3, 1.02, 2.5), (0.62, 0.72, 2.75)], [0.05, 0.14, 0.17, 0.14, 0.05], INK, sides=1, steps=2)
    for k in range(5):
        m.box(((k - 2) * 0.17, 1.13 - abs(k - 2) * 0.05, 2.55 + abs(k - 2) * 0.035), (0.14, 0.1, 0.13), BRASS if k == 3 else BONE, bevel=0.03)
    m.lathe([(0, 3.85), (0.52, 3.85), (0.5, 4.2), (0.7, 4.32), (0.74, 4.55), (0.4, 4.7), (0, 4.68)], "#fff0dc", around=14, wave=lambda a, i: (0.07 * math.sin(a * 7) if i in (3, 4) else 0, 0), smooth=70)
    # Hello. In the hand it waves with.
    m.tube([(0.85, 0.05, 2.15), (1.25, 0.1, 2.7), (1.2, 0.15, 3.5)], [0.3, 0.25, 0.22], pig, sides=1, look=FLESH); m.ball((1.2, 0.18, 3.62), (0.52, 0.5, 0.5), pig, detail=2, look=FLESH)
    m.tube([(1.2, 0.2, 3.5), (1.22, 0.2, 4.0)], 0.07, "#6a3a20", sides=0, steps=1); m.box((1.36, 0.2, 4.5), (0.85, 0.07, 1.05), "#c9d0e0", turn=(0, 0.1, 0), bevel=0.02, look=PLATE); m.ball((1.62, 0.2, 4.85), (0.15, 0.12, 0.15), INK, detail=1)
    m.tube([(-0.85, 0.05, 2.1), (-1.2, 0.35, 1.7), (-0.95, 0.75, 1.5)], [0.3, 0.24, 0.2], pig, sides=1, look=FLESH)
    m.drips([((1.7, 0.2, 4.0), 0.5, 0.06), ((1.4, 0.2, 3.98), 0.85, 0.07)], "#c02a3a")
    return m


def chair(p):
    m, c, iron = Model(0.6), p["color"], INK
    # A bistro chair: bent iron, a round seat, a heart for a back.
    m.lathe([(0, 0.43), (0.2, 0.43), (0.225, 0.45), (0.2, 0.48), (0, 0.475)], c, around=14, smooth=50)
    for s in (-1, 1):
        m.tube([(s * 0.21, 0.2, 0), (s * 0.17, 0.15, 0.43)], 0.014, iron, sides=0, steps=1)
        m.tube([(s * 0.21, -0.23, 0), (s * 0.17, -0.17, 0.45), (s * 0.19, -0.22, 0.75), (s * 0.1, -0.25, 0.95), (0, -0.255, 0.98 - 0.05)], 0.014, iron, sides=0, steps=3)
        m.tube([(0, -0.235, 0.6), (s * 0.12, -0.245, 0.74), (s * 0.09, -0.25, 0.86), (0, -0.25, 0.8)], 0.012, c, sides=0, steps=3)
    return m


def table(p):
    m, r = Model(), p["size"] / 2
    m.lathe([(0, 0.0), (0.3, 0.0), (0.3, 0.03), (0.06, 0.09), (0.045, 0.3), (0.075, 0.36), (0.045, 0.42), (0.05, 0.66), (0.2, 0.7), (0, 0.7)], INK, around=14)
    m.lathe([(0, 0.7), (r - 0.02, 0.7), (r, 0.73), (r - 0.02, 0.76), (0, 0.76)], p["color"], around=28, smooth=30)
    m.lathe([(r - 0.012, 0.712), (r + 0.012, 0.73), (r - 0.012, 0.755)], BRASS, around=28)
    return m


def parasol(p):
    m, r = Model(), p["size"] / 2
    m.tube([(0, 0, 0), (0, 0, 1.0), (0, 0, 2.35)], 0.03, BONE, sides=1, steps=1)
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
        m.keep(thing, shade(BONE, 0.9) if k % 2 else p["color"], smooth=50)
    m.ball((0, 0, 2.38), (0.12, 0.12, 0.14), BRASS, detail=1)
    return m


KINDS = {"slimmy": slimmy, "waver": waver, "jaws": jaws, "statue": statue, "eye": eye, "lungs": lungs, "lipstick": lipstick, "chair": chair, "table": table, "parasol": parasol}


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
        for co, no, tri, color, look, on in made.pieces:
            points.append(co @ turn.T + at); normals.append(no @ turn.T); paint.append(np.tile(hexed(color), (len(co), 1))); faces.append(tri + base); base += len(co)
            looks.append(np.column_stack([on, np.tile((look, 3), (len(co), 1))]))
        out.append((square(p["at"]), dict(p=np.concatenate(points), n=np.concatenate(normals), c=np.concatenate(paint), f=np.concatenate(looks).astype("f8"), i=np.concatenate(faces))))
    return out
