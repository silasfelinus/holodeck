"""One reviewed animal or character with its animation clips, as one GLB.

Runs inside the same disposable Unreal 5.7 project as the static exporter. A
clip that fails is left out with a warning; the animal is still delivered.
"""
from pathlib import Path
import re
import runpy
import unreal

CLIP_PATH = re.compile(r"/Game/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)+\.[A-Za-z0-9_-]+")


def tool(name):
    return runpy.run_path(str(Path(__file__).resolve().with_name(name)))


def options(**wanted):
    result = unreal.GLTFExportOptions()
    result.set_editor_property("export_uniform_scale", 0.01)
    for name, value in wanted.items():
        result.set_editor_property(name, value)
    return result


def write(asset, output, settings):
    messages = unreal.GLTFExporter.export_to_gltf(asset, str(output), settings, set())
    if messages is None or len(messages.errors) or not output.is_file() or output.stat().st_size == 0:
        errors = "; ".join(str(message) for message in messages.errors) if messages is not None else "no result"
        raise RuntimeError("glTF exporter failed: " + errors[:300])
    return [str(message) for message in messages.warnings]


def is_additive(sequence):
    # An additive clip is a difference from another pose and looks broken alone.
    try:
        return sequence.get_editor_property("additive_anim_type") != unreal.AdditiveAnimationType.AAT_NONE
    except Exception:
        return False


def use_mesh(sequence, mesh):
    # Best effort: without this, Unreal exports the skeleton's own preview body.
    # Bones are matched by name afterwards, so another body is still usable.
    try:
        sequence.set_preview_skeletal_mesh(mesh)
    except Exception:
        try:
            sequence.set_editor_property("preview_skeletal_mesh", mesh)
        except Exception:
            pass


def export_clip(sequence, output):
    try:
        write(sequence, output, options(export_vertex_skin_weights=True, export_animation_sequences=True,
                                        export_preview_mesh=False))
    except RuntimeError:
        if output.exists():
            output.unlink()
        write(sequence, output, options(export_vertex_skin_weights=True, export_animation_sequences=True,
                                        export_preview_mesh=True))


def export_character(project, request, object_path, filename):
    output = project / filename
    if output.exists():
        raise RuntimeError("Export output already exists")
    mesh = unreal.load_asset(object_path)
    if mesh is None or not isinstance(mesh, unreal.SkeletalMesh) or mesh.get_path_name() != object_path:
        raise RuntimeError("Expected exact reviewed skeletal mesh")
    repair = tool("unreal-glb-repair.py")["repair_non_finite_ior"]
    warnings = write(mesh, output, options(export_vertex_skin_weights=True, export_animation_sequences=False,
                                           export_morph_targets=True))
    repaired = repair(str(output))
    if repaired:
        warnings.append("Holodeck replaced " + str(repaired) + " non-finite index of refraction value(s) with 1.5")

    scratch = project / "Saved" / "holodeck-clips"
    scratch.mkdir(parents=True, exist_ok=True)
    clips, files = [], []
    try:
        for number, clip_path in enumerate(request["clips"]):
            name = clip_path.rsplit(".", 1)[-1]
            clip = scratch / (filename[:-4] + "-" + str(number) + ".glb")
            files.append(clip)
            try:
                if not CLIP_PATH.fullmatch(clip_path):
                    raise RuntimeError("Invalid reviewed clip path")
                sequence = unreal.load_asset(clip_path)
                if sequence is None or not isinstance(sequence, unreal.AnimSequence):
                    raise RuntimeError("Expected animation sequence")
                if is_additive(sequence):
                    raise RuntimeError("Additive clip, not usable alone")
                use_mesh(sequence, mesh)
                export_clip(sequence, clip)
                repair(str(clip))
                clips.append((name, str(clip)))
            except Exception as error:
                warnings.append("Clip left out: " + name + ": " + str(error)[:300])
        merged = tool("glb-merge-clips.py")["merge_clips"](str(output), clips)
    finally:
        for clip in files:
            if clip.exists():
                clip.unlink()
    warnings.extend("Clip left out: " + name + ": " + reason for name, reason in merged["skipped"])
    warnings.append("Holodeck: %d bones, %d of %d clips" % (
        merged["joints"], len(merged["added"]), len(request["clips"])))
    if not merged["added"]:
        warnings.append("Holodeck: no animation")
    unreal.log("Holodeck character: " + object_path + ": " + warnings[-1])
    return {"schemaVersion": 1, "objectPath": object_path, "filename": filename, "warnings": warnings}
