# Infinite Gallery: screen engine, Wall of Wonders, Infinite Museum and Floating Dreamscape

Conductor holodeck t-032, owner roadmap of 2026-12-21. The Infinite
Gallery is its own destination, not the hub cinema or the Butterfly Gallery.
One screen system and one configuration format serve every layout: the
**Wall of Wonders** (Phase 1), the **Infinite Museum** and the **Floating
Dreamscape**, with six environments to put round any of them (Phase 2). The **gallery tablet** runs all
of it from the headset (Phase 4).

## Getting there

**From inside the hub** (owner direction 2026-12-21: "Link should be inside the
holodeck hub, not only reachable outside for testing"): a lit gate stands in
the hall, ahead of the spawn and left of the Media Room doorway. Walk into it,
click it from within 6 m, or point a controller at it and pull the trigger, on
the flat page and in the headset. Leaving puts you back in the hall in front of
the gate. Every wall of the hall already has a doorway, so the gate is
free-standing and the gallery itself is on its own open floor far to the west:
stepping through moves you there at once, without closing the page or ending VR.

There are also shortcuts, and ways back:

- **Flat page:** the **Infinite Gallery** button in the dock (it reads
  **Back to the hub** while you are there).
- **Headset:** the tablet's **Comfort** page, bottom row: **Infinite Gallery ▸**
  or **Back to the hub**, with **Gallery controls ▸** beside it.
- **In the gallery:** the glowing arch behind the arrival spot, or **Back to the
  hub** on the lectern board.

Shared sessions and teleport destinations are Phase 6.

## The screen engine

`packages/gallery-core/screens.ts` holds the configuration (schema version 4;
versions 1 to 3 are upgraded as they are read), strictly parsed: no unknown fields, paths, URLs or grants.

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
- **One screen:** any screen can have a program of its own, and go back to its
  group. It is a group that names just that screen (`only-small-3`), so nothing
  new is stored. Changing one screen never changes what the others show, and a
  screen that only had its sound changed carries on with the same picture or
  video. *Keep this one* turns what a screen shows now into its fixed picture
  or video. Up to 48 groups in all, so each of the default 36 can be separate.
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

## Infinite Museum

`packages/gallery-core/museum.ts` (plan and walking), `museumHang.ts` (which screens
hang where), `museumBuild.ts` (geometry); `galleryMuseum.ts` draws it. Choose it under
**Layout** in the panel, on the gallery tablet's *Home* page, or from the lectern board.
The hub's gate opens straight into it when it is the layout in use.

**The building.** Halls 24 m square stand on an open grid, three floors high to begin with
(2 to 4), after the owner's picture: a lattice column spreading into a glass roof, a ramp
winding round it, stairs up the sides, balconies with glass balustrades, murals and
sculptures. Every side of every floor has a door to a wing of rooms (3 between two halls,
2 to 5), and each wing ends in another hall. Rooms come in three kinds, with a wall in the
middle, with bays, or open, each with its own name and colours. Everything follows
from the museum's number (1 to 9,999) and where the place stands: nothing is stored, and a
room met again is the same room. **Another museum** goes to the next number. It goes on for
60 halls to the west, north and south, about 3 km or more each way, and one hall to the east,
where the hub stands.

**Exhibitions.** The fleet is the one the other layouts use, however far anyone walks. A hall
takes 60% of the screens and a room half; the rest already hang behind the nearest door. When
a door has closed behind the visitor, the screens from there are carried to the next
room and move on to new pictures or videos (a synchronized group and a kept picture stay as
they are). A place in sight is never touched, so nothing pops up or vanishes. A
fleet too big for the rooms has every picture smaller by the same amount.

**Getting about.**

- *Walk* with the keys or the headset's walking stick. The floor under the visitor, the ramp, the
  stairs and the walls are worked out from the plan, not from meshes: no step is taken off a
  balcony, through a wall or under something too low, and height changes only with a step the
  visitor takes. Someone who leans through a wall in the headset is let back out.
- *Doors* slide open from 4.5 m and close behind. They are also what keeps the headset's work
  small: only the place the visitor is in, and a room behind an open door, is ever drawn.
- *Teleport* to any floor in sight, ramp and stairs included, or to a floating light: two on each floor of
  a hall, two in each room.
- **Next room** and **To floor N**, on the tablet, the board and the panel, need no walking at
  all. Next room prefers one not seen yet.
- The lectern and the arch back to the hub stand in every hall, in the same place.

**Around it.** The sky shows through the halls' roofs. Coming from the Dark room the museum
opens under Cloud Kingdom; any surroundings can be chosen, and the Dark room there is the visitor's own sky.

**Cost.** A three-floor hall is about 9,000 triangles, a room a few hundred, all unlit with
the shade in the vertex colours: up to six meshes a place, one more for every door and one for
every frame. At most five places are kept built. Two extra textures: 1024 x 1024 each for the signs and the murals.

## Floating Dreamscape

`packages/gallery-core/dreamscape.ts`. No floor unless you ask for one: every screen floats round one
home spot and faces it squarely. Choose it under **Layout** in the panel, or
with **Go to the Floating Dreamscape** on the lectern board.

- **Arrangements:** *Sphere* (all round, as evenly as the sizes allow), *Rings*
  (level circles, big screens on the middle one), *Spiral* (one ribbon winding
  up on one side of the giant and down on the other) and *Floating clusters*
  (loose clouds at different depths). The first giant is always straight ahead.
- **Distance** 4 to 18 m (default 7), **size** 0.4 to 2, **density** 0 spread
  out to 1 gathered in front. A fleet that does not fit at the chosen distance
  moves out as a whole until it does, 24 m at most, and the diagnostics line
  says so.
- No screen hides another from the home spot. The placer projects each screen
  onto the others' planes to check, which also means they can never touch.
  Per-screen overrides are applied afterwards and may overlap on purpose.

**Moving about.** Nothing ever moves the visitor by itself.

- *Standing still* is the default. A thin ring of light marks the spot; on the
  flat page the walking keys only lean inside it.
- *Teleport:* six spots, at three or more heights, one of them an overlook from
  outside. Click a floating light, point a controller at one, use the
  teleport stick onto a ring, or press **Next spot**.
- *Flight* is optional and off by default. On the flat page the walking keys
  then go where you look; in the headset the walking stick does, at the speed
  chosen on the tablet's Comfort page, with no build-up or glide. With stick
  walking set to off there is no stick to fly with. Flight stops 30 m out.
  Switching it off sets you down at the nearest spot.

## Floors

Owner direction 2026-12-21: every floor can be hidden, and floating through space
starts without one. **Floor** is on the gallery tablet's *Home* page, the lectern
board and the desktop panel, and is saved with a setup.

- *Off to begin with* in the Floating Dreamscape, whatever is around it, and
  behind the Wall of Wonders in Cosmic Void and The Void. *On to begin with* for the Wall of
  Wonders in the Dark room, Oceanic Dream, Psychedelia, Cloud Kingdom and Bioluminescence, and always for the Infinite Museum, whose
  floors and stairs are there to be climbed.
- Each layout keeps its own choice (`floors` in the configuration; null follows
  the default above). Setups saved earlier open with the defaults.
- A hidden Wall of Wonders floor is only not drawn: you walk and teleport on it as
  before.
- The museum's hidden floors turn to clear glass, with whatever is around the museum below them,
  and are walked on as before; stairs and ramp stay solid.
- The Dreamscape's floor is dark glass at your feet, to look at only: you still
  stand in the rings of light or fly, and screens below it can be seen and picked.

## Environments

`packages/gallery-core/environments.ts`. The owner's six, after his mood pictures, chosen
under **Around you** in every layout:

- **Cosmic Void**: nebulae, a ringed planet, drifting golden lights.
- **Oceanic Dream**: jellyfish, fish, coral spires, light from the surface.
- **Psychedelia**: scalloped rings opening round a low sun, rings of beads down the line
  to it, targets hanging in the air, round-headed pillars on a plain with a river of light.
- **Cloud Kingdom**: floating islands, castles, waterfalls, birds.
- **Bioluminescence**: a misted forest at night, mushrooms as tall as houses, spores and fireflies.
- **The Void**: nothing but a floor and a ceiling far off, each holding one pool of violet and
  blue light, with obelisks and dust between them.

**Dark room** is not The Void: it keeps Phase 1's plain look under the visitor's own sky, and
the Dreamscape does not offer it. The ground of Psychedelia, Bioluminescence and The Void
lies 34 m down, so the visitor floats at the height of the mushroom caps. Each is:

- a panorama from one fragment shader, drawn once into a 2048 x 1024 texture
  (8 MB) when it is chosen, never per frame;
- a lighting profile: a tint for the page's own light, and sky, ground and sun
  worked into the props' colours, so no live lights are added;
- 9 to 16 procedural props, one draw call each, 2,000 to 19,000 triangles,
  always farther out than flight can reach;
- **Moving scenery**, which can be switched off and stays off when the device
  asks for less motion. Only props move; the panorama never does. Nothing flashes: no light
  gains or loses a third of itself in a second, which the unit suite checks for every
  environment. Psychedelia's rings are wide and softly shaded, since fine hard stripes
  are hard on the eyes even when they are still.

While one shows, the visitor's own sky is hidden and stops drawing.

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

## Saved setups

Authenticated HTTPS GET/POST `/media/gallery-configs` stores up to 12 named
configurations per account beside the gallery foldersets: atomic, revisioned
(a stale save gets 409 and the list is refreshed), 768 KiB at most. Every
load and save rechecks each folder and fixed item through the catalog; a wall
that refers to anything you can no longer open is hidden whole, name included,
and kept on later saves. That includes a picture a screen was told to keep: if the
file is deleted, the setup is hidden until it is back.

The wall you are looking at is also kept in this browser
(`holodeck:gallery-config`) so it comes back as you left it, along with which
setup it came from (`holodeck:gallery-setup`), so the tablet and the panel can say
that it has changed and save it again under its own name. Opening a setup can be
undone. The video budget belongs to the device: a setup saved at the desk opens
on a headset with the headset's budget. Folder names are looked up when needed
and never stored.

## Controls

- **Flat page:** the **Infinite Gallery** panel: layout and surroundings, screens
  per tier and shapes, the chosen layout's own settings, one screen (click it in the
  gallery and the panel opens on it), groups (screens, program, folders browsed from your
  libraries, timing, sync, mute, volume), the video budget and sound focus,
  saved setups (save, save as, load, undo, rename, delete) and a
  diagnostics line: placed screens, live and wanted videos, texture memory
  estimate, frame rate and how the arrangement was built.
