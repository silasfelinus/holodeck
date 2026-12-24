# Personal music player (t-027, first slice)

> The player described in the first sections was replaced by [one player for all of
> Holodeck](music-player.md) (resonance-worlds t-003): the queue, the sound and the controls are
> described there. What is said here of tags, groups, playlists, preferences and compatible audio
> still holds.

The desktop/touch room console has a collapsible Personal music panel. The
authorized Music library is preferred, with other permitted audio libraries
available. Browse the first 100 folders (or search across all folders), search
filenames, page results, queue up to 200 tracks and explicitly start playback.
Native audio provides seek, volume and mute; queue controls provide previous,
next, repeat and shuffle. Joining a room or adding a track never starts sound.
Playback sessions are renewed while active, revoked on track changes/clear/
disconnect, and stopped if access expires or the browser rejects the codec.
No URL contains a login credential and no track metadata or media bytes are
broadcast to room participants. Queue is deliberately in memory for now.

Browser smoke exercises a synthetic WAV from the authorized catalog through
the actual panel, including queue-without-autoplay, native loading and clear.
Remaining: complete folder pagination, album/artist tags, persisted per-user
playlists/settings, in-headset controls, codec fallback and optional room
ambience/voice ducking in coordination with t-028. No actual library access,
physical headset test or production deployment claimed.


## Folder navigation and remembered device settings

Folder navigation now pages children within the selected parent, rather than
loading a fixed list of 100 unrelated folders. Open and Up navigate the tree,
More folders fetches the next child page, and the selected folder searches its
descendants. Result paging continues past 500 tracks while bounding rendered
rows to 500. Queue entries can be individually removed. Shuffle avoids repeats
until the queue is exhausted; repeat-queue begins a new shuffle cycle.

Volume, mute, shuffle and repeat are remembered on this browser for the
server-authenticated account ID and exact service origin. No credential,
track title, track ID, playlist or raw path is persisted. These are device
preferences, not yet globally synced Kind Robots settings. The preferences
reset on disconnect before another account can connect.

## Private headset playback controls

> By owner direction (2026-12-22) the tablet no longer has these pages. Music plays
> from the tablet's Library, with play, skip and stop on its Menu page; playlists,
> search and account settings are on the flat page.

The creator tablet's Media page now opens a distinct Personal music panel.
It displays the existing private player's track and status, and provides
play/pause, previous/next, mute and bounded 15-second seeking. Shared room
media remains a separate page and authority. The tablet uses the same
account-authorized player and local preference handlers; unavailable or
pending actions are disabled. Track discovery and queue editing still use
the flat panel. No personal track IDs or titles enter room messages or the
world snapshot. Physical headset readability and controller testing remain
unverified.

## Headset music discovery

The private tablet player now opens track and library/folder pages. Cycle
permitted libraries and folders, descend or return to a parent, page results,
cycle tracks and explicitly queue or play the selected track. The same
bounded personal queue and authenticated grant path serve both clients.
Changing the folder invalidates stale track results. Queueing never starts
playback. Text search, named playlists, full metadata, codec fallback and
physical headset verification remain outstanding.

## Music metadata search

The existing private catalog indexes bounded ID3v1 and simple ID3v2.3/2.4
MP3 title, artist and album fields. Search matches filename or actual tags,
and the personal player displays those fields without changing opaque IDs.
Unsupported/malformed tags, missing tags and non-MP3 formats retain the
filename fallback. Each catalog refresh reads at most 16,000 MP3 files and
64 MiB of tag data, in stable path order; individual ID3v2 bodies are capped
at 64 KiB. No cover art, arbitrary URLs or nontext frames are decoded.
Large embedded artwork, extended headers and other unsupported variants
may therefore omit metadata. FLAC/Vorbis/M4A tags, grouped browse views,
global playlists and physical headset verification remain outstanding.

## FLAC metadata

Native FLAC streams now use the same bounded text-only metadata contract.
Only TITLE, ARTIST and ALBUM from valid UTF-8 Vorbis comment blocks are
returned. The reader skips other metadata blocks without loading artwork,
limits block traversal to 128 headers and comment payloads to 64 KiB, and
shares the MP3 per-refresh file and byte ceilings. Unknown, invalid or
oversized comments fall back to filenames. Ogg and M4A tags still need
format-specific readers. No actual library scan or codec test is implied.

## Album and artist browse

The authenticated `/media/libraries/{id}/groups?by=artist|album` endpoint
returns revisioned, paginated opaque groups with track counts. Album identity
includes artist to distinguish same-name albums. Only actual supported tags
produce groups; untagged tracks remain browsable by filename or folder.
Track selection uses `/items?kind=audio&groupBy=...&groupId=...&revision=...`,
with exact group authorization and snapshot validation. The flat music panel
switches between folders, artists and albums; the tablet can select groups
already loaded in the shared panel, but a native mode switch remains outstanding.
No auto-play, raw paths, second index or live library access.

## Headset group selection

The headset music library page cycles the same folder/artist/album selector
as the desktop player. Group names, track counts, paging and selected track
results come from the same authorized revisioned catalog. Folder descent/up
are disabled in group modes; switching mode clears stale candidates. A
changed group revision reloads the listing without silently playing anything.
No independent XR index or room-state publication. Physical headset and
native text entry remain outstanding.

## Account playlist persistence

