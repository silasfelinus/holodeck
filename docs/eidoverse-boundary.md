# Eidoverse boundary and pinned protocol audit

Owner-approved division (2026-12-14): Kind Robots supplies world canon,
character and agent behavior, identity, application authorization and media
policy. Holodeck supplies the experience, orchestration and adapters.
Eidoverse is a candidate runtime for spatial authority, simulation, log,
presence and transport, not a replacement for Kind Robots.

## Audited sources

- [World protocol at 785b44f](https://github.com/anima-research/eidoverse-worlds/blob/785b44f687f52a3e5a8a8a86b10737546b17cc5e/spec/PROTOCOL.md)
  sections 0–3, 5–7, 9–13; kernel pin dialect eidoverse-log, v4. This is a
  specific trial-kernel snapshot, not a declaration that future main is stable.
- [Normative set](https://github.com/anima-research/eidoverse-worlds/blob/785b44f687f52a3e5a8a8a86b10737546b17cc5e/spec/NORMATIVE.md):
  one authoritative request path, role/consent gates, conformance vectors.
- [Spec license](https://github.com/anima-research/eidoverse-worlds/blob/785b44f687f52a3e5a8a8a86b10737546b17cc5e/spec/LICENSE):
  CC0. Reference implementation outside spec separately AGPL.
- [Video fork license at 8b37f0f](https://github.com/anima-research/eidoverse-video/blob/8b37f0fee406f545b06b6cbeb54d78b4f8ac18e5/LICENSE):
  AGPL-3.0. No upstream implementation or asset copied; individual asset
  rights and distribution/network-source obligations require further review.
- [Authentication](https://github.com/anima-research/eidoverse-worlds/blob/785b44f687f52a3e5a8a8a86b10737546b17cc5e/server/auth.ts)
  supports its own account/session and agent credential paths. A KR JWT
  is not one of those credentials by assumption. Portable identity research
  is not evidence of implemented KR federation.

## Responsibility and compatibility

| Subject | Holodeck now | Eidoverse integration contract |
| --- | --- | --- |
| Canon, catalog and rights | KR IDs, approved room roles | Private server-side mappings; no KR subjects, tokens or raw paths in world values |
| Persistent world | Immutable room snapshots and revisions | One authority per room; verified Eidoverse signed log is authoritative in Eidoverse mode, snapshots are derived projections |
| Spatial transforms | RH, metres, Y-up, xyzw | Same root TRS convention, map names only; Babylon converts handedness at render edge |
| Physics and placement | Prototype movement/collision/lease | Authority executes accepted requests; no parallel authoritative physics |
| Presence and chat | Socket pose and private chat | Presence stays transient; do not route private KR chat to a durable public log |
| Media | Private catalog, individual grants, synchronized timeline | Application-side authorized content plane; no cookies, library paths or media bytes in world log or presence |
| Gallery | Foldersets and scheduling belong to app | Spatial frame/wing placement through runtime adapter; private media delivery remains independent |
| Assets | KR asset ID and revision | Resolve through KR authorization; content hashes pin approved immutable bytes, not arbitrary paths |
| Time | Monotonic client estimate of service epoch | Adapt to Eidoverse clock round trips as needed, keep media timeline separate |
| Rendering | Babylon/WebXR fallback | Replaceable client; actual Eidoverse Quest 2 support not verified |

## Implemented first seam

`packages/eidoverse-adapter/transform.ts` is independently written from
the CC0 transform convention. It pins the audited dialect/version and converts
the strictly supported flat root transform subset in both directions, rejecting
non-finite, malformed, mirrored, out-of-bounds and hierarchical data instead of
silently guessing. It does not claim log conformance or connect to an engine.

## Required before runtime activation

1. Audit the exact pinned upstream handshake, features and conformance vectors.
   No implicit version negotiation; refuse unknown required features.
2. Implement a scoped, server-side identity binding to an authenticated
   Eidoverse participant and validate the mapping/room role on every write.
   Never forward KR JWTs as Eidoverse credentials or expose directory mappings.
3. Define an immutable room-to-world mapping and a single authority selector.
   Existing native rooms remain native until a verified migration; no dual
   writes. Preserve causal request/refusal, signed-chain verification and replay.
4. Implement exact typed request translation and read-only projection with
   tests for cross-world messages, replay, stale revisions, malformed input,
   invalid signatures, revoked access, unknown version/features and reconnect.
   Full hierarchy/mirror/shear semantics must be handled or explicitly refused.
5. Verify upstream asset rights, deployment licensing, security and physical
   headset compatibility before enabling the runtime. Keep current WebXR
   fallback; no deployment, external account creation or public release implied.

The existing media work is architecturally compatible but is not an
Eidoverse protocol implementation. Its private HTTP and room media transport
must be kept distinct from the world authority. No live runtime integration,
end-to-end conformance, real library or physical Quest 2 proof is claimed.


## Second seam: authenticated admission and checkpoint signatures

The pinned protocol sections 6, 7, 10, 12 and 13 establish actor attribution
from authenticated connections, scoped authority, hard dialect/version checks,
feature gating and an Ed25519 chain-point message. The pinned standard client
wire does **not** expose head/signature data (§12 reserves client head checks).
A normal join therefore cannot establish verified world history.

The server-side session boundary provides a concrete signature message check
against a previously trusted, externally validated sequencer key; it does not
implement strict genesis/key conformance or the full chain reader. A separate
trusted verifier must establish genesis hash, key and complete chain continuity,
including feature changes, before returning a checkpoint. No stock upstream
handshake is fabricated. This slice supports zero required optional features
and refuses even object-root until its semantics have been implemented.

The admission gate binds one configured KR room to one world and refuses native
room admission, cross-world requests, unknown fields/actors, missing or mismatched
opaque authenticated participants, unauthorized KR roles, stale/forked
checkpoints and racing admissions. KR bearer only reaches KR identity/access
callbacks. The world/participant mapping and verified log provider must be
implemented at the trusted server edge, not supplied by the requesting client.
Revalidate for each request; upstream permission and consent checks still apply.
The returned admission is private internal context, not a session credential.
Do not reuse it as authorization for later writes or forward it to the world log.

No runtime is activated. Missing trusted verifier/federation, actual chain replay,
strict crypto conformance, request translation, durable checkpoint persistence,
revocation/session transport wiring and Quest evidence remain outstanding.
The native Babylon room path is unchanged.


## Durable checkpoint journal

The session boundary now requires an explicit checkpoint store. The local
server-side implementation uses an append-only per-room journal bound to the
configured world and sequencer key, with exclusive publication (the existing
scene store's complete-file hard-link pattern). A fresh process reads the
last accepted checkpoint before verifying a candidate; concurrent stores
cannot publish different successors from the same prior. No write occurs for
the same verified checkpoint. Corruption, changed binding, stale history and
storage failure refuse admission instead of reverting to an in-memory anchor.

Only verified checkpoint hashes, sequence numbers and public binding data are
stored, never bearers, participant handles or private media. The journal is a
trusted local continuity anchor, not a chain verifier or tamper-proof backup.
It scans at most 4096 records and refuses further advances at capacity; safe
compaction, filesystem durability across power loss, external rollback
protection and runtime load testing remain required before activation. The
full verified chain provider and identity federation remain outstanding.


## Strict log JSON framing

The standalone `parseLogLine` accepts a single raw UTF-8 line (LF removed),
with the pinned 1 MiB and 64-container nesting limits. It rejects duplicate
decoded keys, malformed UTF-8, BOM, invalid Unicode scalar/noncharacter values,
non-finite numbers, negative zero including underflow, and inexact integer
lexemes. Objects use null prototypes throughout. Malformed input yields a
generic error, not the original log content. The caller still owns JSONL
position tracking, envelope validation, JCS skeleton/commitment hashing,
strict sequencer key/signature verification, redaction, genesis and fold
validation. This slice is not a trusted chain provider or runtime activation.


## Canonical chain commitment primitives

The strict JSON parser now feeds a deterministic RFC 8785 canonical serializer
(UTF-16 key ordering, ECMAScript binary64 serialization and direct member
emission). The server-only commitment helper constructs the pinned section 12
skeleton for supported kinds, strips chain fields, hashes salted set values
including batch ops, and hashes salted request/say/physics bodies. Exact
redacted stubs produce the same candidate link. Unknown kinds, governance,
ambiguous commitments and unsalted bodies fail closed; this subset deliberately
does not invent a hash rule for refused/unsalted requests. Candidate heads
use SHA-256(previous 32 bytes || SHA-256(UTF-8(canonical skeleton))).
These are hash primitives only: envelope/sequence validation, genesis identity,
strict signature verification, authorized redaction and fold conformance remain
mandatory before a verified-world provider or runtime activation.
