# Tsunamona Blender pilot

Run Blender 4.5 headless with the authoring script and a private output directory outside Git:

```powershell
blender --background --python-exit-code 1 --python scripts/blender/tsunamona.py -- <private-output-dir>
```

This original untextured silhouette blockout has four independently articulated arms, a
coral crown, and high-contrast hands. The GLB is Y-up (Blender Z-up); the armature
origin is the shoreline anchor. Four contiguous regions start at Blender frames
1, 49, 97 and 145 (quiet, mellow, beat, section). The 24 FPS authoring clock represents
120 BPM, four beats per region; these are rehearsal poses, not another music engine.

The local integration test uses the actual Nuclear Sunset entry at its default arrival
camera with synthetic dance clock values. From `apps/client`, run
`node tests/tsunamona-fixture.mjs <private-output-dir>/tsunamona.glb`
with Chrome installed. The GLB is passed directly into the test page, not served
or embedded. It blocks nonlocalhost browser requests.

`SunsetBeach.installTsunamona` accepts only already-authorized bytes. The
procedural performer remains visible unless the bounded, self-contained GLB
successfully loads and validates. The rig samples the existing beach beat clock;
the section blends across the existing figure transition, and Reduced Effects
scales down joint movement without moving the camera. While a visitor controls
Tsunamona in Kaiju Dance, the existing procedural body continues to mirror their
inputs; the rig resumes after control is released.

Production intentionally has no caller yet. Enroll this exact approved GLB only
through the existing private catalog and per-visitor authorization mechanism
before supplying it to the method. The public room-set loader is not suitable. Do not ship it to unauthorized beach guests.
Human visual comparison and physical Quest frame-time checks remain separate.
