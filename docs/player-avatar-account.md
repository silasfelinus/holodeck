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

Each account keeps its own Serendipity and Sabrina Casanova. Kind Robots stores
them (`/api/holodeck/companion-avatars`); they are read through the room
service's POST `/account/companions` with the same caller, limits and CAS
error mapping as `/account/avatar`. An administrator's save is the house look:
what every other account sees until it saves its own. Two people in one room
can therefore see the same sister differently.

Kind Robots decides who may be dressed: Serendipity for every Family/Admin
account, Sabrina only when the account's own mature setting allows it (she is
left out of the list, not hidden client-side). The maker shows "You /
Serendipity / Sabrina" tabs (flat dialog) and a "Who" button (VR tablet).
Everyone sees both sisters in the hall, signed in or not; the list decides only
who can be dressed and who the talk card offers.

They stand there as their own models ([sisters-set](../tools/sisters-set/README.md)),
and an edit shows on them at once, before it is saved. What can change:

- hair: 30 styles (`head.hairstyle`) in any colour
- outfit colours (`sisterDye.ts`): for Serendipity `gloves` is the trim, for
  Sabrina her boots, and her gold trim stays
- `makeover` (`packages/scene-protocol/makeover.ts`): sliders for height, arm
  size, arm muscle, bust, waist and hips, seven makeups, and freckles, tattoo
  and jewelry on or off

`sisterStudio.ts` turns a saved look into wig, pictures and shape. Skin, starter
costume pieces and the other head features change only the procedural figure that
stands in when a model cannot be had. A look without `makeover` is how she was
made. The parser is strict in both repositories, so Kind Robots must be deployed
first when a hairstyle or makeover field is added. Tests cover receipts,
visibility, sliders, saves, sign-out and tablet hit regions; real headset
rendering is unverified.

## Your body on the costume rig, and the reflecting dressing mirror

Players now share the sisters' 17-joint skinned costume rig
(`apps/client/src/rigBody.ts`, built from `companionMesh.ts` with a `player`
silhouette: plain short hair, no character streak or earring). The same
starter costume pieces (top, bottom, footwear, headwear) are open to "You" in
the maker, flat dialog and VR tablet; they save with your look in Kind Robots
(the account payload already accepts `pieces`). Room peers now wear the same saved geometry; presence includes only allowlisted appearance IDs.

The hub's dressing mirror is now a real reflection (a 512×768
`MirrorTexture` on the glass), not a drawn portrait. It reflects the meshes
within 9 m of it and your own rig body, which is built only for the
reflection and is invisible in the normal view. That body wears the look the
maker holds right now, unsaved edits included, stands under your head, turns
with you, tips its head with your gaze and scales its eyes to yours within
0.85–1.2. Selecting the glass still opens the maker; a sign above it says so.
To protect Quest 2's 72 FPS it redraws every frame within 3.5 m, every third
frame across the hall, and keeps its last picture from behind, beyond 9 m or
when you face away (`mirrorRefresh`). Pure tests cover the player mesh,
placement and refresh rule; real headset rendering and frame rate are
unverified.

## Modular head features

The optional `head` field in the existing v1 appearance contains allowlisted
hairstyle, eyes, brows, nose, mouth, facial hair and iris options. Older saved
looks retain their signature hairstyle with no data migration. The flat maker
has direct selectors and a rotatable close-up; the VR tablet has a Head & face
page with cycling controls. Every choice is applied to the shared head-joint
geometry and palette, including the private mirror, companion bodies and saved
peer appearance. Hair and facial hair use the existing hair color. No new
identity, asset catalog, storage or unrestricted model paths are introduced.
The existing account revision check, browser guest save and companion maturity
and ownership boundaries still apply. Physical headset fit and appearance are
not yet verified.
