# Owner-local Familiar playback boundary

The tablet's cat (`catFamiliar.ts`) is the first familiar behind this seam. Its
resolver is the owner's own tap: the room service lists the cats in the 3D
libraries that account may open, the owner brings one out, and its SHA-256 is
pinned then, per account, in that browser. If the file behind it changes later,
it stays away until the owner taps again. The grant leaves `clip` out, which lets
the rig use every clip it has (`animalBody.ts`, `familiar-clips.ts`). No title,
id, picture or file of a private animal belongs in this repository; the tests use
a made-up one (`apps/client/tests/made-up-cat.ts`).

There are no household Familiar IDs enrolled. For those, this seam accepts at most an explicit owner avatar slot and a cat slot from an injected,
authenticated designation resolver. It is not a second model catalogue, does
not register assets, and intentionally has no default resolver or tablet card.

The integration must obtain the owner's current access through the existing
private model grant, pass an explicit Familiar destination and owner-only
audience, and supply the reviewed GLB digest and exact clip. The resolver must
not infer a designation from a title, type tag, a public URL or a model's mere
existence in the library: somebody has to choose it. An authorized model's original reference artwork is
not part of this contract.

Use two separate local ModelViewer instances, one per slot. Supply only
explicitly supported local floor/placement points; no XR safety boundary counts
as a wall or an authorized placement. Call context(undefined) on access loss or
sign-out, and update place/presentation/tracked spots on transitions. The seam
cancels stale work, removes the model and never restores an actor without an
explicit toggle. It does not send a shared scene command or move the player.
The digest and embedded-only rig check precede scene loading. The private
renderer accepts one exact playable clip, separate from any ordinary preview.

For an owner-authorized local rehearsal only, start the client Vite dev server
on loopback and run `tests/private-familiar-browser.mjs` with these variables:
`HOLODECK_PRIVATE_FAMILIAR_ORIGIN`, `HOLODECK_FAMILIAR_AVATAR_FILE`,
`HOLODECK_FAMILIAR_AVATAR_CLIP`, `HOLODECK_FAMILIAR_CAT_FILE`,
`HOLODECK_FAMILIAR_CAT_CLIP`, and optionally `HOLODECK_TEST_CHROMIUM`.
The two files are opened by a Chromium file input; the loopback server never
serves them. The synthetic owner result, bounded range responses and asset
denial in this fixture are not production account or tablet verification.
