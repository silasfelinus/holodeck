# The Abyssal Symphony (Conductor resonance-worlds t-009)

Owner design 2026-12-24: "An underwater sanctuary filled with bioluminescent coral, giant jellyfish,
manta rays, luminous plankton and submerged ruins", to be "enjoyable even when you're sitting still and
listening to an album". It is the first of the Resonance Worlds and the pattern for the others. This is its
opening: the place, what lives there, how one gets about and the way in. It is alive with no music.
How it answers music, all sixteen ways, is in [its own guide](abyssal-music.md).

## Getting in

- **On foot:** the sluice at the end of Slag Causeway, south of the cemetery (`packages/superfamous/sluice.ts`).
  A brass ring stands open in the last wall of the city's drains, with the sea upright in it. Walk in. The stone
  ring behind you leads back out (`through()` of `packages/wasteland/rift.ts`, as in Zuzu's accident).
- **From a list:** The Abyssal Symphony on the page's Places, on the tablet's Places tab, on the city's ring of
  signs and on its deck. `?start=abyssal` in the page's address starts there.

It is a space of its own (`ABYSS_SPACE` in `spaceLayout.ts`, zone `abyssal`). Nothing in it is shared with a room yet.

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

- Sweep an open hand to draw a trail. A fast straight push sends a ring through the water; tracing a circle draws a vortex.
- Hold a fist or the free controller's grip briefly to gather plankton. The hand holding the tablet does not paint the sea.
- Point at open water and press the trigger to lead one school. Objects and music controls still get first choice of a press.
- Stay still for three seconds and nearby small jellyfish drift closer. They give you room again when you move.
- On desktop, focus the scene and hold **Z** to paint with the mouse; add **Shift** to gather plankton. **Shift-click** on open water calls a school without moving you.

Reduced motion and low detail limit the visual effects. The interactions also work in silence and do not add audio.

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
| Seashell console, middle of the hall | Is the [music player](music-player.md) ([in a world](world-player.md)): its three crystals are back, play and on, the cover lies in its hollow, and the rest rises over it as a sheet of light for whoever is within 3 m, sits on the steps or presses the shell |
| Giant clam | Opens on its pearl, and shuts |
| Conch | Calls; the pillar of A answers, and whatever is [rare here](abyssal-wonders.md) is sure to come at the next moment in the music that suits it |
| Singing coral | Five tubes, a pentatonic run. Each lights the pillar of its note |
| Drowned bell | Swings and rings |
| Pearl lantern | Comes along at one's side, and lights what is near. Again, and it stays there |

Before the eastern pillars, looking over the steps, stands Serendipity and Sabrina's booth: a scallop-fronted
desk under a coral arch and a dance floor in the shape of a flower, lit by the notes like the pillars
(`packages/abyssal/booth.ts`). What they do there is [the DJ booth](dj-booth.md). Both sisters at it, in [costume](costumes.md), add up to 28 draws
and 71,000 triangles where they are in view, which is over the budget below with everything else at its finest, so
`DetailKeeper` has more to do there.

## Music

Five effects are on the [Resonance Engine](resonance-engine.md)'s registry while somebody is inside (`packages/abyssal/effects.ts`):
bass leans everything over in one swell, jellyfish come into time with a sure beat, each pillar and organ pipe lights
for its own note, the gardens take the chord's colours, and high sounds glitter in the plankton. They change what is
drawn already and add no drawing. In silence a slow light goes round the pillars. The rest of the twelve, with hand
trails, are t-010. The sounds of the sea and of the pieces are made in the page (`abyssSound.ts`), and the sea all but
stops when music plays.

[Effect profiles](effect-profiles.md) steer it: bass, particles, creatures, movement, colors and who the resident DJ is.
A [theatre screen](theatre-screens.md) can hang in the hall, over the deep or by the temple.

## What it may cost

`BUDGET` in `packages/abyssal/detail.ts`, for a Quest 2 with everything in view: 90 draws, 290,000 triangles, 2,300
drifting specks. No live lights, shadows, reflections or screen passes; one small texture made in the page and one
1,024 px picture for each piece. `DetailKeeper` takes specks, shafts, fish and outer growth away in four steps when
frames come late and gives them back once there has been room for a while. The fixed foveation that WizBattle uses is on here too.

Widest view measured in a software renderer: 66 draws, 284,000 triangles, and 2,520 more since the plankton grew thicker. **Not measured on a physical headset.**

## Evidence

`test/abyssal.test.ts`: the way in both ways, that everything can be walked or swum to and nobody leaves the water,
that seats and arrival are clear, the clearance of what swims, the budget, the detail steps, the effects in silence
and in sound, and the reader of the models. `test/abyssal-hears.test.ts` gives each part of the music to the sea by itself and looks that only its own
answer comes, plays it an original piece in all three presets, and checks reduced flashing, the figures' room and the loops.
A film of 73 seconds, drawn in software in all three presets, had more than three flashes a second in half a percent of the picture at most
(WCAG 2.2 allows them in a quarter of the middle of the view). `apps/client/tests/abyssal.mjs` goes in, up, down, out and in on the page
and in an emulated Quest.
