"""Builds the streets of Slime City in Blender and works out their light with Cycles.

    node plan.mjs plan.json
    python city.py plan.json FOLDER [--draft]

The streets and buildings come from packages/superfamous, so what is seen here is
what is bumped into there. sculpt.py models what plain parts cannot show. Light
is baked on every point, from the screens, shop windows, lamps, the slime, the glow
of Superfamous high in the north and what bounces between them, and kept beside
the paint: the headset turns it into steps and pen strokes (streetShaders.ts).
"""
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import glb
import sculpt

GLOW, GOO = 4, 9
MOST = 6.0  # LIGHT_MOST in shape.ts: a byte of light is the root of its share of this.
MIDDLE = 0.34  # What the middle point of the city gets, by the measure of shape.ts.
STREET = 300.0  # metres across the street's light picture
SKY, HORIZON, FLOOR = (0.17, 0.08, 0.36), (0.46, 0.14, 0.42), (0.20, 0.24, 0.06)
SCREENS = ((1, 0.16, 0.60), (0.72, 1, 0.10), (0.20, 0.75, 1), (1, 0.50, 0.12), (0.70, 0.25, 1))


def swap(a):
    """The game's x east, y up, z north to Blender's x, y north, z up, and back."""
    return np.asarray(a, "f8")[..., [0, 2, 1]]


def linear(c):
    c = np.asarray(c, "f8")
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def shown(c):
    c = np.clip(c, 0, None)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexed(color):
    return tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))


