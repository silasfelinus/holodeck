"""Lists the finished files, with the size and digest the game checks.

    python manifest.py FOLDER
"""
import hashlib
import json
import sys
from pathlib import Path

folder = Path(sys.argv[1]); files = []
for path in sorted(folder.iterdir()):
    if path.suffix in (".glb", ".webp"):
        data = path.read_bytes()
        # All or nothing: a finished seahorse in an unfinished sea is worse than the place as it is built in code.
        # Without the crew in the round there are still their portraits.
        files.append({"file": path.name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "core": not path.name.startswith(("pilot-", "cats"))})
(folder / "manifest.json").write_text(json.dumps({"version": 1, "sets": {"space-princess": files}}, indent=2) + "\n"); print(len(files), "files", sum(f["bytes"] for f in files), "bytes")
