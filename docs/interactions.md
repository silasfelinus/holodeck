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

The protocol and socket tests are implemented in this slice. Desktop and XR
interaction controls, richer physical collision and real device tests are
not yet delivered.
