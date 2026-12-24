# Hands

One pair of hands, whatever is in them (owner direction 2026-12-23: "We also need hand
tracking. We even sometimes see a hand tracked model before the glove activates that
looks better than the glove. Maybe a visual representation of a mesh?").

## How they look

`handSkins.ts` draws the WebXR Input Profiles project's own hand model (MIT; kept with
Kind Robots in `public/holodeck/sets/hands`, fetched and checked by `roomSet.ts`). Round a
controller its fingers follow the trigger, grip and thumb (`heldHand`), on the glove's own
root, so Fit and Hand size work as before. A bare hand is drawn from the headset's twenty-five
joints at its real size. Tablet > Settings > Fit and walking > **Hands** goes round:

- **mesh** (the default): the model with its own mesh drawn on it in light, in the equipment's accent;
- **smooth**: the same model, plain;
- **bones**: rounded bones, which is what bare hands were before and the only hand Holodeck itself drew
  before the glove took over;
- **glove**: the glove round a controller. A bare hand has the mesh then.

Until the model has come, or if it never does: the glove round a controller, bones over a bare hand.
Each hand is one draw of 2,314 triangles, against three for a glove. The reflection's arms reach the
drawn wrists, tracked or held.

## Bare hands as a controller

`handPads.ts` makes a tracked hand into the buttons and stick of an ordinary controller, and `padOf(source)`
returns that or the real thing. Read `padOf(...)` in a frame loop, never `inputSource.gamepad`, and a room works for both.

| Controller | Bare hand |
| --- | --- |
| Trigger | Thumb and first finger together, where the ray points. `select` events are the headset's own. |
| Grip | A fist. `squeezestart` and `squeezeend` are sent on the session as it closes and opens. |
| Stick | Pinch the air and pull: 3 cm begins it, 11 cm is all the way. The walking hand walks; the other aims a teleport pushed ahead (let go to jump) and turns pulled sideways. |
| Stick, sideways | Also a thumb swiped along the first finger, once a turn. |
| A or X | A thumb tapped on the first finger. |
| B or Y | Look at that hand's palm: a small tablet floats by its wrist. Touch it with the other hand; keep touching to talk. |

A pinch asks once, as the fingers meet, what is under it (`HandsHost.use` in `main.ts`). On the tablet, a game's
screen, a comic, the library wall, the PC's picture or an instrument it stays a press. In the city and in WizBattle, where
triggers cast and shoot, the walking hand is all stick and the other all trigger. In the wasteland's shooting both shoot, and in
a hunt you walk with your feet.

The palm turned up and pinched belongs to the headset (the right hand opens its menu, the left leaves VR), so nothing here uses it.

## Checked, and not

Unit tests cover the reading of the model, the bending, and every gesture. The browser smoke puts an emulated Quest 3's controllers down and
walks, makes a fist, and opens and puts away the tablet by the wrist. Not tried: a physical headset, its frame rate, and how
readily real hands make the fist and the palm. The thumb swipes and tap come from Quest Browser where it offers them.

A press is only ever the trigger's (or the pinch's) own `select` event, which leaves out pinches that became a pull. Babylon's
pointer clicks are ignored in the headset: it also sends one when a pinch turns into a pull, and when a hand or controller that
ever pressed something is put away, and either would open whatever doorway was pointed at.
