"""One reviewed static mesh, inside a disposable Unreal 5.7 project."""
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import unreal


def isolated_project():
    project = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
    if not project.name.startswith("unreal-inventory-") or not (project / "HolodeckInventory.uproject").is_file():
        raise RuntimeError("Expected disposable Holodeck project")
    return project


def validate_request(request):
    object_path = request["objectPath"]
    filename = request["filename"]
    if request["schemaVersion"] != 1 or not re.fullmatch(r"/Game/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)+\.[A-Za-z0-9_-]+", object_path):
        raise RuntimeError("Invalid reviewed object path")
    expected = hashlib.sha256(object_path.encode("utf-8")).hexdigest()[:32] + ".glb"
    if filename != expected:
        raise RuntimeError("Unexpected output filename")
    return object_path, filename


def scan_inventory(project, inventory_sha256):
    inventory = project / "inventory.json"
    if Path(os.environ["HOLODECK_UNREAL_INVENTORY_OUT"]).resolve() != inventory:
        raise RuntimeError("Invalid isolated inventory path")
    if inventory.exists():
        raise RuntimeError("Inventory must not already exist")
    # Reuse the proven scanner before loading any asset. A different registry
    # must be reviewed again, not silently accepted.
    runpy.run_path(str(Path(__file__).resolve().with_name("unreal-inventory.py")), run_name="__main__")
    if hashlib.sha256(inventory.read_bytes()).hexdigest() != inventory_sha256:
        raise RuntimeError("Fresh registry differs from reviewed inventory")


def export_mesh(project, request):
    object_path, filename = validate_request(request)
    output = project / filename
    if output.exists():
        raise RuntimeError("Export output already exists")
    asset = unreal.load_asset(object_path)
    if asset is None or not isinstance(asset, unreal.StaticMesh) or asset.get_path_name() != object_path:
        raise RuntimeError("Expected exact reviewed static mesh")
    options = unreal.GLTFExportOptions()
    options.set_editor_property("export_uniform_scale", 0.01)
    messages = unreal.GLTFExporter.export_to_gltf(asset, str(output), options, set())
    if messages is None or len(messages.errors) or not output.is_file() or output.stat().st_size == 0:
        raise RuntimeError("glTF exporter failed")
    warnings = [str(message) for message in messages.warnings]
    repair = runpy.run_path(str(Path(__file__).resolve().with_name("unreal-glb-repair.py")))
    repaired = repair["repair_non_finite_ior"](str(output))
    if repaired:
        warnings.append("Holodeck replaced " + str(repaired) + " non-finite index of refraction value(s) with 1.5")
    return {"schemaVersion": 1, "objectPath": object_path, "filename": filename, "warnings": warnings}


def main():
    project = isolated_project()
    request = json.loads((project / "pilot-request.json").read_text(encoding="utf-8"))
    _, filename = validate_request(request)
    receipt = project / "pilot-engine-receipt.json"
    if receipt.exists() or (project / filename).exists():
        raise RuntimeError("Pilot outputs must not already exist")
    scan_inventory(project, request["inventorySha256"])
    result = export_mesh(project, request)
    with receipt.open("x", encoding="utf-8") as handle:
        json.dump(result, handle)
    unreal.log("Holodeck static mesh pilot exported; validation and catalog review pending")


if __name__ == "__main__":
    main()
