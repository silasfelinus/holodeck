# Shared object interaction protocol

Only owner/editor may acquire a five-second lease for an object whose
interaction is move. Send hold with objectId and baseRevision; the server
returns held with the revision and expiry. Competing holders receive conflict.
Move requires the same connection's live lease, current baseRevision, objectId
and finite position. It changes only the object's position in a new durable
scene revision, using existing catalog and ACL validation. Collidable
placement is conservatively checked against other collidable proxy volumes;
no swept physics, arbitrary mesh collision or avatar collision is claimed.
Release with objectId cancels that connection's lease. Disconnect, expiry
and any committed scene revision invalidate leases. General scene edits
remain authorized editor operations and invalidate outstanding leases.
Viewer moves are forbidden. No client-supplied actor or room ID is accepted.

Desktop/touch users select a movable proxy and nudge it one meter on either
horizontal axis, or pick the proxy and then the floor. The shared Babylon
pointer-pick path also handles XR selection; selection glows teal. Placement
keeps object height and uses quarter-meter floor snapping. Each command
acquires a revision-scoped lease, submits the move, and waits for an
authoritative snapshot. The client never predicts durable placement. An
interaction-specific denial does not disconnect an otherwise authorized
viewer; membership/catalog authorization failures still fail closed.
The desktop browser smoke test covers owner movement, viewer denial and
shared revision propagation. Direct immersive controller picking, richer
physical collision and real device tests still require evidence.

Immersive placement consumes the native WebXR select event and derives a world
ray from the associated tracked controller, ignoring duplicate simulated
mouse picks in VR. The same selection/placement function serves desktop and
headset; thumbstick locomotion remains independent. The pinned IWER browser
scenario drives the physical-equivalent trigger and verifies the committed
coordinates through a second socket. This does not establish real-headset
comfort or arbitrary mesh collision.
