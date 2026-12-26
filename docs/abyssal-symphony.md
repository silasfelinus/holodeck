# The Abyssal Symphony (Conductor resonance-worlds t-009)

Owner design 2026-12-24: "An underwater sanctuary filled with bioluminescent coral, giant jellyfish,
manta rays, luminous plankton and submerged ruins", to be "enjoyable even when you're sitting still and
listening to an album". It is the first of the Resonance Worlds and the pattern for the others. This is its
opening: the place, what lives there, how one gets about and the way in. It is alive with no music.
How it answers music, all seventeen ways, is in [its own guide](abyssal-music.md).

## Getting in

- **On foot:** the sluice at the end of Slag Causeway, south of the cemetery (`packages/superfamous/sluice.ts`).
  A brass ring stands open in the last wall of the city's drains, with the sea upright in it. Walk in. The stone
  ring behind you leads back out (`through()` of `packages/wasteland/rift.ts`, as in Zuzu's accident).
- **From a list:** The Abyssal Symphony on the page's Places, on the tablet's Places tab, on the city's ring of
  signs and on its deck. `?start=abyssal` in the page's address starts there.

It is a space of its own (`ABYSS_SPACE` in `spaceLayout.ts`, zone `abyssal`). Song, parts and rare events can be [shared with a room](visiting-together.md).

## Being there

| | Page | Headset |
| --- | --- | --- |
| Go | W A S D, the way one looks; Shift is faster; a tap on the ground | The walking stick, the way one looks; or teleport along the ground |
| Up, down | Space or E, C or Q | A, or look up or down and push the stick |
| Use something | Click it | Point and press, or touch it |

Nobody sinks: whoever lets go hangs where they are, and close to the ground they walk (`packages/abyssal/swim.ts`).
Gentle comfort takes the glide away. Three shells to sit in: on the steps of the hall, in the temple up the
west slope, and at the edge of the drop-off.

## Motion magic

Hands do here what they do in every world ([hands and bodies](motion-magic.md)), and the sea answers. A ribbon of light in the
colour of the note at that place follows a sweeping hand; sparks, a lattice, a spiral, guide lights, and, on the flat floor of
the hall, tiles underfoot and footprints. Beside those:

| Movement | The sea | At a desk |
| --- | --- | --- |
| Both hands held together | Plankton streams to them from all round, more the longer they are held | Hold **B** |
| Thrown apart | It bursts from them, and a shell of light goes through what drifts | Let go of **B** |
| A circle | Some of the plankton turns in a whirl beyond the hand for eleven seconds; drawn again it grows | Hold **V** and draw one |
| A push straight away from the chest | A ring of plankton runs ahead and widens | |
| A finger that points | The nearest school goes where it leads | Hold **V** and keep still |
| The trigger on open water, ahead or below | A school comes there | **Shift-click** |
| The trigger up at the open water | A light goes up and opens overhead in a note of the song, and hangs there ([the sky show](sky-show.md)) | **Click** high up |
| A hand or the trigger at a bubble | It sails off and sounds in tune with the song; hit hard and upward, it opens in the light above | **Click** it |
| Three seconds without moving | Small jellyfish drift closer, and give room again at the next move | The same |

`packages/abyssal/seaHands.ts` hears the shared recogniser through the effect rack; `handMagic.ts` beside it knows the push and the
stillness, which only this world has. All of it is the plankton that is there already (`handPull` to `handTone` in `abyssShaders.ts`), so it adds no
drawing; the ribbons and the rest are at most four draws while they show. Motion sensitivity, each effect's own switch, Particles, reduced
flashing and the **Motion sandbox** preset all apply. A press on something that can be used always comes first, and it all works in silence.

## What is there

`packages/abyssal/plan.ts` is the layout, in metres: a round hall of twelve pillars, one for each note; a path from
the ring; a temple; an organ of basalt pipes; a broken arch, and then deep water with lit needles of rock far down.
Gardens grow round it by seed, so they are the same for everybody. `life.ts` has the mantas, turtles, schools and
jellyfish and where each is at any second; `shapes.ts` makes every mesh.

Six pieces were modelled for it (Kind Robots, `public/holodeck/sets/abyssal-symphony`), and come the way every set
does, checked by digest (`roomSet.ts`, `packages/abyssal/model.ts`, `abyssModels.ts`). Until they are here, and
beyond 20 m, plain shapes of the same size stand in.

| Piece | Does now |
| --- | --- |
| Seashell console, middle of the hall | Is the [music player](music-player.md) ([in a world](world-player.md)): its three crystals are back, play and on, the cover lies in its hollow, and the rest rises over it as a sheet of light for whoever is within 3 m, sits on the steps or presses the shell. It comes down by up to 42 cm for somebody who sits or is small |
| Giant clam | Opens on its pearl, and shuts |
| Conch | Calls; the pillar of A answers, and whatever is [rare here](abyssal-wonders.md) is sure to come at the next moment in the music that suits it |
| Singing coral | Five tubes, a pentatonic run. Each lights the pillar of its note |
| Drowned bell | Swings and rings |
| Pearl lantern | Comes along at one's side, and lights what is near. Again, and it stays there |

### To play with (resonance-worlds t-030)

Nearly everything that one can point at answers, by trigger, by click and, within reach, by hand
(`packages/abyssal/play.ts`, `playShapes.ts`; drawn by `abyssPlay.ts`). What has no note of its own takes one that fits the song.

| What | Does |
| --- | --- |
| Five coral drums, west of the console | Sound, give under the hand, and send a ring of light over the floor. Any of them is in the chord |
| The twelve pillars, and the twelve pipes of the organ | An instrument: each hums its note, and a light goes up from it and opens overhead |
| Beds of fan worms, round the hall and along the path | Close one after another before a hand or somebody's feet, in a run up the chord, and open again behind |
| Seahorses | Look at whoever comes near. Stroked, they turn round once and purr |
| Jellyfish, large and small | Light up and hum, or ring like glasses |
| Mantas | Loop the loop, and call. Turtles call too |
| The squid | Flush, and are off in all directions; after some seconds they are back in their wedge |
| Bubbles | Sail off when they are hit ([the sky show](sky-show.md)) |

Lamps hang on strings from the stones, and meadows of glowing grass stand on the slopes, a note to each meadow, so that a chord lights whole hillsides.

Before the eastern pillars, looking over the steps, stands Serendipity and Sabrina's booth: a scallop-fronted
desk under a coral arch and a dance floor in the shape of a flower, lit by the notes like the pillars
(`packages/abyssal/booth.ts`). What they do there is [the DJ booth](dj-booth.md). Both sisters at it, in [costume](costumes.md), add up to 28 draws
and 71,000 triangles where they are in view, which is over the budget below with everything else at its finest, so
`DetailKeeper` has more to do there.

## Music

What the sea does with a song is in [how the ocean hears the music](abyssal-music.md). In silence a slow light goes round the
pillars. The sounds of the sea and of the pieces are made in the page (`abyssSound.ts`), and the sea all but stops when music plays.

[Effect profiles](effect-profiles.md) steer it: bass, motion, particles, creatures, movement, the dance floor, colors and who the resident DJ is.
A [theatre screen](theatre-screens.md) can hang in the hall, over the deep or by the temple.

## What it may cost

`BUDGET` in `packages/abyssal/detail.ts`, for a Quest 2 with everything in view: 90 draws, 290,000 triangles, 2,300
drifting specks. No live lights, shadows, reflections or screen passes; one small texture made in the page and one
1,024 px picture for each piece. `DetailKeeper` takes specks, shafts, fish and outer growth away in four steps when
frames come late and gives them back once there has been room for a while. The fixed foveation that WizBattle uses is on here too.

Widest view measured in a software renderer: 71 draws and 283,000 triangles at the finest level, which a Quest 2 does not start at. **Not measured on a physical headset** ([the test for it](music-speed-test.md)).

## Evidence

`test/abyssal.test.ts`: the way in both ways, that everything can be walked or swum to and nobody leaves the water,
that seats and arrival are clear, the clearance of what swims, the budget, the detail steps, the effects in silence
and in sound, and the reader of the models. `test/abyssal-hears.test.ts` gives each part of the music to the sea by itself and looks that only its own
answer comes, plays it an original piece in all three presets, and checks reduced flashing, the figures' room and the loops.
`test/abyssal-play.test.ts` plays with everything there is to play with. A film of 73 seconds, drawn in software in all three presets, had more than three flashes a second in half a percent of the picture at most
(WCAG 2.2 allows them in a quarter of the middle of the view). `apps/client/tests/abyssal.mjs` goes in, up, down, out and in on the page
and in an emulated Quest.
