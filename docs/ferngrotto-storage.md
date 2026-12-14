# Ferngrotto and Alexandria storage

Owner direction 2026-12-14: avoid substantial installations on C:. Prefer D:
for Holodeck source, ComfyUI, inference engines and model checkpoints; E:
for Blender and overflow. Blender portable Windows ZIP under E:/Blender
is preferred; create a portable directory next to blender.exe before
first launch, and configure the executable path explicitly in future
mesh-processing scripts. Do not uninstall existing software or move
checkpoints without verifying the destination and existing references.

All durable generated files belong on Alexandria at
`/mnt/user/pc/kindrobots/`. Proposed private subdirectories (not yet
provisioned): `3d-assets/`, `holodeck/rooms/`, `holodeck/scenes/`,
`holodeck/benchmarks/`. Local scratch and caches are disposable.
Confirm actual Windows mapping with Get-SmbMapping, server ACLs and
web document roots. Never serve private directories through the public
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
