# Owner-local Familiar playback boundary

Midnight is not behind this seam. He is the same cat for everybody, so his file
may sit in any 3D library the account can read, shared or not: `Midnight Cat.glb`,
looked for in the 3D assets library (`kindrobots/3d-assets`) first. `midnight.ts`
pins its size and SHA-256, and another file under that name is refused. The
tablet's arrows go from him to the owner's own cats and back, and a library cat
still comes only through everything below.

The library cat (`catFamiliar.ts`) is the first familiar behind this seam. Its
resolver is the owner's own tap, kept by `catKeeper.ts`:

- It captures the signed-in account once, and asks everything with that sign-in.
  An answer that arrives after the sign-in changed belongs to nobody.
- It looks in 3D libraries the server marks `adminOnly` for that account. Being
  able to read a shared library is not enough. An account that has such a
  library here also gets the cats in 3D assets, where its owner installs models
  ([model installs](https://github.com/silasfelinus/conductor/blob/main/ops/home-server/MODEL-INSTALLS.md)).
- The file's SHA-256 is pinned on the first tap, per account, in that browser. A
  file that changed later stays away until the owner taps again.
- The library is asked again once the file is here, and every minute while the
  cat is out. Signing out, another account, a dropped connection or access that
  was taken away removes cat, list, file and picture at once. Only a new tap
  brings one out again.

`test/cat-keeper.test.ts` holds it to this with two made-up accounts. The grant
leaves `clip` out, which lets the rig use every clip it has (`animalBody.ts`,
`familiar-clips.ts`). No title, id, picture or file of a private animal belongs
in this repository; the tests use a made-up one
(`apps/client/tests/made-up-cat.ts`).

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
