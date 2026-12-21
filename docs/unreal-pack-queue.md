# Selected pack import queue (t-089)

The existing vault scheduler now supports four operations, intended for the
future authenticated Admin asset catalog's host bridge. The host owns its
configured inventory, workspace, editor, ledger and delivery root. A tablet
must submit only a canonical pack ID, never a path or executable argument.

- `list VAULT_INVENTORY WORKSPACE`: machine-readable inventory rows with stable
  ID, source name, root, accounting state, queued flag, conversion status,
  delivered count and hold/failure reason.
- `queue VAULT_INVENTORY WORKSPACE PACK_ID`: idempotent durable request. It
  accepts only known canonical Fab packs requiring Unreal. No entitlement or
  approval is inferred.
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

Run once on Ferngrotto from the existing Holodeck checkout, using the existing
PM2 installation and actual private paths from the working vault command:

```powershell
cd D:\code\holodeck
git pull
pm2 start tools/unreal-vault.mjs --name holodeck-import --interpreter node -- watch 'D:\holodeck-work\vault-inventory-....json' 'D:\holodeck-work' 'E:\Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe' 'D:\holodeck-work\fab-entitlements.json' 'Z:\kindrobots\unreal-private'
pm2 save
```

The example inventory, editor and delivery path must match the existing host
configuration. Start in the ordinary signed-in Windows session that already
has access to Alexandria. Existing PM2 startup/resurrection handles restarts.
Do not install a second converter. If the lock has ambiguous ownership (for
example a crash before writing the owner record), it intentionally fails
closed until the host operator verifies no converter is running.

## On the tablet: packs not imported yet

`holodeck-up --vault D:\holodeck-work` (remembered on later runs, `--vault off`
hides it) shows the vault on the tablet under **Objects > Assets > Unreal
vault**, for Kind Robots admins who are members of the room. The room service
runs `unreal-vault.mjs list latest WORKSPACE` in its own process, so it reads
the newest `vault-inventory-*.json` and the converter's state, and lists every
pack with one line: imported, queued, held and why, or not imported yet.
Filters: Not imported, Queued, All packs; search matches every word of a pack
name. **Import** sends only the chosen canonical pack id through
`queue latest WORKSPACE ID`; the PM2 `holodeck-import` watcher above does the
conversion when the PC is free. Held and gave-up packs cannot be queued.

The same list without the headset:

```powershell
node tools/unreal-vault.mjs unimported 'D:\holodeck-work'          # every pack not imported yet
node tools/unreal-vault.mjs unimported 'D:\holodeck-work' music    # only names containing "music"
node tools/unreal-vault.mjs queue latest 'D:\holodeck-work' PACK_ID
```

Every vault command that takes `VAULT_INVENTORY` also takes `latest`.
"Not imported" means the converter has not finished the pack with delivered
models. It covers packs already downloaded into the Fab vault folder; Fab
purchases that were never downloaded are invisible to Ferngrotto (no purchase
records, see t-088). The list does not promote delivered candidates into the approved runtime
catalog; that requires the existing review and runtime delivery gates.

