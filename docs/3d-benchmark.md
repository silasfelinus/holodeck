# Local 3D generation: benchmark and asset contract (partial t-012)

Status: upstream research and executable, read-only GLB inspection. No model has
been installed or run on Ferngrotto in this task. No selected engine is locked.

## Candidate order

The documented host is RTX 3060 12 GiB with ~24 GB RAM; shared with text, image,
video and training. Upstream memory claims are screening evidence, not measured
fit on this host.

| Candidate | Upstream evidence | Decision |
| --- | --- | --- |
| [TripoSR](https://github.com/VAST-AI-Research/TripoSR) | ~6 GB, image-to-mesh, MIT code and weights | First baseline; texture quality may limit use |
| [Hunyuan3D-2mini via ComfyUI](https://github.com/Comfy-Org/docs/blob/main/tutorials/3d/hunyuan3D-2.mdx) | ~5 GB mini shape; full pipeline advertised around 12 GB | Second shape candidate; separate texture feasibility, check model license |
| [Stable Fast 3D](https://github.com/Stability-AI/stable-fast-3d) | ~6 GB, textured mesh; [community license](https://github.com/Stability-AI/stable-fast-3d/blob/main/LICENSE.md) | Compare after terms and access are verified |
| [Hunyuan3D-2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) | 10 GB shape, 21 GB texture, 29 GB total | Do not default to this full pipeline |
| [TRELLIS](https://github.com/microsoft/TRELLIS), [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | 16/24 GB official requirements | Defer stock workflows; low-memory forks require separate evidence |

Hunyuan is not an MIT-style license; review the exact model's
[terms](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE)
and distribution/territory restrictions before using outputs in an app.
Review all checkpoints, dependencies, input art rights and generated asset
use conditions. Do not accept gated terms on the owner's behalf.

### Installed geometry profiles: license screening (2026-12-16)

The upstream weight publications, not merely the Python integration license,
identify the installed candidates as Tencent Hunyuan community-licensed
models. This is screening evidence, not confirmation of the exact local
checkpoint bytes or a legal clearance.

| Profile | Weight publication | Terms reviewed |
| --- | --- | --- |
| `mv-turbo` | [Hunyuan3D-2mv Turbo](https://huggingface.co/tencent/Hunyuan3D-2mv/tree/main/hunyuan3d-dit-v2-mv-turbo), [Comfy repack](https://huggingface.co/Comfy-Org/Hunyuan-3D-2.0) | [2.0 weight license, pinned revision](https://huggingface.co/tencent/Hunyuan3D-2mv/blob/16fbe5d77e7db914011e4418df1fc879be772bcd/LICENSE), [current upstream terms](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE) |
| `v2.1` | [Hunyuan3D-2.1](https://huggingface.co/tencent/Hunyuan3D-2.1) | [2.1 weight license, pinned revision](https://huggingface.co/tencent/Hunyuan3D-2.1/blob/71c41a215032b6f108c85a97ece57f3b9ddc1150/LICENSE), [current upstream terms](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE) |
| TripoSR (comparison candidate, not installed by this task) | [Stability AI weight publication](https://huggingface.co/stabilityai/TripoSR) | MIT per weight model card; [pinned model card](https://huggingface.co/stabilityai/TripoSR/blob/77ac836c6efe30abc6150108122b41880a9fbaac/README.md). Review actual dependencies, artifacts and source rights before admission. |

Both Hunyuan agreements restrict the licensed territory to regions outside
the EU, UK and South Korea (§1.l). Their §5.c applies the territorial
restriction to generated outputs too; §5.b restricts using outputs to improve
other AI models. §6.d disclaims Tencent's ownership of outputs but does not
remove these restrictions. Current upstream §3 includes distribution/service
notice and non-affiliation obligations; §4 specifies a release-date MAU
threshold for separate permission. The AUP also applies.

Engineering recommendation: preserve both installed profiles as private
benchmark candidates subject to actual rights verification. Do not use their
outputs as unrestricted global library assets. The US pilot location alone
does not establish acceptance of terms, input-art rights, or authorization
for any particular downstream audience. TripoSR is worth a matched benchmark
if a permitted local installation and dependency review can be arranged;
no model switch or installation is implied.

Before catalog promotion, record the exact local checkpoint SHA-256, upstream
repository and revision, applicable weight and dependency terms, input
provenance, review date, permitted operations and audience/territory scope.
Carry these through optimization and derived versions. Unknown provenance
must remain private candidate-only; private staging or a passing geometry
receipt is not rights approval. Do not train other models on Hunyuan output,
serve it to an unrestricted audience, or grant export/publication based only
on model identity or a successful render. Rights of third-party Unreal
assets remain independent of model licensing and must be checked per asset
and operation. Recheck current terms before any distribution decision.


Text-to-3D baseline: generate the reference image via the existing Kind Robots
ArtJob lane, then perform image-to-3D locally. This keeps the prompt, model,
source image, style and queue provenance traceable.

## Matched test

Use three rights-cleared reference images (one rigid prop, one textured furniture
piece, one full-body stylized character), same bytes across candidates.
Character reconstruction is not proof of a usable rig. Record input SHA-256,
model/checkpoint revision and digest, provider/version, dependency versions,
seed/settings, preprocessing and output receipt. For each candidate run one
cold and two warm attempts per reference under the existing GPU lease.
Record queue wait separately from cold load, inference, texture and export;
sample peak VRAM/RAM, output bytes, failures and unload/recovery. Compare the
same image at matched resolution where practical. Do not stop an active render
or start a competing unmanaged GPU consumer. Use the existing scheduler and
confirm normal art resumes. No public service, paid endpoint, or installation
is authorized by this document.

The read-only Node inspector can process local GLB outputs:

```sh
node tools/inspect-glb.mjs /path/to/asset.glb
npm test
```

It reports file digest/bytes, mesh and primitive definitions, estimated
definition triangle count, embedded images, materials, animations and skins.
It rejects malformed envelope lengths, nonembedded buffers/images, invalid
buffer views, missing references and unsupported topology. It does **not**
fully validate accessor ranges/decoded data, compressed extensions, geometry,
instancing, rig weights, materials, texture dimensions, or visual quality.
Production acceptance still requires the complete Blender/glTF validation
path in t-015. No source file is modified or uploaded.

Score visual fidelity, silhouette, back-side plausibility, texture seams,
watertightness where needed, topology and ease of optimization against the
same view turntable. Keep rejected outputs and failure receipts local. Mark
every measurement with real host identity, timestamp and test conditions;
never synthesize absent performance figures.

## Draft contract v1

Private immutable artifact: opaque asset ID and revision, GLB 2.0, SHA-256,
byte length, content kind (prop/environment/character), source ArtJob and
reference ArtImage IDs, provider/model/revision/license provenance, generation
settings, optimization version, geometry/texture budgets and validation
result. Record optional rig, animation, thumbnail and collision metadata.
Keep the catalog and ArtJob receipts in Kind Robots, runtime references by
authorized ID/revision in Holodeck. No filesystem path in client manifests.

Owner-directed Alexandria root: non-public sibling `kindrobots/3d-assets`, with immutable
`<asset-id>/<revision>/model.glb` and separate validated thumbnail/manifest.
The share mapping, ACL and provisioning are unverified. Keep checkpoints and engines on D:, Blender on E:, and persistent created assets on Alexandria. See [host storage](ferngrotto-storage.md). Use the canonical local
storage config, bounded upload, read-back hash, atomic promotion, authorization
and maturity filtering. GLB and private thumbnail must not be served by the
public image mount.

Initial **targets**, not measurements: individual small prop <= 10k triangles,
hero character <= 30k, initial room visible geometry <= 150k, atlas textures
typically 1024px and maximum 2048px per texture, prop <= 5 MiB GLB. Measure
draw calls, visible instances, frame timing and actual headset memory before
locking budgets. Separate raw candidates from optimized deliverable GLBs.
Preserve source bytes; failed validation never becomes a delivered asset.

## Remaining evidence

Actual host runs, license/access clearance, texture and rig quality comparison,
final provider selection and actual asset root/permissions remain open.
No benchmark receipts are fabricated. Return this task to ready after this
partial tooling lands.

## Host run receipts

After a real scheduled GPU attempt, record the observed data in a private local
JSON file (do not commit it). The receipt helper hashes the reference bytes
and inspects a successful GLB without modifying the source files:

```sh
node tools/benchmark-receipt.mjs RUN.json INPUT.png OUTPUT.glb
# Failed attempt: omit OUTPUT.glb.
```

Required run keys: category (prop, furniture, character), attempt (cold,
warm-1, warm-2), startedAt (UTC), host, gpu, provider, modelRevision,
checkpointSha256, license, settings object, status (success or failed),
recovered (boolean), and measurements with queueMs, loadMs, inferenceMs,
textureMs, exportMs, peakVramMiB and peakRamMiB. Use explicit null for any
unmeasured or inapplicable metric. Failed runs also require failure text.
The helper prints JSON to stdout; save it locally with the leased job's other
evidence. Never include credentials in settings. It neither launches a model
nor asserts that supplied timings are independently verified. Compare receipts
only for identical input digests and matched settings; assess actual visual
quality separately.

Owner host evidence (2026-12-14): local Hunyuan3D v2 FP16, v2 MV Turbo and v2.1
checkpoint filenames and registered native ComfyUI mesh workflow nodes confirmed.
Blender 5.2.5 LTS on E: runs headless and exposes glTF export. Prefer testing the
existing v2 geometry checkpoint first under the GPU lease, then evaluate
multiview/texture paths. Registration and file presence are not model inference
or quality evidence. Generate, bake, validate and stage on D:; transfer finished
artifacts to Alexandria with destination digest verification before local cleanup.

## Headless workflow preparation (owner direction 2026-12-14)

The ComfyUI graphical interface is not needed; do not wait for a manual
render or ask the owner to interrupt normal processing. The local API loader
reported exactly 3D\\hunyuan3d-dit-v2-mv-turbo.safetensors and
3D\\hunyuan_3d_v2.1.safetensors. Prefer these before any download. Native
node schemas observed on Ferngrotto support conditioning, VAE voxel decode,
surface-net meshing and SaveGLB; graph preparation checks the full live
object_info including exact checkpoint strings, input names and connected types.

`tools/hunyuan-workflow.mjs` builds an API prompt for the existing leased
worker from a staged Comfy input name, unique job ID, profile and deterministic
seed. Profiles follow the official local graph structure for
[MV Turbo](https://comfy.org/hub/workflows/hy-3d-2-0-mv-turbo-dce6a906dc66/)
(front-only conditioning for a matched single-image benchmark) and
[v2.1 single-view](https://comfy.org/hub/workflows/hy-3d-2-1-single-view-to-model/).
No cloud credentials or partner nodes. These are geometry-only profiles;
textures and rigging are separate stages. The helper never submits a job.
After a leased worker has observed successful history and collected the exact
local GLB path for its own output node, `tools/mesh-candidate.mjs` verifies
job-scoped filename and structural inspection, returning a candidate receipt,
not catalog approval. Run all generation and staging on D:, then perform
Blender validation and verified delivery to Alexandria. Do not accept arbitrary
workflow JSON or paths from the frontend.

No actual GPU test is claimed. The next integration is the existing ArtJob
worker's leased submission, history/timeout reconciliation and download path;
no separate queue, cloud API or manual UI is required. Do not release the GPU
lease while an owned prompt is still running. Model licenses and quality
remain unverified. The intended first architecture is an initially unpopulated
Nexus Port with Dream portals, modular architecture and an Infinite Archive
of doors/stairs as a later destination, subject to existing scene and catalog
roadmap tasks.

## Leased execution adapter (partial t-013)

`tools/mesh-executor.mjs` exposes submit and poll functions for a trusted relay
caller. The caller must own the existing GPU lease, provide the staged authorized
reference, unique attempt ID, existing local output/journal roots, and fixed model
profile. Submission validates live node schemas, writes an exclusive durable intent,
and POSTs exactly once to loopback ComfyUI. Save the prompt receipt for restart;
polling the same attempt never resubmits. A lost submit response is ambiguous and
requires reconciliation, not a fresh prompt. A pending history response is not a
failure and does not authorize releasing the GPU lease. Only a successful completed
history entry with exactly one GLB from the expected SaveGLB node and job directory
can produce the geometry candidate receipt. The native output format is documented
in [SaveGLB source](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_save_3d.py).
No server completion, production claim advertisement, catalog registration or live
GPU execution is enabled by this adapter. Caller-side journal/lease reconciliation,
Blender validation, verified transfer and catalog delivery remain required.

## Reproducible benchmark matrix (partial t-012)

`tools/benchmark-plan.mjs` generates the data-only 18-run matrix: three distinct
rights-cleared ArtImage references, two installed geometry profiles, and three
target thermal conditions per pair. The same reference ID, expected SHA-256
and seed are used across both profiles. The private manifest contains exactly
`schemaVersion: 1`, `suiteId` (a unique lowercase slug), `seed`, and
`references` with `prop`, `furniture`, `character` entries containing
`artImageId`, `sha256`, and `rightsCleared: true`. Rights clearance is an
explicit input assertion, not something the tool can verify.

The plan yields stable request keys and the dedicated mesh-enqueue request shape
for the existing ArtJob path. It does not POST, lease the GPU, load a model or
provide new queue state. The runner must submit one next request at a time,
recover its job by the same key after a lost response, observe actual host
conditions, and persist real receipts before advancing. Use a fresh suite ID
for a deliberately different experimental configuration.

`reconcileBenchmark(manifest, entries)` validates a completed prefix of the
matrix. Each entry contains `requestKey`, `jobId`, and a version-1 receipt
from the existing benchmark receipt builder; its settings include the actual
profile and seed. A changed input digest, wrong settings, reused job ID or
skipped run is rejected. Missing metrics stay missing. An unrecovered outcome
stops advancement until the owning relay reconciles it. The next submission is
data only and must be executed through the existing GPU lease, never directly
against ComfyUI from a separate process. Cold/warm labels are targets, not
evidence that the model was actually cold or warm; shared scheduling may prevent
a valid warm comparison. Do not treat completion of the matrix as success of
all attempts, proof of license clearance or approval of an asset. Raw private
manifests and observations stay off Git.

For offline inspection, the CLI accepts a local manifest JSON, optionally
followed by a receipt entries JSON file. Automated callers can import the pure
functions instead. This is not a requirement for the owner to issue individual
job commands. No actual benchmark result is claimed.
