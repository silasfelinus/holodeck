# Spatial manifestations v1 (t-064)

The logical room and its Kind Robots location, authorization, source sessions and saves remain authoritative. This additive contract does not change the existing v1 room snapshot or activate a new runtime.

- A manifestation is versioned by logical room UUID, manifestation ID and positive revision. Its existing Scene contains transforms, architecture/prop references, lights and ambient intensity. A style-kit reference is a versioned data binding, not an asset grant.
- Each hub has exactly one primary anchor for travel, workstation, social seating, exhibit, settings/exit, large screen, avatar mirror and tablet. Each anchor is an approach pose, not a visual mesh or an executable command.
- Navigation volumes and static obstacles are authored axis-aligned bounds. Spawn, fallback and primary anchor poses require floor support and a 0.35 m horizontal / 1.8 m vertical clearance envelope. This is a conservative static check, not mesh collision verification or a connectivity/pathfinding guarantee. Authors must separately validate actual collision geometry and reachable paths.
- Catalog references are validated structurally using the existing scene parser. The caller must authorize every asset revision using the existing authenticated catalog. Character references, style-kit contents, media rights and current room membership remain checks of their owning authorities.
- An authoritative instance binding includes logical room, instance ID, room revision and manifestation ID/revision. Stale or mismatched reconnect observations fail closed. A personal appearance preference is not a server instance binding; never reinterpret coordinates from another layout.
- Future integration must revalidate all references, resolve actual collision and safe routes, retain the current scene if loading fails, use coordinated revisions for shared transitions, and not create a second state authority. Ambient audio must use the existing authorized media system, not a free-form URL or a new stream.

This slice supplies validation and tests only. Runtime storage, migration, authorization wiring, real asset delivery, authored layouts and headset acceptance are not claimed.


## Transition preparation

The server-side preparation contract accepts a semantic destination, never a
client's old coordinates. Private switches require a different instance ID
and only the requesting participant; shared switches require the same
instance with the next revision, exact current membership, non-overlapping
arrivals and explicit authorization for everyone. Each participant's catalog
access is checked. Destination readiness is a required server callback for
real geometry, capacity and occupancy; placeholder clearance is not proof.

The result is a proposed plan, not a ticket, mutation or new authority.
The existing room service must serialize preparation/commit with its
authoritative instance lifecycle, reserve the destination and perform fresh
authorization at commit. Failed preparation must leave the original room,
avatar, source save, media consent and participant state untouched. No
shared instance migration, persistent store, renderer switching, real
mesh collision or physical headset proof is delivered in this slice.


## Persisted authoring revisions

The existing SceneStore now publishes immutable manifestation revisions under the
logical room's storage directory, using the same complete-file exclusive
publication primitive. The room service exposes authenticated POST
/rooms/:roomId/manifestation-publish with {baseRoomRevision, manifestation}
and /rooms/:roomId/manifestation-read with {id, revision}. Both serialize
with normal room operations and refresh identity and current ACL. Only owners
and editors publish; readers need current membership and catalog access to
both the base room and requested layout, including characters. A stale room
revision or duplicate manifestation revision is rejected. Layout publication
does not change the native snapshot, active instance, player poses or saves.
A style-kit ID/revision is not a catalog grant; equipment assets must be
authorized separately before activation. The service assumes its existing
single authoritative process and trusted local storage; this is not a
cross-process transaction across room ACL and manifestation files.
Active binding persistence, actual switching and geometry verification remain.


## Saved layout discovery and inspection

The existing authorized room service exposes POST manifestation-list and
manifestation-preview under the room. Listing returns latest authorized
manifestation IDs, revisions and kit IDs only, without author IDs or paths.
It is bounded to 64 layout directories and refuses corrupt history. Preview
requires the current room revision and exact saved manifestation revision.
Both use current room ACL and existing catalog authorization, with no tickets,
activation, identity transfer or shared presence changes.

The connected flat client can discover saved layouts, select one and inspect
its top-down authored navigation, obstacle bounds and semantic arrival
positions. This is a private schematic, not a rendering of imported assets
or an XR teleport. Closing the panel, losing connection or receiving a new
room revision invalidates the preview; stale in-flight responses cannot
replace it. No separate credential store. The native room and its media,
voice, avatar, game and interaction state remain unchanged.


## Atomic instance lifecycle building block

The room-service internal ManifestationInstances helper now owns an in-memory
layout/arrival roster for one logical room. It calls the existing semantic
transition preparation, requires existing room and complete target catalog
authorization (including character and style dependencies), and requires a
trusted destination readiness check. It publishes the entire replacement
roster and binding synchronously after comparing the captured generation.
Private transitions create a distinct instance and leave other members in
the original layout; shared transitions replace all arrivals together.
Concurrent transitions or membership changes reject rather than partially
apply. Failed preparation leaves the original roster unchanged.

