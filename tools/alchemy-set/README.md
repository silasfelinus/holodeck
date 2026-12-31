# The Alchemy Lab tower

Builds the files that Holodeck's laboratory wears (`docs/alchemy-lab.md`): the
tower of `packages/alchemy-lab/plan.json`, modelled and lit in Blender. The plan
is read by both, so a shelf is where the game thinks it is.

```sh
pip install bpy numpy pillow            # Blender as a library, no window
SET=../../../kind_robots/public/holodeck/sets/alchemy-lab
python room.py looks --look --only      # five pictures of it, in a minute or two
python room.py $SET                     # everything; about three quarters of an hour on four cores
python room.py $SET --draft             # the same at a quarter of the size, in two minutes
python manifest.py $SET                 # the list Holodeck checks
```

The output belongs to Kind Robots and is never committed here. Shapes, wood,
wax and brass are original and made in code.

- `alchemy-room.glb` has three meshes. `wedge` is one side of the tower with its
  piece of floor and dome, drawn twelve times. `shelves` is one collection's, drawn
  for each of the ten in sight. `things` is everything there is once. The first
  two face the window side; the game turns them round.
- `alchemy-wedge.webp`, `alchemy-shelves.webp` and `alchemy-things.webp` have their
  light baked in, from the candles, the window and the fire.
- `alchemy-glow.webp` holds what the brew alone lights up, at half strength, one
  channel for each mesh in that order. The game gives it the color of the brew.
- The globes, slabs, name plates, signs, the open page and the window's glass are
  the game's own.
- Until the files have arrived, or if they never do, a plain tower built in code
  is the room (`plainRoom` in `apps/client/src/labShapes.ts`).
