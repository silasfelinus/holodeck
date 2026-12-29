# Costumes for the sisters (Conductor resonance-worlds t-015)

Serendipity and Sabrina wear something of the world's own where they work as [DJs](dj-booth.md). A costume goes
over the look that is saved for each in the wardrobe: her body sliders, hair, makeup, freckles, ink and jewelry stay,
and so do the colours she is known by. Her suit and boots stay too, with a pattern drawn on the cloth, and the rest is added.
They change while nobody sees it, and are in their own clothes again in the hall.

| Part | Where |
| --- | --- |
| Her measurements, from her own model | `packages/costumes/body.ts` |
| Cloth: what hangs, swings and keeps off her legs | `packages/costumes/cloth.ts` |
| What an outfit is, and the `Tailor` that cuts it | `packages/costumes/costume.ts` |
| Bands, fins and sheets, for any world | `packages/costumes/pieces.ts` |
| A pattern on her suit | `packages/costumes/pattern.ts` |
| On her bones, drawn and lit | `apps/client/src/sisterCostume.ts` |
| The Abyssal Symphony's two | `packages/abyssal/costumes.ts` |
| [Neon Neko's](neon-neko.md) two | `packages/neon/costumes.ts` |
| The Faerie Frequency's two | `packages/faerie/costumes.ts` |
| Nuclear Sunset's two | `packages/sunset/costumes.ts` |

**The medusa** (Serendipity): the bell of a jellyfish for a skirt, with tentacles and frilled arms; the rainbow bars of a
comb jelly down her sides; two small bells on her shoulders; teal cuffs with pearls; and a little jellyfish with eyes that has
moved in on her curls, on the side where the silver streak is not.
**The siren** (Sabrina): scales edged in gold that thin out above her belt; the fins of a fighting fish for a train, open in front;
the long burgundy gloves with gold bands of her settled look, now with fins; a scallop for a clasp, a choker, and a crown of coral and pearls.

**The bellflower** (Serendipity) and **the autumn queen** (Sabrina) are in [the Faerie Frequency](faerie-frequency.md).
**The swimmer** (Serendipity) and **the star of the picture** (Sabrina) are on [the beach](nuclear-sunset.md).

Everything is made in code from numbers. No model was bought or generated, and nothing is downloaded.

## A costume for the next world

1. **Write the two outfits** in the world's own package, as `packages/abyssal/costumes.ts` does, and export a `Costume`:
   `{ serendipity, sabrina }`. Read her row in Conductor's `projects/holodeck/CHARACTER-FOUNDRY.md` first: purple and teal are
   Serendipity's, burgundy and gold Sabrina's, and what is new should be something each of them would choose.
2. **`suit` and `trim`**: her own colours, from `COMPANION_DEFAULTS`, unless the world has a good reason.
3. **`pattern`** (if any): a function from a spot on her to a colour, 0 to 255, and how much of it shines by itself.
   `turn` and `out` go round each leg, or round her body above the belt; `p[1]` is how high. It is drawn on the cloth
   only, never on trim, and the painted folds stay. Answer `boot` with the boot's own colour, since folds show through there.
4. **`gloves`** (if any): a colour, and how far up her upper arm. Put a `band` over the edge.
5. **`medium`**: what cloth hangs in. Water is `{ weight: 0.9, drag: 2.6, drift: 0.34 }`. For air start at `{ weight: 6, drag: 1.2, drift: 0.1 }`.
6. **`cut(tailor)`**: add pieces. Work in metres where she stands in her file: +x her left, +y up, +z ahead. Never write a
   size down; ask `tailor.body`, which knows her sliders and hair: `girth.point(t, angle, lift)` round her legs and waist,
   `limbs.leftArm.point(...)` and the others, `belt`, `boots`, `crown(x, z)` for the top of her hair, `at` for her bones.
   - `wear(seat, piece)` for what keeps its shape: `band`, `fin`, `sheet`, or anything from the world's own modeller that gives a `PieceShape`.
     Seats are her belt, chest, neck, head, upper arms and forearms.
   - `drape({ ... })` for a skirt, a train, a cape: a sheet whose first row is sewn on. `hold` says how strongly each row
     keeps its cut: over 12 it lies close, under 3 it trails. `solid` below 1 lets light through.
   - `strand({ ... })` for ribbons, tassels, vines: from a place on a seat, or from a point that `drape` answered with.
   - The fourth number of a colour is its own light, which rises with the beat.
7. **Hand it over**: `costume` in the world's `new ResidentDjs({ at, yaw, desk, costume }, ...)` in `main.ts`.
8. **Test it**: add the costume to `COSTUMES` in `test/costumes.test.ts`. It dances in it on both real bodies and checks
   that cloth stays out of her, in one piece, out of the desk and out of her face, and what it costs (`COSTUME_BUDGET`: one draw,
   6,000 triangles, 420 points of cloth for each sister).
9. **Look at it**: standing, from behind, at the desk and dancing, with the smallest and the largest sliders and with a bald head.

Keep skirts narrow at her sides, where her hands hang, and to 25 cm in front, where the desk is.
If her model is made anew, take her measurements again: print `measured(...)` from `sisterCostume.ts` in the form of `test/fixtures/sister-bodies.json`.

## What a new cut of the suit itself would need

This adds to her suit; it cannot take away from it, because her skin under it was left out of her file to save triangles.
Bare legs, a gown in place of trousers or other shoes need a new garment fitted by `tools/garment-fit.py` ([garment-fit](garment-fit.md))
and a new file from `tools/sisters-set`. The ocean needed none.

## What it costs, and what was tried

One draw for each sister, about 2,500 triangles for each, and on a desktop computer a seventh of a millisecond a frame for the cloth.
The pattern is drawn once, when she changes, a band at a time, so that a headset keeps drawing.

- `test/costumes.test.ts`, on the measurements and rigs of both real models: half a minute and more of hard dancing at 72, 90 and 24 frames a second,
  an evening at the booth, a jump to another place, the budget, the measuring and the patterns.
- The client's own code with both real models in the sanctuary, in a software renderer: at the desk, on the floor, from behind, and
  with the smallest and largest body sliders and four hairstyles.
- `apps/client/tests/abyssal.mjs` meets Serendipity in costume on the page and in an emulated Quest.

Not tried: a physical headset. Frame time on a Quest 2 has not been measured.
