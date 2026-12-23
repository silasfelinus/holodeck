"""One reviewed Fab pack, one isolated engine session, per-mesh receipts."""
import json
from pathlib import Path
import runpy
import unreal


def main():
    helpers = runpy.run_path(str(Path(__file__).resolve().with_name("unreal-export-pilot.py")))
    project = helpers["isolated_project"]()
    batch = json.loads((project / "batch-request.json").read_text(encoding="utf-8"))
    requests = batch["requests"]
    if batch["schemaVersion"] != 1 or not isinstance(requests, list) or not 1 <= len(requests) <= 25:
        raise RuntimeError("Invalid bounded batch request")
    paths = set()
    filenames = set()
    for request in requests:
        object_path, filename = helpers["validate_request"](request)
        if (object_path in paths or filename in filenames
                or request["inventorySha256"] != batch["inventorySha256"]
                or (project / filename).exists()
                or (project / (filename + ".receipt.json")).exists()):
            raise RuntimeError("Duplicate or stale batch request")
        paths.add(object_path)
        filenames.add(filename)
    summary_path = project / "batch-engine-result.json"
    if summary_path.exists():
        raise RuntimeError("Batch result already exists")
    helpers["scan_inventory"](project, batch["inventorySha256"])
    results = []
    for request in requests:
        filename = request["filename"]
        unreal.log("Holodeck batch export: " + request["objectPath"])
        try:
            if batch.get("kind") == "characters":
                object_path, name = helpers["validate_request"](request)
                character = runpy.run_path(str(Path(__file__).resolve().with_name("unreal-character-export.py")))
                result = character["export_character"](project, request, object_path, name)
            else:
                result = helpers["export_mesh"](project, request)
            result["status"] = "exported"
        except Exception as exc:
            # Leave partial bytes in quarantine, never label them exported.
            result = {"schemaVersion": 1, "objectPath": request["objectPath"],
                      "filename": filename, "status": "failed", "error": str(exc)[:500]}
            unreal.log_warning("Holodeck batch item failed: " + request["objectPath"])
        with (project / (filename + ".receipt.json")).open("x", encoding="utf-8") as handle:
            json.dump(result, handle)
        results.append(result)
    with summary_path.open("x", encoding="utf-8") as handle:
        json.dump({"schemaVersion": 1, "results": results}, handle)
    unreal.log("Holodeck batch finished; outputs require validation")


if __name__ == "__main__":
    main()
