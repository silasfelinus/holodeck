# Space Couch

Owner direction, 2026-12-22: play Space Couch on a TV from a red couch, with a
secret armrest that opens onto a launch button. The ceiling opens, the couch
lifts off, and you see the ground, go through cloud, get really cold, then a
translucent bubble settles everything and you fly round a mini solar system on
the couch having encounters.

## Getting there and flying

Space Couch is the hub's south-east doorway. Walk in, or teleport to it.

| | Headset | Page |
| --- | --- | --- |
| Sit down | point at the couch and pull the trigger | click the couch, or Enter |
| Open the armrest | point at the right armrest, trigger | click it, or O |
| Launch, and later go home | press the red button with a hand, or trigger | click it, or L |
| Quick launch, with no ride up or down | the little screen in the armrest | click it, or K |
| Skip the ride up or down; fly to the next stop | the small button behind it | click it, or N |
| Fly | left stick ahead, back and turn; right stick up, down and turn | W S, A D, Space and Q |
| Answer someone | point at an answer, trigger | click it, or 1 2 3, then Enter |
| Stand up | push a stick, or the small button | W A S D, or Escape |

Eight encounters wait near gold lights. What some of them give you stays on the
couch until you land. Nothing is saved or sent anywhere: this is each visitor's
own ride, and no game save is touched.

## How it is built

- `packages/space-couch/` holds everything without a renderer: `room.ts` (the
  living room, couch and armrest), `voyage.ts` (the timing of the ride, and
  flight), `places.ts` (town, clouds, globe, solar system), `encounters.ts`,
  `figures.ts`, and `sculpt.ts`, the small modeller they are made with. Shapes
  are built when the page runs, with their light painted into them; there are
  no model or picture files.
- `apps/client/src/spaceCouchRoom.ts` draws it and answers hands and keys,
  `spaceCouchXR.ts` is the headset's side, `spaceCouchScreens.ts` paints the
  TV, armrest screen and cards, `spaceCouchSound.ts` makes the sound.
- **The couch never moves.** The room, the ground and the planets move round
  it, so a rider keeps a floor, a rug and a couch that stay still under them.
  The couch stays level. The gentle comfort setting and slow walking speed
  slow the flight.
- With reduced motion switched on in the system, the ride up and down becomes a
  few still views with fades between them.
- The room stands 400 m east of the hub (`COUCH_SPACE`), so neither is drawn
  from the other. It is built on the first visit, and the sky when someone
  first sits down.
- The swap from town to globe happens inside the cloud.

`docs/space-couch-authoring.md` describes the older synthetic spacecraft
preview, `?preview=space-couch`, which this does not use.

Tests: `test/space-couch-room.test.ts`, and both a page and an emulated Quest 2 ride
in `apps/client/tests/space-couch-room.mjs`. Not yet tried on a real headset.

The TV plays the real Space Couch, on your own account (`docs/game-surfaces.md`):
point at it, or click it, to start. It waits while you fly.
