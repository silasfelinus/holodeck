"""Lights Dustwater Crossing with Cycles, and models the people in it.

    node plan.mjs plan.json
    python build.py plan.json FOLDER [--draft]

The town's parts come from packages/wasteland, so what is seen here is what is
bumped into there; figures.py has its people. Light is baked on every point (a low
moon, the sky, every lantern and fire, and what the sand throws back) and, for the
ground, into a picture. The studio is the city's (../superfamous-city/city.py).
"""
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "superfamous-city")]
import city
import figures
import glb
import sculpt
from city import GLOW, MOST, swap

SAND = (0.44, 0.38, 0.36)


class Desert(city.Studio):
    """The same studio with a night in it."""

    def evening(self, sun):
        scene, world = self.scene, self.scene.world
        for lamp in [o for o in scene.objects if o.type == "LIGHT"]:
            bpy.data.objects.remove(lamp)
        ramp = next(n for n in world.node_tree.nodes if n.type == "VALTORGB").color_ramp
        while len(ramp.elements) > 1:
            ramp.elements.remove(ramp.elements[-1])
        # Below the horizon, along it, and overhead.
        sky = np.array(sun["sky"])
        ramp.elements[0].position, ramp.elements[0].color = 0.46, (0.035, 0.028, 0.040, 1)
        ramp.elements.new(0.52).color = (0.44, 0.38, 0.47, 1); ramp.elements.new(0.64).color = (0.30, 0.27, 0.42, 1); ramp.elements.new(0.9).color = (*(sky * 0.7), 1)
        world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
        light, way = np.array(sun["light"]), np.array(sun["way"])
        data = bpy.data.lights.new("sun", "SUN"); data.energy, data.color, data.angle = float(light.max() * np.pi * 1.05), light / light.max(), 0.05
        lamp = bpy.data.objects.new("sun", data); lamp.rotation_euler = sculpt.aim(-swap(way)); scene.collection.objects.link(lamp)

    def fire(self, at, color, power):
        data = bpy.data.lights.new("lamp", "POINT")
        data.energy, data.color, data.shadow_soft_size = power * 17, city.linear(city.hexed(color)) * 0.55 + 0.45 * np.array(city.hexed(color)), 0.14
        thing = bpy.data.objects.new("lamp", data); thing.location = swap(at)
        self.scene.collection.objects.link(thing)


def picture(studio, area, size):
    """The light on the sand, as a picture of `area`."""
    image = bpy.data.images.new("sand", size, size, float_buffer=True, alpha=False)
    bpy.ops.mesh.primitive_plane_add(size=area["metres"], location=(area["x"], area["z"], 0.012))
    thing = bpy.context.object; m = studio.material("sand", False); thing.data.materials.append(m)
    node = m.node_tree.nodes.new("ShaderNodeTexImage"); node.image = image; m.node_tree.nodes.active = node
    for ray in ("diffuse", "glossy", "shadow", "transmission", "camera"):
        setattr(thing, "visible_" + ray, False)
    studio.scene.render.bake.margin = 0
    studio.scene.cycles.samples = 12 if size < 1000 else 40
    studio.bake(thing, "IMAGE_TEXTURES")
    out = np.array(image.pixels[:], "f4").reshape(size, size, 4)[:, :, :3]
    bpy.data.objects.remove(thing)
    return calm(out)


def soft(a, wide):
    """A blur, by three boxes."""
    for _ in range(3):
        for axis in (0, 1):
            a = sum(np.roll(a, k, axis) for k in range(-wide, wide + 1)) / (2 * wide + 1)
    return a


def calm(out):
    """What is left of the grain goes, and the edges of shadows stay: only where it is grainy is it smoothed wide, and never from under a thing that stands there."""
    middle = np.median(np.stack([np.roll(out, (a, b), (0, 1)) for a in (-1, 0, 1) for b in (-1, 0, 1)]), 0)
    free = (middle.sum(2, keepdims=True) > 0.03).astype("f4")
    wide = soft(out * free, 4) / np.maximum(soft(free, 4), 0.02)
    grain = soft(np.abs(out - middle).sum(2, keepdims=True) * free, 4) / np.maximum(soft(out.sum(2, keepdims=True) * free, 4), 0.02)
    k = np.clip((grain - 0.03) / 0.09, 0, 1) * free
    return middle * (1 - k) + wide * k


def placed(body, at, yaw):
    c, s = np.cos(-yaw), np.sin(-yaw); turn = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return body | dict(p=body["p"] @ turn.T + swap(at), n=body["n"] @ turn.T)


