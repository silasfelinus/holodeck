# Live 3D photo groundwork (Holodeck t-163)

This is not the Video Gen export flow. The Live 3D switch on the private
player will request one ephemeral stereo pair for the currently open photo,
then use the existing stereo cinema. No library copy is written.

The optional room-service converter provides an admin-only
`POST /media/playback/<grant>/depth-photo` action. It uses the current
browser-bound private playback grant and its bearer, never a path/URL from the
client. Shared grants and non-image files cannot use it. Existing room media,
including mature-media checks, still applies. The route checks the media
identity/version again before returning bytes and cancels on disconnect,
revocation, expiry or timeout. It handles one conversion at a time.

The existing Media tab and desktop playback strip switch the current private photo into the per-eye cinema view and back to 2D. Starting the conversion holds the slideshow on the selected photo. Next, stop, sign-out and loss of access clear any pending preview.

The local bridge requires a trusted Python/helper path and an injected GPU
admission lease; it must not be enabled without admission from the existing
GPU scheduler. The command-line helper is offline-only and converts stdin
JPEG/PNG/WebP to bounded SBS PNG without saving derived media. This patch does
not register a production converter by default or change standard room
startup. A helper failure leaves ordinary no-conversion playback untouched.

On Ferngrotto, a cold helper process took 10.84 s to produce a 1280×356
stereo image with different eyes from a synthetic 720×400 image. A later cold run through the canonical lease took 27.37 s; player, room, and renderer deadlines allow that while cancel remains available. Warm-start
and physical Quest comfort remain unmeasured. Separately, a six-second
synthetic movie benchmark using depth every third frame plus an immediate
refresh on a hard cut delivered 144 H.264 frames and 283 AAC packets in
2.14 s (67.2 frames/s, first fragment at 0.39 s), with the model already
warm. This is not a headset or production movie result; moving-object edge
quality, sustained playback, seeking and loaded-GPU performance remain open.
