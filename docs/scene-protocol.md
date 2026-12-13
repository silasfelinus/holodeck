# Scene protocol v1

Holodeck owns room UUIDs and append-only revisions. Kind Robots owns positive
Location (Dream), Character and user IDs, and opaque asset ID/revision
pairs. No URLs, paths, arbitrary scripts or executable interaction payloads.
This is an engine-neutral right-handed coordinate system in metres, with +Y up
and normalized XYZW quaternions. Clients convert to their renderer convention.
Version 1 permits at most 256 objects and 16 positional lights; transforms,
colors, scale, IDs and interaction capabilities are validated strictly.
Characters can have a null asset as an explicit placeholder. Props must have
an immutable asset reference. The room source location never changes.

`packages/scene-protocol/index.ts` defines the typed, strict JSON boundary.
Unknown versions and keys are rejected. The only interaction capabilities are
none, inspect and move; these are not permission grants. The authoritative
service must authenticate the user and enforce capability and current
membership for every command; this package never verifies credentials.

`SceneStore` is a local append-only persistence adapter with a caller-supplied,
fail-closed reference authorization function. Each revision is a complete
snapshot and is published only after writing and syncing temporary bytes,
using an exclusive hard link in the same directory. It cannot replace
an existing revision. Two processes with the same base revision race for the
same filename; one wins and one receives a conflict. An interrupted write
leaves an ignored temporary file; a gap in committed revisions fails closed.
Use a private configured runtime root on a local filesystem supporting hard
links (e.g. NTFS or ext4); no network-share, power-loss, backup or Ferngrotto
verification is claimed. Never expose this directory as static media or
accept a user-supplied root. Version 1 is additive: restoration appends a
new revision with historical scene content and current membership, not
an overwrite or deletion.

Owner, editor and viewer IDs are room-scoped; owner can change membership,
editors can edit content only, and viewers are read-only. Current membership
governs historical reads. Creation, reads and commits require authorization
of all catalog references for the authenticated actor. The service must
also validate participant maturity and referenced assets at join/reconnect
and when distributing each scene. Real KR authorization, scoped ticket
exchange, HTTP/WSS, live participant notification, filesystem provisioning
and recovery/load testing belong to t-005 and subsequent tasks.

Run `npm test` on Node 24. Tests use private temporary fixture directories,
not production state.
