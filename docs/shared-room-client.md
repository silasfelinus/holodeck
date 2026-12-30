# Shared desktop and XR room client (t-007)

The existing local Threshold remains available without credentials. Expand
Join private room, enter the trusted room-service origin, a room UUID and a
current human Kind Robots session token. The form is a private development
entry point, not a new login or a production token handoff. Enter a token
only for your own trusted service. The client requests a room-scoped single-use
ticket and connects to the authenticated WebSocket; no credentials in URLs,
storage or logs. Kind Robots Admin launch integration is downstream t-006.

Sign in with Kind Robots (owner request 2026-12-19): admins no longer paste a
token, room service address or room UUID. The button opens
kindrobots.org/holodeck/connect as a popup; it answers this window's
nonce-bound postMessage hello with the browser's existing Kind Robots session,
only for an admin, only to the opener, and only when this page's origin is an
exact HTTPS origin on the configured tailnet suffix (Kind Robots
utils/holodeckHandoff.ts). The session stays in memory as before. The room
service address comes from tools/holodeck-up.mjs (HOLODECK_ROOM_SERVICE), else
this host on 8787; `POST /rooms/list` returns the signed-in account's rooms
(ID, name, role only) and the client joins the remembered or only room, or asks.
Address and last room ID are remembered on the device.

Direct sign-in (owner request 2026-12-20): the Join a room panel takes a Kind
Robots username and password. The page posts them to its own `/kr-login` route,
which the Holodeck dev server forwards to Kind Robots `/api/auth/login` with
cookies, Origin and Referer stripped both ways (vite.config.mjs;
HOLODECK_KR_ORIGIN overrides the target). Only the returned session is kept,
in this device's local storage under `holodeck:kr-session`; the password never
is. On the next visit the page signs in and rejoins the remembered room by
itself. Access is the account's own: admins and family accounts see the rooms
and media shared with them. A session the room service refuses is forgotten
and the box asks again. "Sign out on this device" forgets it. The popup above
stays under Other ways to join, and a session from it is remembered the same
way. Pasting a token still works and is never stored.

A valid Family sign-in is not the same thing as a room membership or a
library grant. If no room is shared with the account, Media shows that state
alongside the public shelves. Use **Check room access** after an owner adds
the account to a room. **Choose a room** opens the existing account picker
when multiple rooms are assigned. If the room opens but the private media
library is empty, an administrator still needs to share an eligible library
with that account. None of these actions joins a room the account is not
entitled to, grants new media, or changes the public lobby's playback rules.

Sign in with Google (owner request 2026-12-20): Google only returns to
kindrobots.org, and its pages cut a popup's link to its opener, so this button
sends the whole tab to `kindrobots.org/holodeck/connect?return=<this
origin>&state=<nonce>&via=google`. After Google, Kind Robots redirects back to
this exact origin with `#kr-session=…&state=…`. The page strips the fragment
at once, accepts the session only when the state matches the one kept in this
tab, and remembers it like the password box. Kind Robots sends it only to an
exact trusted origin (utils/holodeckHandoff.ts) and only for admin or family
accounts.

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
