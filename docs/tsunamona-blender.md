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

Production intentionally has no catalog selection caller yet. Enroll the exact
217,852-byte pilot in the existing restricted model library and retain its opaque
library/item IDs. The runtime must pass the current eligible room's existing
media access and the matching catalog item when entering the beach, and pass
`null` on room/account change or loss of that grant. Never pass a global shared
token, filename match, or public fallback URL. The public room-set loader is not
suitable. Visual playtesting and physical Quest frame-time checks remain separate.
