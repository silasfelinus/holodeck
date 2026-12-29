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

## Keep the opt-in across Holodeck Up

Use a private JSON file on the paired host. Keep it outside your repository and
all served media roots. Use a private host directory and keep its permissions
restricted to the Windows account running Holodeck and its administrators.
The supported fields are listed below; unknown fields are rejected. Replace the
examples with real paths from the existing approved pilot and use the **same**
lease and quarantine paths as the relay. Do not create a new independent lease.
The lease file must already exist; the quarantine marker itself may be absent.

```json
{
  "photos": true,
  "movies": false,
  "python": "D:/private/python/python.exe",
  "leaseModule": "D:/code/conductor/ops/home-server/gpu_lease.py",
  "leaseFile": "D:/private/shared-gpu.lease",
  "quarantineFile": "D:/private/shared-gpu.quarantine"
}
```

Ordinary runs reuse the last explicitly saved settings file pointer. Holodeck Up
validates the file before restarting its services and saves only the pointer in
its state. Only the room service gets the allowlisted runtime values. Leave
`movies` false unless the separate movie pilot has been approved; movie opt-in
also requires `ffmpeg`, the absolute path to the existing FFmpeg executable.

```powershell
node tools/holodeck-up.mjs --media D:/holodeck-media --live-depth-settings D:/private/live-depth-settings.json
```

Nothing is enabled by default. To disable both options and keep them off on future
runs:

```powershell
node tools/holodeck-up.mjs --media D:/holodeck-media --live-depth-settings off
```
