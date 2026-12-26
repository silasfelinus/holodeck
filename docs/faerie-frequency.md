# The Faerie Frequency (Conductor resonance-worlds t-016, t-017, t-030)

An evening in a wood that has gone on for some hundred years. It is in Overflow Wood, through the ring of jade, and on the
Places list; `?start=faerie` begins there. The way out is the arch of blossom behind whoever comes in, or off between the trees
in any direction, and both lead back to the ring.

It is alive with nothing playing: buds stand a little open and close again, one slow light goes round the runes and along the
mushrooms, fairies keep each to a tree of her own, fireflies come and go, and the Ancient Oak sleeps.

| Part | Where |
| --- | --- |
| Where everything stands, in metres | `packages/faerie/plan.ts` |
| Every shape, made in code from numbers | `packages/faerie/shapes.ts` |
| What follows music, declared, and what each does | `packages/faerie/effects.ts`, `hearing.ts` |
| Fairies, moths, acorn folk, and the lights of the Gathering | `packages/faerie/life.ts` |
| What hands do ([how](faerie-interactions.md)) | `packages/faerie/hands.ts` |
| The three rare events | `packages/faerie/wonders.ts` |
| Booth, costumes, theatre screens | `packages/faerie/booth.ts`, `costumes.ts`, `screens.ts` |
| Drawn, lit and heard | `apps/client/src/faerieGlen.ts`, `faerieShaders.ts`, `faerieSound.ts` |

No model was bought or generated and nothing is downloaded. The first glen (PR 427) borrowed a room of the Gallery and stood
placeholder shapes in it; none of that is left.

## Twenty-two ways it hears music

| What you see | What does it |
| --- | --- |
| Bellflowers open, each for one note, and shine from inside | The melody and the chord under it |
| A light runs along twelve mushrooms, cap by cap | From the last note to the new one, in semitones |
| Fairies dance between the trees: a ring, a chain, a spiral | Everything high, on the beat; a new figure for each part of a song |
| A puffball lets a cloud of glowing spores go | Snares, claps, struck chords |
| Light climbs the veins of the great trees, and the oak opens its eyes | A long rise, as long as it climbs |
| Ferns unroll and lean from side to side | Voices, guitars, everything in the middle |
| A band of light goes up and down through the leaves | How high the melody lies |
| A ring of light runs out through the moss, and the great toadstools bounce | Every kick drum |
| Foxgloves light from the foot, each as high as its note is loud | The chord, like a graph of it |
| Every great tree has a note, and light stands in its bark and leaves as high as that note | The chord that is held |
| Light runs down the blossom that hangs from the branches | Each new note of the melody |
| Dew glitters all over the moss | Hi-hats and shakers |
| The frogs on the pool puff up and hum | The bass line |
| Rings spread over the pool | Each bass note and kick drum |
| Mist takes on the colour of the song | The harmony, and how full the music is |
| Runes on the altar, and lanterns on their vines | The notes sounding now |
| Light steps from stone to stone, away from the altar | The beat |
| A wave goes out through the grass | Sub-bass and the first beat of a bar |
| Fireflies glitter | Cymbals and strings |
| Blossom comes down over the whole glen | A drop |
| Shafts of moonlight widen | How big the music is |
| Everything goes back to its own evening | Silence |

Six of these came after Silas's first visit (t-030): each says one part of the music, so plainly that nobody has to look
for it. Rings in the moss keep 0.43 s apart and are dim over most of the view, so no place in it flashes more than three times a second.

## The sky

The crowns of the trees stand back from the clearing, so there is a sky: the Milky Way, a bigger moon, and the show all music worlds share
([sky-show](sky-show.md)) in the wood's own row, with northern lights, dandelion figures and the melody drawn in light.

## The altar

A stump with twelve runes cut round it. It is the same player as everywhere ([world-player](world-player.md)): its sheet of light
opens for whoever is near, and three crystals are previous, play or pause, and next. It unlocks nothing and starts nothing by itself.

The boards beside it: **Whisper**, **Glow** and **Revel** are the presets everybody knows from the tablet (Ambient, Immersive,
Rave) by the names the wood has for them. **Call the fairies** begins a Fairy Gathering, once a visit. **Wake the oak** does that.

A log, the edge of the pool and the roots of the oak are places to sit: press one. On the page the eyes come down to it; the first
step gets up again. In a headset nobody is made shorter than they are.

## Three rare events

They come by the shared director ([how, how often, and the calmer version of each](rare-events.md)): never more than one, seldom, and only on a moment of their own.

- **The Fairy Gathering** (78 seconds), on a crescendo or a long sure beat: a few of 960 small lights come from between the trees, and
  then all of them. They dance in three rings round the glen, wind up into a tower over the altar, and open there as a flower of
  twelve petals, one for each note, over everybody's head. The evening dims for it.
- **The Lantern Migration**, in a hush after something loud: fourteen acorn folk come out from behind the oak with lanterns, round the
  altar and away under the arch.
- **The Grove Wakes** (46 seconds), on a drop or when a quiet song has grown to its full height: light climbs every great tree at once, the
  oak looks at you, every flower opens and petals fall.

With Creatures at nothing, neither fairies nor folk come to somebody who wants the wood to themselves.

## Serendipity and Sabrina

Their booth ([dj-booth](dj-booth.md)) stands to the east on the stump of a tree older than the oak, under two boughs with a lantern for
each note, with a fairy ring to dance in. Serendipity is **the bellflower**: a skirt of nine petals with dew on their points,
gossamer wings, a vine that lights its way up her, a garland, and a moth that has mistaken it for the real thing. Sabrina is **the
autumn queen**: a train of turned leaves, damask with gold in it, a mantle of leaves, and gilded antlers with garnets. As everywhere,
Sabrina is there only for accounts that allow mature content.

## Theatre screens

Off until somebody asks ([theatre-screens](theatre-screens.md)): before the old oak (one, three, or all round), over the pool, or over the arch.

## What it costs

About 218,000 triangles if all of it were in view at once, with the sisters' 71,000 still within the 290,000 a world may have, and about
125,000 to 140,000 from where people stand, in some 50 draws, and one mesh for
every small light. Nothing is lit live. When frames come late, small lights, grass, ferns, leaves, foxgloves and dew thin out (`DetailKeeper`), and a
headset of the first generation begins a step down.

## What was tried, and what was not

- `test/faerie-glen.test.ts`: the plan, every shape, each effect on music and silence, hands, the events, the booth and the budget.
  `test/costumes.test.ts`: both costumes on both real bodies through hard dancing and an evening at the desk. `test/theatre-screens.test.ts`: nothing stands before a screen.
- `apps/client/tests/faerie.mjs`: on the page and in an emulated Quest.
- Looked at in a software renderer: still, with music, in each event, and with both sisters at the booth.

Not tried: a physical headset. Frame time on a Quest 2 has not been measured ([the test for it](music-speed-test.md) is there), nor has it been heard with commercial recordings.
