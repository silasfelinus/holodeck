# Nuclear Sunset private Crabigail mount

The beach uses its existing procedural Crabigail unless an authenticated, connected
room member can browse the reviewed model in the private catalog. The runtime
never uses a public asset URL or a shared token.

For an authorized installation, enroll the reviewed 4,302,140-byte
`Crabigail-rigged.glb` in a non-mature model shelf using the existing catalog
provisioning workflow. Configure the client build with
`VITE_SUNSET_CRABIGAIL_LIBRARY` (library slug) and
`VITE_SUNSET_CRABIGAIL_ITEM` (the exact opaque 64-hex item ID).
These are identifiers, not access credentials. Do not put bearer tokens or
private file paths in client configuration. The existing catalog range reader
and reviewed SHA-256 check enforce actual bytes. The current room member's
access is checked on entry and every 30 seconds, and cleared on leaving,
room change or disconnection. Absent configuration or failure preserves
the procedural performer and Kaiju controls.

Before promotion: use the actual private catalog with a signed-in room member,
verify the dance and pilot transitions, sign out/re-enter and confirm fallback,
test a denied member and run the existing browser regression. Measure sustained
Quest frame time and memory with the rig, then compare to the fallback.
No deployment or catalog provisioning is implied by this change.
