# Kind Universe mesh provider comparison (t-084)

## What the repository actually does today

The 2026-12-14 host inventory recorded Hunyuan v2 FP16, MV Turbo and v2.1
checkpoints, and Blender 5.2.5 LTS headless export. The 12 GiB RTX 3060 is
shared with image, audio, video and text workloads. These are historical host
observations, not a fresh inventory or a simultaneous benchmark.

The current Holodeck graph permits only two registered geometry profiles:
MV Turbo (3072 latent resolution, 20 steps, CFG 4, front image, no crop) and
v2.1 (4096, 30 steps, CFG 5, center crop). Both use Euler/normal,
octree resolution 256, surface-net threshold .6 and output geometry-only GLB.
Neither paints textures. Conductor's Blender probe welds, drops small islands,
decimates, may voxel-remesh, checks open edges and degenerate geometry, and
reimports the result; simplification explicitly exports with materials NONE,
animations false. The relay currently delivers the validated master (90k target,
100k limit), not the planned one-pass textured 10k/30k runtime workflow.
The Kind Robots mesh request schema has no budget-class field yet. Do not send
one. The Mushroom Throne pilot (ArtJob 84083) is evidence of a delivered
local mesh, not of competitive color, rigging or asset throughput.

The immediate quality work remains t-015: test registered paint nodes without
installing anything, preserve materials/UVs through optimization, guard against
loss of thin intentional parts, distinguish master from runtime, and report
measured texture dimensions. Reuse the existing relay and catalog. Character
tests here compare static appearance; rigging, deformation and visemes are
separate. Never apply the geometry-only decimator to a cloud textured asset
and claim the resulting texture score is equivalent.

## Ten matched reference prompts

Run `node tools/mesh-comparison.mjs prompts` for all exact prompts and target
budget classes. Each is original, a single isolated object, front three-quarter
view, flat neutral background, diffuse lighting, no distractors. Generate a
reference through existing ArtJob image generation, review silhouette and
anatomy, and archive the final image's exact bytes. Use the same reference
image for local and externally generated candidates; a text-only Meshy trial
is a separate experiment, not a matched image-to-3D result.

| Asset | Target | Art direction |
| --- | --- | --- |
| Slime mutant | Hero | Translucent lime jelly, purple organic armor, stout arms |
| Humanoid explorer | Hero | Friendly adult, A-pose, separate limbs, utility jacket |
| Magical toy blaster | Prop | Oversized lavender crystal, brass and teal, rounded |
| Curio cabinet | Prop | Open empty walnut shelves, carved arch, stable supports |
| Treasure chest | Prop | Blue painted wood, gold corners, chunky lock |
| Rubber duck | Prop | Yellow toy, orange beak, clean simple silhouette |
| Arcade cabinet | Hero | Turquoise/magenta enamel, blank marquee and screen recess |
| Fantasy tree | Hero | Twisted trunk, mint canopy, roots and mushrooms |
| Wearable hat | Prop | Purple felt, teal ribbon, hollow underside |
| Robot companion | Hero | Cream ceramic, teal joints, dark glass expressive face |

Prop target 10k triangles; hero target 30k. For this comparison use a
conservative common 5 MiB runtime ceiling and maximum 2048 px texture edge
(target 1024). Those are comparison targets, not new runtime enforcement.
Use neutral, consistent front/back/side/three-quarter renders and a matched
scale, lighting and viewing distance. Score each dimension 1 (unusable),
3 (usable with minor flaws), 5 (production-quality); blind labels where
possible. Score silhouette, reference fidelity, back plausibility, surface,
texture and game readiness. Record actual cleanup time and Quest frame time
if measured. Do not infer skinning from appearance. The usable flag requires a
textured inspected runtime within budget plus explicit reviewer scores:
all >= 3, readiness >= 4. It is not a production approval or headset test.

## How to compare

The version-1 comparison manifest is private JSON containing exactly:
`schemaVersion: 1`, unique lowercase `suiteId`, nonnegative integer `seed`,
`references` (one entry per exact prompt ID, each
`{artImageId, sha256, rightsCleared: true}`), `cloud` (default `{}`) and
`budgetCents` (default 0). Reference IDs and SHA-256 must be distinct.
Run the 20 local attempts first (one each profile per asset), then optional
10 per cloud provider. This is an initial matched screening pass, not the
existing cold/warm repeat experiment in benchmark-plan.mjs. Repeat a
shortlisted case under documented cold/warm conditions using distinct suite IDs.
One successful generation per cell is not a statistically robust ranking.

```sh
node tools/mesh-comparison.mjs plan MANIFEST.json
node tools/mesh-comparison.mjs report MANIFEST.json RECEIPTS.json
node tools/mesh-comparison.mjs submit-next MANIFEST.json RECEIPTS.json
node tools/mesh-comparison.mjs status MANIFEST.json REQUEST_KEY JOB_ID
node tools/mesh-comparison.mjs record MANIFEST.json REQUEST_KEY OBSERVATION.json INPUT.png RAW.glb RUNTIME.glb MASTER.glb
```

