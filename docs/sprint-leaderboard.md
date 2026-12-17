# Private leaderboard storage preparation

Only an explicitly opted-in, verified run can enter the ranked store. Personal
bests remain private and are never retroactively copied. Reuse the exclusive
personal-best publication adapter with a distinct, validated namespace per room
revision. A changed room revision starts a new visibility scope, and current ACL
membership filters reads. Complete challenge/rules/device/assist partitions
remain separate. Ties share ranks; sorting is deterministic. No account names,
IDs, run IDs, bearer tokens or tracking receipts appear in returned rows, only
score metrics, shared rank and whether the row belongs to the current user.

This is a storage-only draft; no route, public exposure or UI yet. Next: bind
consent to the issued run, enforce fresh authorization and revision on publication
and reads, add opt-out/withdrawal semantics and client controls. Offline,
interrupted or modded runs remain unranked. No claim of cheat-proof tracking.