The single private media service owns named playlists for its catalog. The
existing Kind Robots human account ID scopes each record; no new identity,
client-local list, or database migration. HTTPS `GET /media/playlists` returns
`{ actorId, version: 1, revision, playlists }`; `POST /media/playlists` takes
`{ baseRevision, playlists }` and returns the same receipt, or 409 if another
device saved first. Each playlist has a lowercase UUID `id`, `name` and
ordered `tracks` (`libraryId`, `itemId` only). Limits: 20 lists, 200 tracks
per list, 400 total. Never store paths, source titles, URLs or credentials.
Read hides inaccessible references without modifying the saved record;
explicit replacement refuses unauthorized tracks. Playback still requires
fresh item grants. Data lives under the operator's existing private room
storage root, in `.music-playlists`, separate from media roots and room IDs.
One room-service process must own that writable root (in-process serialized
CAS plus atomic replacement; no clustered writers). File creation is lazy,
only on an explicit authorized save. UI integration, live host provisioning,
and physical testing remain outstanding.

## Saved playlist controls

The private music panel can save its current queue as a named playlist, replace
an explicitly selected playlist, refresh from the service, and load a saved
queue without autoplay. Loading refreshes authorization and resolves labels
from the existing catalog; the receipt contains only authorized track names
and metadata, never paths or grants. A stale revision requires explicit refresh
and retry. If any saved references are currently hidden, writes are disabled
rather than silently removing them through a whole-snapshot replacement.
Disconnect clears playlist names, IDs and labels from client memory. Browser
smoke covers save, clear, reload with labels, and explicit playback. XR playlist
controls and physical device verification remain outstanding.

## Headset playlists and music search

Browse music now links to a private playlist page and the existing tablet
keyboard. Cycle saved lists, refresh, load silently, explicitly replace a
selected playlist, or name and save the queue with the bounded keyboard.
Music search uses the same authorized flat-panel search. Names and queries
remain local until explicit submit; drafts clear on disconnect. No second
playlist store or room broadcasts. Physical headset testing remains open.

## Ogg and Opus metadata

The private catalog now reads bounded Ogg Vorbis and Opus text comment
packets alongside MP3 and FLAC. Only title, artist and album are returned.
Malformed, multiplexed, oversized, padded/unsupported tags or exhausted
read budgets fall back to filename. The reader stops after the comment
packet; audio and artwork are never decoded. Existing library authorization,
path and file revalidation, and aggregate metadata budgets are unchanged.

## M4A metadata

The catalog supports standard iTunes UTF-8 title, artist and album atoms in
M4A containers, including metadata after media data. Only the known metadata
box hierarchy is traversed; audio, cover art and unknown payloads are skipped.
64 KiB per-file reads and 1,024 box headers are bounded within the existing
aggregate budget; malformed or unsupported tags fall back to filenames.
This does not imply codec compatibility or transcoding support.

## Account music settings

On connection, the music player reads account-scoped volume, mute, shuffle
and repeat from the existing HTTPS room service. Local-device preferences
remain usable when offline or when no account record exists. Use **Save
account settings** to explicitly synchronize the current values, or **Load
account settings** to restore them. The revision check prevents overwriting
another device's newer save; no background write, media references, tokens or
playback state are stored. Only the authenticated actor's small record in
`.music-preferences` under the existing private storage root is accessed.
The headset music Settings page exposes volume steps, mute, shuffle, repeat,
and explicit account load/save using the same player and revision checks.
Synthetic browser smoke exercises authenticated account save and restore.
Physical headset verification remains outstanding.

## Opt-in compatible audio

Direct playback remains the default. When an audio codec is unsupported and
an operator has explicitly configured an absolute existing FFmpeg executable
via `HOLODECK_AUDIO_FFMPEG`, the private player offers **Try compatible audio**.
The client never supplies a path, command or codec. The service reads at most
32 MiB of authorized source bytes and converts to MP3 through a pipe-only,
single-threaded local process, with a 12-second deadline and 16 MiB output
cap. Only one conversion and two converted grants may exist at a time.
No file cache, network input, artwork, shared-room conversion or paid fallback.
The converted bytes remain tied to the original file revision, identity,
origin and expiring cookie grant, including range requests and revocation.
Absent configuration or on failure, direct playback remains unaffected.
FFmpeg provisioning, real codec compatibility and physical hardware remain unverified.

## Independent room mix and voice ducking

Shared sessions start muted locally, including a new session after leaving.
Each listener can adjust room volume or disable voice ducking from desktop or
the headset Room mix page. During local push-to-talk or recent audible remote
RTP audio activity (where receiver telemetry is supported), the room gain
is reduced to 25% of the chosen level with a short release hold. No new mic
permission, raw voice recording, world command or change to personal music
preferences. Unsupported receiver telemetry retains local push-to-talk
fallback. Disconnect resets local room mix. Physical headset verification,
spatial speaker placement and mixed workload validation remain outstanding.

## Spatial shared-room audio

Opt in to Spatial room speaker from desktop or the Room mix tablet page.
A deterministic virtual speaker is four metres forward of the authorized
room spawn. The listener's existing desktop/XR head pose drives smooth
near/far attenuation and stereo direction, with the existing local gain,
voice ducking and mute. No extra playback session, media fetch, protocol
field or persisted pose is introduced. One Web Audio graph attaches only
after a user gesture; disabling spatial mode returns to stereo through that
same graph. If unsupported, the default native stereo mix remains. Resume
suspended audio with Enable playback. Session changes reset spatial mode
and mute. This is a fixed room-relative prototype, not authored speaker
placement or HRTF surround. Physical headset audio remains unverified.
