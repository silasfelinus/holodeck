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

Seventeen effects, declared in `packages/dream-theatre/effects.ts` (each says what it follows):
the curtain, the cloud sea, the sunburst in the floor (a ray for each note), the footlights, hoops
from the gramophone horns, the orrery chandelier, stars on strings, marquee bulbs, the painted
clouds, the paper moon who wakes, paper cranes, the arch that comes apart, a paper ship for a new
part of the song, comets for a drop, the hi-fi's needles and valves, the lamps in the opera boxes,
and the colour of the evening. None of them adds a drawing except the hoops (one).

## Where it lives

- `packages/dream-theatre/`: `plan.ts` (what stands where), `screens.ts`, `effects.ts`,
  `hearing.ts` (what each effect does, as numbers), `shapes.ts` (the models). No drawing library.
- `apps/client/src/dreamTheatre.ts` (standing it up, seats, doors, detail) and `dreamShaders.ts`
  (how it is drawn: its own light, no lamps of the scene's).
- `test/dream-theatre.test.ts`, `apps/client/tests/dream-theatre.mjs`.

About 125,000 triangles and thirty drawings. When frames run late, `DetailKeeper` thins the
cranes, stars and dust. Not measured on a real headset yet.
