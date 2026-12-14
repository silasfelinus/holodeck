# Private room communications (t-009)

Human text is live-only, scoped to the authenticated room and sent over its
existing trusted WSS connection. The service derives sender identity from the
Kind Robots human session, revalidates the sender and each recipient against
membership and catalog permissions, rejects forged envelopes and limits each
socket to one message per second (500 UTF-16 code units). There is no chat
history, replay, public Chat API write, or automatic director/AI dispatch.
A sender receipt confirms service acceptance, not that every member read it.
The browser keeps at most 60 rendered messages, uses literal text, supports
local per-member mute/unmute and clears all text and mutes on disconnect.
Numeric member IDs are deliberately used rather than invented display names.

## Next voice slice

Keep voice media distinct from ordered scene mutations. Use private, consented
room-scoped media signaling or a bounded local media relay, without default
external STUN/TURN or paid services. Bind media sender/recipient to authenticated
room peers; close streams on revocation, disconnect or room change. Require
explicit microphone permission and push-to-talk, muted by default, with
device selection, local mute, and spatial audio based on current peer pose.
Captions must use an explicit local transcription path, not browser speech
recognition that may send audio to a cloud service. No default raw audio
storage. Immersive chat UI, actual media, captions and physical testing are
not included in this text slice.
