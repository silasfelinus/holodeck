# The sisters who stand in the hall

`build.py` packs one sister's separate parts into the one light GLB the client
loads (`apps/client/src/sisterModels.ts`). Nothing generated is kept in this
repository: the files live with Kind Robots in
`public/holodeck/sets/atomic-sisters/`, each named with its size and SHA-256 in
that folder's `manifest.json`, like the other sets.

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
   | `hair`, `hairPlace`, `crown` | hair GLB; `scale`, and `up`/`back` in metres from the crown and the head bone |
   | `top` | optional colour for the grey base top where the neckline shows it |
   | `clips` | GLBs on the same rig for `idle`, `speak` and `listen` |
   | `triangles` | how many `body`, `face`, `suit`, `boots` and `hair` may keep |

3. In a folder where `npm install meshoptimizer` has been run, with numpy, scipy
   and Pillow: `python <repo>/tools/sisters-set/build.py PARTS.json OUT_DIR`

Skin, freckles and makeup of the front of the face are baked into one picture,
so nothing see-through is drawn over her skin. The rig ties the skin around
the mouth half to the neck, so the front of the face is tied to the head instead:
otherwise the teeth show through a cheek when she turns. Triangles are thinned on the
vertices they already have, so bones and face shapes stay true. Clips are kept
at 15 steps a second and eased back to their start so that they loop.

## What came out

About 30,000 triangles, 8 meshes at most and 2.8 MB a sister. Looked at in
desktop Chromium only; frame rate on a headset has not been measured. Lips
follow the spelling of what the browser's voice reads, not its sound.
