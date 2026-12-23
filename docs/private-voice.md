# Private room voice (t-009, LAN first slice)

Opted-in participants (max six per room) can join browser voice from the existing
chat panel. Microphone capture requires a user gesture; tracks begin disabled.
Pointer or keyboard hold-to-talk enables the track only while held, with blur,
hidden-page and disconnect cleanup. Local mute affects remote audio only.
No recording, saved signaling, third-party STUN/TURN, server-side audio relay,
or automatic rejoin. Each pair uses audio-only DTLS-SRTP WebRTC and gathered
SDP offer/answer over the authenticated room socket. Both sender and recipient
must be independently authorized members and opt in. The server routes
directly to the named recipient within the room; it limits participants and
signaling volume, rejects cross-room messages and removes revoked peers.
Browser tests use fake audio devices, not personal microphone input.

Limitations: direct LAN connectivity depends on network/ICE support. Peers may
learn connection addresses; consent explicitly discloses this. Client teardown
on authorization loss is cooperative, not a hard server media revocation
boundary against a modified peer; do not enable for public/untrusted rooms.
A controlled relay/SFU is required if stricter media revocation or WAN access
is needed. The microphone selector lists browser-visible inputs on request or after explicit
voice consent. Selected devices use an exact input constraint, never an implicit
fallback; leave voice before switching. Device IDs and labels stay in the local
panel and clear on room exit. A disconnected input ends the voice session.
Per-peer and global remote mute are local. Supported browsers expose local
output selection before joining. An explicit output is applied to each remote
audio element while muted; if routing fails, remote audio stays muted rather
than playing through the default speaker. Unsupported browsers use the system
output. Device labels/IDs remain local and clear on room exit. Optional local
proximity listening uses the same authenticated room peer IDs and head poses,
with full volume within 2 metres, smooth fade to silence at 12 metres, and
silence when pose information is stale or absent. Room-wide audio is the default
and can be restored instantly; this is not a privacy or authorization boundary.
No audio graph bypasses the selected output device or mute. Directional stereo
panning, captions and physical headset tests remain. After explicitly joining
voice on the private room panel, hold Quest Touch B or Y, on either hand, in
room XR to talk; a tap of the same button is the tablet (`buttonPresses.ts`), and
one press is never both. The microphone opens 0.3 seconds into the press.
A fresh release is required after entry, reconnect, loss of controller, focus,
or visibility; leaving XR immediately disables the microphone track. Other
controller profiles keep desktop controls; no automatic microphone permission. No deployment or physical device verification.

## Private immersive microphone indicator

A small head-relative label is visible in a private immersive room even while
the toolkit is stowed. It shows off, consent pending, muted, active, or input
unavailable, derived from room voice opt-in and actual local audio track state
rather than the controller button alone. Active means capture is enabled, not
proof of peer reception. No audio samples, network state, scene persistence,
or additional microphone access. Hidden outside immersive room view. Real
headset readability and placement still need physical validation.

## Optional local peer captions (desktop first)

An explicit per-peer Local captions action uses an already received audio
track only. Initial support is restricted to desktop Chromium 142+ with
SpeechRecognition.available and processLocally, and an already installed
English (en-US) language pack. Require the local flag before start(track);
no implicit download, cloud fallback, extra microphone capture, transcript
history, room broadcast or automatic recognition restart. Unsupported
browsers (including Quest until independently verified) leave this action
disabled. One peer/one recognition at a time, final text only, bounded to 240
characters, displayed as literal local text. Stop, mute, inaudible output,
track replacement, peer removal, disconnect or hidden page invalidate late
results and clear the caption. The last final result remains until scope loss
or explicit stop/new selection. No claim that real speech recognition or
physical XR captions are verified by synthetic tests. Browser API references:
https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/start
https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally
https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static
