# Live 3D photos on Ferngrotto

The room service turns this route on only with private media enabled and all
of these explicit settings:

* HOLODECK_LIVE_DEPTH_PHOTO=1
* HOLODECK_LIVE_DEPTH_PYTHON: absolute path to the existing local Python with
  Pillow and CUDA PyTorch, plus the locally cached pinned model.
* HOLODECK_CONDUCTOR_GPU_LEASE_MODULE: absolute trusted Conductor module path,
  ops/home-server/gpu_lease.py.
* KR_GPU_LEASE_FILE and KR_GPU_QUARANTINE_FILE: explicitly set to the same
  absolute lease and quarantine paths used by the relay. Specify the relay
  defaults explicitly here when it has no overrides. The lease must exist.

Do not install or start a new service for this. The child takes the canonical
nonblocking lease before initializing CUDA; process termination also releases
the OS lock. The lease protects durable mesh reservations. The child refuses
to start while quarantine exists and does not clear any markers. Manual work
that bypasses the shared lease is not covered. Malformed configuration keeps
the playback route disabled. Media bytes are pipe-only; no exports or model
downloads. Report busy and keep ordinary 2D playback available.
