# Character rig and motion contract (t-010)

Serendipity and Sabrina Casanova are the first named inhabitants, but no
Character ID or rig asset ID is assigned by this code. Kind Robots must
resolve their authorized existing identities and versioned assets first.
The scene store remains responsible for access control. The current client
continues to render explicitly marked placeholders until authorized asset
delivery is implemented.

The engine-neutral schema in packages/scene-protocol/character.ts binds
a versioned rig to an already authorized character scene object and its exact
asset revision. The producer must supply six animation clip names (idle,
listen, think, speak, walk, gesture) and eight distinct morph channels
(sil, aa, ee, ih, oh, ou, mbp, fv). These are semantic slots, not a claim
of phoneme completeness or that a specific rig contains them. Validate
actual clip/morph existence on import before a renderer uses the manifest.
No URLs, executable scripts, arbitrary scene edits or audio payloads.

The motion packet includes the same character and asset identity, a positive
monotonic sequence, state, a duration of 1–60,000 ms and at most 900 strictly
ordered viseme cues. Only speaking may contain cues. The local animator
samples against elapsed audio time, stays silent when audio is not playing,
returns idle at the end and refuses old packets after interruption. The
renderer must reset nonselected morph channels and control actual clip
blending; this module provides semantic selections only. Replace the
animator on authorized scene/asset revision change or session termination.

This is the initial deterministic runtime contract, not a shipped NPC:
room-authoritative motion events and turn-taking, gaze, navigation,
physical collision, real rigs, Serendipity speech-timing integration and
Babylon animation blending remain. No LLM or inference calls in this module.

Test: node --test test/character-motion.test.ts (Node 24 in CI).

## Local rig playback

`apps/client/src/characterRigPlayer.ts` binds the validated manifest to a
single authorized model instance's animation groups and morph targets. The
loader must supply only that instance's channels, with unique names. Skeletal
clips start only on transitions (gestures are non-looping); each tick selects
one mouth shape from the caller's audio clock, and interruption restores idle.
Dispose stops the active clip and clears owned mouth weights; other morphs
are untouched. Author/import clips without independent viseme animation
tracks. The bridge does not load assets, grant catalog access, crossfade
clips, or connect the network dispatcher. Real GLB and headset validation
remain. Test: node --test test/character-rig-player.test.ts.

## Procedural character preview

Already authorized character objects now have a simple noncanonical head and
visual gaze preview. Local view position drives a bounded ±65° head turn, only
within six metres and in front of the authored transform, with a 100°/s turn
limit and neutral return. The original capsule retains picking/collision and
its authoritative transform. Child geometry is not pickable and is disposed with
the root on revision or disconnect. This is cosmetic per-viewer behavior, not
addressed-speaker gaze, a real named rig, navigation, or a conversation signal.
No model downloads or changes to catalog authorization. Real asset delivery and
rig playback remain required.

## Explicit navigation step

The room socket accepts `character-step` with the existing move fields and
current object lease. A fresh authorized editor/owner snapshot is required.
Only movable collidable character objects may take a nonzero horizontal step
of at most one metre. The conservative proxy sphere sweep rejects obstacles
along the entire segment, and the new authored facing and position are
committed atomically through the existing revision store. No autonomous
movement, navmesh, terrain/door checks, continuous walking animation or LLM
physics authority. An explicit Walk character checkbox on the selected movable collidable NPC
uses the same lease-backed command for arrows and the shared floor-pick path.
Arrows request one step; an explicit floor pick in walk mode requests a
bounded straight-line route of at most eight steps. Each step has a fresh
lease and authoritative revision; the client waits 350 ms between confirmed
steps and stops on rejection, unrelated revision, disconnect, hidden page,
XR exit or explicit stop. A submitted step may finish after stop; no new
step is sent. Ordinary placement stays separate. Follow me explicitly
targets only the requesting client's current local head position, sampled
again after each confirmed step. It stops within the conservative personal
space radius (at least two metres) or after the same eight-step budget;
there is no indefinite background tracking, remote-player targeting,
navmesh, obstacle detours or real skeleton animation yet. The controls for Walk mode, Follow me and Stop are no longer
offered on the page or the tablet (owner direction 2026-12-22 and 2026-12-23) and stay hidden in the page. Select a movable character, enable Walk mode
and use the existing floor ray, or choose Follow me. Stop remains available
while the route runs even after a revision clears the object selection.
Choosing a different object or clearing selection cancels a route. Native
hit regions and availability are tested; physical headset use is unverified.
Existing room membership, leases and collision checks still apply.

## Bounded visual movement presentation

The procedural capsule is split into an authoritative pick/collision root and
non-pickable visible children. Consecutive same-room revisions moving the
same eligible character horizontally by at most one metre can ease the visual
position over 220 ms, without moving the authoritative root. The local preview
never predicts a destination; late/missing revisions, identity or scale changes,
large moves, height changes and excessive visual lag snap immediately. A new
small revision may begin at the last rendered position within the same bound.
Facing uses the committed rotation immediately. This is cosmetic revision
presentation, not evidence that an update was a navigation command or a
skeletal walking animation. Pick/collision follow the committed transform;
short-lived visible lag is intentional. No scene mutation, asset loading or
network messages are added. Unit tests cover eligibility, interruption and
bounded timing. Physical headset and real rig rendering remain unverified.

## Authorized identity labels

Selecting a movable character requests its current authorized Kind Robots name
through a room-revision-scoped endpoint. The server derives the Character ID
from the authorized object, reads the existing by-ID API and rejects inactive,
mature, missing or unauthorized records. It rechecks room access and revision
before returning only the object/character IDs, revision and bounded name.
The client discards late results on selection, revision or session changes.
Names are rendered as plain option text with a preview marker; the generic
fallback remains when unavailable. No fabricated names, IDs, biography,
voice data, speech or rig delivery. Synthetic HTTP integration tests cover
scope and revocation. Actual named characters still require approved assets.

The flat page shares the same selected identity and preview marker;
changing the selection, browsing another candidate or replacing the snapshot
never labels a different object with a stale name. No additional lookup.
