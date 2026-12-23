# The Superfamous city in Blender

Builds the city of `packages/superfamous/` in Blender, with modelled cats,
doughnut, statue, trees and cafe where the plan has plain shapes, and lights it
with Cycles: every screen, sign, window and lamp shines on what is round it. The
light is baked onto the points, and the street's into one picture.

```sh
python3.13 -m venv venv && venv/bin/pip install bpy numpy pillow
node tools/superfamous-city/plan.mjs plan.json
venv/bin/python tools/superfamous-city/city.py plan.json out --draft   # half a minute
venv/bin/python tools/superfamous-city/city.py plan.json out           # about ten minutes on four cores
venv/bin/python tools/superfamous-city/manifest.py out
```

`out` then holds `city-squares.glb`, `city-street.webp` and `manifest.json`.
They are generated, so they are not kept here: Kind Robots serves them from
`public/superfamous/city/`, and the headset checks each against the manifest.
**Change the plan, and the set has to be built and delivered again**, or the
picture and the walls disagree. `plan.mjs` writes a mark of the plan into its
file, `city.py` puts it in the GLB, and the client uses a set only when it matches.