class Studio:
    def __init__(self, samples):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device, scene.cycles.samples = "CPU", samples
        scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 3
        scene.cycles.use_light_tree = True
        world = scene.world = bpy.data.worlds.new("night")
        world.use_nodes = True
        nodes, links = world.node_tree.nodes, world.node_tree.links
        where, split, ramp = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeValToRGB")
        height = nodes.new("ShaderNodeMath"); height.operation = "MULTIPLY_ADD"; height.inputs[1].default_value = height.inputs[2].default_value = 0.5
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.44, (*FLOOR, 1)
        ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.80, (*SKY, 1)
        ramp.color_ramp.elements.new(0.54).color = (*HORIZON, 1)
        links.new(where.outputs["Generated"], split.inputs[0]); links.new(split.outputs[2], height.inputs[0]); links.new(height.outputs[0], ramp.inputs[0])
        links.new(ramp.outputs[0], nodes["Background"].inputs[0]); nodes["Background"].inputs[1].default_value = 1.15
        # Gold, spilling over the edge of the good life.
        sun = bpy.data.lights.new("superfamous", "SUN"); sun.energy, sun.color, sun.angle = 1.5, (1, 0.66, 0.24), 0.30
        lamp = bpy.data.objects.new("superfamous", sun); lamp.rotation_euler = sculpt.aim((0.06, -0.78, -0.62)); scene.collection.objects.link(lamp)
        self.solid = self.material("paint", True)

    def material(self, name, painted):
        m = bpy.data.materials.new(name); m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        nodes.clear()
        end, both, diffuse, light = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeAddShader"), nodes.new("ShaderNodeBsdfDiffuse"), nodes.new("ShaderNodeEmission")
        if painted:
            paint, power = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeAttribute")
            paint.layer_name, power.attribute_name = "paint", "power"
            links.new(paint.outputs[0], diffuse.inputs[0]); links.new(paint.outputs[0], light.inputs[0]); links.new(power.outputs["Fac"], light.inputs[1])
        else:
            diffuse.inputs[0].default_value, light.inputs[1].default_value = (0.5, 0.5, 0.5, 1), 0
        links.new(diffuse.outputs[0], both.inputs[0]); links.new(light.outputs[0], both.inputs[1]); links.new(both.outputs[0], end.inputs[0])
        return m

    def mesh(self, name, points, faces, paint, power):
        data = bpy.data.meshes.new(name)
        data.vertices.add(len(points)); data.vertices.foreach_set("co", np.asarray(points, "f4").ravel())
        faces = np.asarray(faces, "i4")
        data.loops.add(faces.size); data.loops.foreach_set("vertex_index", faces.ravel())
        data.polygons.add(len(faces)); data.polygons.foreach_set("loop_start", np.arange(0, faces.size, faces.shape[1], "i4"))
        data.update(calc_edges=True)
        colour = data.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
        colour.data.foreach_set("color", np.column_stack([linear(paint), np.ones(len(points))]).astype("f4").ravel())
        data.attributes.new("power", "FLOAT", "POINT").data.foreach_set("value", np.asarray(power, "f4"))
        data.materials.append(self.solid)
        thing = bpy.data.objects.new(name, data)
        self.scene.collection.objects.link(thing)
        return thing

    def lamp(self, at, color, power):
        data = bpy.data.lights.new("lamp", "POINT")
        data.energy, data.color, data.shadow_soft_size = power * 9, linear(hexed(color)), 0.5
        thing = bpy.data.objects.new("lamp", data); thing.location = swap(at)
        self.scene.collection.objects.link(thing)

    def panels(self, panels):
        points, faces, paint, power = [], [], [], []
        for i, p in enumerate(panels):
            yaw, w, h = p["yaw"], p["width"] / 2, p["height"] / 2
            right, base = np.array([-np.cos(yaw), 0, np.sin(yaw)]), len(points)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                points.append(np.array(p["at"]) + right * a * w + np.array([0, b * h, 0]))
                paint.append(shown(SCREENS[i * 2 % 5]) if p["kind"] == "screen" else (1, 0.86, 0.66) if p["kind"] == "front" else (0.85, 1, 0.8) if p["kind"] == "civic" else (1, 0.8, 0.9))
                power.append({"screen": 5.5, "front": 2.6, "sign": 1.4, "civic": 0.7}[p["kind"]])
            faces.append([base, base + 1, base + 2, base + 3])
        return self.mesh("panels", swap(points), faces, paint, power)

    def probe(self, points, normals):
        """The light arriving at each point, from three corners of a card too small to see, just off the surface."""
        points, normals = np.asarray(points, "f8"), np.asarray(normals, "f8")
        side = np.cross(normals, np.where(np.abs(normals[:, 2:3]) < 0.9, [[0, 0, 1]], [[1, 0, 0]])); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        up, off = np.cross(normals, side), points + normals * 0.03
        corners = np.stack([off + (side * a + up * b) * 0.02 for a, b in ((1, 0), (-0.5, 0.87), (-0.5, -0.87))], 1).reshape(-1, 3)
        n = len(points)
        data = bpy.data.meshes.new("probe"); data.vertices.add(n * 3); data.vertices.foreach_set("co", corners.astype("f4").ravel())
        data.loops.add(n * 3); data.loops.foreach_set("vertex_index", np.arange(n * 3, dtype="i4")); data.polygons.add(n); data.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, "i4"))
        data.update(calc_edges=True)
        light = data.color_attributes.new("light", "FLOAT_COLOR", "POINT"); data.color_attributes.active_color = light
        data.materials.append(self.material("card", False))
        thing = bpy.data.objects.new("probe", data); self.scene.collection.objects.link(thing)
        for ray in ("diffuse", "glossy", "shadow", "transmission", "camera"):
            setattr(thing, "visible_" + ray, False)
        self.bake(thing, "VERTEX_COLORS")
        out = np.zeros(n * 12, "f4"); data.color_attributes["light"].data.foreach_get("color", out)
        bpy.data.objects.remove(thing)
        return out.reshape(n, 3, 4)[:, :, :3].mean(1)

    def street(self, size):
        """The light on the street as a picture."""
        picture = bpy.data.images.new("street", size, size, float_buffer=True, alpha=False)
        bpy.ops.mesh.primitive_plane_add(size=STREET, location=(0, 0, 0.02))
        thing = bpy.context.object; m = self.material("street", False); thing.data.materials.append(m)
        node = m.node_tree.nodes.new("ShaderNodeTexImage"); node.image = picture; m.node_tree.nodes.active = node
        for ray in ("diffuse", "glossy", "shadow", "transmission", "camera"):
            setattr(thing, "visible_" + ray, False)
        self.scene.render.bake.margin = 0
        self.bake(thing, "IMAGE_TEXTURES")
        out = np.array(picture.pixels[:], "f4").reshape(size, size, 4)[:, :, :3]
        bpy.data.objects.remove(thing)
        return out

    def bake(self, thing, target):
        bpy.ops.object.select_all(action="DESELECT"); thing.select_set(True); bpy.context.view_layer.objects.active = thing
        kept = self.scene.render.bake
        kept.use_pass_color, kept.use_pass_direct, kept.use_pass_indirect, kept.use_clear = False, True, True, True
        bpy.ops.object.bake(type="DIFFUSE", target=target)


