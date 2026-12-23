# Fitting generated clothes to rigged bodies (partial t-082)

A character is a bald base body plus separate hair, clothes, makeup and jewelry,
so one garment can be generated once and worn by many bodies.
`tools/garment-fit.py` does the clothes step, offline and without paid calls:

```
python tools/garment-fit.py BODY.glb GARMENT.glb OUT_DIR --name serendipity-jumpsuit --cover torso,legs
```

It needs Python with numpy and scipy. It writes the garment on the body's
skeleton, a body with the covered skin left out, and a small JSON report.
Keep all of them in private asset storage, never in Git.

## What the inputs must be

- **Body:** one skinned mesh, one material, rest pose, metres, facing +Z, bones
  named in the usual humanoid way (`Hips`, `Spine`, `LeftUpLeg`, ...). The
  sisters' Meshy auto-rigs (24 bones) work.
- **Garment:** one textured mesh, empty, sculpted in the same A-pose. Asking an
  image model for "ghost mannequin" front, side and back views of only the
  clothing, then building 3D from those views, gave a clean hollow garment.
- `--cover` names the body parts it covers: torso, legs, shins, feet, arms, hands, neck.
- `--placed` is for pieces that keep their own shape, such as shoes. Position and
  size them first; the tool then only pushes them clear of the skin.

**Layers:** fit the next piece to the `-body.glb` the last one produced, for example
the suit and then the boots. The final body has the skin under every layer left out.

## Wearing it in a client

Load the body and the garment, then bind the garment mesh to the body's live
bones by name, keeping the garment's own inverse bind matrices. Any clip on the
body then moves both. Hair needs no fitting: attach it to the `Head` bone with a
position and scale stored per hairstyle and character.

## Measured on 2026-12-23

One generated jumpsuit (25,000 triangles) on both sisters' 25,000-triangle bodies:

| | Serendipity | Sabrina |
| --- | ---: | ---: |
| Garment points inside the skin, before and after | 47.7% / 0.3% | 48.0% / 0.2% |
| Body triangles hidden | 43% | 38% |
| Garment file | 9.0 MB | 9.0 MB |

A second suit and one boot, mirrored into a pair and recoloured for Sabrina, were
fitted the same way with no boot points left inside the skin.

Both sisters were looked at standing and in a frame of their walk clips, in desktop Chromium.

## Limits

- Small creases remain at the bust and one armhole. Tidy hero outfits in Blender.
- Only close-fitting sleeveless jumpsuits and boots have been tried. Skirts, coats and
  sleeves are untested, and loose cloth will follow the nearest skin.
- Layers are not checked against each other, only against the skin.
- Boot soles sit slightly below the bare feet, so raise the character by that much.
- No level-of-detail or texture reduction here; use the runtime preparation step.
- Not tried in the Holodeck client or on a headset. The bodies have no face or
  mouth shapes yet, so t-082 stays open.
