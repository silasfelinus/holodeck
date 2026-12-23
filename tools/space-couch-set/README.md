# The Space Couch living room

Builds the files that Holodeck's Space Couch room wears (`docs/space-couch.md`):
the same walls, couch and armrest as `packages/space-couch/room.ts`, modelled and
lit in Blender.

```sh
pip install bpy numpy pillow            # Blender as a library, no window
SET=../../../kind_robots/public/holodeck/sets/space-couch
python room.py $SET                     # everything; about half an hour on four cores
python mend.py $SET                     # paints over folds of cushion the light never reached; once
python manifest.py $SET                 # the list Holodeck checks
```

The output belongs to Kind Robots and is never committed here. Shapes, wallpaper,
wood and cloth are original and made in code.

- `space-couch.glb` has `walls`, `floor`, `things`, `couch` and `lid`. Walls and
  floor carry a second UV for the light.
- `space-couch-paper.webp` and `space-couch-oak.webp` repeat; `space-couch-light.webp`
  is the light from Cycles over both.
- `space-couch-things.webp` and `space-couch-couch.webp` have their light baked in.
- Until the files have arrived, or if they never do, the room built in code is the room.
