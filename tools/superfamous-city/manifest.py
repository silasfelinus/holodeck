"""Lists the files of the streets, with the size and digest the headset checks.

    python manifest.py FOLDER
"""
import hashlib
import json
import sys
from pathlib import Path

folder, files = Path(sys.argv[1]), []
for name in ("streets-squares.glb", "streets-light.webp", "streets-tiles.webp"):
    data = (folder / name).read_bytes()
    files.append({"file": name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "core": True})
(folder / "manifest.json").write_text(json.dumps({"version": 1, "sets": {"slime-city-streets": files}}, indent=2) + "\n")
print(len(files), "files", sum(f["bytes"] for f in files), "bytes")
