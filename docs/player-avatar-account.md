# Private player avatar account bridge

The room service exposes POST `/account/avatar` to the configured trusted origins and authenticated Family/Admin human accounts. Send `{ action: 'load' }` or `{ action: 'save', update: { baseRevision, appearance } }`. A null appearance resets via Kind Robots. Kind Robots remains the sole persistent authority and supplies the private version/revision receipt; a stale update returns HTTP 409 and must be reloaded, not silently retried. The bridge never accepts another user ID, asset URL, room/peer ID or arbitrary path. The presence parser still projects only sanitized appearance colors; account revision never enters peer presence. Plain HTTP is restricted to loopback by the existing service listener; production requires TLS. No local second database, public release, rig catalog or editor is introduced. Synthetic tests exercise isolation, CAS, reset, malformed input and authorization; live production operation remains unverified.

## Browser/XR account transport

RoomConnection exposes a single private AvatarAccountClient to future editors.
It requires an active authenticated native room session, sends only the fixed
account endpoint, and neither stores the JWT nor passes it to an editor. Room
revision changes alone do not invalidate account requests. Disconnect, retry
or replacement invalidates the operation and discards late results; neither
load nor save is automatically replayed. One in-flight operation is allowed.
409 means reload before saving; transport failure or invalid save receipt
means the write outcome is unknown, so reload before attempting another save.
A cancelled write may still have committed upstream. Presence never carries
private account revision. No editor, asset picker or real wardrobe mesh is
introduced by this transport. Synthetic tests cover CAS, session replacement,
no automatic retry and malformed receipts; production remains unverified.

## Private draft and conflict recovery

RoomConnection also owns a shared AvatarDraft model for future flat and XR
editors. Loading gives a detached editable appearance; preview changes are
local until explicit save. Cancel restores the last confirmed appearance,
while reset explicitly writes a null update through the account transport.
The model refuses overlapping operations and dirty-save without a receipt,
blocks further writes after conflict or uncertain completion until reload,
and clears account and draft on session invalidation. Reload deliberately
discards unsaved changes, so an editor must communicate that before invoking
it. Reset and save are not automatically retried. No editor UI, catalog asset
IDs, new storage or actual wardrobe meshes are added. Tests use synthetic
receipts, conflict, uncertain write and session replacement.

## Procedural remote body fallback

The default remote player now has a small fixed-proportion, upright torso
under the existing tracked head and hands, with its outfit color shared
with the collar. It uses the already interpolated head pose, follows
horizontal bearing independently of pitch/roll, and retains the previous
bearing while looking nearly vertical. This is a stylized visual fallback,
not a measured human body, full skeletal rig, IK, or wardrobe asset. It is
non-pickable and non-colliding; no additional presence fields, identity or
network traffic. Default colors return when authorized appearance disappears;
meshes and owned materials are disposed when peers leave. Geometry has fixed
low complexity. Real avatar fit and physical headset performance are not
claimed. Pure tests verify position, yaw and vertical look handling.
