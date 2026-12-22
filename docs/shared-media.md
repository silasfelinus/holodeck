# Shared media timeline (t-028, protocol foundation)

One ephemeral timeline per room, max 64 active rooms. An authenticated room
owner/editor creates a paused timeline for one authorized media item. Each
recipient's own room access and media-library authorization are checked before
a generic invitation. Opting in is explicit; only opted-in members receive
opaque item IDs and timestamped state. No playback grants, bearer, paths,
media bytes, or durable scene mutations in WebSocket frames.

Commands: media-create {item:{libraryId,itemId}}, media-join/leave/sync
{sessionId}, media-control {sessionId,revision,action}, with position for seek
or peerId for transfer. Host-only controls use compare-and-swap revisions and
the server clock. Transfers require an already opted-in authorized editor.
Disconnecting/revoking the host ends the timeline; other members are removed
on disconnect or failed periodic authorization. Late arrivals are invited
but must opt in. A changed file version or revoked grant fails closed.
Independent media HTTP playback always requires the recipient's own bearer
and scoped session; timeline membership is never a playback credential.

Synthetic unit and WebSocket integration tests cover pause-at-create, room
isolation, opt-in, guest control denial, stale revisions, late join and host
departure. This slice does not start browser playback, synchronize decoded
frames, estimate network clock offset, implement buffering/drift correction,
or expose UI. Those remain t-028 work. No real media or deployment.


## Browser shared media console

The room console now has a collapsible shared media panel. Authorized
editors can choose a catalog item and host a paused session. Invited users
must join explicitly; only the host can play, pause, seek or transfer.
Each client obtains its own authenticated media grant; local mute defaults
on, independent of the timeline and personal music player. Media errors,
disconnect or a session-ended frame clear the local element and revoke the
grant. The server sends peer identity and clock-probe responses; clients
estimate server time using low-latency monotonic round trips, seek on large
drift and adjust rate slightly for smaller drift. Buffering resumes against
the current timeline instead of advancing a separate local clock.

Browser smoke checks two independent authenticated clients, explicit opt-in,
paused-at-create, host seek, guest controls and end cleanup. Unit tests cover
clock samples and drift. Actual playback clock accuracy, sustained A/V,
headset controls, friendly host-transfer picker, cinema presentation and
shared room grant binding remain to be verified/implemented. No real library
or deployment.

Shared playback now requests a grant scoped to the exact opted-in room peer,
room media session, authenticated bearer and pinned file version. The server
revalidates room access and membership during issue, renewal and byte delivery.
Leaving or ending the timeline invalidates shared grants immediately; an
independent authorized personal grant remains distinct. The client uses the
shared-session endpoint rather than the personal library issue endpoint.

## Shared media headset host controls

> By owner direction (2026-12-22) the tablet no longer has these pages. Hosting,
> the room mix and handoff are on the flat page. The tablet's Menu page offers one
> button, **Watch with the room**, only while someone is showing something.

The tablet's Media page now links to Browse / host. Eligible room hosts can
cycle authorized libraries, media types and catalog items, page results, and
explicitly create a paused session. Once hosting, bounded ±15-second seeks
use the same server-authoritative clock, session ID, revision and permission
checks as the flat controls. Viewers cannot browse or host through this page.
The tablet never creates a separate playback grant or transfers credentials.
Host transfer and text search still use the flat panel; physical controller
and playback validation remain separate from hit-region and synthetic CI.

## Headset host handoff

Once a shared session is active, the Browse / host page replaces catalog
buttons with explicit eligible-member refresh, target cycling and transfer.
The local tablet shows only the current server-provided eligible member list.
The actual transfer uses the existing session/revision/peer command and
server-side reauthorization; no viewer gains host authority from a UI action.
Targets clear after transfer requests and revision changes. Hit routing uses
the last drawn mode, and activation rechecks current permission. Physical
controller testing and headset text search remain outstanding.

## Private headset catalog search

The Browse / host tablet includes a private on-screen lower-case letters,
numbers and punctuation keyboard. Edit locally, clear or backspace, and
explicitly submit to the existing authenticated search; nothing is hosted by
searching. The draft is limited to 120 characters, cleared on disconnect and
not transmitted as room state. Search is disabled while a shared session is
active; active hosts retain the existing seek and transfer controls. Physical
controller readability and targeting remain to be verified.

## Shared photo slideshow (t-029)

A host who starts a shared **photo** session from the panel also gets the
slideshow controls (previous, next, start/pause, interval). The photos are the
loaded results the host picked from, as in a private slideshow. Each step sends
`{ type: 'media-control', action: 'show', item }` with the current revision:

- only the current host may step, only to a photo in the same library, and the
  room service reads the new photo with the host's own access first;
- every member is then revalidated against the new photo before the new state
  reaches them, and anyone who cannot see it leaves the session;
- each member's playback grant is bound to the photo it was issued for, so a
  step ends every grant for the previous photo; members load the new one with
  a fresh grant;
- members follow and cannot step; a transferred host has no photo list and so
  cannot step either.

Timing is the host's: the next photo goes out when the host's timer fires, so
members change photos together within one network round trip.
