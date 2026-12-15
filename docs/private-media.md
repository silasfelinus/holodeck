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
