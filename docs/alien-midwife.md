# Alien Midwife

One shift as a trainee midwife to somebody who is not from here: a puzzle comedy of about fifteen minutes, in a headset or with a mouse. The design is in Conductor's `projects/alien-midwife/`; this says how it is built.

**Coming and going.** Through its own gate in the hall, to the right of the city's; from **Places** on the page and the tablet; or by `?visit=alien-midwife`. The door at the back of the ward, or **Leave the ward** in the dock, leads out again. A shift is kept as it goes and taken up where it was left (`holodeck.alien-midwife.v1`, on this device only).

## The game (`packages/alien-midwife/`)

Pure TypeScript: no engine, no page, no clock of its own. The same files run here and on Kind Robots, which has a copy of them; change them here first.

| File | What it holds |
| --- | --- |
| `shift.ts` | The rules. What was done to what gives back the name of what happened. No way to lose, nothing undone, and an answer for every wrong idea. |
| `game.ts` | The ward alive: takes hands or a pointer, gives back where everything stands, what is heard and what is felt. |
| `brood.ts` | The babies: where they hide, what they get up to, how they are caught. |
| `moobleth.ts`, `dennisActs.ts`, `acting.ts` | The parents acting: springs, arms and eyes. |
| `mother.ts`, `dennis.ts`, `tools.ts`, `things.ts`, `ward.ts` | What everything is made of. `mold.ts` models it: soft bodies, turned and bent shapes, print. |
| `glyphs.ts`, `sheets.ts` | The alien language (opposites are each other in a mirror, numbers are dots) and the pictures that teach the instruments. |
| `paint.ts` | One shader for everything, in a dozen draws. |
| `sound.ts` | Every sound and both pieces of music, made on the spot. |
| `flat.ts`, `gl.ts` | Playing without a headset, and drawing without an engine. |
| `stock.ts` | Every mesh by name. A worker makes them while somebody is on their way in. |
| `trainee.ts` | Two stand-ins who know nothing: one with a mouse, one with two hands. They follow the hints and repeat the tunes they hear. |

## Never stuck

`test/alien-midwife*.test.ts` has both stand-ins finish a whole shift on its hints alone, wreck the ward at random and then finish, and take up a shift put away at any step. A puzzle that cannot be finished fails there. Every instrument has to solve at least two different puzzles, and that is checked too.

Somebody who is stuck is helped a little more the longer nothing happens: she looks at it, points at it, holds out the instrument, then shows how. Whatever is dropped comes back.

## On stage (`apps/client/src/midwife*.ts`)

`midwifeWard.ts` gives the game its hands, eyes and pointer and puts what it answers on the screen. It has a space of its own (`MIDWIFE_SPACE`, zone `alien-midwife`). In a headset everything is within an arm of a ring 1.2 metres wide: the walking stick takes a step, the other one turns, and somebody who sits has the ward lowered to them. `midwifeGate.ts` paints the gate.

**Cost.** About 285,000 triangles in 13 draws with everybody in the room, and a third fewer on a headset older than the Quest 3 (`roughly` in `mold.ts`). Not yet measured on a headset.

**For tests and pictures.** `holodeck:midwife-peek`, sent to the canvas with an array as its detail, puts the game and its flat controls in it.
