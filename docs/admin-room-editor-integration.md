# Admin room editor — t-006 preparation

Waiting on t-002, t-004 and t-005. This is a source-audited design and
acceptance handoff, not room editor implementation or approval to deploy.
Holodeck source: 4743b3e9b7fa2aebb32b945228270c132a3e5a8b.

## Existing building blocks

Kind Robots `stores/holodeckStore.ts` already lists authorized active,
nonmature LOCATION Dreams, owns the Admin console's temporary room name
and selected location, and clears art on identity change. Its selected
Dream ID is not a room ID. Preserve these catalog and identity semantics.

Holodeck `packages/scene-protocol/index.ts` owns RoomDraft, Snapshot,
RevisionInput, parseDraft/parseScene/parseAccess and room UUID validation.
A snapshot contains revision, parentRevision, authoredBy and createdAt.
Scene has spawn pose, background/ambient, at most sixteen lights and
256 objects. Prop objects require versioned asset references; characters
require catalog IDs. Use these validators, not a second scene schema.

`apps/room-service/service.ts` and room-service.md describe the existing
private service: POST /rooms is an Admin creation operation; a room-bound
single-use ticket establishes the socket, snapshot/sync retrieves current
state, commit expects baseRevision, and restore produces a new revision.
Do not make an HTTP API call directly to the file store, invent a room list
endpoint, assume delete is supported, or expose an unrestricted service
URL input. First verify actual current service routes.

## Proposed editor slices

1. Read-only room list and current revision, filtered by current source
   identity and room membership. Reuse the existing authorized service;
   if listing/history is missing, add narrowly scoped server capability
   after claim, not a second database or unrestricted filesystem access.
2. Create from selected LOCATION Dream: new UUID, owner = authenticated
   Admin, explicit named variant, validated default spawn and environment.
   Show the server-returned revision rather than treating local draft as
   committed. Never replace another variant when saving a new room.
3. Edit a working copy of the authoritative snapshot. Explicit controls
   for position/rotation/scale, environment, collision and permitted
   interactions. Asset and character selectors use existing authorized
   references. Unsaved edits can be undone within this draft; no room-wide
   rollback to erase somebody else's edits.
4. Save via expected baseRevision; on conflict retain draft, fetch latest
   authoritative state, show changed fields and require explicit resolution.
   Version preview is read-only; restore is a deliberate new revision.
5. Launch with the existing membership/ticket path and current human
   session. No token in links, manually copied credentials or new
   credential store. On service failure keep the local draft and show
   unavailable; never report that it saved.

## Acceptance cases

- Create two named variants for one LOCATION; distinct UUIDs and histories.
- Unauthorized location, revoked asset/character, invalid transform,
  duplicate object IDs and nonnormalized quaternion fail without mutation.
- Admin owner/editor/viewer and revoked membership checks; no unauthorized
  listing, history reads, restore or launch.
- Concurrent edit conflict and scoped undo preserve other edits; restore
  creates revision N+1 and retains earlier history.
- Reload, reconnect and device change show committed revision; failed save
  retains unsaved changes. Verify actual source service integration using
  synthetic identities and temporary storage.
- Verify single-screen desktop/tablet layout, keyboard and pointer controls.
  Distinguish simulated XR from a physical Quest test.

Do not implement before the canonical task is ready and claimed.
