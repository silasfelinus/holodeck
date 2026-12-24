# Cube World foundation (t-034)

The studio is also the way in to [WizBattle](wizbattle.md), Cube World's first full game: the sewer mouth on
its right is the match, and the door across from it the [Laboratory](wizbattle.md#the-laboratory),
where any build can be tried on dummies.

The Holodeck local demo can enter and exit a separate procedural cubic
broadcast arena without modifying a shared room or creating media grants.
This first unranked stationary mouse/touch practice slice has original
cube scenery and audience, deterministic targets, sixty-second session,
hit/shot/accuracy counts, seated/standing fixed camera, explicit start,
pause on blur/hidden and immediate exit. No forced movement, flashes,
music access, score persistence, rank submission, or generated assets.

The renderer-neutral practice state is unit tested; browser smoke covers
entry, seated selection, start/pause and exit. A local demo is not an
authenticated persistent destination yet. The room entry is disabled
while a shared room or immersive session is active; this slice is flat
practice only. Quest controller/room destination integration, calibrated
reach, full launcher and effects controls remain t-034 work. Blaster waves,
time attack and rhythm modes are separate t-035/036/037 tasks. No physical
headset verification or deployment claimed.

## Native stationary XR practice

The local arena now offers an independent WebXR session with teleportation and
Babylon pointer selection disabled. First tracked head pose anchors the
entire arena to the user's initial facing and height; compact/standard/wide
angular spread and left/right/both trigger hands are selectable before play.
A 3D scoreboard shows timer, hits, accuracy and button instructions.
Native select rays score only the active target, A or X starts/pauses,
and XR visibility loss or system exit pauses. The desktop room remains a
separate scene. A synthetic Quest emulator smoke checks the A button's start, native
trigger hit and exit. Physical comfort and authenticated persistent room
integration, complete mode launcher and additional effects controls remain.

## Launcher and comfort controls

The mode launcher identifies the three planned modes without claiming they are
playable. The active unranked studio practice supports bounded target height,
reach, reduced glow (system reduced-motion preference by default), keyboard
arrow-key aiming and Space shots, Enter start/pause, Escape pause, and explicit
reset while stopped. Pointer/touch and native XR trigger and A/X remain supported.
Settings affecting target placement are locked during a run. No network score
or shared room is created. Authorized destination binding still needs the
shared spatial-destination contract; no physical headset evidence claimed.

## Authenticated destination entry

The room service accepts an optional comma-separated `HOLODECK_CUBE_WORLD_ROOMS`
list of existing room UUIDs (empty by default). It checks the existing human
identity, room ACL and authorized references before returning a revision-bound
Cube World destination receipt. The connected client only enables entry for
its current socket, room and revision. Practice is private and unranked; it
renders a separate arena without transmitting practice poses or scores or
changing the persistent room. On revision replacement, membership loss or
connection loss the arena pauses and exits, including native XR teardown.
Returning to the room restores its current scene. Local guest practice remains
available independently. No room creation, live host configuration, shared
combat or ranked persistence is implied by this integration.

## Cube Carnage simulation (t-035, first slice)

`packages/cube-world/carnage.ts` defines versioned 20 ms deterministic ticks,
seeded spawn schedules, five waves, eight enemy archetypes, armor, splitting,
a final boss, hit cooldown, combos, score, escape accounting, pause and a hard
session limit. Enemy positions are bounded in front of the player and use
integer-tick triangle motion. The pure simulation has no DOM, renderer, clock,
or external state. A ranged telegraph is a presentation flag only; projectile
attacks and the client mode are not delivered by this slice. Hit IDs are local
unranked inputs, not evidence for a leaderboard. Next: pooled arena meshes,
controller/desktop ray selection, effects and visible wave/score feedback.

## Playable unranked Carnage

The local arena now exposes Carnage in its mode selector. Sixteen reusable enemy meshes render the fixed-step simulation; the same stationary camera, pointer, keyboard and native controller rays resolve hits. Pattern colors and a static ranged telegraph distinguish enemies without flashing. Difficulty, wave, score, accuracy and streak appear in the panel and in-world scoreboard. Pause, reset, authorization revocation and scene cleanup follow the existing practice lifecycle. Enemy projectiles, optional dodges, handheld blaster visuals, richer effects, physical headset checks and ranked runs remain outstanding.

## Optional voxel hit effects

Destroyed cubes emit eight original colored fragments, drawn from a fixed pool
of 64 non-pickable meshes. The cosmetic state has a separate seed and expires
after 30 simulation ticks (0.6 seconds). Reduced glow also disables fragments
immediately; pause, reset, mode change and exit clear effects. No impact on
score, collision, shared room state or replay rules. Physical GPU frame-time
measurements remain outstanding.

## Ranged arcade attacks

Ranged enemies telegraph with a static tilt before spawning amber cubes on their
150-tick cycle. The fixed 12-mesh pool advances on the same 20 ms game ticks.
Bolts expire three metres in front of the calibrated arena origin; no collision
with the player or compulsory dodge. Intercepts share shot cooldown, accuracy
and combo scoring, never enemy kills. Missed intercepts are a separate summary
statistic. Seated/standing, pointer, keyboard and controller aim use the same
placement and picking paths. Pause freezes the simulation, reset and exit clear
all bolts. Ranked validation and physical comfort remain separate work.
## Modular giant cube and dual energy emitters

The giant cube has six non-pickable armor decorations that disappear as HP drops,
inside the original authoritative hit silhouette. Native tracked-pointer left and
right controllers display small procedural energy emitters in Carnage mode only.
Hand selection and reduced effects apply; the models never replace the actual
controller rays or create additional collision targets. Models are pooled once
per arena and disposed before the XR experience. Desktop practice retains its
existing pointer and keyboard aiming. Physical controller fit and performance
remain part of the final playtest evidence.

The emitters copy controller target-ray poses rather than parenting to transient
controller nodes, avoiding accidental disposal on controller disconnect or XR
exit. The Quest emulator test checks the selected-hand emitter and exit cleanup.


## Optional standing movement

Standing XR players may opt into small left/right lean and head-lowering cues.
They are off by default, unavailable seated or on desktop, last three seconds,
and use small relative head offsets with tracking-jump rejection. Skipping
never changes score, wave progression or accuracy; stationary interception
remains available. No physical stepping, forced locomotion or camera motion.
Pause, exit and reset clear active prompts. Optional completions are a separate
unranked session statistic; no medical or fitness claims. Actual comfort and
headset tracking need physical playtest verification.

Competitive practice adds a third deterministic, explicitly unranked ruleset
with faster spawning and shorter target lifetimes. It disables optional
movement cues. Rule version 2 distinguishes this change from prior runs;
server-issued ranked sessions and validation remain t-036 work.

## Splatter Sprint (unranked first slice)

A versioned, seeded 30/60/90-second stationary target challenge, using fixed
20 ms ticks, shared target placement, three target sizes, five-tick shot
cooldown, accuracy and combo scoring. Pause freezes the local practice clock.
No trusted ranked score or persistent personal best is claimed; the server
must independently validate receipts and authoritative timing in a later slice.

### Server replay foundation (not ranked yet)

Authenticated room-service POST routes `/rooms/:id/sprint-start` and
`/rooms/:id/sprint-submit` issue bounded ephemeral run identities, binding the
existing human identity, authorized Cube World room and its revision, fixed
challenge seed, rules version and device/assist partition. A monotonic server
clock rejects early and stale submissions. The server replays bounded, ordered
shot rays against the shared target cube geometry, rejects invalid origins,
directions and cooldown timing, and derives all score fields. Identical
submissions are idempotent until expiry; altered duplicates fail. No tokens
are stored in the run table. Restart invalidates runs. This validates reported
geometry and timing, not actual hardware tracking: scripted rays remain possible.
No client receipt capture, ranked publication or durable persistence yet.

### Optional authenticated client replay

In an authorized Cube World room, opt into Private server replay before starting
Sprint. The client requests a scoped run, records cooldown-accepted desktop or
XR rays in arena-local coordinates, applies shared replay geometry and submits
only those receipts. Server score is shown as matched only when validated and
consistent with local totals. Pausing, changing modes, losing room authorization,
tracking beyond bounds or interruption discards the private receipt. Offline
practice remains local. Abandoned server sessions expire within their bounded
window; no persistent or shared ranking yet.
