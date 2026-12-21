# Ephemeral multiplayer presence (t-008)

Clients opt in by sending validated pose updates only while connected to an
authorized room. Desktop sends head pose; immersive clients send head and
available controller grips. RH positions and rotations match the room scene
contract. No microphone, biometric identity, recorded motion, credentials or
raw pose persistence. Server assigns opaque per-connection peer IDs, not
client-supplied user IDs. At most 10 updates per second from the client, with
server rate limiting, monotonic sequence and current scene revision checks.
Full latest-value rosters replace older frames; dropped frames do not require
replay. Poses expire after three seconds without updates; disconnect removes
the peer, and revision changes discard stale poses. Other rooms cannot see
the roster. The existing heartbeat revalidates identity/catalog/membership;
while a room authorization check or mutation is in flight, no presence
frames are published. This is a private prototype, not an anti-cheat system.

The client creates low-cost local head/controller proxies, interpolates
position and rotation, snaps large changes, removes expired peers and clears
all remote avatars when disconnected. Actual character meshes and human
voice belong to later tasks. Shared object leases, authoritative collision
and interaction UI remain the next t-008 slice; this is not closure evidence
for the whole task.

The integration suite also covers a silent peer aging out of the three-second
roster, recovery on a later higher-sequence tracked-controller pose, and
stale interaction leases following a committed move.

## Account-linked procedural appearance (t-069)

After verifying room access, the room service reads the joining account's fixed
Kind Robots `/api/users/me/holodeck-avatar` endpoint with its existing human
credential. Only the strictly validated v1 body, four color fields and optional allowlisted starter costume slots are kept
in the ephemeral ticket/session and sent beside that peer's pose. No account ID,
profile revision, URLs, private fields or client-supplied appearance is published.
The client uses the same skinned costume rig as the owner’s dressing mirror and
companions for valid account appearances. Unavailable/invalid data retains generic
proxies. Tracked controller markers remain separate from resting rig hands; full
arm tracking is not implemented. The rig and its materials are disposed on departure
or style replacement.
After successful heartbeat authorization the service refreshes subscribed
players' own appearances at most once every 30 seconds per session (four
concurrent background reads maximum); network failure or malformed receipts
return to generic proxies. Updates preserve the same peer ID and pose, and
late responses cannot affect a disconnected session. The client changes only
local visual resources. Rejoin also reloads. No real wardrobe meshes, editor,
or mirror yet. No profile is written by Holodeck. No production or physical headset verification.

## Arms that reach for hands

Owner feedback 2026-12-21: a rig body's arms hung at its sides. A remote
player's rig now bends both arms so each wrist meets that player's tracked
controller (the glove's wrist, as the glove sits on a held controller by
default), with the elbow folding down, out and back (`armReach.ts`,
`rigReach.ts`). An arm whose hand is not tracked, or a desktop player, rests
at the side as before. The same reach drives your own reflection in the
dressing mirror (see [dressing-mirror.md](dressing-mirror.md)). Pure tests
cover the reach and that the bone turns really place the wrist; how it looks
on a headset is unverified.
