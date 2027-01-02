# The Space Princess VR set

Everything that the captain's bridge wears (`docs/space-princess.md`), in the look Silas chose for the VR
game on 2027-01-01: Technicolor Sublime. The rules of that look are in Conductor,
`projects/rainbow-bullet-hell-space-princess/TECHNICOLOR-SUBLIME.md`.

```sh
pip install numpy pillow scipy moderngl scikit-image fast-simplification xatlas opencv-python-headless
SET=../../../kind_robots/public/holodeck/sets/space-princess
python make.py $SET                     # every piece, four at a time; about fifteen minutes
python make.py $SET picket pod          # or only some
python sky.py $SET                      # the sky, all round
python crew.py ../../../kind_robots $SET  # the crew, cut out of their own portraits
python manifest.py $SET                 # the list Holodeck checks
python view.py look.jpg $SET/picket.glb --joy 1   # how one looks, from four sides
```

`DRAFT=1` makes everything coarse and quick. The output belongs to Kind Robots and is never committed here.

- `clay.py` is the clay: shapes as distances, blended into each other. `piece.py` takes a skin off it, thins
  it, unwraps it and paints every texel from the clay itself: color, folds, shade, and for what never turns,
  light. `stuff.py` has the enamel, its seams and its colors.
- `seahorse.py`, `creatures.py`, `places.py`, `ships.py` and `bridge.py` are the pieces. The seahorse follows
  the line of `BOSS` in `packages/space-princess/shapes.ts`, and the bridge the numbers of `plan.ts`: change
  one and change the other.
- Each corner's `COLOR_0` says how far along its owner it is, how much of it takes every color once it is
  free, how much it glows and how much it sways. `packages/space-princess/pieces.ts` reads it.
- Axes are the game's own: x to the right, y up, z ahead. Creatures look along -z and ships along +z.
- Every shape and color is original and made in code. The crew are Kind Robots' own portraits.
