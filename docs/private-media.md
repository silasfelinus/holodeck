# Private media catalog (partial t-026)

The default Alexandria library descriptors are Music (/mnt/user/pc/music),
General media (/mnt/user/pc), and Personal media (/mnt/user/personal).
They are suggestions for administrator-controlled provisioning, not automatic
mounts or scans. Additional directories are supported by the same server-owned
configuration. The caller must map these Linux paths to approved read-only
service directories on Ferngrotto. Do not pass raw paths from a browser.

The catalog foundation reuses the human Kind Robots identity adapter for every
browse operation, verifies explicit per-library user IDs even for Admins, and
reauthenticates after scanning. Only explicitly reviewed general media roots
can be browsed in this slice: unknown or mature roots remain restricted until
a verified maturity authorization contract exists. Overlapping roots are
partitioned: an ancestor cannot enumerate a separately configured descendant,
even when that descendant is disabled. Symlinks/junctions, multiply-linked
files, hidden/config directories and nonallowlisted extensions are excluded.
Metadata pages use keyed opaque item/folder IDs, with a server-supplied stable
ID key; no filesystem paths are returned. Bounds limit entries, depth, media
size, page size and simultaneous scans. This first implementation scans on
demand, not a permanent index; an incremental index and revision-stable paging
are needed for a large library. It is not wired to HTTP or streaming yet.

Only extensions and file sizes are checked here, not actual media codecs or
image content. A production source adapter must validate file signatures,
stream the same securely opened handle with range limits and reauthorization,
and address filesystem race conditions with read-only service mounts and
trusted directory ownership. No active HTML/SVG, arbitrary URLs, public
directory serving, live data scans or filesystem ACL changes. Plex remains
an optional metadata integration, not a prerequisite. Use synthetic fixtures
only in CI. Actual access to Alexandria, mature content policy, authenticated
streaming, indexing and share authorization remain to be verified.


## Bounded media delivery (second slice)

Optional room-service injection of a provisioned PrivateMediaCatalog enables
authenticated GET /media/libraries, /media/libraries/{id}/items and /folders,
and /media/libraries/{id}/items/{opaque-id}/content. Existing origin checks,
human bearer authentication and per-library authorization apply. Range
responses use one bounded 4 MiB chunk, correct 206 and Content-Range, no
multipart or unbounded file reads; large files require Range. No tokens in
URLs, public mount or content caching. Four concurrent media requests are
allowed. The content adapter uses a short-lived, single-root lookup cache
(15 seconds), not a durable index. It checks the selected file identity,
canonical containment and signature on the opened descriptor, then
reauthenticates before returning data. Read-only mounts and trusted parent
directory ownership remain mandatory; path checks are not a substitute for
OS-level protection against concurrent filesystem mutation. Signature
recognition is not full codec validation. Browser playback transport
(e.g. authorized short-lived grants or a compatible range-fetch adapter),
maturity policy, incremental indexing, Admin provisioning, and actual
Alexandria/service-account access remain pending. Production startup does
not instantiate this catalog yet; no real source scanned or served.


## Browser-native playback sessions

On the optional HTTPS room service, authenticated POST to
/media/libraries/{id}/items/{opaque-id}/playback returns a random session
locator, MIME type and five-minute expiration. A separate random proof is
set only as a Secure, HttpOnly, SameSite=Strict cookie scoped to that exact
session path. The locator alone cannot play media. No human bearer or cookie
proof in URLs, logs, local storage or persisted state. The server binds the
session to the original trusted Origin, human identity, library, item and
file version; checks access before sending headers and every 4 MiB chunk;
and honors native full/single-range GET and HEAD with bounded writes.
Authenticated POST to the session's /renew or /revoke path with the scoped
cookie renews or ends it. Renewal rotates the proof and requires the same
human identity and current item authorization. Logout/disconnect integration
must call close; expiry and service restart fail closed. No public playback.

