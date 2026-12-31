# Selected pack import queue (t-089)

The existing vault scheduler now supports these operations, intended for the
future authenticated Admin asset catalog's host bridge. The host owns its
configured inventory, workspace, editor, ledger and delivery root. A tablet
must submit only canonical pack IDs, never a path or executable argument.

- `list VAULT_INVENTORY WORKSPACE`: machine-readable inventory rows with stable
  ID, source name, root, accounting state, queued flag, conversion status,
  delivered count and hold/failure reason.
- `queue VAULT_INVENTORY WORKSPACE PACK_ID`: idempotent durable request. It
  accepts only known canonical Fab packs requiring Unreal. No entitlement or
  approval is inferred.
- `queue-batch VAULT_INVENTORY WORKSPACE PACK_ID [PACK_ID ...]`: validates a
  selection of up to ten unique IDs before writing any new request. Each
  receipt uses the same private queue; retry the same selection after an
  uncertain response without restarting selected packs already admitted.
- `queued VAULT_INVENTORY WORKSPACE EDITOR LEDGER PRIVATE_ROOT [MAX_PACKS MAX_HOURS]`:
  run the same vault scheduler against requested IDs only. Existing resume,
  entitlement gates, GPU checks, retry ceilings and archival rules still apply.
- `watch VAULT_INVENTORY WORKSPACE EDITOR LEDGER PRIVATE_ROOT [MAX_PACKS MAX_HOURS]`:
  continuously process requested IDs. Default one pack per cycle, two-hour
  budget, 60-second polling. Idle queues do not launch Unreal or sample the
  GPU. Temporary host failures wait and retry; completed requests are skipped.
  Manual and background runs share a workspace lock; a live owner prevents a
  second converter. A known dead local owner can be reclaimed.

Requests remain in the workspace's unreal-vault-queue directory. Status comes
from the existing vault state file; completion is skipped on repeat runs.
Held requests can be reconsidered after the underlying policy changes. No raw
source path is accepted by the enqueue operation. The listing is private admin
host metadata, not a public catalog.

## One-time host setup

Let holodeck-up run the converter beside the room service, from the existing
Holodeck checkout on Ferngrotto:

```powershell
node tools/holodeck-up.mjs --media D:\holodeck-media --desktop on --steam on --vault D:\holodeck-work --import on
```

