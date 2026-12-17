# Modular style-kit bindings (t-068)

A versioned style kit describes eleven named visual slots, three material colors,
a screen-local 16:9 mount and bounded local tablet/left/right grip poses.
The manifestation still owns physical layout, world collision and actual screen
dimensions. The existing toolkit owns input, the media layer owns playback,
and Kind Robots owns avatar identity, asset entitlements and wardrobe choices.
No executable actions, permissions, URLs or private profile data belong in a kit.

The three Nexus Port authoring kits specify grimoire/adventurer, living
touchscreen/biotech, and datapad/neon streetwear equipment families.
All slots initially have null asset references: the names are generation
briefs, not catalog IDs, and the neutral offsets are not measured model fit.
The six original architecture/furnishing families remain separate from the
additional tablet, suit, gloves and mirror. Nothing counts as delivered art.

Bind an exact kit ID/revision to the existing manifestation. Resolve optional
equipment visuals only with fresh entitlement and measured slot compatibility
for the exact asset revision; missing or denied assets retain existing
procedural tablet/glove/screen visuals, no mirror model or unchanged avatar.
A themed suit needs explicit selection. The resolver never edits player data
or activates world geometry. For room architecture, use existing room/catalog
authorization and mesh/collision validation; do not substitute unvalidated
geometry as a visual fallback. A new kit can bind using the same data contract
without changes to semantic anchors or control code.

The initial implementation and synthetic fourth-kit fixture are contract
tests only. Real approved assets, actual renderer wiring, input/grip fit,
XR readability/performance and global wardrobe persistence remain unverified.
The screen mount is model-local metadata, not an independent media session.


## Measured equipment admission

The optional fitted visual resolver accepts an exact kit/slot/asset revision
and a trusted validation receipt for the verified artifact digest. It refuses
unknown fields, mismatched digests, wrong handedness, missing rig evidence,
or incompatible local mounts and interaction surfaces. Catalog entitlement
is still required before requesting a fit receipt; missing or invalid fit
keeps the existing fallback, and themed outfits remain opt-in.

Initial engineering budgets: 1 cm/3° mount tolerance, a 16:9 display within
2% and 1.5–6 m width, tablet surface 226 x 156 mm within 5%, and bounded
tablet/glove/suit envelopes. These are conservative v1 authored acceptance
limits, not measured human ergonomics. Mirror surface is portrait, 0.3–2.5 m
wide and 0.6–3.5 m high. Dimensions are normalized model-local metres; both surface diagonal and maximum projected planar area must fit the measured model envelope (with bounded numerical tolerance). A long thin model cannot pass simply because its diagonal is long enough. These rotation-independent bounds are necessary, not a proof of actual surface containment. Actual mesh, UV mapping, rig quality,
readability, performance and physical headset comfort remain separate checks.

Synthetic fixtures prove the admission logic only. The asset validator must
supply trustworthy measurements and digest binding from actual delivered
bytes before runtime use. No client-supplied receipt, generated asset,
catalog authorization, renderer activation, or wardrobe mutation is added.


## Local procedural equipment palette preview

The existing tracked tablet, clipboard and controller gloves now use the
registered authoring kit palette when explicitly selected in the flat
equipment control or XR Looks tab. Selection uses validated local data and
the same held-tool state and controller handlers; it changes only material
colors (clipboard uses trim, tablet and gloves use base, glove highlights use
accent). Existing interaction surface, grip transforms, comfort, text and
media controls are untouched. This is deliberately separate from a
manifestation switch or wardrobe save. No catalog model loading, asset fit
receipt, rig, shared state, automatic outfit or persisted preference implied.

The synthetic fourth kit uses the same palette registration code. Browser
emulator assertions inspect the applied material colors and confirm a
second client retains its own selection. Physical headset inspection and
themed mesh delivery remain required before real kit acceptance.

A successful fit lookup is followed by a fresh catalog entitlement check before
returning the optional visual reference. Revocation during measurement retains
the existing fallback; consumers must still reauthorize at actual asset load.
