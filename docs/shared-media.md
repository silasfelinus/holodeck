# Shared media timeline (t-028, protocol foundation)

One ephemeral timeline per room, max 64 active rooms. An authenticated room
owner/editor creates a paused timeline for one authorized media item. Each
recipient's own room access and media-library authorization are checked before
a generic invitation. Opting in is explicit; only opted-in members receive
opaque item IDs and timestamped state. No playback grants, bearer, paths,
media bytes, or durable scene mutations in WebSocket frames.

Commands: media-create {item:{libraryId,itemId}}, media-join/leave/sync
{sessionId}, media-control {sessionId,revision,action}, with position for seek
or peerId for transfer. Host-only controls use compare-and-swap revisions and
the server clock. Transfers require an already opted-in authorized editor.
Disconnecting/revoking the host ends the timeline; other members are removed
on disconnect or failed periodic authorization. Late arrivals are invited
but must opt in. A changed file version or revoked grant fails closed.
Independent media HTTP playback always requires the recipient's own bearer
and scoped session; timeline membership is never a playback credential.

Synthetic unit and WebSocket integration tests cover pause-at-create, room
isolation, opt-in, guest control denial, stale revisions, late join and host
departure. This slice does not start browser playback, synchronize decoded
frames, estimate network clock offset, implement buffering/drift correction,
or expose UI. Those remain t-028 work. No real media or deployment.
