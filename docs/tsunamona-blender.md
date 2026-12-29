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

Next: register the private approved GLB in the existing catalog; drive its phase from
`BeachHearing` alongside the existing `SunsetDance` driver, with a short phrase blend.
Retain the procedural performer whenever the private GLB isn't available. Apply Reduced
Effects to joint deltas, not camera motion; reveal the change only after a normal-beach
view A/B and Quest frame-time check. This source-only pilot changes no runtime.
