"""Lists the files of the set, with the size and digest Holodeck checks.

    python manifest.py FOLDER
"""
import hashlib
import json
import sys
from pathlib import Path

folder = Path(sys.argv[1])
NAMES = ("slime-room.json", "slime-room.glb", "slime-light.webp", "slime-tiles.webp", "slime-pictures.webp")
files = []
for name in NAMES:
    data = (folder / name).read_bytes()
    # The room is one piece: without any of these the plain room stands.
    files.append({"file": name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "core": True})
(folder / "manifest.json").write_text(json.dumps({"version": 1, "sets": {"slime-city": files}}, indent=2) + "\n")
print(len(files), "files", sum(f["bytes"] for f in files), "bytes")
