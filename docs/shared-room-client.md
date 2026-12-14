# Shared desktop and XR room client (t-007)

The existing local Threshold remains available without credentials. Expand
Join private room, enter the trusted room-service origin, a room UUID and a
current human Kind Robots session token. The form is a private development
entry point, not a new login or a production token handoff. Enter a token
only for your own trusted service. The client requests a room-scoped single-use
ticket and connects to the authenticated WebSocket; no credentials in URLs,
storage or logs. Kind Robots Admin launch integration is downstream t-006.

Desktop and WebXR use the same validated scene manifest. Reflect the protocol's
right-handed Z axis and quaternion X/Y into Babylon's left-handed coordinate
system. Full scene revisions replace local objects, lights and environment;
duplicate/older revisions are ignored, cross-room or malformed snapshots
are rejected. The initial scene uses the authored spawn; later revisions
do not teleport the viewer. Local primitive proxies honestly indicate
unavailable character/prop meshes, never fetch unapproved URLs. Authorized
asset loading belongs to the 3D catalog/production tasks.

WASD/arrows, drag, held touch forward/back, 30-degree turn buttons and
gentle/standard desktop speed are available. XR uses controller teleport
and 30-degree snap rotation; physical Quest comfort remains unverified.
Disconnect clears the private scene and exits immersive VR if active.
A bounded retry with a fresh ticket restores the latest snapshot after restart;
denied access requires a fresh join. Leaving clears credentials and restores
the offline demo. No raw poses or presence are transmitted (t-008).

CI's isolated HTTPS/WSS browser test exercises desktop and emulated Quest
against the actual room service with fixture identity/catalog, simultaneous
revision rendering, placeholder removal, disconnect and restart recovery.
Actual authenticated Kind Robots, Ferngrotto and headset testing are not
claimed. No publication or deployment performed.
