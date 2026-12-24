# Finders Keepers

A scavenger hunt on the player's own floor, for the Department of Misplaced Things. The design is in Conductor's `projects/finders-keepers/`; this says how it is built.

## The rules (`packages/finders-keepers/`)

Pure TypeScript: no Babylon, no page, no clock of its own. The client draws what it says.

| File | What it holds |
| --- | --- |
| `contract.ts` | What a location is made of, what an assignment is, what is kept of a run. `checkRoom` says in words what is wrong with one. |
| `space.ts` | The floor. A walker has a clear square with everything in a ring round it, inside the square and within an arm's length of the clear part. Somebody who stands or sits has it round their front and fetches things with a ray. `squareIn` finds the largest square in a headset's own boundary. |
| `heap.ts` | A slope of loose stuff in columns: a haystack, or drifts of ducks in foam. One location can have two, before and behind. |
| `place.ts` | Fills a location from a seed. The same seed, floor and eye height is the same room everywhere. |
| `check.ts` | Proves a filled room fair: everything asked for is in reach, under no more cover than allowed, touching nothing. The tests run it over 2,700 rooms; `node tools/finders-keepers-sweep.ts 1000` takes a longer look. |
| `run.ts` | Time, answers, mistakes, streaks, medals. An answer is a name: one thing fed to CHOMP, or a line between two stars (`answerOf`). A hunt with nothing to pick up uses it as it is. |
| `loose.ts` | Throws. Only what a hand has touched moves. A near miss goes into CHOMP, and nothing ends up out of reach. What `floats` may be thrown over the edge: gone, unless it was asked for, and then it comes back. |
| `words.ts` | The Department's and CHOMP's lines that belong to no location, and the memo that opens an assignment. |
| `shape.ts` | Draws a model from a list of simple solids, pen line included, as one mesh. |
| `rooms/` | The locations. |

## Another location

One file in `rooms/` that exports a `HuntRoom`: its things, where they can lie, its assignments and its lines. No code. A thing is either a short list of solids or the ID of an approved asset. Add it to the tests' list; they then sweep its assignments on every floor and at every eye height.

**Many copies of one thing.** The ducks are one `HuntItem` with `tints` and `traits`: a coat, a face and something to wear, each a list of options with a name. An option is a cell of the painted sheet (`cell`), a few more solids (`model`), or both. An assignment `asks` for so many lines of so many attributes, and `place.ts` draws the lines from the seed, then sees to it that every wanted copy answers one line and no other copy answers any. `near` is the share of the rest that is nearly right, `only` keeps traits out, `facing` turns so many of a hundred toward the player, and `odd` is an assignment with one thing in it that is not like the others. `coarse` is a plainer mesh for copies that lie under others.

A hunt's things are made on the device and are never objects of a shared room.

## On stage (`apps/client/src/hunt*.ts`)

| File | What it does |
| --- | --- |
| `huntRoom.ts` | Holds a location, its assignment and the hands, rays and mouse that play it. |
| `huntChomp.ts` | CHOMP: what it looks at, how it chews, spits, sneezes and sulks. |
| `huntBoard.ts` | The clerk's board, bubbles, labels and signs, painted on canvas. |
| `huntFarm.ts`, `huntBath.ts` | What stands round each location, as lists of solids: the field, and a bathtub somebody chose in 1974. |
| `huntSets.ts` | What each location's surroundings do by themselves, and what dresses its slopes. |
| `huntSkins.ts` | The sheet of eight coats and eight faces, painted on canvas. |
| `huntBatch.ts`, `huntFlock.ts` | Copies of one mesh drawn at once, rewritten only where something happened; and a flock of them for the speed test. |
| `huntShaders.ts` | The look: cel paint in three steps, hatching, a pen line, a sky off a record sleeve. |
| `huntSound.ts` | Every sound and the hold music, made on the spot. |
| `huntDoor.ts` | The ways in at Slime City Farm and behind the circus. |

It has a space of its own (`HUNT_SPACE`, zone `finders-keepers`), far south of the hall. Sticks do not walk there and nothing teleports: the floor is the real one.

**Coming and going.** Walk into the haystack at Slime City Farm or the plughole of the duck behind the circus (on the ring of signs and on the deck's Fuse Street page as What the Duck?!), point at the hole or the poster, or press START there to begin at once. The page also has a button, `?visit=finders-keepers` opens Holodeck in the haystack and `?visit=what-the-duck` in the bath, which are the links for cards on Kind Robots. All jobs on the clerk's board leads from one location to the other: that row is the launcher, and a new location joins it by its place in `ROOMS`. Leaving sets somebody down where they came from. `enter`, `update(inside, ...)` and `wear(headset)` are all the client calls; leaving, taking the headset off or hiding the page puts the clock on hold and lets go of whatever is held.

**The floor.** With a headset boundary (`bounded-floor`) the largest square of 2, 2.5 or 3 metres in it is found and the field is turned to lie over it. Without one the board asks somebody to stand in the middle, once. Where 2 metres do not fit, everything comes to them instead: they stand or sit, point, squeeze, and the right stick turns them.

**What is kept.** Settings and the best run of each assignment, on this device (`holodeck.finders-keepers.v1`). A finished run is told to the page as a `holodeck:hunt-result` event with its seed, so the same room can be made again.

**Cost.** The haystack's largest assignment draws about 86,000 triangles in some 40 draws. The bath's largest, 304 to 326 ducks, draws about 300,000 in some 55, of which the ducks and what they wear are 190,000. Only what was touched is written again: ducks that lie still cost their drawing and nothing else.

**How many ducks.** No headset has measured this yet. The counts in `rooms/ducks.ts` (54 to 60 about in the first job, 326 at most in the last) are an estimate of what holds 72 frames a second on a Quest 2, from the triangles and draws above. The gallery's speed test (`docs/infinite-gallery.md`) ends with 100, 200, 300, 500 and 900 ducks by themselves: run it on the headset, and set the counts by what stays smooth.

**What the city is asked for.** Each attraction gets what the farm has in `outskirts.ts`: an `Entrance` with a mouth, a place to stand, and bare wall for a poster (1.9 x 2.6 m), medals and a best time (1.9 x 0.8 m each) and a START button in reach (1.5 x 0.8 m). `huntDoor.ts` fills it.

| Attraction | Nearest thing in Slime City on 2026-12-23 |
| --- | --- |
| The Haystack Incident | Slime City Farm: open |
| Fairy Difficult | Overflow Wood: room is kept |
| Curiosities & Questionable Decisions | Slag Causeway, toward the cemetery |
| What the Duck?! | Behind The Beautiful Catastrophe, at the end of the side street: open (`pond.ts`) |
| The Inconvenience Store | Crown Market |
| Atlantis Lost & Found | The Long Drain |
| Labsolutely Not | Accident Labs |
| The Museum of Everything Else | The crossing where visitors arrive |

The central launcher is the row of locations on the clerk's board; the city's own list of places goes to each door.
