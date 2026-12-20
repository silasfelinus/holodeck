# Runtime preparation for imported static props (t-090)

The vault exporter writes immutable, deduplicated private GLBs under
`unreal-candidates/<source SHA-256>/` with source-specific delivery receipts.
This stage rechecks the source digest, current entitlement ledger and the
matching source receipt, then calls the existing Conductor
`ops/home-server/prepare_runtime_mesh.py` tool (which runs the existing Blender
probe and validation). It does not copy an optimizer or create a new catalog.

A successful candidate must have no animation or skin, a measured 10,000
triangle budget and no more than 16 MiB of verified GLB bytes. In-budget
original bytes are retained; larger meshes use the shared optimizer. The
original remains unchanged. The candidate directory `runtime-v1` includes
`model.glb`, the shared `receipt.json`, and `import-review.json` pinning the
original source receipt and runtime receipt digests. A new candidate is
published only after the checks pass; repeat runs verify and reuse it.
Unlicensed, modified, invalid or too-big candidates remain held. This is
technical preparation, not visual approval or catalog admission.

The host-owned batch entry point is:

```
node tools/unreal-runtime-prepare.mjs PRIVATE_ROOT LEDGER PYTHON CONDUCTOR_PREPARE_RUNTIME_MESH BLENDER [LIMIT]
```

All arguments are configured by the trusted host, not the tablet or a remote
request. The default bound is 20 new candidates per run; already valid
candidates are reused, and a failure on one does not block another. Subsequent
runs can resume. The existing shared tool has its own source-size and
geometry limits; assets beyond these limits remain held rather than being
silently mangled.

The catalog/runtime bridge must verify the source and runtime receipts and
current rights again on registration/serving. No public distribution is
authorized. Material appearance comparison, thumbnails, collision and
modular snapping still require their own visual/geometry work. This tool is
not yet wired into the background worker, and real-host Blender acceptance
has not been established.
