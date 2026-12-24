# Creator tablet comfort

The same private toolkit state controls the desktop/touch settings and the
headset tablet. Comfort exposes snap angle, two fixed readable tablet sizes
(regular or 30% larger), left/right hand selection, and opt-in controller
haptics. B or Y opens the tablet in the hand that pressed it, whichever hand is
selected; the selected hand is the one it appears in when a page or a room opens it
by itself. Changing it stows the tool. Scaling applies to both shell and hit surface, not
the semantic hit map or controller pose. Defaults remain regular size, left
hand, 30-degree snap and haptics off. These settings are session-local;
fit and walking (below) are saved.

When opted in, supported tracked controllers receive a short, low-strength
pulse on equip/stow or local comfort actions. Missing actuators, browser
rejections and hardware errors are nonfatal; no device vibration fallback.
No pulses on media actions or blank tablet hits. No additional shared state,
account preferences, private content or input permission is introduced.

Unit tests cover hit boundaries, state transitions and optional actuator
behavior; browser smoke exercises equivalent flat settings. Real controller
actuator behavior, seated reach and readability on Quest 2 remain unverified.

## Local clipboard and tool selection

The other hand can switch between tablet and clipboard using the header button. The clipboard is a separate local tool mode on the same grip-attached surface, with a paper-colored display and paginated text. Type up to 1,200 characters in the flat notes panel. Notes stay in this browser session's memory and are cleared on room departure or reconnect. Nothing is submitted, persisted, broadcast, or treated as a scene command. This is not the t-041 authorized creative command or teleport interface. Browser/Quest emulator tests cover selection, stow, private text isolation and unit hit boundaries. Real physical readability and controller comfort remain unverified.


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
angled wrist no longer makes it edge-on. Tap B or Y to open it in that
hand (owner direction 2026-12-23: "Either hand should be able to reveal the tablet
with b or y. Grips shouldn't also be the toggles"). The same hand's B or Y puts it
away, and the other hand's brings it across. With the tablet out, the other hand
can also take it by closing its grip on it; a grip never opens or closes it. Which
hand has it is temporary and does not change the preferred hand. Both tracked gloves use original rounded
procedural geometry with the same grip/trigger finger motion and equipment colors.
The private tablet header shows the mic state and push-to-talk hint; there is no
separate head-locked mute banner. Voice permissions and flat controls are unchanged.

## Worked by hand while it is open

Owner direction 2026-12-24: "Let's change movement options if we have a tablet open.
Then we should be able to navigate the tablet with the hand by using motion controls
and buttons." The rules are pure, in `tabletInput.ts`; `creatorTablet.ts` works the
tablet with them and `main.ts` asks it whose each stick and button is.

| While the tablet is out | Does |
| --- | --- |
| Its own hand: stick | moves a highlight from button to button, tabs included; kept there, it goes on. In the Library it scrolls along |
| Its own hand: trigger, or A or X | presses what is highlighted |
| Its own hand: B or Y | puts it away, as ever; held, it is the room's voice. In a game both sticks clicked together do too |
| Free hand, pointing at it: trigger, or A or X | presses there |
| Free hand, at it: stick | up and down scrolls the Library or turns a long list; left and right is the next tab |
| Free hand: first finger on the screen | a press as it lifts, a pull in the Library |
| Free hand, anywhere else: stick | with a walking stick chosen: forward and back walks, left and right turns. With walking off: teleports and turns |
| Free hand: grip | takes the tablet across when it is at it, and otherwise what a grip does there |

A push or press belongs to whatever it began on until it is let go, so a stick held
over while the tablet closes moves nobody, and a walk is not cut short when the
tablet crosses the ray. Everything is worked out anew each frame from whether the
tablet is in a hand, so the usual controls are back however it went away.

In the city a grip that was flying when the tablet opened goes on flying. Hands off,
more than two metres up, whoever has the tablet out hangs where they are; the free
hand's A or X lets go of the sky, and so does putting the tablet away.

Fingertips come from `attachControllerHands(...).fingertips()` for a glove and from
`TrackedHands.fingers` for a bare hand. The emulator covers the stick, trigger, X,
a finger, the free hand's walking and turning, and hanging over the city. A physical
headset, and the feel of touching the screen with a glove, are not tested.

## In a game

Owner direction 2026-12-24, after a menu came up as he went to plant a mine: "Maybe we change
tablet inside games to toggle to l and r 3 at same time?" While a game is on, clicking **both
thumbsticks together** opens the tablet, in the hand chosen under Settings, and puts it away. B and
Y, right above A and X, open nothing then: a tap puts away a tablet that is out, or else a line low in
view says what opens it. Held, they are still the microphone.

- **What counts as a game** is each game's own `inPlay`, listed once in `gamesHere` (`main.ts`): a
  WizBattle match with the choosing between its rounds, the city's games and fights and Rush Hour, a
  Finders Keepers hunt, the Space Couch off the ground, a song on the hero stage, the wasteland
  wherever there are guns in your hands, and a Kind Robots game on a screen you stand at. Before and
  after, B and Y are the tablet as everywhere. Beat Breaker and Cube Sprint have no tablet at all.
- **Together** is within 0.3 seconds of each other (`StickPair` in `buttonPresses.ts`). One stick by itself
  keeps its own job, done as it comes up or after those 0.3 seconds, so a stick leaned on while
  running and a click of the other never make a pair.
- **One controller, bare hands or sticks that do not click** leave B and Y as they are, so there is
  always a way to the tablet. So do Steam's game keys, where the clicks are Shift and Enter on the PC.
- **X** opens nothing in a game but the city's own deck of powers ([buttons](superfamous-city.md)).

`data-xr-tablet-by` on the canvas says which it is now, `sticks` or `buttons`.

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

## Fit and walking

Owner direction 2026-12-20: the hand and tablet meshes can be turned from
inside VR, the result is saved by itself, and a thumbstick walks.

**Settings → Fit and walking ▸** on the tablet (the tab was called Comfort until 2026-12-24) has **Hands** and **Tablet**
targets, each with Tilt, Turn and Twist (pitch, yaw and roll) in −15°, −5°,
+5° and +15° presses, and **Reset** for the chosen target. Every press is
saved in this browser (`holodeck.xr-fit.v1`) and read back the next time
Holodeck opens on this headset; it is not room or account state. If the
browser refuses storage the page says so and the choice lasts for the session.

- **Hands.** The gloves are turned on the grip pose; the left hand mirrors the
  right. The default is no longer "as modelled" but the turn that lays the
  glove along a held controller by the WebXR grip-space convention (handle
  along Z, palm through X): fingers forward, thumb on top, palms facing each
  other. It is derived from the convention and unit tested, not measured on a
  Quest.
- **Tablet.** The tablet still turns to face the viewer; its fit is applied
  on top of that pose, so a tilt or a half turn stays put as the wrist moves.

**Hand size** (owner direction 2026-12-21: hands slightly larger) draws the
gloves at 100, 110, 120, 130 or 140% of their modelled size; each press moves
to the next size. 120% is the default, so the gloves are now a little larger
than before for everyone, including people with a fit saved before this
setting existed (their turns and walking are kept). The size is saved with the
rest of the fit in `holodeck.xr-fit.v1`.

**Walk stick** chooses the thumbstick that walks: left (default), right or
off. Pushing it walks where the head faces and sideways strafes, at **Walk
speed** slow, normal or fast (1.2, 2 and 3.2 m/s), with a small dead zone. The
other controller keeps teleport and snap turn, so one stick never does both;
with walking off, both sticks teleport as before. A step is refused within
30 cm of a wall or solid object (checked at shin and chest height) or off the
edge of a floor, and slides along whichever direction is clear. Walking is
local movement of the headset's own position, like teleport: no new shared
state. The same two settings are in the flat toolkit panel. There is no
comfort vignette yet; people prone to motion sickness can leave walking off.

Unit tests cover the saved values, the default glove turn, the walking maths
and the page's hit regions; the browser smoke walks an emulated Quest 3 with
each stick and checks which hand teleports. How the gloves and tablet actually
sit on Quest 2 and 3 controllers, and walking comfort, are unverified on a
physical headset.
