# Cinemai asset factory: inventory pilot

Source: owner-reported E:\\UE\\cinemai\\CinemAI.uproject, UE 5.6; installed editor
5.7. Keep original project and Fab downloads untouched. Do not upload packages,
textures, models or actual GLBs to GitHub.

## One host preflight

From the Holodeck checkout on Ferngrotto, with Node 24 and the local UE 5.7
editor installed, run the following single-line PowerShell command. Adjust only
the editor location if the standard Epic installation is elsewhere.

```powershell
node .\tools\unreal-inventory.mjs 'E:\UE\cinemai\CinemAI.uproject' 'D:\holodeck-work' 'C:\Program Files\Epic Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
```

Workspace must exist, be disjoint from the original, and have space for an
isolated package-only copy plus 2 GiB reserve. No Config, project plugins,
Source, Python startup scripts, or original settings copied. Every attempt
uses a unique directory. The Unreal Python commandlet reads the on-disk
registry, without loading or saving project assets; no conversion, network
submission, or catalog admission occurs. A failed attempt is retained for
diagnostics, never automatically deleted or reused.

Output: inventory.json (package paths, classes, package dependencies),
candidates.json (priority pack models, animations and worlds with all license
gates unreviewed and executable false), and a concise per-pack table.
Registry dependencies are not a complete export dependency audit; null
means unavailable, not zero dependencies. Project-specific plugins are not
enabled, so missing plugin classes and virtualized payloads need further
inspection. The reports contain metadata only; review before sharing
privately. Actual mesh metrics, animation playback, export, Unreal material
baking, Blender validation and catalog registration remain subsequent steps.

## License evidence

No folder name proves entitlement. Owner screenshots identify N-Hance Studio
Stylized Fantasy Creatures Bundle under Fab Personal, and Fast Stylized
Procedural Sky under both Marketplace and Personal filters. Match actual
acquired edition, license and dependencies before enabling conversion.
NoAI restrictions, UE-only restrictions and browser-delivery rights are
separate. No AI ingestion of NoAI assets. No source-asset redistribution.
No executable import request may be produced by the inventory itself.

Priority: CuteKitten (80 package files owner-reported), CuteUnicorn (116),
AlchemistsHouse (524), StylizedCreaturesBundle (954), LittleDragons (336),
VRS_LowPolyNature (825). Counts are not mesh counts. Visual effects remain
independent Babylon implementations. Existing ArtQueue/relay and Alexandria
delivery remain the authority for future verified asset registration.

## API references

- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetRegistry?application_version=5.7
- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetRegistryDependencyOptions?application_version=5.7
- https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python


## Static mesh export planning (local, non-executable)

Retain the exact inventory.json bytes. Create a local-only review.json with
schemaVersion 1, inventorySha256 (SHA-256 of the inventory file), and packs: an
array of records with pack (exact top-level folder), evidence (private acquired
edition/license review reference), conversion and privateBrowserDelivery
(allowed, denied or unreviewed). Verify both permissions; recording review is
not a license grant. NoAI remains separate; no AI processing is authorized.
Create selection.json as an array of exact candidate objectPath strings, at most
100. Start with one static prop.

```powershell
(Get-FileHash .\inventory.json -Algorithm SHA256).Hash.ToLowerInvariant()
node D:\code\holodeck\tools\unreal-export-plan.mjs .\inventory.json .\review.json .\selection.json .\export-plan.json
```

The planner walks all registry dependencies, including cross-pack dependencies
and cycles; absent, external or unreviewed packages block the candidate. Output
names are derived from object paths and existing reports are never overwritten.
Eligible-for-export-review means metadata checks passed, not complete rights or
dependency clearance. Engine/plugin packages need a separate audited contract;
skeletal meshes, animation and worlds remain blocked. This non-executable plan
never invokes Unreal, queues, registers, transfers or publishes assets. Do not
commit local review evidence, inventory or plan outputs.

