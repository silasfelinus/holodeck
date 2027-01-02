# Space Princess VR

The captain's bridge of Rainbow Bullet Hell Space Princess, as a seated headset place and on a page.
Owner direction, 2026-12-29 (Conductor `holodeck/t-181`): "seated captain, huge curved viewport looking
into outer space ahead, with ship and crew visible across an open bridge behind". Built 2027-01-01.

In by its gate in the hall (between Cube World and the Space Couch), by **Space Princess VR** in the list
of places, or with `?visit=princess-bridge`.

## How it looks

Technicolor Sublime, Silas's pick for the VR game on 2027-01-01 (the 2D game keeps Fever Dream). The rules are in
Conductor, `projects/rainbow-bullet-hell-space-princess/TECHNICOLOR-SUBLIME.md`: scale before detail, a dark place
so that color can shine, light from one side, and the rainbow only on whoever is free.

The bridge, the estuary, the ships, everybody in the water and the sky are a set of 30 models and six pictures (about
7 MB), made by `tools/space-princess-set` and kept in Kind Robots' `public/holodeck/sets/space-princess`. They are
sent for when somebody is on the way, checked, made ready out of sight and put on all at once. Until then, or if any
of it does not come, the bridge is the one built in code.

## What happens

Pinkwake Estuary from the captain's chair: about 40 seconds of reef with collared pickets and a locked
station on the left, then the Pearl Seahorse in three parts (shoot it, free the pod in its coil, break the
gold collar). Nobody is destroyed: a collar breaks, whoever wore it wakes up in every color and swims along.

| | Headset | Page |
| --- | --- | --- |
| Aim and fire | point, hold the trigger | point, hold the left button, or Space |
| Big heart | hold the grip, let go | right button, or C, or Charge |
| Shield | lower face button | X, or Shield |
| The desk's buttons | point, trigger | click; Enter launches |
| The crew | turn round | B, or See the crew (the flight waits) |

Launch, Gentle (fewer shots, no flashes, no shake), Sound and Leave are on the desk. In the middle of a
flight, Restart and Leave ask once more before they do it. Every line of the crew is written on the desk, so
nothing has to be heard.

## Where it lives

- `packages/space-princess/rules`: Kind Robots' own rules for the guided 3D flight, copied by
  `node tools/space-princess-rules.mjs <kind_robots>` and never edited here. `--check` compares them. There
  is no second campaign, score or save: the best flight is kept under the game's own key.
- `packages/space-princess/flight.ts`: what a viewport round somebody adds. Aim by pointing with a small
  pull, two companions for each picket (only the one that leads shoots), a seahorse that lasts, a moment to
  breathe after each hit, and who says what.
- `plan.ts` where everything stands, `shapes.ts` every stand-in model as plain numbers, `pieces.ts` the finished
  ones: how they are read and where the estuary's own things stand, `pilots.ts` the crew and how they move, `lines.ts` the words,
  `sound.ts` all the sound (made as it is needed), `flat.ts` the page's pointer and keys.
- `apps/client/src/princessBridge.ts` puts it on screen, `princessSet.ts` gets the finished pieces ready,
  `princessShaders.ts` is its look, and `princessPaint.ts` draws the desk and the gate.

The crew stand at their consoles in the round, each with her cat on the end of it. `pilots.ts` reads a pilot's file
(one mesh, up to four bones to a corner, one picture) and moves her: hands from key to key, a look down at the work and
up at the captain, one hand to talk with when the line on the desk is hers, and a cheer of her own. The bones are
`packages/choreography`'s, so a hand on a console stays on it, and a small shader of their own bends them on the
graphics card. They cost four draws and about 37,500 triangles, the cats one draw and 7,600, and two of the four are
worked out each frame, only while somebody looks. Their mouths do not move. The models were made and rigged with Meshy
on 2027-01-02 from front views drawn after Kind Robots' portraits; the cats are made in code like everything else.

If a pilot or the cats do not come, all four are the portraits they were before, cut out. Without the set they are the
Fever Dream cards from `public/space-princess-vr/bridge`; without those the consoles stand empty and everything still works.

## Comfort

The bridge never moves. The estuary comes past it without ever turning, at 9 metres a second, and the dark
shell, the desk and the floor stay put round whoever sits there. The chair comes to the wearer's own height
when they sit down and again when the headset is recentred.

## Cost

One eye, as drawn: at most 40 draws and 200,000 triangles, held by `apps/client/tests/space-princess.mjs`.
There are no lamps, shadows or post effects: a finished piece is one picture and a few sums for each pixel. The
reef, the kelp and the buoys are only stood in the water when they are near, and a swimmer or a rock far off is a
lighter copy. The worst counted so far is about 33 draws and 160,000 triangles. **The 72 frames a second of a
Quest 2 are not measured yet**; an emulated headset says nothing about that.

## Tests

`node --test test/space-princess.test.ts`, and the browser one by itself:
`HOLODECK_IWER_BUNDLE=… npm --prefix apps/client run test:browser -- --space-princess`.
