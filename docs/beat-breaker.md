# Beat Breaker foundation

Version 1 accepts already-decoded mono Float32 PCM, 8–48 kHz, 1–180 seconds.
It computes 10 ms RMS rises, bounded onset peaks and a heuristic periodicity
score. Silence and low-confidence input require explicit manual tempo and
offset. Octave ambiguity and musical section/accent classification remain
future work; this is not a general-purpose beat tracker.

The renderer-neutral chart uses an opaque 64-hex fingerprint, version, seed,
difficulty and tempo/offset. It alternates hands with chest-relative positions
within 40 cm lateral and 20 cm vertical reach; no forced stepping. Manual
tempo/offset is supported. Original synthetic pulse fixtures exercise this
contract. No live audio was fetched, decoded, uploaded or persisted. Authorized
decode, revision-bound cache, game clock, scoring, controller mapping, and
playback integration remain; charts are not ranked or exposed to clients yet.
