# The Velvet Crypt

Builds the club that Monstrique plays in (`docs/velvet-crypt.md`) from
`packages/velvet-crypt/plan.json`, which the game reads too, so a wall is where
it looks to be.

```sh
pip install numpy pillow                 # and a C compiler for the light
SET=../../../kind_robots/public/holodeck/sets/velvet-crypt
python room.py $SET                      # about half a minute on four cores
python manifest.py $SET                  # the list Holodeck checks
```

The output belongs to Kind Robots and is never committed here. Everything in it
is original and made in code, after the painted club in the Monstrique story.

- `paint.py` paints the one picture that the whole room wears: velvet, stone,
  checks, sequins, looking glass, gilt, the record sleeve of 1974 and her name in lights.
- `room.py` builds four meshes: `room`, `curtain`, `glow` (bulbs, flames and neon)
  and `ball`. Each corner carries its light, so the room needs no lamp.
- `light.c` works that light out: lamps with a cone, soft shadows, and how open
  each corner is.
