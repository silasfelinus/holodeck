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

`HOLODECK_MEDIA_ORIGINS` (optional, comma separated) names pages that may read
private media and nothing else here. `holodeck-up` sets it to
`https://kindrobots.org` for Serendipity's Media tab. It opens only the library
listing, file and playback routes; every request still needs that viewer's own
sign-in and library grant.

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
```

This works over SSH (Termius) too. An SSH logon has no saved sign-in for the
file server, so when the launcher cannot open a media share from its own shell
it repeats the check as a one-shot pm2 app, in the logon that serves the media,
and goes by that answer. If that fails as well, nothing is restarted.

The host serves a compiled browser release, not Vite's development module graph.
Rerun the existing command after updating the checkout to build and switch to a
new release. A failed build leaves the running client untouched. Releases are
stored in `client-builds` under the configured media directory; keep the active
release and a known-good previous one when cleaning up older builds. The
`/holodeck-build.json` endpoint distinguishes the served release from the checked
out commit. The HTTPS listener, public names and room/media proxy stay the same.

That is the whole setup, and the same command after every pull.

`up` gets the machine's own Tailscale certificate, installs dependencies if
missing, writes a pm2 file and starts `holodeck-room` and `holodeck-client`
on the machine's tailnet name, bound to its Tailscale address only. Rooms are
stored in `holodeck-rooms` next to the media folder (local disk; move durable
rooms to Alexandria with `--rooms`). `room` asks for your Kind Robots session
token, hidden and never stored, and creates one private room for the accounts
in the media config, then prints what to enter in the join form. You no longer
need it: the first admin sign-in in the client makes the
same room (POST /rooms/ensure) when that admin owns none. Rerunning `up` keeps
a room made earlier. Devices need to be on the tailnet to reach it. Not covered
by CI.

### Through a reverse proxy (headsets off the tailnet)

A headset without Tailscale can use a public name that your reverse proxy
(Traefik on Alexandria) forwards to this machine:

```
node tools/holodeck-up.mjs --media D:\holodeck-media --public-host holodeck.kindrobots.org
```

The name is remembered, so later reruns need only `--media`; pass
`--public-host none` to drop it. Under that name the client page forwards room,
media and socket requests to the room service itself, so the proxy needs one
route to the client port, and the room service stays bound to the tailnet
address. The page's origin is added to the room service's trusted origins.
Same-origin GETs carry no Origin header, so the client adds the page origin only
when the browser marks a request same-origin (Sec-Fetch-Site); anything a
foreign page sends is still refused. `up` prints the Traefik entries: HTTPS to
this machine's tailnet address with `serverName` set to its tailnet name, so
Traefik checks the real certificate. Kind Robots must also trust the name for
the optional kindrobots.org popup sign-in (NUXT_PUBLIC_HOLODECK_TRUSTED_HOSTS);
the username and password box needs no Kind Robots change.

Everything behind the name still needs a Kind Robots admin or family sign-in,
but it is reachable from wherever the proxy is reachable, not only the tailnet.
The one exception is a friend whom a room's owner has asked over by a link, who
gets the room and its games and nothing else: see [inviting friends](invites.md).
The links are in `invites.json` beside the rooms.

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
- POST /rooms/list with an empty JSON object, same bearer and Origin returns
  the caller's rooms for the join picker: room ID, name and role only, no
  scene, ACL, history or catalog lookup. Non-members get an empty list.
- POST /rooms/ensure with an empty JSON object, same bearer and Origin. ADMIN
  only. Returns the caller's first owned room (200), or creates "Holodeck
  Media" anchored to their first active non-mature Kind Robots location, with
  the Movies and Photos accounts as viewers (201). One room per admin, even
  when two sign-ins race.
- POST /rooms/:uuid/ticket with an empty JSON object, same bearer and Origin
  checks active ADMIN/FAMILY role, current room membership and reference
  access. Returns a random single-use ticket and expiration (60 seconds).
- Connect /socket with the trusted Origin (WSS off loopback). First text JSON
  message is {"type":"join","ticket":"..."} within five seconds. No bearer,
  ticket or credential in a URL. Ticket is consumed even on failed join.
  Server keeps the existing bearer in memory for authorization only, while
  the socket is open. Every heartbeat (15 seconds) that passes the full access
  check renews the socket session, so a connected player stays in the room. A
  refused check closes the socket (1008) at once. When Kind Robots gives no
  answer (timeout, network or proxy error, server error) the player stays for
  at most five minutes after their last passed check, then the socket closes
  the same way. Until then every command, new scene, media read and ticket is
  still checked and withheld without an answer. A ticket request answers 503
  with `waitingFor: "kind-robots"`, and the client shows "Kind Robots is not
  answering" and keeps trying, instead of "Access denied". The virtual desktop
  keeps no such allowance: any check that does not pass ends it.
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
