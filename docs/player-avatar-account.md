# Private player avatar account bridge

The room service exposes POST `/account/avatar` to the configured trusted origins and authenticated Family/Admin human accounts. Send `{ action: 'load' }` or `{ action: 'save', update: { baseRevision, appearance } }`. A null appearance resets via Kind Robots. Kind Robots remains the sole persistent authority and supplies the private version/revision receipt; a stale update returns HTTP 409 and must be reloaded, not silently retried. The bridge never accepts another user ID, asset URL, room/peer ID or arbitrary path. The presence parser still projects only sanitized appearance colors; account revision never enters peer presence. Plain HTTP is restricted to loopback by the existing service listener; production requires TLS. No local second database, public release, rig catalog or editor is introduced. Synthetic tests exercise isolation, CAS, reset, malformed input and authorization; live production operation remains unverified.

## Browser/XR account transport

RoomConnection exposes a single private AvatarAccountClient to future editors.
It requires an active authenticated native room session, sends only the fixed
account endpoint, and neither stores the JWT nor passes it to an editor. Room
revision changes alone do not invalidate account requests. Disconnect, retry
or replacement invalidates the operation and discards late results; neither
load nor save is automatically replayed. One in-flight operation is allowed.
409 means reload before saving; transport failure or invalid save receipt
means the write outcome is unknown, so reload before attempting another save.
A cancelled write may still have committed upstream. Presence never carries
private account revision. No editor, asset picker or real wardrobe mesh is
introduced by this transport. Synthetic tests cover CAS, session replacement,
no automatic retry and malformed receipts; production remains unverified.
