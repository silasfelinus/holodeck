"""Lists the files of a set, with the size and digest each runtime checks.

    python manifest.py FOLDER SET
"""
import hashlib
import json
import sys
from pathlib import Path

# Without these there is no room to stand in, and the game keeps its older set.
CORE = {"hall": ("hall-layout.json", "hall-house.glb", "hall-tier.glb", "hall-arch.glb", "hall-seat.glb")}

folder, name = Path(sys.argv[1]), sys.argv[2]
target = folder / "manifest.json"
book = json.loads(target.read_text()) if target.exists() else {"version": 1, "sets": {}}
files = []
for path in sorted(folder.iterdir()):
    if path.name.startswith(name + "-") or path.suffix == ".webp":
        data = path.read_bytes()
        files.append({"file": path.name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), **({"core": True} if path.name in CORE[name] else {})})
book["sets"][name] = files
target.write_text(json.dumps(book, indent=2) + "\n")
print(name, len(files), "files", sum(f["bytes"] for f in files), "bytes")
