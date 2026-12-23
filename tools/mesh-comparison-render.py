"""Matched views of one GLB for the mesh comparison, run inside Blender.

blender --background --factory-startup --disable-autoexec --python THIS -- MODEL.glb OUT_PREFIX [clay]

Every model is centred, scaled to the same longest side and seen from the same
four places under the same light, so candidates differ only in themselves.
"clay" swaps every material for one grey, to judge shape alone.
"""
import math
import sys

import bpy
from mathutils import Euler, Vector

# Degrees round the model; glTF's front arrives facing -Y.
VIEWS = {"front": 0, "three-quarter": 35, "side": 90, "back": 180}
SIZE = 448


def scene_meshes(model):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if bpy.ops.import_scene.gltf(filepath=model) != {"FINISHED"}:
        raise SystemExit("import failed")
    return [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]


def normalize(meshes):
    points = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    low = Vector(min(p[i] for p in points) for i in range(3))
    high = Vector(max(p[i] for p in points) for i in range(3))
    root = bpy.data.objects.new("root", None)
    bpy.context.scene.collection.objects.link(root)
    for obj in [o for o in bpy.context.scene.objects if o.parent is None and o is not root]:
        obj.parent = root
    scale = 1 / max(high - low)
    root.scale = (scale,) * 3
    root.location = -(low + high) / 2 * scale


def clay(meshes):
    grey = bpy.data.materials.new("clay")
    grey.use_nodes = True
    shader = grey.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.45, 0.45, 0.45, 1)
    shader.inputs["Roughness"].default_value = 0.7
    for obj in meshes:
        obj.data.materials.clear()
        obj.data.materials.append(grey)


def studio():
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("studio")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes["Background"]
    background.inputs[0].default_value = (0.8, 0.8, 0.8, 1)
    background.inputs[1].default_value = 0.55
    rig = bpy.data.objects.new("rig", None)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 70
    camera.location = (0, -3.3, 0.75)
    camera.rotation_euler = (-camera.location).to_track_quat("-Z", "Y").to_euler()
    key = bpy.data.objects.new("key", bpy.data.lights.new("key", "SUN"))
    key.data.energy = 2.6
    key.data.angle = 0.3
    key.rotation_euler = Euler((math.radians(50), 0, math.radians(-35)))
    for obj in (rig, camera, key):
        scene.collection.objects.link(obj)
    camera.parent = key.parent = rig
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    return rig


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    meshes = scene_meshes(args[0])
    normalize(meshes)
    if args[2:] == ["clay"]:
        clay(meshes)
    rig = studio()
    for name, degrees in VIEWS.items():
        rig.rotation_euler = (0, 0, math.radians(degrees))
        bpy.context.scene.render.filepath = f"{args[1]}-{name}.jpg"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
