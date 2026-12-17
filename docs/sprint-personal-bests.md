# Private Sprint bests: storage adapter preparation

Use existing Holodeck room-service storage and authenticated Kind Robots numeric
identity. A best is partitioned by room, user, rules version, challenge seed,
duration, difficulty, stance, device, reach, height and handedness. No bearer
tokens, names or raw tracking receipts are persisted. Only a replay-derived
result from an authenticated, current room session may enter the adapter.
Scores are not exposed to anyone else by this module.

The adapter retains only strict improvements using exclusive publication of
bounded generations, preserving previous bests on concurrent writes and ties.
The journal survives service restart. Exact scope and score invariants are
checked on read; malformed latest records fail closed. Capacity exhaustion
returns unavailable instead of deleting data. Existing room storage remains
the trusted directory; this module makes no direct production changes.

Integrated into authenticated sprint-submit and sprint-best routes with fresh room ACL/revision checks. Only replay-derived results persist; submission retries can finish publication if storage previously failed. The client shows the returned private best after matching the replay. Shared opt-in rankings remain separate and unimplemented. No claim of cheat-proof tracking.
