"""Lists the room's files, with the size and digest the game checks.

    python manifest.py FOLDER
"""
import hashlib
import json
import sys
from pathlib import Path

folder = Path(sys.argv[1])
files = []
for path in sorted(folder.glob("alchemy-*")):
    if path.suffix in (".glb", ".webp"):
        data = path.read_bytes()
        # All or nothing: a tower with half its light is worse than the plain one.
        files.append({"file": path.name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "core": True})
(folder / "manifest.json").write_text(json.dumps({"version": 1, "sets": {"alchemy-lab": files}}, indent=2) + "\n")
print(len(files), "files", sum(f["bytes"] for f in files), "bytes")
