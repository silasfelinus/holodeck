# Sets for Triangle Hero: Nam Edition

Builds the files that both versions of the game load. Carnegie Hall is the first
(Conductor kind-band/t-010); the jungle, marsh and village sets follow it.

```sh
pip install bpy numpy pillow            # Blender as a library, no window
SET=../../../kind_robots/public/kind-band/nam/set
python stuff.py $SET                    # materials: colour and relief
python hall.py $SET                     # models, light and layout; add --draft for a quick look
python manifest.py $SET hall            # the list each runtime checks
```

The output belongs to Kind Robots and is never committed here. Everything is
original geometry and pictures made in code: no scans, no outside files.

## How a set is loaded

1. Both runtimes read `manifest.json` (`packages/hero/nam/pieces.ts`): the browser
   from `/kind-band/nam/set`, the headset client through its `/kr-set` proxy. Every file is checked against its size and
   SHA-256.
2. A file marked `core` that is missing or altered means the set is not used: the
   place built in code stays. Any other file can fail alone and only that piece,
   or that material's picture, is left out.
3. Meshes name their material; `STUFF` in `pieces.ts` says what each one is.

## Light

`light.py` works out the light in Cycles and keeps it on the vertices, four
groups of lamps apart: red, green, blue and alpha of `COLOR_0`. The square of
each is how much of that group arrives. For the hall they are stage, chandelier,
house lamps and the bare bulb. The game turns each group up or down
(`packages/hero/nam/hall.ts`), so a ring can dim or the back rows go dark without
one live lamp. Things that are placed many times carry only their own shade;
the light where each stands is in the layout file.

To use a mesh from the approved catalog in a set, bring it into the set's script,
give it material names from `STUFF`, and let it be lit with the rest.

## A new set

Copy the shape of `hall.py`: a `Body` per piece, a layout of where the loose
pieces go, `Lighting` for the lamps, `write_glb` for the files. Name files after the
IDs in the production bible, add the set's core files to `manifest.py`, and
keep what is in view under about 150,000 triangles for the headset.
