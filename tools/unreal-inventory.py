"""Unreal 5.7 commandlet: disk registry metadata only, no asset loading or saving."""
import json
import os
from pathlib import Path
import unreal

def main():
    output = Path(os.environ["HOLODECK_UNREAL_INVENTORY_OUT"])
    project = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
    if output.parent.resolve() != project or output.name != "inventory.json":
        raise RuntimeError("Inventory must stay inside isolated workspace")
    registry = unreal.AssetRegistryHelpers.get_asset_registry()
    registry.scan_paths_synchronous(["/Game"], True)
    options = unreal.AssetRegistryDependencyOptions(
        include_soft_package_references=True,
        include_hard_package_references=True,
        include_game_package_references=True,
        include_editor_only_package_references=True,
    )
    rows = []
    for asset in registry.get_assets_by_path("/Game", True, True) or []:
        package = str(asset.package_name)
        if not package.startswith("/Game/"):
            continue
        deps = registry.get_dependencies(asset.package_name, options)
        rows.append({
            "packageName": package,
            "assetName": str(asset.asset_name),
            "className": str(asset.asset_class_path.asset_name),
            "dependencies": None if deps is None else sorted(set(str(dep) for dep in deps)),
        })
    if not rows:
        raise RuntimeError("Registry returned no project assets")
    rows.sort(key=lambda row: (row["packageName"], row["assetName"]))
    with output.open("x", encoding="utf-8") as handle:
        json.dump({"schemaVersion": 1, "engine": unreal.SystemLibrary.get_engine_version(),
                   "assets": rows}, handle, indent=2, ensure_ascii=False)
    unreal.log("Holodeck inventory: %d asset registry entries" % len(rows))

if __name__ == "__main__":
    main()
