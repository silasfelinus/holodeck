# Unreal World Builder bridge (m12 / t-098)

This is the private authoring adapter, not a new project, runtime, asset
catalog or room authority. Do not create another .uproject. The CinemAI
vault project referenced in unreal-import.md is not evidence of the
owner's existing Holodeck authoring project's location.

## Host discovery

If the project path is unknown, first run bounded, read-only discovery on
Ferngrotto from the Holodeck checkout. For example, search likely project
folders (not an entire disk):

```powershell
node tools/unreal-world-builder-preflight.mjs --discover 'D:\code' 'E:\UE' "$env:USERPROFILE\Documents\Unreal Projects"
```

Discovery lists existing .uproject files, prioritizing names containing
Holodeck. It never selects one, opens Unreal, follows nested directory links,
or modifies a project. It skips generated/cache/content folders and stops
at project roots. The default depth is four and directory budget is 2,000;
`limitReached` means the search is incomplete. Empty results are not proof
that a project does not exist. Confirm the correct existing authoring
project rather than substituting CinemAI, a project copy or the vault.

The read-only preflight accepts the exact existing Holodeck .uproject
and installed UnrealEditor.exe (or UnrealEditor-Cmd.exe) as arguments:

```
node tools/unreal-world-builder-preflight.mjs EXISTING_UPROJECT EXISTING_EDITOR_EXE
```

It reports the resolved project and editor, actual Build.version, project
association, declared plugins and current source/content/config roots.
Keep the report private; it contains machine paths. It does not launch
Unreal, modify settings, enable plugins or inspect actual loaded plugins.
Ferngrotto discovery and in-editor plugin verification are still outstanding.
Do not infer the Holodeck project path from the asset vault.

## Versioned authoring envelope

packages/scene-protocol/unreal-bridge.ts adapts authorized Snapshot and
optional Manifestation values to an editor-coordinate envelope. It uses the
existing parsers and returns either a RevisionInput candidate or the next
Manifestation candidate, never a new room store. Room identity and base
revision, manifestation identity/revision, and a SHA-256 of canonical sorted
JSON of the parsed source records pin the edit to its exact base. A hash is
not an authorization credential. Stage against a fresh authorized source;
commit through the existing SceneStore CAS and existing service authorization.
No ACL, owner or location changes can originate from the editor envelope.

Engine-neutral scene: right-handed metres, +Y up, -Z forward for this
adapter. Unreal: left-handed cm, +X forward, +Y right, +Z up. Position maps
(x,y,z) to (-100z,100x,100y); XYZW quaternion to (z,-x,-y,w);
scale to (z,x,y). The inverse maps back. AABBs reorder minima/maxima after
basis changes. Existing scene objects have world-space transforms, not local
TRS; the editor must read actor world transforms when exporting nested actors.
Attachment parent IDs and bounded opaque JSON are carried only in a private
editor sidecar, with cycle/identity checks. Arbitrary UE metadata is inert,
not runtime behavior. Persisting the sidecar across published revisions and
applying attachment operations in Unreal belong to later tasks. Unsupported
runtime features must be preview proxies, not silently flattened.

The fixture uses a cinema-themed scene and existing large-screen/travel
capabilities; it tests spatial metadata only, not media playback or portal
activation. Existing manifestation safety checks apply to edited anchor,
spawn, navigation and obstacle geometry. Only existing semantic capabilities
are recognized. A room without a manifestation does not gain extra anchors.

## Next dependent slices

- t-099: authenticated open/refresh of authorized rooms, idempotent actor
  reconciliation and catalog-backed preview proxies in the existing project.
- t-100: use the existing vault exporter, private delivery and entitlement
  ledger for reusable GLBs; no flattened whole-level export. Reuse unchanged
  asset revisions by verified content digest. Server-side rights and asset
  checks are mandatory; unknown or UE-only assets stay held. Stage a diff,
  then publish via the existing room service with revision conflict/restore.
- t-101: dockable Editor Utility Widget and semantic authoring components,
  using the same room service and catalog and the current cinema media controls.
- t-102: furnished cinema acceptance: place a compatible catalog chair,
  screen and return portal; open, publish, return to the hub, move the chair,
  republish; run three real round trips plus physical Quest checks. Existing
  runtime media/portal handlers, not arbitrary UE Blueprint execution.

No live runtime, asset export, host inventory, widget, service endpoint,
deployment or physical headset verification is claimed by this adapter.