## Inspect existing portable source bundles

Use the read-only benchmark inspector for existing GLBs before conversion or
catalog work. The normal 64 MiB limit is unchanged. For a large source kit,
opt in to the 512 MiB source-bundle ceiling; the JSON metadata limit remains
4 MiB and the binary payload is hashed in 1 MiB chunks without loading the
whole file into memory.

```powershell
node D:\code\holodeck\tools\inspect-glb.mjs --source-bundle 'E:\Fab\Medieval Modular Wall Pack - Kitbash Collection-b1ad8ff7\medieval_modular_wall_pack_glb\Medieval Modular Wall Pack GLB.glb'
```

The source-bundle option is inspection only, not approval to import, render,
transfer, publish, use with AI or relax runtime asset budgets. Mesh-definition
triangle counts are not instance-weighted scene totals. Split and optimize
modular kits into validated individual assets later; preserve the original
files and verify acquired license terms first.

## Executable static mesh pilot (one locally reviewed object)

After reviewing the acquired pack rights and all actual export dependencies,
add `pilotApproval` to the local review JSON with exact `objectPath`,
`inventorySha256`, `dependencyAudit: "confirmed"` and a nonempty private audit
`reference`. Never manufacture that record from an inventory or current listing.
The pilot requires the existing per-pack approvals and this separate exact
object approval. It refuses external/missing dependencies, including Engine
and plugin references, until the dependency contract is audited separately.

```powershell
node .\tools\unreal-export-pilot.mjs 'E:\UE\cinemai\CinemAI.uproject' 'D:\holodeck-work' 'E:\Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe' 'D:\holodeck-work\unreal-inventory-o7dNfH\inventory.json' 'D:\holodeck-work\review.json' '/Game/AlchemistsHouse/Assets/Models/Alchemist_table.Alchemist_table'
```

The runner stages a new isolated project, enables the built-in glTF exporter,
re-scans and compares the exact registry report before loading the selected
static mesh, and attempts GLB export at centimeter-to-meter scale. It never
changes the source project. The scan is automatic, not another manual step.
A registry digest binds metadata, not package bytes; license/dependency review
must cover the actual source edition. A changed registry is a hard failure.
The exporter uses commandlet rendering rather than NullRHI for material work;
this may need the shared GPU to be idle. No GPU lease integration is provided
by this local pilot. Preserve failed workspaces for diagnosis. Output is
quarantined local GLB plus metrics/engine warnings, not a catalog admission.
Visual material fidelity, collision, pivots, optimization, and license-safe
browser delivery remain separate checks. No commercial assets or receipts
should be committed. UE 5.7 API references:

- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/GLTFExporter?application_version=5.7
- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/GLTFExportOptions?application_version=5.7

## Sample-first pack curation (t-012)

Use the existing local inventory, not a new Unreal scan. Example:

```powershell
node .\tools\pack-triage.mjs 'D:\holodeck-work\unreal-inventory-o7dNfH\inventory.json' AlchemistsHouse 'D:\holodeck-work\alchemists-triage.json'
```

The tool selects at most five deterministic registry candidates, spanning supported
asset classes first, then different folders when available. Selection is a
metadata heuristic, not a claim of statistical representativeness or visual
quality. It does not load, preview, export or transform assets. Review acquired
rights before any subsequent inspection or rendering. All rights and scores
start unknown; no scores are inferred from counts or filenames.

