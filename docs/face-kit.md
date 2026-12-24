# Faces that talk, blink and wear makeup (partial t-082)

Generated characters arrive with sealed lips and painted eyes. `tools/face-kit.py`
opens the mouth and adds the rest, offline and without paid calls:

```
python tools/face-kit.py BODY.glb LANDMARKS.json OUT_DIR --name serendipity
```

It needs Python with numpy, scipy and Pillow. Keep its output in private asset
storage, never in Git.

- `NAME-face.glb` has four meshes on the body's skeleton: `body` (never changes
  shape), `face`, `mouth` (teeth, tongue, dark inside) and `lids`.
- `NAME-makeup.glb`, `-freckles.glb`, `-tattoo.glb` and `-jewelry.glb` are worn like
  a garment: bind by bone name, keep the file's own inverse bind matrices, and
  remove the layer to take it off.

## Moving the face

Every mesh that changes shape has the same morph names in the same order, so set
each weight on all of them, the worn layers included:

- speech, matching `VISEMES` in `packages/scene-protocol/character.ts`: `sil`, `aa`,
  `ee`, `ih`, `oh`, `ou`, `mbp`, `fv`
- expression: `smile`, `grin`, `blinkLeft`, `blinkRight`, `browUp`, `browDown`
  (left and right are the character's own)

`blinkLeft` and `blinkRight` at about 0.3 give the sisters' relaxed eyelids.
Draw painted layers after the skin, without writing depth: freckles, then makeup.

## Landmarks

Points are `[x, y]` in the body's metres, read off a straight-on front view, ordered
from the character's right to left. The eyes and brows are listed right, then left.

- `lipLine`: along the seam between the lips, corner to corner
- `lips.top`, `lips.bottom`: the outline of each lip, without the corners
- `eyes[].top`, `eyes[].bottom`: the lash lines, corner to corner
- `brows[]`, `chin` (the lowest y of the chin), `jawHinge` (`[x, y, z]`, by the ear)
- `look`: `skin` (the lid colour), `lips`, `shadow`, `shadowHeight`, `blush`, and
  optionally `freckles`, `tattoo` and `jewelry`

`test/fixtures/face-kit-fixture.py` has a complete example.

## Limits

- Both sisters were checked in the Holodeck client in desktop Chromium, not on a headset.
  `tools/sisters-set` packs these files for it.
- The eyes are painted on, so they blink but cannot look around.
- Shading does not follow the morphs, so strong poses look slightly flat.
- Fit clothes first, then run this on the `-body.glb` they leave: `garment-fit.py`
  takes a body with one mesh, and this one has four.
- The tattoo is always the flaming heart.
