# Nuclear Sunset (Conductor resonance-worlds t-033)

A 1950s beach movie in an irradiated world. The sun is always about to set and never quite does it, sea monsters dance in the
shallows, and a surf band plays on the sand. The cove takes its lie from Moonstone Beach near Trinidad, in Humboldt County:
a slow river at the south end, dark greenstone cliffs with spruces on top, a restaurant on the edge above, boulders and tide
pools to the north, and a rock with two humps out at sea. No photograph was copied.

- **On foot:** the storm drain at the end of Slag Causeway in Slime City (`packages/superfamous/outfall.ts`). Walk in, and
  you walk out on the beach; the drain behind you leads back. A sign from the Department of Drains says that there is no beach.
- **At once:** the Places list, any picture on a guide board, or `?start=sunset`.

| Part | Where |
| --- | --- |
| Where everything stands, in metres | `packages/sunset/plan.ts` |
| Every shape, made in code from numbers | `packages/sunset/shapes.ts`, `puppets.ts`, `kit.ts`, `rig.ts` |
| What follows music, declared, and what each does | `packages/sunset/effects.ts`, `hearing.ts` |
| Who dances, and how | `packages/sunset/dance.ts` |
| What hands do, and the bingo | `packages/sunset/play.ts`, `bingo.ts` |
| The band's own tune, as a score | `packages/sunset/tune.ts` |
| The five ways the sunset burns | `packages/sunset/isotopes.ts` |
| Rare events, booth, costumes, screens, signs | `wonders.ts`, `booth.ts`, `costumes.ts`, `screens.ts`, `signs.ts` there |
| Drawn, lit and heard | `apps/client/src/sunsetBeach.ts`, `sunsetShaders.ts`, `sunsetSound.ts`, `sunsetSigns.ts` |
| What is on television | `apps/client/src/sunsetTv.ts` |
| The skin in the drain, seen from both sides | `apps/client/src/sunsetGate.ts` |

No model was bought or generated and nothing is downloaded. Which pieces a bought model would help most is on a list outside
this repository; the monsters come first.

## Who is there

**Tsunamona** dances the hula with four arms, thigh deep. **Pompadorsal** is a sea serpent with a breaking wave for hair, who
sings along. **Crabigail** has a lighthouse on her back and claws for castanets. The **Kickline** is one large somebody in a
top hat, with eight tentacles that kick in a row. On the sand, **the Half-Lifes**: a drummer with four arms, a prawn on guitar,
a puffer fish on bass and a flamingo on saxophone, with Serendipity and Sabrina among them at the desk ([booth](dj-booth.md)).
A lifeguard keeps an eye on it all from the tower, and a hermit crab calls the bingo with the cage on their back.

## Twenty-three ways it hears music

| What you see | What does it |
| --- | --- |
| The whole sky burns brighter, and more of it is cloud | How big the music is |
| Twelve tongues of fire on the sun, and banks of cloud lit from below | The chord, note by note |
| Rings go out from the sun and light the clouds they cross | Every kick drum |
| Slits run down through the sun in step | The beat |
| Mushroom clouds go up on the horizon | A long rise, for as long as it climbs |
| Green curtains hang from overhead | How high the tune lies |
| One crooked line of green lightning | Snares and claps, at most two in a second |
| Fallout glitters as it comes down | Cymbals, strings, everything high |
| The swell gets up | Sub-bass and bass |
| A wave stands up, turns green with the sun behind it, and breaks | Every other bar, as high as the bass is loud |
| The road of light to the sun gets wider | How big the music is, in the colours of its notes |
| A ring runs out over the sand from the radio | Every kick drum |
| Light runs through the cracks where sand has melted to glass | The bass line |
| Grains of sand glitter | Hi-hats and shakers |
| Twelve surfboards light from the foot, a graph of the notes | The notes sounding now |
| Twelve towers of a sandcastle go up and down | The notes of the chord |
| Anemones open in the tide pools | Voices and guitars |
| Neon, lamps, tubes and the fire | Four bands, from sub-bass to cymbals |
| Tsunamona and the Kickline dance | The beat and the bar; a new figure for each part of a song |
| Pompadorsal opens his mouth | Each new note of the melody |
| Crabigail snaps her claws | Snares and claps |
| The Half-Lifes play it, each their own part | Kick, snare, cymbals, bass, tune, chords |
| Everything goes back to its own evening | Silence |

Above it is the show that all music worlds share ([sky-show](sky-show.md)), in a row of its own: threads of fallout for a
veil, atoms for sparks, and beach balls to bat about.

## What there is to do

- **Beach blanket bingo.** Press the caller for a ball, and stand on (or press) a called square to stamp it. Five in a row
  wins: fireworks, one after another, and everybody waves. The card is on the sand, two metres each way.
- **The changing cabanas.** Five curtains, each with somebody behind it, and each burns the sunset another way: fission orange,
  cobalt blue, radium green, strontium crimson, neon.
- **The televisions.** Twelve, sunk in the sand, on three channels. A press changes the channel. When a film or a music video
  plays in Holodeck, they show it; otherwise 21 broadcasts of KSLM-TV go round, from the fallout forecast and test cards to
  Cooking with Isotopes and The Mashed Plutonium.
- **Sit** on a blanket, by the fire, at the bingo or up on the lifeguard's tower.
- **Play** the surfboards, the oil drums beaten into steel pans, the anemones and the sandcastle: all of it is in tune with what plays.
- **Wave.** Press a monster, a player or the lifeguard, or throw two hands apart, and they wave back.
- **Strike up the band.** The board beside the radio has three presets, this, and "Call the deep" for a rare event. *Half-Life of
  the Party* is the Half-Lifes' own tune, written here as numbers and played in the page: it needs no library, no sign-in and
  no files, and the whole beach follows it as it would any song.

Nothing needs a high reach, a quick hand or both hands.

## Rare events

The green flash, when a second sun comes up beside the first; Nana, who walks along the horizon in a print dress and waves; and
the grunion run, hundreds of small bright fish that dance on their tails. How often is the setting all worlds share
([rare-events](rare-events.md)).

## What it costs, and what never flashes

Under 219,000 triangles with everybody in it, and four levels of detail that a headset takes by itself. Where frames come
slowly, those out at sea are worked out every other one. Everything broad moves slower than three changes a second at the
strongest setting; Reduced flashing takes the lightning out and dims the rings. The brightest thing on the televisions, Officer
Clam's flash, comes up softly and once in five seconds.

`test/sunset.test.ts` holds all of this to its word. `apps/client/tests/sunset.mjs` walks it in the page and in an emulated Quest.
It has not been timed on a real headset: that is what the speed test is for ([music-speed-test](music-speed-test.md)).
