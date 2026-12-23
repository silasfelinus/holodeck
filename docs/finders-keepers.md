# Finders Keepers

A scavenger hunt on the player's own floor, for the Department of Misplaced Things. The design is in Conductor's `projects/finders-keepers/`; this says how it is built.

## The rules (`packages/finders-keepers/`)

Pure TypeScript: no Babylon, no page, no clock of its own. The client draws what it says.

| File | What it holds |
| --- | --- |
| `contract.ts` | What a location is made of, what an assignment is, what is kept of a run. `checkRoom` says in words what is wrong with one. |
| `space.ts` | The floor. A walker has a clear square with everything in a ring round it, inside the square and within an arm's length of the clear part. Somebody who stands or sits has it round their front and fetches things with a ray. `squareIn` finds the largest square in a headset's own boundary. |
| `heap.ts` | A slope of loose stuff in columns: a haystack, later ducks. |
| `place.ts` | Fills a location from a seed. The same seed, floor and eye height is the same room everywhere. |
| `check.ts` | Proves a filled room fair: everything asked for is in reach, under no more cover than allowed, touching nothing. The tests run it over 2,700 rooms. |
| `run.ts` | Time, answers, mistakes, streaks, medals. An answer is a name: one thing fed to CHOMP, or a line between two stars (`answerOf`). A hunt with nothing to pick up uses it as it is. |
| `loose.ts` | Throws. Only what a hand has touched moves. A near miss goes into CHOMP, and nothing ends up out of reach. |
| `words.ts` | The Department's and CHOMP's lines that belong to no location, and the memo that opens an assignment. |
| `shape.ts` | Draws a model from a list of simple solids, pen line included, as one mesh. |
| `rooms/` | The locations. |

## Another location

One file in `rooms/` that exports a `HuntRoom`: its things, where they can lie, its assignments and its lines. No code. A thing is either a short list of solids or the ID of an approved asset. Add it to the tests' list; they then sweep its assignments on every floor and at every eye height.

A hunt's things are made on the device and are never objects of a shared room.