Start with receipts JSON `[]`. Explicit submit-next uses existing
machine-user credentials, existing mesh-enqueue API and a stable request key.
It does not call ComfyUI directly. Observe the same job until terminal and
verify the lease has recovered before recording it and advancing. Lost
response: repeat the same key, not a new task. The CLI prints the job ID;
status verifies its request identity, attempt and delivery receipt. Record
the exact staged reference digest from the relay, checkpoint digest, actual
model version, settings, UTC timestamp, host conditions and measured timings.
Unknown measurements must be null. The failed case omits the GLB paths;
observe its failure, not a synthetic output. Keep all observations outside
Git. For the successful case raw and runtime GLB files (and optional delivered master, if separate) are inspected and
hashed locally; append one recorded receipt to the array. Record desktop
and real Quest evidence separately; virtual XR is not a headset measurement.

Observation fields: provider (local/meshy/fal), model, modelRevision, license
(reference to exact applicable terms), startedAt (UTC), settings, status
(success/failed), recovered, chargedCents, jobId, checkpointSha256 and
stagedInputSha256 (local), providerTaskId and billingReference (cloud,
jobId null), measurements (queueMs, inferenceMs, textureMs, exportMs,
peakVramMiB, peakRamMiB, cleanupMs, questFrameMs), scores (null if not reviewed
or six integer ratings in the above order using keys silhouette,
referenceFidelity, backPlausibility, surface, texture, gameReadiness),
reviewer, maxTexturePixels (actual longest texture edge or null), catalog
(null or exact status command catalog evidence), failure (failed only).
Include model settings and host/thermal conditions in settings; no tokens,
private paths or secrets. The recorder verifies inputs and GLB structure,
not the truth of operator-entered ratings, billing or telemetry.
Use local zero billed API cost; track electricity and labor separately.

## One command on the render PC

`tools/mesh-comparison-run.mjs` does the local half from start to finish. It needs
the unzipped archive, Kind Robots' token in the window (`KR_API_TOKEN`), and the
mesh settings that kr-relay already has; it reads those few by name from pm2.

```powershell
node tools/mesh-comparison-run.mjs --out FOLDER --check
node tools/mesh-comparison-run.mjs --out FOLDER --rights-cleared
```

It looks for the unzipped archive, or its zip, on the PC's drives; `--archive FOLDER`
names it instead. Under `pm2 start ... --no-autorestart` it outlives a remote session.

`--check` looks at everything and uploads or queues nothing. `--rights-cleared` is
the operator's own statement that the ten pictures may be used; the tool never
assumes it. The run registers each picture privately once, then submits one job,
waits for it, and records it before sending the next, at priority 0 so other art
goes first. Stop it at any time: the same command carries on, with the same
request keys, so nothing is queued twice.

What it measures: ComfyUI's own start and end for the prompt (load, sampling,
decode and export together, as `inferenceMs`), whole-card peak memory and energy
from nvidia-smi, SHA-256 of the actual model file, picture and outputs, and the
relay's Blender pass from the raw model straight to 10k or 30k triangles. System
memory, texture time and separate export time stay null. Raw models stay in the
relay's staging folder; `OUT/evidence` holds the smaller copies and receipts.

`tools/mesh-comparison-render.py`, run inside Blender, draws one GLB from the front,
three-quarter, side and back at a matched size, light and distance; `clay` swaps
its materials for one grey, so shape can be judged without the texture.

## Meshy Premium month / optional fal exports

There are deliberately no cloud credentials, outbound upload or paid API calls
in this tool. A subscription is not authorization to automatically spend credits.
Before using a provider, record a verified price/credit quote, model revision,
privacy and rights to send the exact reference image, and the output license.
The cloud manifest accepts optional meshy and fal entries
`{model, maxCentsPerRun, quoteReference}`; total quotes must fit
budgetCents. These are externally supplied cost allocations, not live prices.
For a subscription, use a consistent per-run allocation based on actual paid
plan cost and credits consumed, including failures/retries; do not treat a
prepaid credit as a free asset. Record the actual allocated cost and credit
receipt reference. Actual overrun is retained in the report and halts the
next lane; this tool cannot police expenses made in an external dashboard.
Cloud attempts remain offline exports only and must not auto-upload.

Prioritize the ten matched assets before spending the remainder of the month on
Slime City street props, WizBattle mutation silhouettes and toy equipment,
Finders Keepers curio objects, Nexus Port modular furniture and Kind Arcade
fixtures. Reuse licensed existing furniture and procedural architecture before
generating duplicates. Plan one initial generation per slot, review before
retrying, retain credits for the highest-value hero and character assets.

## Catalog boundary

Local benchmark outputs follow the normal ArtJob/relay private delivery path,
with stable job and receipt digest recorded by the status command. Do not
approve a mesh automatically or expose a private reference. Actual catalog
approval remains the existing Kind Robots review workflow. Cloud output is
only an offline benchmark candidate: the current external import route
requires an Unreal/Fab entitlement ledger and /Game object path, which
Meshy/fal does not have. Do not forge that provenance. A provider-neutral
private candidate admission path using equivalent validation and explicit
review is still required for cloud outputs; no second catalog.

No installed-model changes, GPU jobs, API charges, catalog approvals, live
results, or deployment are implied by these tools or their synthetic tests.