This is not a live routing authority yet: the existing service must adopt the
helper under its room serializer, bind each socket and reconnect to exactly
one current instance, isolate all presence/chat/media/interaction paths,
reserve verified geometry, and provide current ACL/catalog checks. It assumes
one logical participant per actor; duplicate active sockets need an explicit
policy. State is process-local, not a persistent binding or save. No activation
endpoint, mesh collision claim, teleport or physical headset evidence.


## Shared binding recovery receipt

SceneStore can persist the shared instance binding separately from native room
snapshots and authored manifestation history. The owner-only internal write
requires the current room revision, expected journal generation and exact
saved layout; subsequent records preserve instance identity and increment the
instance revision. Reuses the exclusive complete-file publication primitive.
Recovery rechecks current room ACL and full target catalog references. A changed
base room revision requires explicit owner revalidation before recovery, rather
than silently restoring the old binding. Records contain no participants,
poses, private preferences, credentials or media state. Corrupt/gapped history
fails closed, and the journal is bounded to 4096 records.

No public endpoint or automatic activation: the existing authority must call
this only after complete participant consent, style/asset validation and geometry
reservation, and coordinate durable publication with its live roster under the
room serializer. Recovery starts with empty membership and fresh joins; it does
not resurrect sessions. Cross-process ACL atomicity, power-loss directory
flush, compaction, live socket routing and physical verification remain open.


## Private manifestation socket admission

The existing authenticated room service can issue a single-use ticket from
POST /rooms/:roomId/manifestation-ticket with the exact saved layout ID,
revision and baseRoomRevision. The socket's join consumes that ticket and
rechecks current room membership and all target catalog references. Its
server-generated ephemeral instance ID and dedicated
manifestation-preview-snapshot frame cannot be confused with native room
snapshots. Only read-only sync is supported; previews never enter native
presence, chat, voice, media or mutation routing. Heartbeat revalidates the
pinned layout and closes the socket on changed room revision or denied access.
No client UI uses this endpoint yet. It is an isolated admission foundation,
not full manifestation activation, shared migration, or geometry reservation.


The saved-layout panel now uses the authenticated private preview ticket and
socket for its schematic, rather than relying on a one-shot HTTP response.
It validates the exact requested room, revision, manifestation and style kit
before displaying the map, and keeps the native room connection independent.
Closing the panel, changing selection, losing the native connection or a
room revision invalidates the private socket and clears the map; a server
closure also clears it. Reopening obtains a fresh instance. No automatic
retry, credentials in URLs, shared interaction, 3D asset loading or headset
locomotion. Browser assertions cover the distinct instance IDs and cleanup.

## Authorized saved-layout 3D inspection

The saved-layout panel now offers an explicit, private 3D inspection view of the
authenticated manifestation frame. Uses Babylon with right-handed coordinates,
authored lights, navigation floor overlays, obstacle envelopes, semantic station
markers and unit-box transform placeholders for scene objects. The station
selector focuses the orbit camera and highlights the corresponding authored
position. Overview resets the camera. No fixture substitution, asset fetching,
teleportation, collision claims, shared scene mutation or XR activation.
The lazy-loaded renderer exists only while requested; panel close, revision
change, preview loss or page exit disposes its engine and scene. The schematic
remains available on WebGL failure. Browser tests cover actual rendered frames,
station selection, metadata counts and cleanup. Physical headset and generated
mesh acceptance remain separate.

## Private authored-volume walk preview

Explicit walk mode inside the authenticated 3D preview uses a local camera at
1.6 m eye height. WASD, arrows and discrete accessible movement buttons share
bounded horizontal motion. The 0.35 m radius / 1.8 m player envelope must
remain inside overlapping eroded authored navigation volumes for the entire
step, with a swept expanded-obstacle check. No stepping between elevations or
moving through disconnected floor gaps. Selecting an already validated arrival
station resets this private camera; overview returns to orbit. No pose is sent
to the room, and no imported-mesh collision, XR locomotion or shared migration
is claimed. Losing the authorized preview disposes this camera and input.

## Explicit consent at shared roster publication

The in-memory lifecycle requires the owning authority to supply a synchronous,
read-only consent check for each actor against the exact proposed source,
destination revisions and all arrival poses. It runs after asynchronous
geometry and access preparation and immediately before atomic publication;
missing or revoked consent rejects the entire shared change. Private
transitions do not consult peer consent. Callback data is cloned, and the
generation is rechecked after consent evaluation. The authority must serialize
consent changes with room mutations and maintain actual authenticated,
revision-bound consent records. This is a fail-closed integration contract,
not a consent UI, persistent consent store, shared socket migration or live
activation.
