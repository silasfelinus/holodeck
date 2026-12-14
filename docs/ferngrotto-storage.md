# Ferngrotto and Alexandria storage

Owner direction 2026-12-14: avoid substantial installations on C:. Prefer D:
for Holodeck source, ComfyUI, inference engines and model checkpoints; E:
for Blender and overflow. Owner verified Blender 5.2.5 LTS at
`E:/Blender Foundation/Blender 5.2/blender.exe` on 2026-12-14;
portable directory created and background bpy startup printed
HOLODECK READY. Configure the executable explicitly in future
mesh-processing scripts. Do not uninstall existing software or move
checkpoints without verifying the destination and existing references.

All durable generated files belong on Alexandria at
`/mnt/user/pc/kindrobots/`. Proposed private subdirectories (not yet
provisioned): `3d-assets/`, `holodeck/rooms/`, `holodeck/scenes/`,
`holodeck/benchmarks/`. Local scratch and caches are disposable.
Owner confirmed Z: maps to the Alexandria pc share, with status OK.
Prefer the UNC path for service configuration to avoid per-logon
drive mappings. Server ACLs, web document roots and save semantics
remain to be verified. Never serve private directories through the public
image mount; never store session tokens or raw voice recordings there.

SceneStore uses sync of an exclusive pending file followed by no-replace
hard-link publication. SMB support must be measured before saving real
rooms. On an existing dedicated private share root, run:

    node tools/storage-preflight.mjs "Z:/kindrobots/holodeck/rooms"

Substitute the verified mapping; Z: is an example only. The probe creates
an isolated random test directory, uses synthetic files, checks exclusive
creation, sync, competing hard-link publication, byte readback and cleanup.
It never creates the root or touches existing rooms. A failed probe means
no production network saves until a safe publication alternative is tested.
Passing is necessary, not proof of crash durability, service-account
permissions, ACL, network outage recovery or physical device readiness.

Owner screenshot 2026-12-14: local Threshold demo at 127.0.0.1:5173 with
60 FPS overlay. Not a controlled benchmark or shared-room test. RTX 3060
12 GiB and existing ComfyUI/Ollama/Serendipity services verified by owner
terminal inventory; GPU was occupied at inventory time. No competing
unmanaged inference or model installs.