def even(normals):
    """What falls on somebody who moves about: the moon from the end of the street, a little of somebody's lamp, and their own shape."""
    n = normals; k = 0.34 + 0.24 * n[:, 2]; moon = np.clip(n[:, 0] * -0.08 + n[:, 1] * 0.93, 0, 1); lamp = np.clip(0.25 - n[:, 1] * 0.4 + n[:, 0] * 0.3, 0, 1)
    return np.column_stack([k * 0.9 + moon * 0.8 + lamp * 0.62, k * 0.85 + moon * 0.86 + lamp * 0.42, k * 1.1 + moon * 1.05 + lamp * 0.2])


def main():
    draft, folder = "--draft" in sys.argv, Path(sys.argv[2])
    folder.mkdir(parents=True, exist_ok=True)
    plan = json.loads(Path(sys.argv[1]).read_text()); begun = time.time()
    said = lambda *words: print("%5.0f s" % (time.time() - begun), *words, flush=True)
    done = {}
    for cast in plan["casts"]:
        shaped = lambda key, n: np.array(cast[key], "f8").reshape(-1, n)
        done[cast["name"]] = dict(p=swap(shaped("positions", 3)), n=swap(shaped("normals", 3)), c=shaped("colors", 4)[:, :3], f=shaped("faces", 4), r=shaped("rims", 2), i=np.array(cast["indices"]).reshape(-1, 3))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    folk = {f["id"]: figures.body(figures.FOLK[f["id"]](), 7 * k) for k, f in enumerate(plan["folk"])}
    foes = {f"foe-{who}-{piece}": figures.body(m) for who in plan["foes"] for piece, m in figures.FOES[who]().items()}
    said("people", {k: len(b["i"]) for k, b in (folk | foes).items()})
    studio = Desert(16 if draft else 96); studio.scene.cycles.sample_clamp_indirect = 4; studio.evening(plan["sun"])
    lit = {name: d for name, d in done.items()}
    for f in plan["folk"]:
        lit["folk-" + f["id"]] = placed(folk[f["id"]], f["at"], f["yaw"])
    for name, d in lit.items():
        studio.mesh(name, d["p"], d["i"], d["c"], np.where(np.round(d["f"][:, 2]) == GLOW, 1.6, 0))
    g = plan["ground"]; points = swap(np.array(g["positions"]).reshape(-1, 3)); studio.mesh("ground", points, np.array(g["indices"]).reshape(-1, 3), np.tile(SAND, (len(points), 1)), np.zeros(len(points)))
    for lamp in plan["lamps"]:
        studio.fire(lamp["at"], lamp["color"], lamp["power"])
    names = list(lit)
    said(sum(len(d["p"]) for d in lit.values()), "points,", sum(len(d["i"]) for d in lit.values()), "triangles")
    light = studio.probe(np.concatenate([lit[n]["p"] for n in names]), np.concatenate([lit[n]["n"] for n in names]))
    said("light on every point, middle", np.median(light, 0).round(3), "most", np.percentile(light, 98, 0).round(2))
    light = city.heal(light, [lit[n] for n in names])
    byte = lambda a: np.round(np.clip(a, 0, 1) * 255).astype("u1")
    meshes, at = [], 0

    def keep(name, d, here):
        glows = np.round(d["f"][:, 2]) == GLOW
        kept = np.sqrt(np.clip(np.where(glows[:, None], MOST, here) / MOST, 0, 1))
        meshes.append((name, dict(POSITION=swap(d["p"]).astype("f4"), COLOR_0=byte(d["c"]), COLOR_1=byte(kept), TEXCOORD_0=d["f"][:, :2].astype("f4"), TEXCOORD_1=d["f"][:, 2:].astype("f4"), TEXCOORD_2=d["r"].astype("f4")), d["i"].astype("u4")))

    for name in names:
        n = len(lit[name]["p"]); keep(name, folk[name[5:]] if name.startswith("folk-") else lit[name], light[at:at + n] * 0.85 + even(folk[name[5:]]["n"]) * 0.42 if name.startswith("folk-") else light[at:at + n]); at += n
    for name, d in foes.items():
        keep(name, d, even(d["n"]))
    glb.write(folder / "waste-town.glb", meshes, plan["mark"])
    sand = picture(studio, plan["picture"], 384 if draft else 1280) * 1.2
    glb.webp(folder / "waste-light.webp", np.clip(np.sqrt(np.clip(sand, 0, None)) / plan["picture"]["scale"], 0, 1), 84)
    said("sand, middle", np.median(sand, (0, 1)).round(3), "files", {p.name: p.stat().st_size for p in folder.iterdir()})


main()
