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
python pilots.py RIGGED $SET            # the crew in the round, from Meshy's rigged models in that folder
python crew.py ../../../kind_robots $SET  # the crew, cut out of their own portraits, for when those do not come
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
- `cats.py` is the four co-pilots, on the ends of the consoles that `CREW` in `plan.ts` places. `pilots.py` only fits
  what Meshy made: metres, this place's axes, the bones `packages/choreography` names, and the colors of this look. It
  also takes back what a hand holds of the hip it hung beside. Meshy's own files are not kept in either repository;
  Conductor's `GUIDED-3D-ASSETS.md` says how each pilot was made.
- Every other shape and color is original and made in code. The crew are Kind Robots' own, after their portraits.
