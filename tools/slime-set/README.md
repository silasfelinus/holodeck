# The Slime City room

Builds the files that Holodeck's Slime City room loads (`docs/slime-city-room.md`).

```sh
pip install bpy numpy pillow            # Blender as a library, no window
SET=../../../kind_robots/public/holodeck/sets/slime-city
python tiles.py $SET                    # inked brick, slabs, plate, metal, wood, flesh, plaster, meat
python posters.py ART $SET              # posters, sign and skyline; ART holds the game's own public pictures
python room.py $SET                     # the room and its light; --draft for a quick look, --blend to keep the scene
npx prettier --write $SET/slime-room.json   # Kind Robots formats its files; do it before the digests are taken
python manifest.py $SET                 # the list Holodeck checks
```

The output belongs to Kind Robots and is never committed here. The shapes, tiles and
skyline are original and made in code; the four posters and the sign are the
game's card art and title.

- `slime-tiles.webp` is eight tiles in a strip. Red is the drawing, green where old
  slime gathers, blue the pen strokes that show as the light goes.
- `slime-room.glb` has `solid`, `flesh` (breathes), `ink` (the outline: a slightly
  larger shape seen from inside), `slime` and `glass`. The first UV is the tile, the
  second the light, the colour the paint, and its alpha which tile.
- `slime-light.webp` is the light from Cycles, square-rooted; `slime-room.json` says
  how bright white is, and where the eyes and pustules came out.
- Distances and places come from `apps/client/src/slimeCityPlan.json`.
