# Creator tablet comfort

The same private toolkit state controls the desktop/touch settings and the
headset tablet. Comfort exposes snap angle, two fixed readable tablet sizes
(regular or 30% larger), left/right hand selection, and opt-in controller
haptics. Changing the holding hand stows the tool: squeeze the newly selected
controller to summon it. Scaling applies to both shell and hit surface, not
the semantic hit map or controller pose. Defaults remain regular size, left
hand, 30-degree snap and haptics off. These settings are session-local.

When opted in, supported tracked controllers receive a short, low-strength
pulse on equip/stow or local comfort actions. Missing actuators, browser
rejections and hardware errors are nonfatal; no device vibration fallback.
No pulses on media actions or blank tablet hits. No additional shared state,
account preferences, private content or input permission is introduced.

Unit tests cover hit boundaries, state transitions and optional actuator
behavior; browser smoke exercises equivalent flat settings. Real controller
actuator behavior, seated reach and readability on Quest 2 remain unverified.

## Local clipboard and tool selection

The holding hand now summons the chosen registered tool. The other hand can switch between tablet and clipboard using the header button; grip stows and recalls the selection. The clipboard is a separate local tool mode on the same grip-attached surface, with a paper-colored display and paginated text. Type up to 1,200 characters in the flat notes panel. Notes stay in this browser session's memory and are cleared on room departure or reconnect. Nothing is submitted, persisted, broadcast, or treated as a scene command. This is not the t-041 authorized creative command or teleport interface. Browser/Quest emulator tests cover grip selection, stow, private text isolation and unit hit boundaries. Real physical readability and controller comfort remain unverified.


## Adjustable local grip placement

The flat toolkit and XR Comfort page now cycle three fixed controller-relative
positions for both held tools: standard (unchanged), near (4 cm closer along
the existing controller-local Z axis), and raised (4 cm higher along its local
Y axis). Shell and interactive display move as one root; no change to grip
tracking, player position, hit regions or shared state. The preset is local to
the browser session, applies immediately to an already held tool, and survives
stow/re-equip. The original standard position remains the default. Tests cover
finite presets, touch/flat controls and applied root coordinates in the Quest
emulator. These are engineering comfort presets, not physical fit or reach
certification, and not imported style-kit grip offsets.

## Hand-off and microphone note

The held screen faces the viewer while staying at the chosen grip position, so an
angled wrist no longer makes it edge-on. Squeeze the preferred hand to summon;
with the tablet out, bring the other controller to the screen and squeeze to
take it. Squeeze again with the hand holding it to stow. The hand-off is temporary
and does not change the preferred hand. Both tracked gloves use original rounded
procedural geometry with the same grip/trigger finger motion and equipment colors.
The private tablet header shows the mic state and push-to-talk hint; there is no
separate head-locked mute banner. Voice permissions and flat controls are unchanged.

## Artwork collection discovery boundary

The room service exposes authenticated POST /rooms/:roomId/art-collections
with the current baseRoomRevision. It uses the existing Kind Robots collection
API with public, safe, no-image and no-count filters, then independently
projects at most 64 active safe public collection IDs and labels. The response
body is bounded to 1 MiB. Room and identity authorization are checked before
and after the upstream request, without holding the room mutation queue during
the catalog read. No paths, prompt text, image bytes, private collection
metadata or credentials reach the client or peers. The endpoint does not grant
asset placement or 3D access. Flat/XR selection and per-image authorized
delivery are subsequent slices; no new catalog or mesh authorization is added.

## Flat creator tablet collection picker

The desktop/touch creator tablet settings expose an explicit collection lookup
using the existing authenticated room connection. Only validated IDs and labels
are displayed. Selection and pending fetches clear on panel close, room revision
change, disconnect or page exit. No image URLs, bytes, placement, storage or
broadcast. The browser smoke fixture verifies selection and close cleanup;
physical XR controls and per-image authorized delivery remain separate.

## XR creator tablet collection picker

The existing tracked tablet Comfort page now offers artwork collection discovery
in an authorized room, alongside the optional Admin Art Sorter. Explicit
refresh, previous/next, select and clear use the same bounded room connection
as the flat picker. The XR picker holds private metadata only and clears on
page exit, tool stow, room revision change or disconnect; stale replies cannot
restore selection. Controller hit regions remain disjoint from Art Sorter and
world placement. Pure lifecycle and hit-map tests exercise cancellation and
navigation; physical XR usability, individual image delivery and asset placement
remain separate acceptance work.