It adds `holodeck-import` (`unreal-vault.mjs watch latest ...`) to the pm2
file it already writes for the room service and client, with its arguments
in a list, so no shell or pm2 command line parses them. Defaults: the editor
`E:\Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe`, the ledger
`fab-entitlements.json` in the vault workspace and the delivery folder
`\\100.89.251.10\pc\kindrobots\unreal-private` (Alexandria over Tailscale; a
mapped Z: drive is not seen by pm2's session); change them with `--unreal-editor` and
`--vault-delivery`. All of it is remembered on later runs; `--import off`
leaves it out (then `pm2 delete holodeck-import`).

Do not start it by hand with `pm2 start ... -- watch ...` in PowerShell:
PowerShell drops the bare `--`, so pm2 reads `watch` as a second script
("Script not found: ...\watch"), and pm2 has no `--args` command-line option.
An idle queue logs `"status":"idle"`; an unreachable delivery folder logs
`"status":"waiting"` with the reason and is retried every minute without
costing any pack an attempt. Start in the ordinary signed-in Windows session
that already has access to Alexandria. If the lock has ambiguous ownership
(for example a crash before writing the owner record), it intentionally fails
closed until the host operator verifies no converter is running.

## On the tablet: packs not imported yet

`holodeck-up --vault D:\holodeck-work` (remembered on later runs, `--vault off`
hides it) shows the vault on the tablet under **Assets > 3D models >
Unreal vault**, for Kind Robots admins who are members of the room. The room service
runs `unreal-vault.mjs list latest WORKSPACE` in its own process, so it reads
the newest `vault-inventory-*.json` and the converter's state, and lists every
pack with one line: imported, queued, held and why, or not imported yet.
Filters: Not imported, Queued, All packs; search matches every word of a pack
name. Tap eligible rows to select up to ten packs across pages and searches.
**Review selected** shows all selected pack names. **Queue selected** sends
one request for those exact IDs; **Back to selection** sends nothing. Opening,
searching, refreshing or checking rows does not request conversion. The same
watcher and its existing license and resource gates still control the actual
conversion. Held and gave-up packs cannot be selected. If the response is
uncertain, retry the same reviewed selection; already accepted packs are not
started again or given a fresh attempt.

The same list without the headset:

```powershell
node tools/unreal-vault.mjs unimported 'D:\holodeck-work'          # every pack not imported yet
node tools/unreal-vault.mjs unimported 'D:\holodeck-work' music    # packs named "music", or holding a file named "music"
node tools/unreal-vault.mjs queue latest 'D:\holodeck-work' PACK_ID
```

The command first prints how many packs and files the scan holds and how many
are imported, so an empty search result is never mistaken for an empty or
unreadable scan. With a search word it also looks at the file names inside each
pack (from the scan report), and shows the matching file under "found inside".

Every vault command that takes `VAULT_INVENTORY` also takes `latest`.
"Not imported" means the converter has not finished the pack with delivered
models. It covers packs already downloaded into the Fab vault folder; Fab
purchases that were never downloaded are invisible to Ferngrotto (no purchase
records, see t-088). The list does not promote delivered candidates into the approved runtime
catalog; that requires the existing review and runtime delivery gates.


## Converted packs in the 3D library (admin-only)

Converted models land as private candidates under
`<private>\unreal-candidates\<sha256>\` with no readable names. To open them
in VR, `tools/unreal-library.mjs` copies every model whose licence record still
allows it to `<private>\unreal-library\<Pack>\<Asset>.glb` (pack folder name
from the delivery receipt, asset name from its Unreal object), preferring a
valid Quest-ready `runtime-v1` copy from `tools/unreal-runtime-prepare.mjs`.
It then records that folder in `media-config.json` as the library
**3D assets · Unreal vault**, `adminOnly: true`: only Kind Robots admins among
the people who have the 3D assets library see or open it.

```powershell
node tools/unreal-library.mjs --media D:\holodeck-media --private \\100.89.251.10\pc\kindrobots\unreal-private --work D:\holodeck-work
node tools/holodeck-up.mjs --media D:\holodeck-media
```

The restart is needed only the first time (when it says it added the library).
After that the `holodeck-import` watcher refreshes the library by itself after
every pack it converts, and the room service re-reads a library this size
within a minute. On the tablet: **Library > 3D assets > Unreal
vault**, one folder per pack. This is single-viewer playback, like the other
media libraries; placing a model in a room still goes through the reviewed
catalogue.

- Quest 2 budget: originals over 32 MB or 250,000 triangles stay out
  (`--max-mb`, `--max-triangles`), and the command says how many.
- It says how far it is every 30 seconds and saves what it knows then, so a run
  that is cut off carries on where it was. A model it already has is not read
  again: its measurements come from the delivery receipt, and a copy is known by
  its recorded size and time, or by its size and three stretches of its bytes. A
  new copy is checked by digest.
- One file per Unreal object. When a pack was converted again, the newest
  conversion within the limits is the one in the library. Extra copies that
  cut-off runs left are removed, and the command says how many.
- One fill at a time on the PC: the command waits while `holodeck-import` does it.
- A copy whose licence record is withdrawn is removed again, but only while its
  bytes are the ones this tool wrote. A file someone else put in the library is
  never overwritten (the model gets a second name). The deliveries under
  `unreal-candidates` are never changed.
- `media-provision.mjs` keeps the library on a rerun while its folder is
  reachable.

### Bring a converted model into Animator Studio

Open **Assets → 3D models → Model library → 3D assets · Unreal vault** in
the Holodeck tablet and select the model. **Add to Studio** checks its
prepared copy. **Open Studio** then opens the Kind Robots review in a new
tab. Sign in to Kind Robots as usual and confirm if you want to add it to
**My models → Unreal imports**. Opening Studio is not an import, publication,
or rigging request. An original-only model may still be previewable in
Holodeck even if it is not ready for Studio. Studio rechecks the candidate
and its current license at confirmation; no library path or credential
is carried to the new tab.