Browser elements must use crossOrigin = 'use-credentials' before src, and
the client must fetch session controls with credentials: 'include'. Serve
the client and media service as distinct trusted HTTPS origins on the same
site (the existing browser fixture uses 127.0.0.1 on distinct HTTPS ports).
Cross-site cookie blocking is intentionally not bypassed. The standalone
MediaPlayback client helper exposes open/renew/close; actual player UI and
automatic renewal/cleanup on disconnect remain t-027 work. A long request
may terminate on revocation, expiration or changed file; client must
reacquire/retry through authorized controls, never fall back to raw URLs.
Production startup still does not instantiate the catalog. No actual
Alexandria access, real codec compatibility or physical XR playback claimed.


## Revisioned folder and item snapshots

The catalog keeps up to four authorized root metadata snapshots in memory,
with an aggregate visited-entry budget (default 250,000, configurable to
500,000) and a default 60-second TTL. Only one directory refresh runs at
once; simultaneous requests for that root coalesce. The least recently used
root is evicted when the aggregate budget is reached. Failed refreshes do
not expose stale data. Item byte reads use constant-time opaque-ID lookup,
then retain the previous path/file identity, signature and authorization
checks. A replacement detected while reading invalidates the root snapshot.

Item and folder pages include a deterministic opaque revision. Pass it on
subsequent pages; if the refreshed tree differs, the service returns 409
index-changed and the client must start pagination again. Folder results
have parentId (null at root). Item queries support kind, folderId, recursive
(true/false), and a bounded case-insensitive filename query. The API accepts
IDs, not raw paths; restricted nested roots are excluded before indexing.

This is bounded in-process snapshot indexing, not a durable incremental
filesystem index: expired snapshots are rebuilt by walking the tree.
Actual large-library scan time and memory on Alexandria remain unmeasured.
Metadata may lag a filesystem change until the next refresh; content reads
still validate the selected file and current authorization. No production
startup provisioning or real directory scan is performed.


## Adult catalog and room isolation

Reviewed ordinary movies and music can still be presented in a room, regardless
of film rating. Holodeck does not infer adult content from an R rating. An
explicit adult shelf or a legacy shelf with an adult identifier stays private:
it cannot be shared by Watch Together or Soundscape, including to another
connection signed into the owner account. This rule covers catalog-driven
presentation, not an owner separately using desktop screen sharing.

Before updating an installation that uses adult shelves, the operator can
designate exactly one owner with the top-level integer `adultOwnerUserId` in
the existing server-only media JSON. This never grants access by itself: the
account also needs the shelf's existing allowlist, active authenticated admin
status, and the stored Kind Robots mature opt-in. A missing owner keeps adult
shelves closed even for the only administrator in a legacy allowlist; it does
not affect approved ordinary shelves. Do not add a generic admin or family
account as an automatic fallback. If a legacy adult shelf contains ordinary
films, review its inventory and move or reclassify it separately; do not
weaken the adult gate.

## Operator-provisioned startup

The room service now accepts two optional environment settings:
HOLODECK_MEDIA_CONFIG (absolute path to a version-1 JSON configuration) and
HOLODECK_MEDIA_ID_KEY_FILE (absolute path to an operator-provisioned 32-byte
binary ID key). Both must be present together, with trusted TLS configured;
otherwise startup fails closed. Without either setting, media stays disabled.
No mounts are created and no keys are generated by startup. Keep both files
outside all media roots, and the room snapshot directory separate from media.
Example schema, with deliberately non-live placeholder paths:

```json
{
  "schemaVersion": 1,
  "roots": [
    {
      "id": "music",
      "label": "Music",
      "root": "<approved absolute read-only music directory on Ferngrotto>",
      "enabled": false,
      "allowedUserIds": [],
      "classification": "restricted",
      "kinds": ["audio"]
    }
  ]
}
```

Additional roots (including the pc/personal defaults and custom directories)
follow the same schema. Map to the actual authorized read-only shares, not
unverified paths; explicitly configure descendant roots to partition overlapping
access. Only operator-reviewed general media can be enabled; unknown/mature
sources remain restricted. No browser-side raw path configuration. Optional
maxEntries, maxDepth, snapshotMs and maxCachedEntries control index budgets.
The startup path validates configuration and root identities but does not walk
the library until an authenticated browse/read request. Actual host ACLs,
read-only mount evidence and a mature-content policy remain unverified.
