# Live 3D movie-window renderer

`tools/live-depth-movie.py` is the isolated renderer process used with
`tools/live_depth_movie.py`. Its arguments are:

```text
python -BI tools/live-depth-movie.py WIDTH HEIGHT FPS FRAMES CANONICAL_LEASE_MODULE LEASE_FILE QUARANTINE_FILE
```

* The private caller selects the source, seeks and decodes an exact bounded
  window to **packed RGB24** on stdin, then closes stdin. No media filename,
  URL, credentials, audio bytes or model path are accepted by this process.
* Width and height are even, 2–640 each with at most 230,400 pixels;
  FPS is an integer from 12–60, and 1–`FPS * 4` frames are allowed.
* Stdout is exactly one double-width, side-by-side RGB24 frame per input frame;
  output has no header. The caller owns presentation timestamps, audio and
  captions. It must bound the wall time, check the complete byte count and
  successful process exit, and discard the entire result on any failure.
* Exit 75 means the canonical Conductor lease could not be acquired, a mesh
  recovery reservation prevents acquisition, or quarantine is present.
  The caller should keep playing ordinary 2D. The process does not clear
  quarantine, start other services, write media, or wait for a running GPU job.
* Only after admission, load the offline pinned cached Depth Anything V2 Small
  model on CUDA (half precision and at most 10% allocator share). Load once per
  window, estimate every third frame plus hard cuts, and reset temporal state
  on a new window or seek. Missing CUDA/model/dependencies fail closed.
* Exit 1 means unavailable, invalid input/configuration, wrong frame count or
  broken pipe. Cancel by terminating the helper and its pipes on release,
  authorization loss, seek or deadline. Killing the process releases the OS
  lease; no output from an aborted window may be published or played.

Run `python -B tools/test_live_depth_movie_cli.py` and
`python -B tools/test_live_depth_movie.py` for synthetic validation, including
the FFmpeg seek and audio/cadence contract. These tests do not use real media or
CUDA. A real measured warm/sustained playback and contention trial is still
required; a per-window cold model load must not be mistaken for streaming
proof.
