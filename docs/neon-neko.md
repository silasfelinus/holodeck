# Neon Neko Underground

A cyberpunk catgirl nightclub on a roof in the middle of a city (Conductor resonance-worlds t-018 and t-022). Its door is a
narrow pink one off Splice Avenue in Chimera Heights; it is also in Places, and at `/?start=neon`. The plaque leads back to the
same street. Nothing in it was downloaded or generated: every cat, dancer, tower and costume is made in code.

| Part | Where |
| --- | --- |
| Where everything stands, and where a film can hang | `packages/neon/plan.ts` |
| The twelve music effects and the three presets | `packages/neon/club.ts` |
| What everything is doing, once a frame, and what hands do | `packages/neon/live.ts` |
| The three rare events | `packages/neon/wonders.ts` |
| Cats, dancers, pictures of pixels, the booth | `packages/neon/{cats,dancers,formations,booth}.ts`, moulded by `blob.ts` |
| What the sisters wear | `packages/neon/costumes.ts` |
| Drawing and sound | `apps/client/src/{neonClub,neonShaders,neonSound}.ts` |

`live.ts` and `wonders.ts` are numbers alone, so node can play the club a song and wave at it (`test/neon-life.test.ts`).

## Music

Fifteen buildings of the skyline are bands of what plays, with a crest that sinks slowly. The floor of glass pulses underfoot and
climbs with each band; behind the booth is a wall with a column for each of the twelve notes. Two cats' heads float over the
floor, four dancers of light change their dance with each part of the song, and rings, runway, canopy, speakers and decks have a
part each. On a drop the pixels come together as a cat, a paw, a heart, a fish or a crown, and the beams make one of four figures.
**Lounge, Groove and Midnight** on the visitor's own decks set how much of all this there is. The decks are the player: previous, play and
next, with the list beside them. Without music the club goes on quietly.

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
least, and pictures and beams swell. Reduced flashing takes drops out, slows the skyline and halves the pixels. There is no strobe.

## What it costs, and what was tried

About 13,000 to 17,000 triangles and 10 to 20 draws from most places, and 34,000 with the Cat God there; `CLUB_FX.cost` is the ceiling. The
heavy shapes are made a piece a frame while somebody comes near the door.

Tried: `test/neon-life.test.ts`, `test/neon-club.test.ts` and `test/costumes.test.ts`; the client's own code in a software renderer, from many
places, through all three events; and `apps/client/tests/neon.mjs` on the page and in an emulated Quest.
Not tried: a physical headset, frame time on a Quest 2, and commercial recordings.
