# Bounded WAV analysis adapter

Beat Breaker now has a pure decoder for complete, already-authorized RIFF/WAVE
PCM16 bytes, mono or stereo, 8–48 kHz, 1–180 seconds. Stereo is averaged to mono.
File size, metadata overhead, chunk count, sample duration and frame alignment
are bounded before allocating decoded samples. Malformed or unsupported media
fails explicitly rather than truncating or guessing. The existing beat analyzer
consumes the decoded samples; no second analyzer or GPU queue is introduced.

Synthetic pulse WAV fixtures exercise mono/stereo equivalence, padded metadata,
subarray offsets, malformed lengths, unsupported formats and duration limits.
This is not yet wired to a live catalog or a player: authorized content
acquisition, revision/fingerprint verification, per-session cache, supported
compressed formats and playback integration remain. No actual user music was
accessed or committed.