def heal(light, bodies):
    """A point that is inside something else is black, and would drag the wall around it down: it takes after its neighbours."""
    at, out = 0, light.copy()
    for d in bodies:
        n = len(d["p"]); here = light[at:at + n]; bright = here @ np.array([0.2126, 0.7152, 0.0722])
        ends = np.concatenate([d["i"][:, [0, 1]], d["i"][:, [1, 2]], d["i"][:, [2, 0]]]); ends = np.concatenate([ends, ends[:, ::-1]])
        total, count = np.zeros(n), np.zeros(n)
        np.add.at(total, ends[:, 0], bright[ends[:, 1]]); np.add.at(count, ends[:, 0], 1)
        lost = bright < 0.3 * total / np.maximum(count, 1)
        for _ in range(3):
            good = ends[lost[ends[:, 0]] & ~lost[ends[:, 1]]]
            if not len(good):
                break
            sums, counts = np.zeros((n, 3)), np.zeros(n)
            np.add.at(sums, good[:, 0], out[at:at + n][good[:, 1]]); np.add.at(counts, good[:, 0], 1)
            found = counts > 0; out[at:at + n][found] = sums[found] / counts[found, None]; lost = lost & ~found
        at += n
    return out


def main():
    draft, folder = "--draft" in sys.argv, Path(sys.argv[2])
    folder.mkdir(parents=True, exist_ok=True)
    plan = json.loads(Path(sys.argv[1]).read_text())
    begun = time.time()
    said = lambda *words: print("%5.0f s" % (time.time() - begun), *words, flush=True)
    squares = {}
    for cast in plan["casts"]:
        shaped = lambda key, n: np.array(cast[key], "f8").reshape(-1, n)
        squares[cast["name"]] = [dict(p=swap(shaped("positions", 3)), n=swap(shaped("normals", 3)), c=shaped("colors", 4)[:, :3], f=shaped("faces", 4), r=shaped("rims", 2), i=np.array(cast["indices"]).reshape(-1, 3))]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    models = sculpt.models(plan["sculpts"])
    for key, body in models:
        body["r"] = np.zeros((len(body["p"]), 2))
        squares.setdefault(key, []).append(body)
    said(len(models), "things modelled,", sum(len(b["i"]) for _, b in models), "triangles")
    studio = Studio(12 if draft else 72)
    done = {}
    for name, bodies in squares.items():
        base, faces = 0, []
        for b in bodies:
            faces.append(b["i"] + base); base += len(b["p"])
        done[name] = {k: np.concatenate([b[k] for b in bodies]) for k in "pncfr"} | {"i": np.concatenate(faces)}
        d = done[name]
        studio.mesh(name, d["p"], d["i"], d["c"], np.select([np.round(d["f"][:, 2]) == GLOW, np.round(d["f"][:, 2]) == GOO], [2.2, 0.35], 0))
    r = STREET * 2
    studio.mesh("under", [(-r, -r, 0), (r, -r, 0), (r, r, 0), (-r, r, 0)], [(0, 1, 2, 3)], [(0.30, 0.24, 0.38)] * 4, [0] * 4)
    studio.panels(plan["panels"])
    for lamp in plan["lamps"]:
        studio.lamp(lamp["at"], lamp["color"], lamp["power"])
    said(sum(len(d["p"]) for d in done.values()), "points,", sum(len(d["i"]) for d in done.values()), "triangles")
    names = list(done)
    light = studio.probe(np.concatenate([done[n]["p"] for n in names]), np.concatenate([done[n]["n"] for n in names]))
    said("light on every point, middle", np.median(light, 0).round(3))
    light = heal(light, [done[n] for n in names])
    level = MIDDLE / np.median(light @ np.array([0.2126, 0.7152, 0.0722]))
    meshes, at = [], 0
    for n in names:
        d = done[n]; here = light[at:at + len(d["p"])] * level; at += len(d["p"])
        glows = np.round(d["f"][:, 2]) == GLOW
        kept = np.sqrt(np.clip(np.where(glows[:, None], MOST, here) / MOST, 0, 1))
        byte = lambda a: np.round(np.clip(a, 0, 1) * 255).astype("u1")
        meshes.append((n, dict(POSITION=swap(d["p"]).astype("f4"), COLOR_0=byte(d["c"]), COLOR_1=byte(kept), TEXCOORD_0=d["f"][:, :2].astype("f4"), TEXCOORD_1=d["f"][:, 2:].astype("f4"), TEXCOORD_2=d["r"].astype("f4")), d["i"].astype("u4")))
    glb.write(folder / "streets-squares.glb", meshes, plan["mark"])
    # The ground lies open to every lamp there is, and a night needs somewhere dark.
    street = studio.street(256 if draft else 1024) * level * 0.6
    # Halves of the square root, so that the dark end keeps its steps and a bright spot has room.
    picture = np.clip(np.sqrt(np.clip(street, 0, None)) / 1.6, 0, 1)
    glb.webp(folder / "streets-light.webp", picture)
    said("triangles by square", {n: len(done[n]["i"]) for n in names})
    said("street, middle", np.median(street, (0, 1)).round(3), "files", {p.name: p.stat().st_size for p in folder.iterdir()})
    if "--save" in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[1]).with_suffix(".blend")))


if __name__ == "__main__":
    main()
