# Neon Neko Underground

A cyberpunk catgirl nightclub on a roof in the middle of a city (Conductor resonance-worlds t-018, t-022 and t-030). Its door is a
narrow pink one off Splice Avenue in Chimera Heights; it is also in Places, and at `/?start=neon`. The plaque leads back to the
same street. Nothing in it was downloaded or generated: every cat, dancer, tower and costume is made in code.

| Part | Where |
| --- | --- |
| Where everything stands, and where a film can hang | `packages/neon/plan.ts` |
| The twelve music effects and the three presets | `packages/neon/club.ts` |
| What everything is doing, once a frame, and what hands do | `packages/neon/live.ts` |
| The three rare events | `packages/neon/wonders.ts` |
| Cats, dancers, pictures of pixels, the booth | `packages/neon/{cats,dancers,formations,booth}.ts`, moulded by `blob.ts` |
| What there is to play with, and one thing on the roof for each part of the music | `packages/neon/play.ts`, shapes in `garden.ts` |
| What the sisters wear | `packages/neon/costumes.ts` |
| Drawing and sound | `apps/client/src/{neonClub,neonShaders,neonGardenPaint,neonSound}.ts` |

`live.ts` and `wonders.ts` are numbers alone, so node can play the club a song and wave at it (`test/neon-life.test.ts`, `test/neon-play.test.ts`).

## Music

Fifteen buildings of the skyline are bands of what plays, with a crest that sinks slowly. The floor of glass pulses underfoot and
climbs with each band; behind the booth is a wall with a column for each of the twelve notes. Two cats' heads float over the
floor, four dancers of light change their dance with each part of the song, and rings, runway, canopy, speakers and decks have a
part each. On a drop the pixels come together as a cat, a paw, a heart, a fish or a crown, and the beams make one of four figures.
**Lounge, Groove and Midnight** on the visitor's own decks set how much of all this there is. The decks are the player: previous, play and
next, with the list beside them. Without music the club goes on quietly.

### One thing for each part of it

After its owner's first visit in a headset ("every room needs more vibrant and expressive audio responses"), each part of the
music got something large that no other part moves:

| Heard | Seen |
| --- | --- |
| Kick | A ring of light runs from the booth over the whole roof, and the speakers punch |
| Snare | The paper lanterns jump on their strings, and one neon sign after another flares |
| Hi-hats, cymbals | Sparks along the rail, and the drones blink |
| Chord | Eight cherry trees, a note each, light up from inside; light climbs the vines |
| Melody | Each note sends a bike of light round the rail and a wave through the flying traffic; a line of light overhead |
| Drop, crescendo, new part | Four fog cannons and confetti, a volley in the sky, other pictures on the great screens |

Overhead is the shared [sky show](sky-show.md): a bar graph over the skyline, pixel cats and hearts, searchlights. Five great screens
over the city show a cat that sings the song, its notes in a ring, its bars and its wave. A cat flies past, and is an airship.

## To play with

Nearly everything answers a trigger or a click, in a note that fits the chord that is playing; what stands on the roof answers a hand as well.

- **The beat machine**, to the right: eight steps by five sounds (kick, clap, hat, meow, bass), in time with the song. Push a pad in or
  point at it. One ear clears it, the other changes the beat. It goes on for 75 seconds after the last touch.
- **The paw drum**, to the left: one great pad and four toes; louder the harder it is hit, and the great one sends a ring over the roof.
- **Fog cannons** at the corners of the glass: a button on each head.
- **Eight neon signs**: each goes out or comes on with a chord. The cloud is a switch for neon rain.
- **Trees** shed blossom, **lanterns** ring, **drones** loop, **the airship** sounds its horn and sends up three lights.
- **The glass**: a press plays that tile, higher toward the booth.
- **Balls of light** to bat, and **a light of one's own**: point up at nothing else and press.

## Hands

The magic of the [motion engine](resonance-engine.md) works here, and the club has six answers of its own:

1. **Point at the floor:** a dot of light, which the small cat hunts, crouches before and pounces on, and which both heads and the beams follow.
2. **Point anywhere else:** the pixels and the beams go there.
3. **Bring your hands together:** the pixels gather between them. **Throw them apart**, and they fly out as a picture.
4. **Draw a circle:** one of the big rings comes to hang where you drew it.
5. **Dance or sweep your arms:** the dancers do as you do, and each step on the glass sends light out over it.
6. **Stand still:** the small cat comes, sits down beside you and purrs.

Pressed or touched: the small cat, the two heads (they wink and turn over), and the lucky cat by the way in, which calls the next [rare event](rare-events.md).

## Rare events

By the shared director: [how, how often, and the calmer version of each](rare-events.md). Each has a musical moment it waits for, and a draw
that it often loses.

- **The Neon Cat God:** after a rise or a quiet part, a drop. A cat of light 27 metres tall builds itself behind the city line by line,
  opens its eyes, looks for whoever is there and beckons in time; light runs over the roofs from its paw. A minute and a quarter.
- **Nine lives:** a sure beat for forty seconds. Nine cats run along the roofs, a hop to a beat, down through the club and up again, and become stars.
- **The city dreams:** a hush with clear notes. The city puts its lights out, each note lights windows again, and together they are a cat that sleeps along the skyline.

With Creatures at nothing only the last can come. For pictures: `neon.wonder('neon-cat-god')`.

## The booth, the sisters and films

Serendipity and Sabrina work the [booth](dj-booth.md) and come down to dance. **The netrunner** (Serendipity): circuits down a violet suit,
a skirt of hologram, headphones with a cat's ears, a tail, an equalizer on each shoulder. **The black cat** (Sabrina, for accounts that allow
mature content): a long slanting coat-tail with gold in its seams, ears edged in gold, a visor pushed up into her hair, a ringed tail.
A [theatre screen](theatre-screens.md) can hang over the booth or over the city, and is off until somebody switches it on.

## Light

Played the hardest music at the highest settings and drawn, the picture has no flash at all as WCAG counts them, as a whole or in any ninth of it,
with the Cat God or without. Broad light moves slowly and stays under `MAX_BRIGHTNESS_SWING`; waves over the floor are a third of a second apart at
least, and pictures and beams swell. Reduced flashing takes drops out, slows the skyline and halves the pixels, and there are then no rings,
fog or confetti by themselves and signs only swell. There is no strobe.

## What it costs, and what was tried

About 34,000 to 58,000 triangles and 22 to 38 draws from most places; `CLUB_FX.cost` and the costs in `play.ts` are the ceilings. The
heavy shapes are made a piece a frame while somebody comes near the door. When frames come late the club thins out by itself, in four steps:
fewer cars, drops and balls, a smaller show overhead, then no vines and nothing behind whoever comes in. The [speed test](music-speed-test.md) tries each.

Tried: `test/neon-life.test.ts`, `test/neon-play.test.ts`, `test/neon-club.test.ts` and `test/costumes.test.ts`; the client's own code in a software renderer, from many
places, through all three events; and `apps/client/tests/neon.mjs` on the page and in an emulated Quest.
Not tried: a physical headset, frame time on a Quest 2, and commercial recordings.
