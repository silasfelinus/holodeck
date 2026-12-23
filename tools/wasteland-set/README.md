# Zuzu's wasteland in Blender

Lights Dustwater Crossing (`packages/wasteland/`) with Cycles, models the people in
it (`figures.py`) and draws what its walls are made of (`tiles.py`).
`docs/zuzu-wasteland.md` says what the place is and whose idea each part of it was.

```sh
python3.13 -m venv venv && venv/bin/pip install bpy numpy pillow
SET=../kind_robots/public/holodeck/sets/zuzu-wasteland
node tools/wasteland-set/plan.mjs plan.json
venv/bin/python tools/wasteland-set/build.py plan.json $SET --draft   # half a minute
venv/bin/python tools/wasteland-set/build.py plan.json $SET           # some minutes on four cores
venv/bin/python tools/wasteland-set/tiles.py $SET
venv/bin/python tools/wasteland-set/manifest.py $SET
```

`$SET` then holds `waste-town.glb` (a mesh for each piece of ground, `folk-<id>` for
whoever stands about, `foe-<id>-<piece>` for whoever comes up out of Boot Hill),
`waste-light.webp` (the light on the sand), `waste-tiles.webp`, and two pictures of
what is seen through the tear from its middle, half the way round and 135° up and down: `view-waste.webp`
and `view-lab.webp`. Those two are drawn from the finished set with the client's own
shaders; keep the old ones when only small things have moved. All of it is generated
and belongs to Kind Robots, so none of it is kept here; the headset checks each file
against `manifest.json` (`roomSet.ts`).

**Change the plan, or where somebody stands, and the town has to be built and
delivered again.** `plan.mjs` writes a mark of the plan into its file and the client
uses the town only when it matches (`packages/wasteland/set.ts`); otherwise the plainer
town of the plan stands. The tiles and the pictures fit any plan. Cover that can be
shot to pieces, and everything in `gulch.ts` that is not a part, can change freely.

The GLB is laid out as the city's is (`tools/superfamous-city/README.md`), and the
studio is the city's with another evening in it.
