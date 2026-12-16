# Source-session bridge contract — t-045 preparation

Status: proposed integration contract, not an implemented adapter. The
canonical Conductor t-045 remains waiting on t-044 and t-007. This draft
does not claim the task, authorize a new endpoint, or satisfy those gates.

Source audit: Holodeck 273d4dda60cc5813e770208a153707d5488a1f1f;
Kind Robots 62f1d4009ff611c39cd9b258283b773f83dfd2b3.

## Existing boundaries

- `packages/kr-adapter/index.ts` authenticates existing human JWTs against
  fixed HTTPS Kind Robots catalog endpoints and recognizes ADMIN/FAMILY.
  A room member is not automatically authorized for a source surface.
- The room service binds tickets to a room/user, consumes single-use
  tickets and revalidates memberships; see room-service.md.
- The implemented Art Sorter handoff (art-sorter.md) is a useful pattern:
  fixed destination ID, fresh Admin check, independent source login,
  no bearer or archive information in a navigation URL.
- Kind Robots owns its inventory, route guards and game state. A
  classification row is descriptive, never an entitlement.

## Proposed integration boundary

Use a source-owned allowlist keyed by stable destination and surface IDs.
The registry must derive from the final t-044 audit and source access
policies, not arbitrary links from a scene or user-supplied URLs. Keep the
room service responsible for room membership, and the source application
responsible for access, game mode, state, and legal actions.

| Capability | Proposed behavior |
| --- | --- |
| Discover | Return only eligible surface IDs and safe labels, after current source access checks. |
| Launch | Explicit local user gesture; fixed HTTPS origin and exact source path; revalidate entitlement. |
| Companion | If no supported embedding exists, open the real source page in a private flat session; never weaken framing or copy credentials. |
| Focus | One input owner while interacting; release on Escape/back, close, focus loss, XR exit, or authorization loss. |
| Native input | Only explicitly supported source action IDs, a source session identifier, expected revision and idempotency identifier; source validates every action. |
| State | Return per-player permitted projections; no whole browser state or private saves in shared room data. |
| Reconnect | Fetch latest source revision, revalidate both memberships; reject stale or duplicate actions and do not replay rewards. |
| Failure | Deny unknown/unavailable surfaces, retain room controls, show private fallback or sign-in where appropriate. |

The above is a contract proposal, not an assertion that an existing source
action API supports these fields. No new generic proxy, script execution,
credential injection, wildcard postMessage listener, or second save store.
Do not infer an iframe capability from an ordinary page returning HTTP 200.
Validate actual framing/CSP behavior in the deployed source and client context;
a private flat fallback is useful but does not establish interactive XR parity.

## Acceptance cases before ready-for-review

1. Two synthetic human principals with different room/source access;
   deny wrong role, revoked access, expired session, unknown destination.
2. Reject external origin, arbitrary route, encoded path trick, query token,
   redirect to an untrusted origin and malformed action.
3. Launch Space Couch from an explicit gesture. Source sign-in and existing
   saves remain independent. No private state is serialized into a room.
4. Keyboard, pointer, touch and simulated XR focus acquire/release; retain
   movement controls after focus loss; unsupported frame is safe.
5. Exercise real source actions on a supported fixture, reject stale revision
   and duplicate action, reconnect to source state without rerolling/reward.
6. Verify source view redaction and room broadcast isolation with two viewers.
7. Record actual desktop and XR simulator results separately from physical
   Quest tests. No live account, payment, or production mutation in CI.

Implementation starts after the inventory gate opens. Space Couch is the
first source adapter consumer; Arcade and Tarot reuse the same boundary.
