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

Integration remains: reauthenticate and check room ACL/revision on submit and
read, persist before reporting success, distinguish storage failure from replay
validation, and expose an explicitly opt-in private leaderboard separately.
No claim of cheat-proof tracking or persistent ranking until those routes,
client UI and tests land.
