"""Works out the light in a set with Cycles, one group of lamps at a time."""
import bpy
import numpy as np

GROUPS = ("stage", "rings", "house", "bulb")
PAINT = {"velvet": (0.22, 0.015, 0.03), "carpet": (0.12, 0.01, 0.015), "dark": (0.03, 0.015, 0.01), "gilt": (0.75, 0.47, 0.16), "plaster": (0.72, 0.6, 0.42),
         "frieze": (0.7, 0.55, 0.32), "parquet": (0.3, 0.14, 0.05), "fringe": (0.7, 0.45, 0.15)}


def to_blender(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


class Lighting:
    def __init__(self, draft):
        self.draft = draft
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.scene.render.engine = "CYCLES"
        self.scene.cycles.device = "CPU"
        self.scene.cycles.samples = 24 if draft else 110
        self.scene.cycles.max_bounces = 3
        self.scene.cycles.diffuse_bounces = 3
        self.scene.world = bpy.data.worlds.new("dark")
        self.scene.world.use_nodes = True
        self.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
        self.objects, self.groups, self.scale = {}, {g: [] for g in GROUPS}, {}
        self.paints = {}

    def paint(self, name):
        if name not in self.paints:
            m = bpy.data.materials.new(name)
            m.use_nodes = True
            nodes = m.node_tree.nodes
            nodes.clear()
            diffuse, end = nodes.new("ShaderNodeBsdfDiffuse"), nodes.new("ShaderNodeOutputMaterial")
            diffuse.inputs[0].default_value = (*PAINT.get(name, (0.3, 0.3, 0.3)), 1)
            m.node_tree.links.new(diffuse.outputs[0], end.inputs[0])
            self.paints[name] = m
        return self.paints[name]

    def mesh(self, name, body):
        """One object, its patches in the order that meshes() gives."""
        points, normals, faces, paint, spans, base = [], [], [], [], {}, 0
        for k, (material, (p, n, _, f)) in enumerate(body.meshes().items()):
            points.append(to_blender(p)); normals.append(to_blender(n)); faces.append(f + base); paint.append(np.full(len(f), k))
            spans[material] = (base, base + len(p))
            base += len(p)
        points, normals, faces, paint = map(np.concatenate, (points, normals, faces, paint))
        data = bpy.data.meshes.new(name)
        data.from_pydata(points.tolist(), [], faces.tolist())
        for material in spans:
            data.materials.append(self.paint(material))
        data.polygons.foreach_set("material_index", paint.astype("i4"))
        data.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
        data.normals_split_custom_set_from_vertices(normals.tolist())
        data.attributes.new("light", "FLOAT_COLOR", "POINT")
        data.attributes.active_color = data.attributes["light"]
        data.update()
        thing = bpy.data.objects.new(name, data)
        self.scene.collection.objects.link(thing)
        return thing, spans

    def add(self, key, body):
        self.objects[key] = self.mesh("/".join(key), body)

    def place_seats(self, body, places):
        thing, _ = self.mesh("seat", body)
        self.scene.collection.objects.unlink(thing)
        for x, y, z, yaw in places:
            copy = bpy.data.objects.new("seat", thing.data)
            copy.location = (x, -z, y)
            copy.rotation_euler = (0, 0, yaw)
            self.scene.collection.objects.link(copy)

    def lamp(self, group, kind, at, power, size=0.2, to=None, spread=1.0):
        data = bpy.data.lights.new(group, kind)
        data.energy = power
        if kind == "AREA":
            data.size = size
        else:
            data.shadow_soft_size = size
        if kind == "SPOT":
            data.spot_size, data.spot_blend = spread, 0.6
        thing = bpy.data.objects.new(group, data)
        thing.location = to_blender(at)
        if to is not None:
            import mathutils
            thing.rotation_euler = mathutils.Vector(to_blender(np.asarray(to, float) - np.asarray(at, float))).to_track_quat("-Z", "Y").to_euler()
        self.scene.collection.objects.link(thing)
        self.groups[group].append(thing)

    def lamps(self, foot, globes, crown, bulb):
        for x in (-5, 0, 5):
            for z in (-9.5, -5.5, -1.5):
                self.lamp("stage", "AREA", (x, 8.2, z), 150, 2.4, (x * 0.8, 0, z + 0.6))
        for x, y, z in ((-6.5, 9.5, -24), (6.5, 9.5, -24), (0, 11.4, -30)):
            self.lamp("stage", "SPOT", (x, y, z), 5200, 0.15, (x * -0.1, 0, -4.0), 0.5)
        for p in foot[::2]:
            self.lamp("stage", "POINT", p[:3], 7, 0.08)
        for *p, r, ring in crown[::2]:
            self.lamp("rings", "POINT", p, 90, 0.12)
        for *p, r in globes[::2]:
            self.lamp("house", "POINT", p, 26, 0.1)
        self.lamp("bulb", "POINT", bulb, 60, 0.05)

    def _bake(self, things, kind="DIFFUSE"):
        bpy.ops.object.select_all(action="DESELECT")
        for thing in things:
            thing.select_set(True)
        bpy.context.view_layer.objects.active = things[0]
        bake = self.scene.render.bake
        bake.use_pass_color, bake.use_pass_direct, bake.use_pass_indirect = False, True, True
        bpy.ops.object.bake(type=kind, target="VERTEX_COLORS")
        out = []
        for thing in things:
            values = np.zeros(len(thing.data.vertices) * 4, "f4")
            thing.data.attributes["light"].data.foreach_get("color", values)
            out.append(values.reshape(-1, 4)[:, :3] @ np.array([0.2126, 0.7152, 0.0722]))
        return out

    def _groups(self, things):
        """Light on every point from each group: [thing][point, group]."""
        columns = []
        for group in GROUPS:
            for name, lamps in self.groups.items():
                for lamp in lamps:
                    lamp.hide_render = name != group
            columns.append(self._bake(things))
        return [np.stack([c[i] for c in columns], -1) for i in range(len(things))]

    def bake(self):
        keys = list(self.objects)
        light = self._groups([self.objects[k][0] for k in keys])
        everything = np.concatenate(light)
        self.scale = {g: float(np.percentile(everything[:, i], 98.5) + 1e-6) for i, g in enumerate(GROUPS)}
        self.level = np.array([self.scale[g] for g in GROUPS])
        return {k: {m: self.pack(light[i][a:b]) for m, (a, b) in self.objects[k][1].items()} for i, k in enumerate(keys)}

    def pack(self, light):
        """Square root, so that the dark end keeps its steps."""
        return np.sqrt(np.clip(light / self.level, 0, 1))

    def probe(self, *lots):
        """How bright it is at each of these places, on a small upright card."""
        things = []
        for lot in lots:
            data = bpy.data.meshes.new("probe")
            corners, faces = [], []
            for p in lot:
                for dx, dy, dz in ((-0.05, 0.0, 0.03), (0.05, 0, 0.03), (0, 0.07, -0.03)):
                    corners.append(to_blender(np.asarray(p) + (dx, dy, dz)).tolist())
                faces.append((len(corners) - 3, len(corners) - 2, len(corners) - 1))
            data.from_pydata(corners, [], faces)
            data.materials.append(self.paint("dark"))
            data.attributes.new("light", "FLOAT_COLOR", "POINT")
            data.attributes.active_color = data.attributes["light"]
            thing = bpy.data.objects.new("probe", data)
            thing.visible_diffuse = thing.visible_shadow = False
            self.scene.collection.objects.link(thing)
            things.append(thing)
        return [self.pack(np.maximum(light.reshape(len(lot), 3, 4).max(1), 0.0)) for light, lot in zip(self._groups(things), lots)]

    def shade(self, props):
        """Its own shadow on every loose thing, standing on a floor by itself."""
        for thing in list(self.scene.collection.objects):
            bpy.data.objects.remove(thing)
        self.scene.world.light_settings.distance = 0.6
        self.scene.cycles.samples = 16 if self.draft else 96
        made = {}
        for i, (key, body) in enumerate(props.items()):
            thing, spans = self.mesh("/".join(key), body)
            thing.location.x = i * 30
            made[key] = (thing, spans)
        values = self._bake([t for t, _ in made.values()], "AO")
        out = {}
        for (key, (_, spans)), v in zip(made.items(), values):
            v = 0.25 + 0.75 * np.clip(v, 0, 1)
            out[key] = {m: np.repeat(v[a:b, None], 4, 1) for m, (a, b) in spans.items()}
        return out
