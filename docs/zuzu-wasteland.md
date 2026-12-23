# Zuzu's wasteland

Conductor holodeck/t-149. Owner direction 2026-12-23: "Idea for the connection portal:
it's a lab accident that opens a portal to zuzu's wasteland. We should have the Zuzu
content there; as well as a weird west cover shooter and something that feels Logan's
alleyish."

## The accident

In Slime City, at the end of Fuse Street, Accident Labs has a hole in its back wall. A
tear stands in it now, with two broken coils beside it and somebody else's desert
running out over the floor. Walk in, and you walk out at the south end of Dustwater
Crossing, still walking: the world is turned round you, not you (`rift.ts`,
`carryTurned` in `main.ts`). The way back is the same tear from the other side. Through
it each place is seen by the way you look, so walking past shows more of it.

On the ring of signs and the deck it is **Zuzu's Wasteland**. `?start=wasteland` in the
page's address begins there. In the Holodeck's metres it lies far to the south
(`WASTE_SPACE`). Nothing in it is shared with a room.

## Dustwater Crossing

One street between the tear and the bell tower, with the sun going down behind it.

| Place | What is played there |
| --- | --- |
| Old Ash's tent, by the road in | Zuzu Shifting Lands, on her table |
| The ring | Zuzu Showdown, on the board across it |
| Mags' saloon | Zuzu Pinball, the cabinet by the wall |
| Silver Gulch Hotel | Zuzu Ghost Trail, in the window under room 13 |
| The bell tower | Zuzu Gamebook, on the stand below the bell |
| The fortress gate, out west | Emperor of Dust |

These are the real games (`docs/game-surfaces.md`), all on one screen that waits at the
nearest. They stood on the city's Slag Causeway before. The post by the road in names
every place, with how it lies; point at a board and press, or walk.
`test/superfamous-town.test.ts` counts this town's games with the city's, so none is
ever without an address.

The same post leads to the two shooting grounds below and back to Slime City.

Zuzu sits at the fire by the road and says nothing. The coyote, Mags, Jeffery Mittens,
Old Ash, Brother Peddler and Hester Kell are about, and each has a few things to say to
whoever comes near.

## Boot Hill

East out of the end of the street, under its sign: a gulch in three stretches (the
wash, Boot Hill, the dry well), each shut off from the next until it is quiet. Past the
sign there is a six-shooter in each hand, and going on begins it.

| | Headset | Page |
| --- | --- | --- |
| Fire | the trigger of either hand | click; the two guns take turns |
| Get down | get down | hold C |
| Load | down behind something, or a gun pointed at the ground | the same, or hold R |

Six rounds a gun. An empty one fills by itself too, only later. Whatever stops their
bullets stops yours: crates, barrels, tombstones, a wagon, coffins (`COVER` in
`gulch.ts`). The green barrels go off. Whoever cannot see you goes to somewhere they
can; ghouls and bone coyotes come to you, and what a lantern ghost throws comes over the
top, where the ring on the ground says. Nine hits in a row and everything is slow but
you. Five hearts, two more for each stretch; out of them, you dig yourself out of the
ground six seconds later and that stretch begins again, with nothing on the score. The
Grave Marshal is at the end of it. Walking out puts everything back.

`shootout.ts` has the rules and `test/wasteland-shootout.test.ts` plays it through.
`wasteShootout.ts` draws it, with the guns in `wasteGuns.ts`.

## False Front Alley

The gallery on the street, across from Mags': a counter, and a second main street that
is only fronts. A shot at the board overhead begins it. Painted people swing up; whoever
holds a weapon is crooked, and whoever holds the shopping is not. Six kinds of animal
come as both, in the same coat with the same face, since what somebody is says nothing
about what they are up to. The koala is always honest. Three mistakes (somebody honest
hit, somebody crooked too late) end it; each four right ones in a row are worth more,
and there are bottles for a shot to spare. The best score of both games is kept on the
device (`holodeck.wasteland-scores.v1`).

Rules in `gallery.ts`, people in `wasteCutouts.ts`, the rest in `wasteGallery.ts`.

## Whose idea each part is

From Zuzu's own world (Conductor `worlds/zuzu/WORLD-GUIDE.md`, the gamebook, the
Showdown, Ghost Trail and Shifting Lands): Dustwater and its dry well, everybody who
stands about and how they look, the bell with no clapper, the missing notices and the
mission road, the coyote's hand, the lone door, the watering hole, the apple tree, the
fortress and its fifty days, Gideon Vane's lock on the water, skeleton gunslingers, bone
coyotes, lantern ghosts and the Grave Marshal.

Made up for this place, and the owner's to keep or throw out: that the laboratory's
slime leaks through and Brother Peddler bottles it as blessed water; that whoever drank a
case of it came out a mutant; the Silver Gulch Hotel standing in Dustwater; False Front
Alley, Hester Kell running it and everybody painted there; Boot Hill as a place to
shoot, and all that happens in it; the shop names, signs and most of what people say.

What stays out, by the guide's own rules: no child is ever a target or a spectacle, what
became of the lost humans and of Hollow Bell stays open, nobody hints at what the Abbess
is, and being a jackal does not make anybody a crook.

## How it is made

`packages/wasteland/` has the plan as numbers: `plan.ts` (the town), `gulch.ts` and
`range.ts` (the two shooting grounds), `places.ts` (the games and the signpost),
`figures.ts`, `cast.ts` (parts into triangles with their light on them). Blender lights
the same parts and models the people (`tools/wasteland-set/`); the result is kept with
Kind Robots' public files and checked on arrival. Without it, or when it does not fit
the plan, the plain town of the plan stands.

`apps/client/src/wasteland.ts` is the place, `wasteShaders.ts` its look: the gamebook's
plates, with flat paint, a low red sun, shadows that are nearly all ink and a pen line
round every edge. Nothing is lit live. `woodType.ts` is the lettering, drawn letter by
letter because no headset has such a font.

About 77,000 triangles with everybody in it and 14,000 of sand, in some forty meshes; a
fight adds at most twenty-five draws, since everybody of a kind is one.
Not yet tried in a headset.
