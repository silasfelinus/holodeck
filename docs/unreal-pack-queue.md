# Selected pack import queue (t-089)

The existing vault scheduler now supports three operations, intended for the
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
  Run this from the configured single host scheduler; do not run concurrent
  vault converters against the same workspace.

Requests remain in the workspace's unreal-vault-queue directory. Status comes
from the existing vault state file; completion is skipped on repeat runs.
Held requests can be reconsidered after the underlying policy changes. No raw
source path is accepted by the enqueue operation. The listing is private admin
host metadata, not a public catalog.

This does not install a background service or expose a tablet HTTP endpoint.
It also does not promote delivered candidates into the approved runtime
catalog; that requires the existing review and runtime delivery gates.
