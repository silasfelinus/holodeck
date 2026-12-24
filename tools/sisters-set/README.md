# The sisters who stand in the hall

`build.py` packs one sister's separate parts into the one light GLB the client
loads (`apps/client/src/sisterModels.ts`). Nothing generated is kept in this
repository: the files live with Kind Robots in
`public/holodeck/sets/sister-studio/`, each named with its size and SHA-256 in
that folder's `manifest.json`, like the other sets. A sister's own file is
fetched with the hall; wigs, makeup and ink only when somebody wears them.
(`atomic-sisters/` is the older set, still used by clients from before the
makeovers.)

## Making them

1. `tools/garment-fit.py` fits the suit and boots; `tools/face-kit.py` makes the
   face, makeup, freckles, tattoo and jewelry ([garment-fit](../../docs/garment-fit.md),
   [face-kit](../../docs/face-kit.md)).
2. Write a `PARTS.json` for each sister, with paths relative to it:

   | key | what |
   | --- | --- |
   | `slug` | `serendipity` or `sabrina`: the file's name |
   | `rig` | the rigged body the skeleton comes from |
   | `face`, `landmarks`, `makeup`, `jewelry`, optional `freckles`, `tattoo` | from face-kit, for the body already cut to its outfit |
   | `suit`, `boots` | from garment-fit |
   | `crown`, optional `head` | height of the top of her head, and how her wigs' `scale`, `up` and `back` differ from the seats in `wigs.json` |
   | `shape` | optional slider settings baked in as how she was made |
   | `top` | optional colour for the grey base top where the neckline shows it |
   | `clips` | GLBs on the same rig for `idle`, `speak` and `listen` |
   | `triangles` | how many `body`, `face`, `suit` and `boots` may keep |

3. In a folder where `npm install meshoptimizer` has been run, with numpy, scipy
   and Pillow: `python <repo>/tools/sisters-set/build.py PARTS.json OUT_DIR`

4. For each style in `wigs.json`: `python wig.py HAIR.glb OUT_DIR/hair-STYLE.glb --pale`
   with its `triangles` and `turn`. `--pale` makes hair that takes any colour;
   leave it out for the sisters' own two.

## Makeovers

- `shape.py` holds the body sliders. `build.py` writes each as a morph on the body,
  suit, boots and tattoo alike, so clothes follow. The client bakes them into the
  mesh once per change, at no cost per frame.
- `looks.json` holds the makeups. Makeup, freckles and tattoo are clear pictures
  that the client paints onto a copy of her skin.
- `wigs.json` says where each wig came from and where it sits. Seats are for
  Sabrina's head; `head` in Serendipity's plan adjusts them all.
- To add outside hair, use only files whose licence allows changing and sharing
  them, and record page, author and licence in `wigs.json` (a test insists).
  `gather.py` picks the hair out of an avatar or model first.
- A new style also needs its name in `head-features.ts` here and in Kind Robots.

The front of the face is one picture, so nothing see-through is drawn over her skin. The rig ties the skin around
the mouth half to the neck, so the front of the face is tied to the head instead:
otherwise the teeth show through a cheek when she turns. Triangles are thinned on the
vertices they already have, so bones and face shapes stay true. Clips are kept
at 15 steps a second and eased back to their start so that they loop.

## What came out

About 25,000 triangles and 3.3 MB a sister, plus 6,500 to 7,500 triangles and 0.25 to
0.6 MB for the wig she wears. All 28 wig and cut styles were looked at on both, in
desktop Chromium only; frame rate on a headset has not been measured. Lips
follow the spelling of what the browser's voice reads, not its sound.
