# Shared Soundscape visits

In a private Holodeck room, the host shares an audio track from the existing
room media controls. A guest with their own access accepts the media invitation
and enables playback. The same room clock aligns the track; guests who cannot
open it can still visit, with ambient effects and no shared media. Nothing is
made public and no new playback permission is granted.

The authorized host sends only an allowlisted visual event name. The room
adds its current position in the track and an event sequence number. It sends
the latest scene cues only to opted-in, freshly authorized members. A visitor
joining late sees the current phase, rather than replaying the event. A seek
discards old cues. Pausing holds their position, and a host handoff changes
who may send. The room does not store or relay sound, spectrum data or pitch.

The synchronized major sky color changes use the section cues, not each
device's separately detected section boundary. Each device renders and hears
locally and keeps its palette, rarity opt-out, and reduced-effects settings.
A visitor with reduced effects receives the quieter rendition of the same
event. Without a room playback grant, the ordinary solo directors still work.

Test with a synthetic room and locally provided fixtures. The server tests
cover admission, attempted cue submission by a guest, cross-room isolation,
late join and seek. Physical Quest use and playback from a personal library
are separate checks.
