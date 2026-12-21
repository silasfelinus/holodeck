# Infinite Gallery: screen engine and Wall of Wonders

Conductor holodeck t-032, owner roadmap of 2026-12-21, Phase 1. The Infinite
Gallery is its own destination, not the hub cinema or the Butterfly Gallery.
One screen system and one configuration format serve every layout; Phase 1
ships the engine and the first layout, the **Wall of Wonders**.

## Getting there

All eight walls of the hall already have a doorway, so the gallery stands on
its own open floor far to the west. Three ways in and out:

- **Flat page:** the **Infinite Gallery** button in the dock (it reads
  **Back to the hub** while you are there).
- **Headset:** the tablet's **Comfort** page, bottom row: **Infinite Gallery ▸**
  or **Back to the hub**.
- **In the gallery:** the glowing arch behind the arrival spot, or **Back to the
  hub** on the lectern board.

A hub doorway, shared sessions and teleport destinations are Phase 6.

## The screen engine

`packages/gallery-core/screens.ts` holds the configuration (schema version 1),
strictly parsed: no unknown fields, paths, URLs or grants.

- **Fleet:** four tiers. Default (owner direction): 1 giant, 3 midsize, 12 small
  and 20 auxiliary, 36 in all. Runtime counts up to 2 / 8 / 64 / 160 per tier and
  200 screens in all. The giant, midsize and small screens (16 by default) are
  offered a live video first; auxiliary screens default to slideshows.
  The old 12-frame limit in the gallery timeline is now 256.
- **Shapes:** a picture shape per tier (16:9, 4:3, 3:2, 1:1, 21:9, 9:16, 3:4), and
  per-screen overrides (scale, offset, shape). Pictures are fitted inside the
  screen, never cropped.
- **Groups:** each group lists screens by tier (`tier:small`) or by name
  (`small-3`); a named screen belongs to the first group that names it. A group
  has a program, audio (muted, volume) and a synchronized switch. Screens no
  group lists show their test pattern.
- **Programs:** test pattern; slideshow from up to eight authorized folders with
  each screen on its own random deadline between a shortest and longest time
  (3 to 600 seconds), or every screen at once when synchronized; random videos
  from up to eight folders, each screen moving on when its video ends (no repeat
  until the folder is used up), or one video on every screen of a synchronized
  group; fixed picture or video; off. Pause, next and reshuffle per group or for
  all.
- **Audio:** video starts muted. With *one group heard at a time* on (the
  default), unmuting a group mutes the others.
- **Video budget:** live decoders are the scarce resource. The plan
  (`budget.ts`) ranks video screens by apparent size and visibility, counts a
  synchronized group as one decoder, and keeps a playing screen unless a
  newcomer matters 1.5 times more. Profiles: Quest 2, 4 live videos; desktop, 6
  (the room service gives one viewer 8 playback grants in all). Screens over
  budget show "Video waits for a free player". These are budgets, not proven
  limits: measured limits come from the Phase 5 stress tests.

## Wall of Wonders

`packages/gallery-core/wall.ts`. The mosaic is a grid of 16:9 cells (default
8 rows by 20 columns, 1.5 m cells, 0.12 m spacing). Each tier spans a square
block (giant 6, midsize 3, small 2, auxiliary 1); screens take the free block
nearest the centre in tier order, so the giant sits dead centre and the rest
grow out around it, alternating sides. The mosaic is bent onto a cylinder
(curvature 0 flat to 1 a full circle at the viewing distance, never past about
300°), each screen tips gently toward a standing viewer, and the giant faces
straight back at the viewing spot (default 13 m). When the fleet does not fit,
the mosaic widens two columns at a time; a screen too big for the rows is
reported, never overlapped.

## Media and privacy

Everything comes through the existing authorized catalog, with no second index:

- Pictures: the catalog's 360 px thumbnails for small and auxiliary screens;
  for the giant and midsize screens a short-lived private grant's 1600 px screen
  preview, one grant at a time, revoked as soon as the bytes are in. Decoded
  pictures are capped (96) in memory; leaving the gallery drops them.
- Videos: one ordinary private grant per live decoder, renewed every two minutes
  and revoked when the screen stops or you leave. A browser that cannot play the
  original uses the room service's compatible copy where offered; a video that
  fails is skipped.
- Folder lists are walked through the same capped, revision-pinned walk the
  server uses (8 folders, 80 pages, 4,000 items) and asked for again every two
  minutes, so a revoked folder empties its screens. Mature libraries follow the
  device's mature-media switch.
- Phase 1 viewing is private to you; nothing is sent to the room.

## Saved walls

Authenticated HTTPS GET/POST `/media/gallery-configs` stores up to 12 named
configurations per account beside the gallery foldersets: atomic, revisioned
(a stale save gets 409 and the panel refreshes the list), 192 KiB at most. Every
load and save rechecks each folder and fixed item through the catalog; a wall
that refers to anything you can no longer open is hidden whole, name included,
and kept on later saves. The wall you are looking at is also kept in this
browser (`holodeck:gallery-config`) so it comes back as you left it.

## Controls

- **Flat page:** the **Infinite Gallery** panel: screens per tier and shapes,
  the wall settings, groups (screens, program, folders browsed from your
  libraries, timing, sync, mute, volume), the video budget and sound focus,
  saved walls (save under a name to create or overwrite, load, delete) and a
  diagnostics line: placed screens, live and wanted videos, texture memory
  estimate, frame rate, columns and sweep.
- **Headset:** the lectern board at the viewing spot: 16 / 36 / 64 / 100 screens,
  sound focus, pause, next, reshuffle, flatter or curvier, nearer or farther,
  saved walls, back to the hub.

The gallery tablet section and pointing at a screen to program it are Phase 4.

## Quest 2 budget

Screens are flat planes with one texture each (giant 1024 px wide, midsize 640,
small 384, auxiliary 256: about 12 MB for the default 36), one merged bezel
mesh, and nothing built until the first visit. Pictures change with a four-step
crossfade; videos draw at 30 / 24 / 15 / 12 frames a second by tier. Physical
headset evidence and measured limits are separate (Phase 5).
