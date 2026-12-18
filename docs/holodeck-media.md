# Holodeck Media (cinema and photo browser)

**Holodeck Media** (header button, enabled once you have joined a private room)
is the visual library over the existing authorized media catalog. It has no
second index, crawler or stream path. It uses the same `/media/libraries`,
`/folders`, `/items` and `/content` routes that Serendipity's Media tab uses.

- Library tabs (one per provisioned library) plus **Recent**; folder tiles
  and a breadcrumb trail; library search.
- Films and episodes are poster tiles. Titles are cleaned from file names
  (`The.Matrix.1999.1080p…` → *The Matrix · 1999*; `Show.S03E10.Blink…` →
  *Blink · Show · S3 · E10*).
- Photos show real thumbnails. The browser reads each photo (16 MiB or less)
  through bounded, authorized range requests and shrinks it locally. Thumbnails
  are kept in memory for the session only.
- One click plays the item **privately** on the in-room cinema screen through
  the existing private-viewing grants. A video starts with sound and resumes
  where you stopped. A photo starts a slideshow over the photos in that folder
  (10 s, adjustable). A now-playing strip gives previous/next (or ±15 s),
  play/pause, interval and stop.
- Recent and resume points are kept in this browser's local storage under
  your Kind Robots account ID: opaque item IDs and display names only, never
  paths or credentials.

Shared (room) sessions are unchanged; while one is active the browser asks you
to leave it before starting private viewing.

## Turning it on: Alexandria libraries

The room service only serves media once it is started with a media config
and an ID key. Make both with one command from the Holodeck checkout on the
room-service host (Node 24):

```
node tools/media-provision.mjs --out D:\holodeck-media --users <your KR user id>,<Kate's KR user id>
```

By default it looks under `\\192.168.7.172\pc` for `movies`, `tv`,
`musicvideos`, `pictures`, `kindrobots\images` and `music` (owner direction
2026-12-16: selective general roots, not all of `pc` or `personal`). Folders
it cannot find are skipped and listed. Use `--share` for another base and
`--only movies,tv,pictures` to pick libraries. It:

1. writes `media-config.json`, marking each library enabled and reviewed-general
   for exactly the listed user IDs;
2. creates `media-id.key` (32 random bytes) **only if it does not exist**, so
   item IDs, Recent and resume points stay stable;
3. loads the catalog with the room service's own startup loader and prints
   how many videos/photos each library holds and how long indexing took.

Then set `HOLODECK_MEDIA_CONFIG` and `HOLODECK_MEDIA_ID_KEY_FILE` to the two
printed paths on the room service and restart it. TLS must already be
configured (media is refused without it). The output folder must be outside
every library. The tool refuses otherwise.

## Known limits

- Playback is direct only. MP4 (H.264/AAC) and WebM play in Chrome and on
  Quest. Many MKV files use codecs the headset browser cannot decode. Those
  show "needs conversion". Full-length authorized transcoding is t-029's
  remaining fallback work; the existing converter is for short clips.
- Video tiles are designed posters, not frames from the film. Server-side
  poster frames would need ffmpeg on the room-service host.
- Embedded/external subtitles are not wired yet.
- The browser is a page overlay: use it from a desktop or the Quest browser
  before entering VR. In immersive mode, the creator tablet's media controls
  drive the same slideshow and playback.
- A library over 250,000 files and folders reports "could not be indexed".
  Split it with `--only` or narrower folders.
