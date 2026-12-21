# Endless Gallery timeline core

The Infinite Gallery's screen engine and Wall of Wonders build on this timeline: see [infinite-gallery.md](infinite-gallery.md). Its frame limit is now 256 (it was 12) and its shortest dwell 3 seconds.

The first gallery slice is intentionally independent of the cinema renderer. A deterministic shuffle bag uses only opaque catalog references, independent frame deadlines (default 30–120 seconds), pin, pause/resume, manual next, reshuffle and static mode. Snapshots are defensive copies; no raw paths, credentials, URLs or pixels are stored. Empty and undersized sets work, and a fresh selection clears revoked references even while paused or pinned. A sleeping client advances each due frame at most once per tick.

The catalog adapter accepts one to eight explicit folder IDs and recursive flags, reuses the existing authorized image browse on every page, pins library revisions, deduplicates overlap and rejects sets above 4,000 images or 80 pages. A reference is never an entitlement: each eventual display must acquire a fresh authorized playback grant and renew/revoke through existing media delivery. This is not yet a public endpoint, persisted folderset, rendered walkable room, or shared authoritative timeline. Those follow as separate implementation slices.

## Saved foldersets

Authenticated HTTPS GET/POST `/media/gallery-foldersets` stores account-scoped named sets of opaque folder IDs, recursive flags and dwell/static preferences in the existing private service storage root. Eight sets and 32 total folder references per account, revision-checked atomic writes, one owner process. Each load/save rechecks folder authorization through the existing catalog, hides entire denied sets (including names), and preserves hidden entries when saving visible sets. No paths, credentials, images or grants are stored. The UI and authoritative room activation are separate slices; activation must still call authorizedGalleryImages and fresh playback grants.
