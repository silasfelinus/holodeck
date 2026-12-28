# Live 3D movie render windows (t-163)

This small renderer is an internal building block, not a movie player or live
setting. It never reads a source path or opens a model or playback grant.

- Feed a short window of decoded, even-sized RGB24 frames (up to four seconds,
  640 pixels on the longest side, at most 230,400 source pixels). Depth runs on
  the first frame, at a short stride, and immediately after a detected hard cut.
  The renderer smooths depth between samples, resets on a cut or a new window,
  and limits disparity to 0.6% of source width per eye.
- One frame in, one left/right-packed frame out. Width doubles, height and frame
  count stay unchanged. RGB results are not an MP4, a persistent export, or a
  stream grant. The caller owns source timestamps, audio and captions.
- The room-service integration must use the current private playback grant and
  recheck authorization at delivery. Disable by default, use the canonical GPU
  lease and mesh-quarantine policy (no competing scheduler), and leave ordinary
  2D running if the renderer is busy. On seek, next, pause or access loss, discard
  prefetched output for the old generation and tear down its pipes. Never cache
  derived frames across users. Do not expose local paths or add a write to the
  media library.
- Bounded windows alone do not prove smooth playback. Measure worker warm/cold
  start, stalls and Art Queue coexistence before enabling any route. The CPU
  tests supply synthetic depth; the optional FFmpeg test uses a generated video
  with different audio before and after a seek. It checks decoded stereo
  dimensions, exact frame count, aligned track lengths and the selected audio.
  This is not AI inference, production playback, caption support or a headset test.

Run from the repo root with Python, NumPy and OpenCV:

```text
python -B -m unittest discover -s tools -p test_live_depth_movie.py -v
```