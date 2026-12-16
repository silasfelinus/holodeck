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