An optional fourth argument is a private review JSON. Use schemaVersion 1,
copy inventorySha256 and pack from the shortlist, and set samples to the ordered
array of its objectPath strings. Provide licenseEvidence (actual acquired edition
and terms reference), rights (inspection, rendering, conversion,
privateBrowserDelivery and generativeAI, each allowed/denied/unreviewed), and
scores (visualQuality, houseFit, reuse, technicalEfficiency and productionCost;
each null or an object with score 0–2 and a nonempty evidence reference).
The assessment refuses stale inventories and sample lists. Any unknown score
prevents a numerical total. The [house style rubric](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/HOUSE-STYLE.md)
controls 0–4 skip, 5–7 cherry-pick, and 8–10 prioritize for review. Separate rights
gates hold previews or conversion/delivery regardless of quality. The report is
never executable or an approval. The existing export planner and pilot retain
all their independent rights and dependency checks. No automatic AI analysis,
pack export, GPU execution or catalog change. Keep the reports and evidence local;
choose a new output path for each run.


## Asset Foundry vault intake (Fab + CinemAI)

Owner scope: private California household use, not commercial or public
distribution. Preserve originals on E:; reports and quarantine on D:.
Run from the Holodeck checkout:

```powershell
node .\tools\asset-intake.mjs scan 'E:\Fab' 'E:\UE\CinemAI' 'D:\holodeck-work' 100
```

This reads directory metadata for both vaults, classifies portable models,
Unreal packages and maps, textures and archives, and inspects at most 100
previously unseen GLBs (including large source bundles within 512 MiB).
Repeat the same command to continue; inspections are cached by source
path, size and timestamps. Use 0 for inventory only or up to 250 for a
larger batch. Exact digest duplicates are identified among inspected GLBs;
changed files get new inspections. No archive extraction, Unreal launch,
GPU work, AI ingestion or original-file modification. Output includes a
pack table and the path of a private inventory JSON; don't commit it.
Symlinks/junctions are skipped, and generated UE caches are excluded.

Each scan also writes `vault-accounting-<id>.json` next to the inventory and
prints one row per pack (Conductor t-087). Every pack gets a stable id and
exactly one state: `incomplete` (Unreal sidecars without their package, or
zero-byte files), `duplicate` (same Unreal mount and identical bytes as an
earlier pack; Fab downloads are the canonical copy over CinemAI), and
`version-variant` (same mount and at least half the same files, different bytes; a shared generic folder such as `Content/Fab` alone is not a match), then `portable-ready`, `needs-unreal`,
`needs-blender`, `archive-only`, `textures-only` or `empty`. The state is
rights-neutral: license stays `unreviewed` until the entitlement ledger
(t-088) decides it. To re-account an existing inventory without rescanning:

```powershell
node .\tools\vault-accounting.mjs 'D:\holodeck-work\vault-inventory-....json' 'D:\holodeck-work'
```

For a reviewed portable GLB batch, create a local review JSON with
schemaVersion 1 and assets (1–25 entries). Each entry requires root (fab
or cinemai), path (the exact relative path from the inventory), sha256
(the inspection digest), evidence (acquired edition/license reference),
conversion: "allowed", and privateBrowserDelivery: "allowed". This
is an explicit rights decision, not inferred from folder names. Run:

```powershell
node .\tools\asset-intake.mjs stage-glb 'D:\holodeck-work\vault-inventory-....json' 'D:\holodeck-work\review.json' 'D:\holodeck-work'
```

This stages exact reviewed GLB bytes in content-addressed
portable-candidates/<sha256>/model.glb with separate immutable provenance
receipts. Repeating a batch verifies and reuses identical copies; changed
source or conflicting destination bytes fail closed. The output is a
private candidate only, not a validated runtime or registered catalog asset.
Other portable formats require Blender conversion; archives need safe
extraction; Unreal packages require registry inspection and reviewed
export. The existing static exporter remains the next UE-specific step.
Do not upload source inventories or models to Git.

The private household scope removes the need to design a public distribution
pipeline now, but does not override acquired pack restrictions or NoAI.

## Direct Fab pack intake

The owner verified `E:\Fab` downloads contain `Content/<original mount>`.
Use the pack directory itself instead of a `.uproject` path. Only package
files under its Content root are copied into a new isolated workspace; the
original mount names are preserved, including hyphens. No launcher import,
source mutation, plugin/config copying or license approval. Candidate manifests
now include all supported registry asset classes, not just priority packs;
priority still controls inventory summary ordering.