- **Headset, any screen:** point at it and pull the trigger. Its frame lights and
  the tablet comes up on its controls, whether or not it was in hand.
- **Headset, the gallery tablet** (`galleryTablet.ts`, drawn by
  `galleryTabletView.ts`): opens by itself on the gallery's pages when gripped in
  the gallery. Four pages, by owner direction (2026-12-21, after a first version had
  fifteen), with the tablet's whole face to themselves; **Menu ▸** leads to
  everything else, and **Gallery ▸** in the header there leads back.
  - *Home*: layout, floor, surroundings, 16 / 36 / 64 / 100 screens, what plays, pause,
    next, sound, saved setups and the way back to the hub; in the museum also which floor and
    room this is, the next room and the next floor.
  - *What plays*: for the screen pointed at, the screens of its size (or its custom
    group), or every screen. Slideshow, videos or off, folders, how often pictures
    change, next and sound; for one screen also keep this one, size and *Play what the
    others do*. A screen set on its own keeps its choice when the rest change, until
    *Include* brings it back.
  - *Folders*: browse and add, subfolders always included.
  - *Saved setups*: one press opens, undo, save, save as new (it names itself after
    the first folder it shows, or the layout), delete with a second press.
  - Only in the desktop panel: counts and shapes by size, wall spacing, the museum's floors and rooms, custom groups,
    exact slideshow times, together or independent, volume, subfolders left out,
    the video budget, diagnostics, and typing or changing a setup's name. The full
    performance panel is Phase 5.
- **Headset, the lectern board** at the viewing spot: 16 / 36 / 64 / 100 screens,
  sound focus, pause, next, reshuffle, nearer or farther, layout, surroundings, floor,
  motion, saved walls, back to the hub; flatter or curvier on the wall;
  arrangement, size, density, flight and next spot in the Dreamscape; next room, next floor,
  picture size and another museum in the museum.

Not possible yet: choosing files that lie directly in a library's top level (a
program takes folders), and picking a fixed picture by name.

## Quest 2 budget

Screens are flat planes with one texture each (giant 1024 px wide, midsize 640,
small 384, auxiliary 256: about 12 MB for the default 36), one merged bezel
mesh, and nothing built until the first visit. Pictures change with a four-step
crossfade; videos draw at 30 / 24 / 15 / 12 frames a second by tier. Physical
headset evidence and measured limits are separate (Phase 5).
