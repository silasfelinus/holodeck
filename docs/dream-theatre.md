# The Dream Theatre

The fourth music world (Conductor `resonance-worlds` t-021): a picture palace adrift over a sea of
clouds, a quarter of an hour after sunset, dressed like the stage sets of the first films. It is
for music videos, visual albums and concerts, and for an album with nothing to look at but the
evening.

Ways in: its own front on Fuse Street in Slime City (walk in), the ring of signs at the crossing,
the Places list and the tablet's Places tab, and `/?start=dream-theatre`. Ways out: the doors
behind the sofa (walk through, or press them) and **Back to Fuse Street**.

## What is there

- **Seats**: the velvet sofa, two armchairs, cushions under the sky, and a chaise by the rail.
  Press one to sit. On the page the eyes go down to where a seated person's are, and walking
  stands up again. In a headset you are put in front of the screen at your own height.
- **Screens** (`docs/theatre-screens.md`): over the stage (one, three, or all round), on the sky
  for the cushions, and out over the clouds for the rail. Here the screen is on from the first
  visit (`EffectWorld.starts`); somebody's own choice is kept from then on.
- **The hi-fi**: walnut, brass, valves and tape reels, with the shared world player
  (`worldPlayer.ts`) as its lit programme. It opens for whoever comes within reach.
- **The house lights** go down for a film and only a little for music.

## What music does

Twenty-four effects, declared in `packages/dream-theatre/effects.ts` (each says what it follows):
the curtain, the cloud sea, the sunburst in the floor (a ray for each note), the footlights, hoops
from the gramophone horns, the orrery chandelier, stars on strings, marquee bulbs, the painted
clouds, the paper moon who wakes, paper cranes, the arch that comes apart, a paper ship for a new
part of the song, comets for a drop, the hi-fi's needles and valves, the lamps in the opera boxes,
and the colour of the evening. Since t-030 also: night that comes on while music plays (slowly,
both ways), the Toy Orchestra, confetti, the paper town, the strings of bulbs and the roses, four
searchlights and the paper whale. Overhead is the [sky show](sky-show.md) that every world has.

So that each part of a song is plain to see (`TOY_ORCHESTRA`, `hearing.ts`'s `band`):

| Part | Who plays it | Where else it shows |
| --- | --- | --- |
| Kick | The badger's big drum | Hoops from the horns, rings in the floor, the searchlights |
| Snare, claps | The badger's other arm | Confetti from one end of the stage, then the other |
| Cymbals | The hare | Glitter on the stars and the crystal |
| Bass | The bear's double bass | The cloud sea |
| Chord | The frog's squeezebox | Strings of bulbs, roses, footlights and balloons, one note each |
| Melody | The fox's fiddle, a stroke for each note | The whale's twelve lamps, the ribbon in the sky |
| A new part, a drop | The toad's trumpet | Both cannons, the ship, comets |
| The beat, the build | The heron conducts | The arch, the moon |

## What there is to play with

Everything here answers a click, a trigger or a pinch, and what is within reach answers a hand; all
of it plays notes that fit what is on (`play.ts`, `inTune`).

- **The Toy Orchestra**: ask one for a solo. The heron gets all of them to play a chord.
- **The stage hand's desk**, right of the sofa: levers for snow, petals and gold (45 seconds each),
  one for the house lights, and one for an encore.
- **Balloons** at the height of a hand: bat them; one hit hard and upward goes off in the sky.
- **Point up** over the hall and press at nothing: a light of one's own, which hangs there.
- **The sunburst in the floor** is a piano for whoever walks over its twelve rays.
- The footlights ring, the horns blow a hoop, the worlds of the chandelier chime, the boxes applaud
  and throw petals, the moon wakes and drops comets, cranes scatter, hot-air balloons fire their
  burners and climb, the whale sings, rose trees shed petals and the popcorn hops.

A theatre screen hides what is behind it: a press there is for the screen. With no music there is a
little wind, the projector ticking over and now and then a music box (`dreamSound.ts`; synthesised).

## Where it lives

- `packages/dream-theatre/`: `plan.ts` (what stands where), `screens.ts`, `effects.ts`,
  `hearing.ts` (what each effect does, as numbers), `shapes.ts` and `playShapes.ts` (the models),
  `play.ts` (what there is to play with). No drawing library.
- `apps/client/src/dreamTheatre.ts` (standing it up, seats, doors, detail) and `dreamShaders.ts`
  (how it is drawn: its own light, no lamps of the scene's); `dreamPlay.ts` and `dreamSound.ts`.
- `test/dream-theatre.test.ts`, `test/dream-play.test.ts`, `apps/client/tests/dream-theatre.mjs`.

About 200,000 triangles and 46 drawings at most. When frames run late, `DetailKeeper` thins the
cranes, stars, dust, roses, leaves, paper, balloons and the show overhead. In drawn frames of a loud
song at Immersive no part of the picture larger than a five-hundredth flashed more than three times
a second; Reduced flashing also keeps the cannons, the drums and the cymbals still. Not measured on a real headset yet.