```powershell
node .\tools\unreal-inventory.mjs 'E:\Fab\Stylized - Clay Forest Village Pack-d2b0d6d6' 'D:\holodeck-work' 'E:\Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
```

The same pack folder is accepted by the existing static export pilot after
reviewing the exact registry inventory, acquired rights and object dependency
audit. Unresolved cross-pack, Engine and plugin dependencies remain blocked.
No automatic merging of different packs or copying the entire vault. Animated
meshes and batch conversion remain subsequent steps. Each attempt retains its
isolated workspace; account for disk usage before larger runs.

## Clay village dependency audit and scratch limits

The live UE 5.7.4 registry revealed 42 meshes. The pot's transitive chain
contains five stock material functions and NavigationSystem. The planner
records exactly those six references for UE 5.7.x; all other external paths
remain blocked. The stock references do not grant pack rights or prove
material baking fidelity. Review the exact inventory and inspect the GLB.

Before copying, staging counts existing `unreal-inventory-*` directories
and refuses a package copy above `HOLODECK_SCRATCH_MAX_GIB` (default 10)
or below `HOLODECK_SCRATCH_RESERVE_GIB` free space (default 30), plus the
incoming package bytes. These are preflight limits, not hard runtime quotas;
Unreal caches and concurrent processes can grow separately. No deletion yet.
Retain original E: vault and use Alexandria for verified deliverables;
automated owned-workspace reclamation and resumable batches remain next.


## Noninteractive pack-level license policy

The owner wants automatic processing, not an approval prompt for every mesh.
The local pack ledger is the reusable policy input; it may be populated from
actual acquisition records by a future local metadata adapter. Do not infer
the acquired license from a folder name or a current public listing. A ledger
entry is a trusted local record, not independently authenticated proof.

Schema version 1 has a packs array. Each entry contains absolute sourcePath,
exact mount, license (fab-standard-personal or fab-standard-professional for
this first automatic policy), ueOnly: false, privateProjectUse: true, and
entitlement: { kind, reference }. Kind is fab-library-record, purchase-receipt
or owner-reviewed-record. Reference names the actual acquired record. Set
registryPilot: true once per pack to authorize private candidate export under
the bounded registry dependency audit, not public distribution or catalog
admission. Other licenses, absent evidence, UE-only, mixed mounts and unresolved
dependencies are held. AI use is not authorized. The ledger is local only.

Use the existing pilot command with --pack-ledger immediately after the script
name, substituting the local ledger path for review.json. No per-mesh prompt.
The result records registry-closure-only audit rather than claiming exhaustive
dependency or visual verification. The legacy explicit-review mode is unchanged.
Actual entitlement discovery and batch scheduling are separate remaining tasks.
Fab Standard terms: https://www.fab.com/eula
Legacy acquisition context:
https://dev.epicgames.com/documentation/fab/purchasing-and-downloading-assets-in-fab


## One-session static mesh batches

After populating the local pack entitlement ledger, use the same exact inventory
and source pack for deterministic static mesh windows (up to 25):

~~~powershell
node .\tools\unreal-export-batch.mjs 'E:\Fab\Stylized - Clay Forest Village Pack-d2b0d6d6' 'D:\holodeck-work' 'E:\Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe' 'D:\holodeck-work\unreal-inventory-6sVSIV\inventory.json' 'D:\holodeck-work\fab-entitlements.json' 0 25
~~~

