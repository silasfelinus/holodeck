# Private room service (t-005)

Node 24, pinned ws transport, local append-only SceneStore. No extra identity
database, paid service, secrets or production deployment is introduced.

## Run locally

From a checkout on an authorized machine:

```powershell
npm --prefix apps/room-service ci
$env:HOLODECK_ROOT = "<verified private Alexandria room root>"
$env:HOLODECK_ORIGINS = "https://<trusted client origin>"
$env:HOLODECK_KR_ORIGIN = "https://kindrobots.org"
npm --prefix apps/room-service start
```

Durable room saves belong on Alexandria. A private local NTFS root is for disposable tests only. Run the [storage compatibility probe](ferngrotto-storage.md) before using the share.

Default bind is 127.0.0.1:8787. For private LAN use, set HOLODECK_HOST,
HOLODECK_PORT, HOLODECK_TLS_KEY and HOLODECK_TLS_CERT to existing trusted
local values. Non-loopback plaintext is refused. Never publish the runtime
directory or a public tunnel. Certificate trust, firewall, PM2 supervision,
actual Ferngrotto root and headset reachability are deployment/playtest checks,
not asserted by CI. Back up committed snapshots; stop with SIGINT/SIGTERM.
Restart invalidates all tickets and sessions but preserves room versions.

### One-command private deployment (Tailscale)

Media needs TLS, and playback cookies are same-site, so the client and the
room service must share one trusted HTTPS host. On a machine signed in to
Tailscale (MagicDNS and HTTPS Certificates enabled for the tailnet):

```
node tools/holodeck-up.mjs --media D:\holodeck-media
node tools/holodeck-up.mjs room --media D:\holodeck-media
```

`up` gets the machine's own Tailscale certificate, installs dependencies if
missing, writes a pm2 file and starts `holodeck-room` and `holodeck-client`
on the machine's tailnet name, bound to its Tailscale address only. Rooms are
stored in `holodeck-rooms` next to the media folder (local disk; move durable
rooms to Alexandria with `--rooms`). `room` asks for your Kind Robots session
token, hidden and never stored, and creates one private room for the accounts
in the media config, then prints what to enter in the join form. Devices need
to be on the tailnet to reach it. Not covered by CI.

### Recovering a hand-started service (Windows)

If the service was started by hand and the command is lost, read the settings
back from the running process and write a start script from them:

```
powershell -ExecutionPolicy Bypass -File tools\room-service-settings.ps1 -Out D:\holodeck-media
```

It prints the process, its listening address and its `HOLODECK_*` settings,
then writes `start-room-service.cmd` and a pm2 file (`holodeck-room.config.cjs`)
to that folder, adding the media settings when `media-config.json` and
`media-id.key` are there. It stops and starts nothing; it prints the
switch-over command. Not covered by CI (Windows only).

## Protocol v1

- GET /health returns only readiness and protocol version.
- POST /rooms with a valid human Kind Robots JWT in Authorization, exact
  allowed Origin, and a scene draft creates a room. ADMIN only. Owner must
  be the authenticated user.
- POST /rooms/:uuid/ticket with an empty JSON object, same bearer and Origin
  checks active ADMIN/FAMILY role, current room membership and reference
  access. Returns a random single-use ticket and expiration (60 seconds).
- Connect /socket with the trusted Origin (WSS off loopback). First text JSON
  message is {"type":"join","ticket":"..."} within five seconds. No bearer,
  ticket or credential in a URL. Ticket is consumed even on failed join.
  Server keeps the existing bearer in memory for authorization only, for a
  maximum five-minute socket session; reconnect with a fresh ticket.
- Receive {"type":"snapshot","snapshot":{...}} on join or {"type":"sync"}.
  {"type":"commit","edit":{baseRevision,name,access,scene}} and
  {"type":"restore","revision":1,"baseRevision":2} mutate only the bound
  room. Full ordered revision events use type "revision"; they replace
  the client's state. Error codes are invalid/forbidden/conflict/unavailable
  etc.; on conflict sync before retry. No arbitrary commands.
- Revalidate JWT identity, role, ACL and every referenced record for each
  mutation, broadcast recipient, and periodic heartbeat. Unauthorized peers
  are disconnected without receiving the new scene. Reconnect returns the
  latest committed snapshot. Transport ping/pong detects dead peers.
- Catalog reads use existing /api/users/me, /api/dreams/:id and
  /api/characters/:id under the human bearer. Only active nonmature location
  and character records are accepted. Asset references fail closed until
  the real 3D catalog authorization contract exists (t-013/t-014).
- One service instance per private root. Per-room serialized commands,
  immutable revisions and compare-and-swap publication; bounded payloads,
  connections, in-flight HTTP requests and tickets. The server never logs
  credentials or persists session tokens. No audio, AI command execution,
  raw peer poses or public rooms in this task.

## Verification

```sh
npm --prefix apps/room-service ci
npm --prefix apps/room-service test
npm test
```

Integration tests use actual loopback HTTP/WebSocket connections and temporary
storage with a mocked Kind Robots HTTPS identity/catalog response. They cover
unauthorized creation, origin policy, single-use ticket replay, independent
rooms, synchronized revisions, viewer denial, stale conflicts, ACL and
catalog revocation, restart, and restore. Existing browser smoke covers
trusted HTTPS/WSS transport and emulated Quest. No physical host/API call,
production auth, real asset catalog or device test is claimed.

## Joining from the headset with a code

Owner direction 2026-12-19: typing a Kind Robots session token on the Quest
keyboard locked the headset out of rooms. Instead:

1. Join the room on your computer as usual.
2. Open **Join on the headset** and press **Show a code for the headset**. A six-digit
   code appears, valid for two minutes and for one use.
3. On the headset, open the same Holodeck page, open **Join on the headset**,
   type the code and press **Join with code**, then **Enter VR**.

In VR, the launch hub's Media Room doorway leaves VR and opens **Join on the
headset** ready for the code. The room service field fills itself with this host's room service
(`https://<page host>:8787`), and the last room service and room ID are
remembered in that browser. The token never is.

`POST /rooms/<id>/headset-code` (bearer, room access checked like a join)
returns `{ code, expiresAt }`. `POST /headset-code` with `{ code }` (trusted
origin, no bearer) returns `{ roomId, bearer, expiresAt }` once and forgets
it; the headset then joins with that bearer exactly like a typed token. Codes
live only in the room service's memory (at most eight at once), are never
logged or written, and ten wrong tries within two minutes void every open
code.
