"""Generate the original Tsunamona blockout; run in Blender 4.5+, not runtime."""
import math
import sys
from pathlib import Path

import bpy

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
arm = bpy.data.armatures.new("Tsunamona")
rig = bpy.data.objects.new("Tsunamona", arm)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
def bone(name, head, tail, parent=None):
    b = arm.edit_bones.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = arm.edit_bones[parent]

bone("hips", (0,0,0.8), (0,0,1.3))
bone("chest", (0,0,1.3), (0,0,2.25), "hips")
bone("head", (0,0,2.25), (0,0,2.95), "chest")
for side, sign in (("L", 1), ("R", -1)):
    for row, z in (("upper", 2.02), ("lower", 1.64)):
        name = f"{row}.{side}"
        bone(name, (.52*sign,0,z), (1.22*sign,0,z-.13), "chest")
        bone(f"{name}.fore", (1.22*sign,0,z-.13), (1.84*sign,0,z-.04), name)
bpy.ops.object.mode_set(mode="OBJECT")
parts = []
def mat(name, rgba):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgba
    m.use_nodes = True
    m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = rgba
    return m
skin = mat("Seafoam", (.075,.55,.44,1))
fin = mat("Coral fins", (.92,.22,.34,1))
web = mat("Honey webbing", (1,.69,.16,1))
eye = mat("Midnight eyes", (.04,.025,.09,1))
def form(owner, p, size, material, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=p)
    ob = bpy.context.object
    ob.scale = size
    ob.rotation_euler.y = tilt
    ob.data.materials.append(material)
    for poly in ob.data.polygons:
        poly.use_smooth = True
    ob.vertex_groups.new(name=owner).add(list(range(len(ob.data.vertices))),1,"REPLACE")
    parts.append(ob)
form("hips",(0,0,1.01),(.74,.45,.48),fin)
form("chest",(0,0,1.68),(.72,.46,.69),skin)
form("chest",(0,-.31,1.66),(.44,.2,.52),web)
form("head",(0,0,2.57),(.62,.48,.53),skin)
form("head",(0,-.32,2.48),(.49,.27,.26),fin)
for sign in (1,-1):
    form("head",(sign*.22,-.38,2.73),(.125,.115,.15),eye)
    form("head",(sign*.59,.02,2.67),(.28,.13,.4),fin,sign*.37)
for x,z in [(-.28,3.03),(0,3.17),(.28,3.03)]:
    form("head",(x,.075,z),(.17,.21,.28),fin,-x)
for side,sign in (("L",1),("R",-1)):
    for row,z in (("upper",2.02),("lower",1.64)):
        name=f"{row}.{side}"
        form(name,(.86*sign,0,z-.06),(.43,.16,.18),skin,sign*.18)
        form(name+".fore",(1.53*sign,0,z-.08),(.38,.14,.16),skin,-sign*.13)
        form(name+".fore",(1.89*sign,-.02,z-.02),(.24,.17,.21),web,-sign*.25)
bpy.ops.object.select_all(action="DESELECT")
for ob in parts:
    ob.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
mesh = bpy.context.object
mesh.name = "Tsunamona_Silhouette"
skin_mod = mesh.modifiers.new("Bind", "ARMATURE")
skin_mod.object = rig
mesh.parent = rig
scene = bpy.context.scene
scene.render.fps = 24
# One 4-beat region per energy; 120 BPM reference only, runtime must clock to real beats.
scene.frame_end = 193
for idx,(label,strength) in enumerate((("quiet",.035),("mellow",.36),("beat",.72),("section",1.0))):
    start = 1 + idx*48
    scene.timeline_markers.new(label, frame=start)
    for step in range(9):
        beat = step / 2
        frame = start + min(step*6,47)
        sway = math.sin(math.tau*beat/4)
        pulse = math.cos(math.tau*beat/2)
        for b in rig.pose.bones:
            b.rotation_mode = "XYZ"
            xyz = (0,0,0)
            if b.name == "hips":
                xyz = (0,0,.24*strength*sway)
            elif b.name == "chest":
                xyz = (.08*strength*pulse,.28*strength*sway,-.15*strength*sway)
            elif b.name == "head":
                xyz = (.11*strength*pulse,-.17*strength*sway,0)
            else:
                sign = 1 if ".L" in b.name else -1
                tier = 1 if b.name.startswith("upper") else -1
                gesture = .56*tier + strength*(.58*sway + .28*tier*pulse)
                if label == "section":
                    gesture += .39*sign*math.sin(math.tau*beat/4)
                xyz = (sign*(gesture if not b.name.endswith("fore") else -.55*gesture),
                       .23*tier*strength*pulse, sign*.16*strength*pulse)
            b.rotation_euler = xyz
            b.keyframe_insert("rotation_euler",frame=frame,group=b.name)
scene.frame_set(117)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"tsunamona.blend"))
bpy.ops.export_scene.gltf(filepath=str(out/"tsunamona.glb"),export_format="GLB",
                          export_animations=True,export_frame_range=True)
mesh.data.calc_loop_triangles()
print(f"TSUNAMONA triangles={len(mesh.data.loop_triangles)} unique_materials={len(set(mesh.data.materials))} joints={len(arm.bones)}")
