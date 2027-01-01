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
with Chrome installed. The fixture supplies the GLB through a mocked response to the existing authenticated
media reader, not a static URL. It blocks nonlocalhost browser requests and exercises
403, changed digest, revoked access, delayed responses, and Kaiju control fallback.

`SunsetBeach.selectPrivateTsunamona` uses the existing bearer-authorized media
range reader and accepts only the exact size and SHA-256 of the reviewed prototype. The
procedural performer remains visible unless the bounded, self-contained GLB
successfully loads and validates. The rig samples the existing beach beat clock;
the section blends across the existing figure transition, and Reduced Effects
scales down joint movement without moving the camera. While a visitor controls
Tsunamona in Kaiju Dance, the existing procedural body continues to mirror their
inputs; the rig resumes after control is released.

Production uses the same authenticated mount controller as Crabigail. Enroll the exact
217,852-byte reviewed pilot in the existing restricted, non-mature model library.
Configure the client build with `VITE_SUNSET_TSUNAMONA_LIBRARY` (library slug) and
`VITE_SUNSET_TSUNAMONA_ITEM` (opaque 64-hex catalog item ID). Configuration names
identifiers, never credentials or a URL. The runtime verifies the current member's
catalog shelf and exact item on beach entry and every 30 seconds; on exit, room or
account change, or grant loss it restores the procedural body. The existing pilot
loader checks the exact reviewed size and SHA-256 after authenticated range reads.
An absent or invalid setting keeps the fallback. Crabigail and Tsunamona mount
independently, so denial of one model does not disable the other.

Private enrollment, configured live browser verification and physical Quest
frame-time checks remain separate; this code does not publish or deploy the asset.
