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