One disposable package copy, one engine launch, one fresh registry comparison.
Candidates are ordered by object path, unknown dependencies are held, and each
attempt receives its own engine receipt. The result records the next offset
(null at end), held rows and individual inspection outcomes. Partial/unreceipted
files are not successful results. A failed engine run is not a completed batch,
even if some per-item outputs can be inspected. The two-hour commandlet
timeout bounds a window, not the lifetime of the whole vault. Unreal sometimes
finishes the export and never closes (seen with CuteKitten, 2026-12-28). Once
the batch's last file, `batch-engine-result.json`, is there, Unreal gets two
minutes to close by itself, is then closed, and the window counts as finished;
every model is still inspected as usual (`tools/unreal-engine-run.mjs`). Preserve scratch
and all receipts for follow-up; no automatic deduplication, retry or cleanup
yet. Engine warnings in stdout can exceed the messages returned by the
exporter (as observed with the pot's Subsurface fallback), so retain logs.
No catalog approval, AI ingestion or network transfer.


## Private batch delivery

Once the acquisition ledger exists and a batch has run, the separate
unreal-batch-delivery.mjs command accepts SOURCE BATCH_WORKSPACE LEDGER
PRIVATE_DELIVERY_ROOT. Use an existing, ACL-restricted Alexandria directory
with storage-preflight verified under the actual service identity.
The command regenerates the exact batch plan from its current entitlement
ledger and registry inventory, independently inspects receipted GLBs, and
copies each to unreal-candidates/<sha256>/model.glb using exclusive
publication and readback. Separate provenance receipts preserve identical
content from different sources. Retries reuse matching immutable bytes;
conflicts fail closed. Unconfirmed or failed items remain held.
This is private candidate delivery, not Blender or visual approval, catalog
registration, or public release. No originals or scratch workspaces are
removed. Legacy single-pilot artifacts are not automatically migrated.


## Retained-window conversion reuse

New batch runs fingerprint exact source package and sidecar bytes, the editor
executable, relevant tool scripts and current entitlement-bound batch plan.
Before launching Unreal, a complete matching retained window is re-inspected
and reused only if its engine and item receipts and GLB metrics match.
The staged package copy and source fingerprint are checked again before a
new export. This is a conservative local cache, not a fingerprint of the
entire Unreal installation, plugins, GPU driver or all material dependencies.
Invalidate the retained cache by moving its workspace out of the scratch
root after an engine installation/driver change. Interrupted or partially
failed windows are not skipped; previous output remains for diagnosis.
No automatic deletion or across-workspace partial-item reuse yet.


## Completed-batch archival and optional scratch reclamation

unreal-batch-archive.mjs accepts SOURCE WORKSPACE BATCH EDITOR LEDGER PRIVATE_ROOT.
The default archives an exact complete successful window only after current
source/engine identity, staged bytes, engine/item receipts, and current
entitlement-bound private delivery are verified. Immutable archives preserve
original evidence and separate relative delivery locators. Add --reclaim
before SOURCE for explicitly selected, tool-owned completed scratch only.
The exact direct-child workspace is checked for unknown top-level files and
redirected entries, delivery and archive rechecked, then renamed to a retired
scratch directory before removal. Originals, unrelated workspaces, incomplete
windows and unknown files are never automatically removed. Run only on a
trusted idle workspace; no concurrent writer protection or automatic sweep.
Archived windows are not yet looked up automatically by the exporter.
No production/catalog approval or actual host transfer is implied.


## Archive-first conversion reuse

Use `unreal-batch-reuse.mjs SOURCE WORKSPACE EDITOR INVENTORY LEDGER PRIVATE_ROOT [OFFSET LIMIT]`
instead of the ordinary exporter when private archives are available. It checks the
current entitlement-bound plan and exact exporter/source fingerprint, archive
content hash, embedded registry and engine receipts, and every delivered
model and provenance digest before returning an already-delivered result.
This works after the original batch scratch has been reclaimed. Keep the
approved inventory outside the reclaimed batch directory. If no valid archive
matches, the existing retained-window cache/exporter runs as before.
The wrapper intentionally leaves exporter fingerprint inputs unchanged.
No automatic deletion, new storage writes on cache hits, catalog approval,
or partial-window reuse. A corrupt archive is a cache miss, not proof of
successful delivery.


## Bounded unattended pack windows

After the local acquisition ledger and exact inventory exist, use
`node tools/unreal-pack-windows.mjs SOURCE WORKSPACE EDITOR INVENTORY LEDGER PRIVATE_ROOT [OFFSET LIMIT MAX_WINDOWS]`.
The defaults are offset 0, 25 candidates per window, and four windows per run
(maximum eight). Each window uses the archive-first path, verifies the current
inventory and entitlement bytes, and archives complete exports through the
existing immutable private delivery. The report gives the next offset, held
objects, verified archive paths and a stop reason. Start again at the reported
offset after fixing a stopped window; starting at zero reuses exact matching
archives. A held-only window is reported and skipped, not considered exported.
No automatic scratch reclamation, account access, license inference, catalog
approval or visual acceptance. Retained scratch budget failures stop safely.
Individual interrupted items still need partial-item resume.


## Whole-vault unattended conversion (t-089)

One rerunnable command walks every pack in the vault inventory:

~~~powershell
node .\tools\unreal-vault.mjs 'D:\holodeck-work\vault-inventory-....json' 'D:\holodeck-work' 'E:\Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe' 'D:\holodeck-work\fab-entitlements.json' '\\100.89.251.10\pc\kindrobots\unreal-private'
~~~

Optional trailing `MAX_PACKS MAX_HOURS` (defaults 50 and 8). For each Fab pack
the accounting marks `needs-unreal`, the local entitlement ledger decides
eligibility (`held` with the policy reason otherwise; nothing is inferred). An
eligible pack gets its isolated registry inventory once, then the merged
archive-first pack windows run to the end of the pack. Progress is kept in
`unreal-vault-state.json` in the workspace, replaced atomically: finished packs
are skipped, a stopped pack resumes at its recorded offset, and a pack that
fails three runs is marked `gave-up` with its last reason, while every other
pack continues. Before each pack and window the run checks `nvidia-smi`; at or
above `HOLODECK_GPU_BUSY_PERCENT` (default 60) for a full minute it waits,
checking every two minutes, so ComfyUI and Ollama jobs are never interrupted.
If the GPU never frees up it stops as `gpu-busy` at `MAX_HOURS` and the next run
carries on. `queued` runs do not wait; the watcher retries them. After the
inventory, each pack is planned without the engine: a pack whose every static
mesh is held (usually engine references outside the audited allow-list) is
marked `blocked-dependencies` with its top hold reasons, never `done`, and is
re-planned for free on later runs so a policy change unblocks it.
`node .\tools\unreal-vault.mjs report 'D:\holodeck-work'` prints the per-pack
table and the hold reasons added up across the vault. CinemAI
project folders are held until `tools/vault-bring-in.mjs` has copied them out (see below). Not yet: resuming
a half-finished individual item inside a window. The scheduler reclaims only
scratch it made itself: after each inventory it keeps the report under
`vault-inventories\` and removes that staged package copy, and each batch is
removed by the archive tool's verified reclaim once its models and archive are
in private storage. A full scratch budget stops the run as `scratch-budget`
without costing the pack an attempt. This command allows 40 GiB of scratch
unless `HOLODECK_SCRATCH_MAX_GIB` says otherwise, and always leaves 30 GiB free.
A single pack larger than the limit is left pending and the run moves on.

One unusable model no longer blocks its batch: the usable ones are delivered,
the bad one is listed as skipped in `report`, and its error is kept under
`vault-skipped\`. A batch with no usable model, or an interrupted engine,
still stops and is retried. Unreal sometimes writes a material's index of
refraction as `inf`; that value is replaced with the glTF default (1.5) and
recorded as a warning on the model, so its shine may differ from Unreal.

### Animals and characters

A pack's animated bodies (skeletal meshes) are converted after its unmoving
models. Each becomes one GLB with its skeleton and up to 32 animation clips
that share that skeleton, everyday ones (idle, walk, run) first. Bones are
matched by name; a clip that does not fit, or that only works on top of
another, is left out and named in the model's delivery warnings. The report
shows `animals` (found), `animals in` (delivered) and `clips`. A pack without
unmoving models says "animated only" until its animals are in. To convert just
one pack, put `pack NAME` before the inventory argument, for example
`node tools/unreal-vault.mjs pack unicorn latest ...`. Cloth and fur
simulation do not transfer.

### Chosen packs, all the way into the 3D library (t-091)

One command converts the packs you name, adds the finished models to the 3D
library and says per pack what arrived, what is too heavy and what failed:

~~~powershell
node tools/vault-bring-in.mjs --media D:\holodeck-media --license personal --from-project CuteKitten --from-project StylizedCreaturesBundle 'LowPoly Cats'
~~~

Plain names are Fab downloads. `--from-project` is for a pack that exists only
as a folder in the CinemAI project. The project is read, never changed: its
Unreal package files (no config, plugins or scripts) are copied, each checked by
digest, to `D:\holodeck-project-packs\<Folder>\Content\<Folder>`, and one
record per folder is added to `fab-entitlements.json`, with the previous ledger
kept beside it. Running the command with `--license` is the owner's statement
that these folders are in their own Fab library under that licence; every other
project folder stays held. A model that uses files from another project folder
is held and named. One path is looked past: the mesh a material's editor preview once
showed, when that mesh is in the pack under the same name (a renamed pack folder
leaves these). Finished packs are skipped, and a run that stops early
carries on when the same line runs again. Workspace, editor and delivery folder
come from what `holodeck-up` remembers (`--work`, `--editor`, `--private`
override them).

### Models that use Unreal's built-in textures

Owner decision 2026-12-23: small textures and materials that ship inside
Unreal (`/Engine/EngineMaterials`, `EngineResources` and similar) may be used
in the private library. Section 2 of Epic's Unreal Engine EULA licenses private
use of installed engine content; section 3 limits sharing content that ships
with the engine. That reading is from a 2023 copy, because the current page
refuses automated reading. Each such model carries
`publicRelease: "needs-licence-check"` in its delivery receipt and must be
checked against the current terms before any public release. Packs finished
earlier get one extra visit for the models that were held for this reason.
Engine meshes, plugins and missing files other than textures stay held.

### Models that lack a texture

Owner decision 2027-01-02: a texture the download never included no longer holds
a model. This applies only when a material asks for it and its name or folder
says it is a picture (`T_...`, `..._BaseColor`, a `Textures` folder). Each such
model lists `missingTextures` in its delivery receipt, and the report counts them
under `lacks texture`. It may look plain or grey, so look before using it.
Finished packs get one extra visit for models held for this reason. Missing
meshes, materials and skeletons still hold a model, and so does any missing file
in a folder copied out of the CinemAI project, because the owner may have it.


## Pack ledger from one owner attestation (t-088)

Ferngrotto has no machine-readable Fab purchase records (no Epic launcher
install manifests, no licence sidecars in the downloads), so the ledger comes
from one owner statement covering the whole vault instead of a prompt per pack:

~~~powershell
node .\tools\fab-ledger.mjs 'D:\holodeck-work\vault-inventory-....json' 'D:\holodeck-work\fab-entitlements.json' fab-standard-personal 'Your name'
~~~

Running it is the attestation that every pack under the Fab root came from
your own Fab library under that license, for private household use. One entry
per Fab pack with a single `Content/<mount>`. Epic's Unreal-Engine-only
releases (Paragon, Infinity Blade, the Automotive samples) are written as
`ueOnly: true` and blocked; packs with their own licence file (Synty POLYGON)
are held. Add more with `--ue-only "Name*;Other*"` or `--own-terms "Name*"`.
Packs without a single mount are listed as skipped. The ledger is never
overwritten; write a new file to change it. AI use stays not authorized.
