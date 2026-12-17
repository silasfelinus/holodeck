# Local room editor core (t-073)

This controller edits a private in-memory draft of an existing authorized
snapshot. It reuses the scene protocol, room role rules, catalog references
and existing conservative placement validation. Selection and bounded 32-step
undo/redo never mutate the supplied snapshot or persistent state.

The caller supplies already-authorized snapshots and current catalog
decisions, delivers new room snapshots through observe, and closes the
editor when identity or access is lost. Local checks do not replace server
authorization. A prepared edit uses the existing RevisionInput contract;
no transport is included. Only an exact next-revision receipt from the
authenticated actor clears the pending edit. Conflict or uncertain response
requires explicit discard/reload, not automatic replay or rebase.

t-006 retains authenticated location-backed create/edit, server persistence,
variant/restore integration, UI, and actual role/launch acceptance. This
package registers no routes, creates no rooms and writes no data.
