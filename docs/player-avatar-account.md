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

## Companion sisters in the avatar maker

Serendipity and Sabrina Casanova have one shared Holodeck look each, stored
in Kind Robots (`/api/holodeck/companion-avatars`) and read through the room
service's POST `/account/companions` with the same caller, limits and CAS
error mapping as `/account/avatar`. Kind Robots decides visibility: Serendipity
for every Family/Admin account, Sabrina only when the account's own mature
setting allows it (she is left out of the list, not hidden client-side). Only
an administrator may save; the maker then shows "You / Serendipity / Sabrina"
tabs (flat dialog) and a "Who" button (VR tablet), each sister with her own
presets. The room shows both sisters' saved looks on a placeholder procedural
standing body with a name card, never unsaved previews; signed out it shows
Serendipity in her default look and no Sabrina. These are placeholders until
the rigged sisters (t-010/t-082) land; the same saved colors are meant to
carry over. Synthetic tests cover receipts, visibility, owner-only saves,
sign-out and tablet hit regions; real headset rendering is unverified.

## Rigged bodies, costumes and the dressing mirror

`tools/avatar-provision.mjs` (run by `holodeck-up`) fetches one rigged
humanoid into the client build at `/avatars/holodeck-base.vrm`: pixiv's VRoid
sample `VRM1_Constraint_Twist_Sample` from the VRM Consortium's
specification repository, pinned to commit 94e82dd and SHA-256 12c2b97e….
Its own VRM licence (VRM Public License 1.0) allows avatar use by anyone,
commercial use, modification and redistribution; credit is not required, and
we credit pixiv Inc. here. The tool greys the hair, shorts and shoes textures
so a saved color reads true, and turns off the hair's baked glow. The file
is never committed (`apps/client/public/avatars/` is ignored).

The Eidoverse cast was audited and not used: Aletheia, Aporia and both Claude
suit files carry VRM metadata of "only the author may wear", "no
modification" and "no redistribution", whatever the repository's CREDITS
say; the Claude robot is free to use but is Claude's own identity.

`packages/avatar-kit` relaxes the T-pose (arms down beside the hips, elbows
softly bent), and gives bounded head look and breathing as bone rotations;
Node tests run it against a synthetic rig. In the room the sisters, other
players and your reflection are instances of that body with their own
skeleton and materials. Costumes are colorways of the base outfit (top,
shorts, sneakers): Skin, Hair, Outfit (top) and Accents (shorts, shoes and
your VR gloves). New garment shapes need new skinned garment meshes.

The dressing mirror stands 2.9 m to the left of the spawn and 1.4 m ahead,
facing it. It draws only your body (never into your own view), the sisters,
other players and the floor, at 512 px, and stops drawing beyond seven
metres. It wears the avatar maker's current look of you, so edits show
before you save. Without the body file everyone keeps the simple bodies and
the mirror reflects the room. Physical headset rendering and Quest 2 frame
rate with the bodies are unverified.
