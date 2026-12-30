# Private Crabigail rig

The existing reviewed GLB has one embedded JPEG, one material, 7,814 triangles,
33 bones and three authored 8-second clips: Idle, Hula and Phrase Flourish.
The browser samples them from Nuclear Sunset's existing beat and phrase clock,
with quieter movement under Reduced Effects. It has no own player or clock.
Kaiju Dance and Brawl retain the existing responsive procedural body while
Crabigail is piloted; the authored performance returns on release.

No asset is checked in, exposed publicly, or looked up by filename.
The exact private GLB must first be enrolled in a restricted model library.
Call SunsetBeach.selectPrivateCrabigail with the currently authorized model
grant, and call it with null immediately on grant loss. Merely merging the
adapter does not mount the asset in production: there is no catalog enrollment
or production call site in this patch. Guests, refused requests and missing
or replaced bytes keep the same procedural actor.

For an isolated actual browser test, from apps/client run
node tests/crabigail-fixture.mjs <local-private-glb>. The test intercepts the
existing authenticated read route; it never serves the GLB on a public URL.
Physical headset performance and private release are separate.
