# The streets of Slime City in Blender

Builds the city of `packages/superfamous/` in Blender, with its monuments sculpted
where the plan has plain shapes (`sculpt.py`: Slimmy, the Eye, the Jaws, the lipstick,
the founder, the lungs, Prime Cuts, the Sommelier's furniture), and lights it with
Cycles: every screen, sign, window and lamp shines on what is round it. The light is
kept on the points beside the paint, and the ground's in one picture.
`docs/slime-city-streets.md` says what the place is.

```sh
python3.13 -m venv venv && venv/bin/pip install bpy numpy pillow
SET=../kind_robots/public/holodeck/sets/slime-city-streets
node tools/superfamous-city/plan.mjs plan.json
venv/bin/python tools/superfamous-city/city.py plan.json $SET --draft   # under a minute
venv/bin/python tools/superfamous-city/city.py plan.json $SET           # some minutes on four cores
venv/bin/python tools/slime-streets/tiles.py $SET
venv/bin/python tools/superfamous-city/manifest.py $SET
```

`$SET` then holds `streets-squares.glb`, `streets-light.webp`, `streets-tiles.webp` and
`manifest.json`. They are generated and belong to Kind Robots, so they are not kept
here; the headset checks each against the manifest (`roomSet.ts`).

**Change the plan, and the squares have to be built and delivered again.** `plan.mjs`
writes a mark of the plan into its file, `city.py` puts it in the GLB, and the client
uses the squares only when it matches; otherwise the plainer city of the plan stands.
The tiles fit any plan.

In the GLB, `COLOR_0` is paint, `COLOR_1` light (the root of its share of `LIGHT_MOST`
in `shape.ts`), `TEXCOORD_0` metres along and up the wall, `TEXCOORD_1` its look and
seed, and `TEXCOORD_2` how large the whole wall is, for the ink round its edges.
