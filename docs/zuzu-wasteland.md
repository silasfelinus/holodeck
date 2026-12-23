# Zuzu's wasteland

Conductor holodeck/t-149. Owner direction 2026-12-23: "Idea for the connection portal:
it's a lab accident that opens a portal to zuzu's wasteland. We should have the Zuzu
content there; as well as a weird west cover shooter and something that feels Logan's
alleyish." And, after the first pictures: "the gothic horror of the weird west, oppressive
architecture, yes, the prairie is stark, but there are sounds, and shadows, and things
just out of sight. Things should disappear sometimes when you look away. Scarecrows might
change direction, or follow you as you move. This is a wasteland, but also a land of
death. Not actually a western, but a post apocalyptic anthropomorphic world where animals
have taken over"; and the gallery "like a horror themed hogans alley".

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

One street between the tear and the bell tower, by night, under a moon with a piece out
of it and a crack in the sky. The road in goes through grain higher than a head, then
under the ribs of something, and the houses lean out over whoever walks between them:
pointed windows, too many gables, darker ones with no signs behind them. What is left of
whoever was here before stands about in it: cars, pylons, a road sign to the last exit.

### What is only there sometimes

`haunts.ts` has the rules, `wasteHaunts.ts` draws them, and `wasteSound.ts` puts each
sound where it comes from, round the head of whoever hears it.

- **Scarecrows** turn to face whoever is not looking, and come closer, never nearer than
  4.6 m and never more than two of them at once. Nobody sees one move: anything in view
  stands still, and in a headset "in view" is taken wide.
- **Somebody** stands at the end of an alley or on the bridge. Looked at for long enough,
  or come up to, they are not there; looked away from, they are gone or somewhere else.
- **Windows** that are lit have a head in them, with ears, until the second look.
- **Something** runs through the grain and parts it, and a shadow crosses the road with
  nobody to throw it.
- **The thing on the horizon** is only there while nobody looks straight at it
  (`gaze` in `wasteShaders.ts`).
- Footsteps behind stop when whoever hears them stops, or turns round. There are
  whispers, knocking, a crow, breath at an ear, and two low notes that do not agree.

None of it touches anybody or can be lost to, and none of it happens to people who are
shooting or in Mags'. With reduced motion asked for, wind and sky hardly move.

### What is played there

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

## The Dustwater Shooting Gallery

On the street, across from Mags', after two pictures of the owner's: a counter, and
behind it a yard of trapdoors, shacks and rails, under a moon somebody painted. The red
button on the counter begins it, by hand or by a shot, and so does a shot at the target
that stands in the yard or at the count over the gate.

- **Five rounds.** Things climb out of the trapdoors, boards lean out of windows, and
  from the second round boards run along the rails. More at a time each round, further
  off, and for less long.
- **Shoot the crooked, spare the neighbours.** The crooked have fire in their eyes. A
  neighbour has the shopping. Six kinds of animal come as both, since what somebody is
  says nothing about what they are up to; the koala is always a neighbour.
- **Three hearts.** A neighbour hit costs one, and so does anything crooked left standing
  too long.
- **Combo.** Each four right ones in a row are worth more, up to four times. A miss ends it.
- **Bonus rounds** after the second and the fourth: eleven seconds, everything is worth
  shooting, nothing bites, and there is a heart back at the end.
- **Dark magic.** A purple hand out of the ground, hit, takes everything crooked in the
  yard with it, and everything counts twice for six seconds.
- **The two big scarecrows** hold up a target now and then. The bottles are for a shot to spare.
- **What comes after the fifth** is on nobody's list: it stands up in front of the moon,
  and only its eyes, while they are open, can be hurt.

The best score of both games is kept on the device (`holodeck.wasteland-scores.v1`).
Rules in `gallery.ts`, the yard in `range.ts`, who comes up in `wasteCutouts.ts`, the rest
in `wasteGallery.ts`. `test/wasteland-gallery.test.ts` plays it through.

## Whose idea each part is

From Zuzu's own world (Conductor `worlds/zuzu/WORLD-GUIDE.md`, the gamebook, the
Showdown, Ghost Trail and Shifting Lands): Dustwater and its dry well, everybody who
stands about and how they look, the bell with no clapper, the missing notices and the
mission road, the coyote's hand, the lone door, the watering hole, the apple tree, the
fortress and its fifty days, Gideon Vane's lock on the water, skeleton gunslingers, bone
coyotes, lantern ghosts and the Grave Marshal.

Made up for this place, and the owner's to keep or throw out: that the laboratory's
slime leaks through and Brother Peddler bottles it as blessed water; that whoever drank a
case of it came out a mutant; the Silver Gulch Hotel standing in Dustwater; the shooting
gallery, Hester Kell running it, the hare who shows people in and everybody who comes up
there, with what stands before the moon; Boot Hill as a place to shoot, its crypts, the
church at the end and all that happens in it; that the scarecrows are shaped like people,
since people are what animals were afraid of; the broken moon, the crack in the sky, the
antlered thing on the horizon and whoever stands in the alleys; the ribs over the road,
the undertaker, the pylons and the cars; the shop names, signs and most of what people say.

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
plates, with flat paint gone grey, moonlight and lamps, shadows that are nearly all ink
and a pen line round every edge. Nothing is lit live. `woodType.ts` is the lettering, drawn letter by
letter because no headset has such a font.

About 124,000 triangles and 14,000 of sand in some thirty meshes, and 41,000 of grain in
twenty; what is behind somebody is not drawn. A fight adds at most twenty-five draws,
since everybody of a kind is one. Not yet tried in a headset.
