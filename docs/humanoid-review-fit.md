# Offline humanoid rig review pilot

This operator-assisted tool fits a first-party 17-bone skeleton to a **single
untextured, connected, unrigged humanoid** in neutral A or T pose. Garment colors
may be separate materials on that same surface. It is not an auto-rigger for
arbitrary meshes, a separate wardrobe fitter, an Animator Studio route, an
Unreal Vault importer, or a public publishing tool. No third-party template,
paid service, remote lookup, or account grant is used.

## Operator run on Blender 4.5

Supply an ordinary local self-contained GLB v2 (at most 16 MiB, 40k source
vertices, 60k source triangles), centered upright in meters, and a reviewed
landmark JSON. Coordinates use Blender's **imported** coordinates (X sideways,
+X the mannequin's left; Y depth; Z up), not glTF's raw Y-up coordinates.
Choose pose A or T and provide all distinct points. Schema:

- `schemaVersion`: integer 1; `space`: `blender-z-up-meters`; `pose`: `A` or `T`.
- `landmarks`: `pelvis`, `neck`, `head`; plus `hip`, `knee`, `ankle`, `toe`,
  `shoulder`, `elbow`, `wrist`, and `hand` each with a `.L` and `.R` suffix.
  Each is a finite three-number array in meters. The fixture source shows
  complete known-good synthetic landmark specimens.

Run from the checkout with a new review-directory path **outside Git**, inside
an already private local parent; on Windows use full ordinary paths (not short
aliases, share paths or junctions). The tool intentionally does not inherit
privacy permissions from any app or change file ACLs on your behalf.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/blender/humanoid_review_fit.py -- 'C:\PrivateReview\source.glb' 'C:\PrivateReview\landmarks.json' 'C:\PrivateReview\new-candidate'
```

On success the directory contains a new fitted `candidate.glb` and a
`receipt.json` identifying the exact input, landmarks and candidate by SHA-256;
it includes Blender version, influence limit, normalized-weight error, and
measured post-reimport elbow/knee deformation. The source is untouched.
Failure does not publish a candidate directory. Inspect actual shoulder, hip,
elbow and knee deformation before accepting this as anything more than a
private review candidate. The maximum displacements show that vertices move;
they do not prove an attractive gait, correct weighting everywhere, animation
retargeting, face/hand rigs, Quest performance or production readiness.

The parser rejects external/data URIs, extensions, textures, existing
animations/skins, unsupported primitives, multi-body/loose geometry, invalid or
contradictory landmarks, and validation failures. A tightly fused or malformed
but superficially valid body can still need a manual cleanup; never bypass review.
There is no network/API intake and this has not been hardened to accept
untrusted third-party files on a web service.

## Synthetic verification

```powershell
& 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python test/humanoid-review-fit-blender.py
```

The manual fixture creates two clothed procedural mannequins with no likeness
data in a temporary directory. It fits A and T poses, checks the exported
reimports for the skin, normalized weights, preserved garment materials and
actual posed vertex motion, and tests rejection of repeated landmarks,
detached geometry and an external URI. It needs an installed local Blender;
it is not added to automatic CI. No generated files are committed.
