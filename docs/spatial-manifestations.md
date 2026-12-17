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
