# Personal music player (t-027, first slice)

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
