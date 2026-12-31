# Infinite Gallery: screen engine, Wall of Wonders, Infinite Museum and Floating Dreamscape

Conductor holodeck t-032, owner roadmap of 2026-12-21. The Infinite
Gallery is its own destination, not the hub cinema or the Butterfly Gallery.
One screen system and one configuration format serve every layout: the
**Wall of Wonders** (Phase 1), the **Infinite Museum** and the **Floating
Dreamscape**, with six environments to put round any of them (Phase 2). The **gallery tablet** runs all
of it from the headset (Phase 4), and the **speed test** says what a device can carry (Phase 5).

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

- **Flat page:** **Places**, then Infinite Gallery; **← Leave the gallery** in the dock leads back.
- **The tablet**, in the headset and on the page: the **Gallery** tab, then **Go to the gallery** or **Back to the
  hub**. The **Settings** page's bottom row does the same.
- **In the gallery:** the glowing arch behind the arrival spot, or **Back to the
  hub** on the lectern board.

Shared sessions and teleport destinations are Phase 6.

## The screen engine

`packages/gallery-core/screens.ts` holds the configuration (schema version 6;
versions 1 to 5 are upgraded as they are read), strictly parsed: no unknown fields, paths, URLs or grants.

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
  budget show "Video waits for a free player". These are starting points, not proven
  limits: the speed test below says what a device really holds.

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

**Cost.** A three-floor hall is about 11,000 triangles, a room up to 2,500, all unlit with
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
  chosen on the tablet's Settings page, with no build-up or glide. With stick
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

- **Cosmic Void**: nebulae, a ringed planet, a comet, drifting golden lights.
- **Oceanic Dream**: jellyfish, a whale, fish, coral spires, light from the surface.
- **Psychedelia**: scalloped rings opening round a low sun, rings of beads down the line
  to it, targets hanging in the air, round-headed pillars and lotuses on a plain with a river of light.
- **Cloud Kingdom**: floating islands, castles, waterfalls, birds, three balloons.
- **Bioluminescence**: a misted forest at night, mushrooms as tall as houses, giant ferns, spores and fireflies.
- **The Void**: nothing but a floor and a ceiling far off, each holding one pool of violet and
  blue light, with obelisks, dust and one great hoop between them.

**Dark room** is not The Void: it keeps Phase 1's plain look under the visitor's own sky, and
the Dreamscape does not offer it. The ground of Psychedelia, Bioluminescence and The Void
lies 34 m down, so the visitor floats at the height of the mushroom caps. Each is:

- a panorama from one fragment shader, drawn once into a 2048 x 1024 texture
  (8 MB) when it is chosen, never per frame;
- a lighting profile: a tint for the page's own light, and sky, ground and sun
  worked into the props' colours, so no live lights are added;
- 10 to 17 procedural props, 2,000 to 22,000 triangles, one draw call for each that moves and one for all the rest,
  always farther out than flight can reach;
- **Moving scenery**, which can be switched off and stays off when the device
  asks for less motion. Only props move; the panorama never does. Nothing flashes: no light
  gains or loses a third of itself in a second, which the unit suite checks for every
  environment. Psychedelia's rings are wide and softly shaded, since fine hard stripes
  are hard on the eyes even when they are still.

While one shows, the visitor's own sky is hidden and stops drawing.

## Asset kits

Owner roadmap Phase 3: "reusable modular asset kits rather than ... a unique model for every screen". The
owner's list proposed 62 pieces in ten families. Every piece here is a function that adds triangles to a
mesh (`packages/gallery-core/kit.ts`, `frames.ts`, `stage.ts`, `museumBuild.ts`, `environments.ts`), with its light
worked into the vertex colours. No model file is committed, and a
whole set (all the frames, all the furniture, all the lanterns) is one mesh and one draw call.

| Family | Proposed | Here |
| --- | --- | --- |
| Screen frames | 8 | 8: slim, white mount, gilded, timber, deep box, line of light, studio brackets, beads |
| Floating mounts | 4 | 4: thrusters, coral, cloud, leaves |
| Walls and partitions | 6 | 6: museum wall with skirting, coloured wall, mural wall, partition, glass balustrade, the Wall's lit kerb |
| Floors, platforms, balconies | 6 | 7: the Wall's deck, hall tiles, room boards, rug, balcony, clear glass, the Dreamscape's dark glass |
| Stairs, ramps, bridges | 6 | 4: the stair flight, its landing, the winding ramp, the bridge onto it |
| Pillars and accents | 6 | 6: hall pier, lattice column, pylon, truss tower, obelisk, round-headed pillar |
| Seating and furniture | 4 | 5: bench, curved sofa, pouf, ring seat, control desk |
| Lights | 4 | 5: strip, ring pendant, spotlight, bollard, paper lantern |
| Teleport markers | 3 | 3: petal ring, inlaid ring, floating light |
| Decorations | 15 | 15 and more: potted tree, three kinds of sculpture, murals, and what is in the six environments above |

Left out: two more kinds of stairs or bridges, because no layout has a place for them yet.

**Generated models.** The owner asked for the trees, the sculptures and the whale as real models, made on the owner's own GPU
(2026-12-23). Conductor's `projects/holodeck/art/GALLERY-MODELS-ROUND-1.yaml` asks for them, the owner approves
each one in Kind Robots Admin, and the page reads the approved ones from the same catalog as the hub's throne
(`/kr-mesh`, checked by digest, only copies of 10,000 triangles or fewer). `galleryModels.ts` keeps the bare
triangles; `packages/gallery-core/models.ts` stands each piece up, tells its pot, trunk and leaves or its stand
and figure apart by shape, finds the whale's nose, and the kits merge it in with their own colours. The scenery has no
lamp, so each point also keeps how open it stands (`open`), which darkens folds, faces and undersides. Two pieces lose the
ragged sheet their picture's shadow became (`SHADOW`; a newer robot without one keeps its foot), and the potted tree, which came back as bare twigs, gets cushions
of leaves at its branch ends (`pads`). The second
reading robot (2026-12-30, made without a shadow) is turned square to its block, which takes the stand's colour, and gets
pale lenses over its own eyes (`eyes`); a robot without those eyes is left as it was made. Statues look towards the middle of their hall, and every hall takes the next
sculptures in turn, so all three and the hoops come round. In the museum
they are one more draw call for each place in sight. Until a piece is approved, or if it cannot be read, the shape
made in code stands there. `data-gallery-models` on the canvas names the ones in use.

| Piece | Where |
| --- | --- |
| `gallery-hall-tree` | the tree in every museum hall |
| `gallery-potted-tree` | the two trees on the Wall of Wonders' deck |
| `gallery-sculpture-embrace`, `-bear`, `-reading-robot` | plinths in the museum's halls and rooms, with a hoop among them now and then |
| `gallery-whale` | Oceanic Dream |

- **Frames.** *To suit the place* gives each surroundings its own, and the museum a mixed hang, the same picture always
  in the same frame. **Frames** in the desktop panel puts one style on every screen, saved with the setup (`frames`).
  On the Wall a frame keeps to its own half of the gap, however narrow. The lit border of the chosen screen is the frame's shape.
- **The Wall of Wonders** stands on a deck with sofas and trees behind the viewing spot and, from 9 m, desks before
  it; pylons end it under an open sky, a lighting rig in the Dark room. All of it goes with the floor, so Cosmic Void and The Void stay
  empty. Seats and trees stop someone who walks into them.
- **The Dreamscape** has mounts under its bigger screens and lanterns beyond the farthest one.
- **Seats, lights and trees round the screens** in the panel's Performance part belongs to the device
  (`performance.furnishing`): *all, with reflections and glow* (desktop), *all, without* (Quest 2), or *none*. The
  screens' reflections in the deck are the same screens drawn once more upside down, in the same draw calls. The museum
  is not changed by it.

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
  minutes, so a revoked folder empties its screens. A choice with more in it than
  that plays 4,000 at a time, taken evenly from all of it, and a different 4,000
  each day. Mature libraries follow the device's mature-media switch.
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
undone. The performance settings belong to the device: a setup saved at the desk opens
on a headset with the headset's budget. Folder names are looked up when needed
and never stored.

## Controls

- **Flat page:** the **Infinite Gallery** panel: layout and surroundings, screens
  per tier and shapes, the chosen layout's own settings, one screen (click it in the
  gallery and the panel opens on it), groups (screens, program, folders chosen from a wall of
  posters, timing, sync, mute, volume), sound focus, **Performance** (below),
  saved setups (save, save as, load, undo, rename, delete) and a
  diagnostics line: placed screens, live and wanted videos, texture memory
  estimate, frame rate and how the arrangement was built.
- **Headset, any screen:** point at it and pull the trigger. Its frame lights and
  the tablet comes up on its controls, whether or not it was in hand.
- **Headset, the gallery tablet** (`galleryTablet.ts`, drawn by
  `galleryTabletView.ts`): opens by itself on the gallery's pages when gripped in
  the gallery. Four pages, by owner direction (2026-12-21, after a first version had
  fifteen), with the tablet's whole face to themselves; **Media ▸** leads to
  everything else, and the **Gallery** tab there leads back. The page has the same tablet beside the
  picture ([the page](flat-page.md)), and a click on a screen turns it to that screen.
  - *Home*: layout, floor, surroundings, 16 / 36 / 64 / 100 screens, what plays, pause,
    next, sound, the speed test, saved setups and the way back to the hub; in the museum also which floor and
    room this is, the next room and the next floor.
  - *What plays*: for the screen pointed at, the screens of its size (or its custom
    group), or every screen. Slideshow, videos or off, folders, how often pictures
    change, next and sound; for one screen also keep this one, size and *Play what the
    others do*. A screen set on its own keeps its choice when the rest change, until
    *Include* brings it back.
  - *Folders*: the poster wall below, subfolders always included. It scrolls like
    the Library: pull it, wheel it or use the stick.
  - *Saved setups*: one press opens, undo, save, save as new (it names itself after
    the first folder it shows, or the layout), delete with a second press.
  - Only in the desktop panel: counts and shapes by size, wall spacing, the museum's floors and rooms, custom groups,
    exact slideshow times, together or independent, volume, subfolders left out,
    the performance readings and settings, and typing or changing a setup's name.
- **Headset, the lectern board** at the viewing spot: 16 / 36 / 64 / 100 screens,
  sound focus, pause, next, reshuffle, nearer or farther, layout, surroundings, floor,
  motion, saved walls, back to the hub; flatter or curvier on the wall;
  arrangement, size, density, flight and next spot in the Dreamscape; next room, next floor,
  picture size and another museum in the museum. It hides the way the Holodeck's help
  card does (owner direction 2026-12-22): up for 20 seconds on arriving, then away. A
  single click of the left thumbstick hides it, or brings it up in front of you, wherever you
  are, for 60 seconds; every press on it starts another 60. One left behind in another
  room is brought over by the same click. In the gallery that click is the board's;
  everywhere else it is the help card's. With hands instead of controllers there is no
  stick to call it with, so it stays up. On the flat page it goes and comes back with
  the tablet beside the picture, with **Hide tablet** and **Show tablet**. `timedCard.ts` keeps
  the time for both cards.

### Choosing folders

Owner direction (2026-12-26): one wall of posters on the tablet and in the desktop
panel (`folderPicker.ts`; drawn by `folderShelf.ts` and `galleryPanel.ts`), with the
Library's own pictures, picture cache and scrolling.

- The first page is every category at once. A category holds its libraries, a library
  its folders, a folder its folders. Press a poster to go in, or its corner to choose
  all of it; a poster with nothing inside is chosen by pressing it anywhere. *▸ 4*
  means four folders inside.
- Only what fits the program is offered (`playsAs`): a slideshow offers photo, video and
  mixed libraries, random videos also films and television. Libraries of 3D models,
  music, comics, books and games are left out, and so is one that holds
  nothing of that kind. A mature library is offered by what is in it, not by its label.
- Mature categories, folders and names show only while the device's switch is on. The
  wall follows the switch at once, whichever way it goes. What was already chosen stays
  chosen, unnamed and not playing, while it is off.

Not possible yet: choosing loose files on their own (choose the folder or library
they are in), and picking a fixed picture by name.

## Performance

Owner roadmap Phase 5. The numbers here that carry over from one machine to another
are draw calls, triangles, texture sizes and video players. **No frame rate below comes from a headset**:
they come from the speed test, on the device in question.

### The speed test

One press: **Speed test** on the gallery tablet's *Home* page, or **Run the speed test** in the desktop
panel. It takes four to five minutes and needs nobody to touch or type anything:

1. **Five sizes** on the Wall of Wonders in Cosmic Void: 16 screens and 1 video, 36 and 4,
   64 and 8, 100 and 16, 200 and 16.
2. **The usual wall taken apart**, 36 screens each time: nothing changing at all, then pictures changing and no
   video, then 8 videos. Beside the 36 screens and 4 videos above, that tells what each of them costs.
3. **Every place** at 36 screens and 4 videos: the other five environments, the
   Floating Dreamscape, the Infinite Museum, then the Wall in the Dark room with all its furniture, reflections and glow,
   whatever the device usually shows.
4. **More scenery** beside the same 36: 10, 20, 40, then 80 separate pieces of 5,000
   triangles each, about one asset of a modular kit. This is the number the asset kits are planned from.
5. **Rubber ducks**, for Finders Keepers (`docs/finders-keepers.md`): one still picture and nothing else, with
   100, 200, 300, 500, then 900 of the ducks of *What the Duck?!* heaped round the visitor, half of them wearing
   something. They are copies of one mesh, drawn together. What holds here is how many a job may have about.

Each step settles for 2.5 seconds, or until every screen has its picture or video (6 at most), and is then measured for 6. A step that falls under 40% of the
display's rate for a second and a half ends at once, and bigger ones of its kind are left out;
scenery is tried unless the 36 screens had to be stopped. Taking the headset off starts the step again; after a
minute and a half away the test ends. **Stop**, any button on the lectern or any change of a
setting ends it. The visitor's own wall is never touched and is back afterwards; in the
museum and the Dreamscape that is at their arrival spot.

The test makes its own pictures and a nine-second 1280 x 720 video in the browser (long enough
that it seldom starts over while it is measured), so every
device meets the same ones, nobody's folders are opened, and the room service's limit
of 8 playback grants a viewer does not come into it. Your own films can be heavier
than that video.

**Reading it.** The tablet and the panel say in a line or two what held. *Smooth* means at
least 95% of the display's rate with at most 3% of frames late; *a little uneven* 85% and 12%. A frame is late when it
took more than one and a half beats of the display, unless a short one beside it made up for it: a headset wakes the page a
little early or late without missing anything. The copied result also counts, for each kind of work the page does only now
and then (the tablet or the board redrawn, a picture hung, a video's next frame copied), how many frames came right after it
and how many of those were late. In VR
the draw calls and triangles are for both eyes together. The result is written down after every step, so one that
ends because the browser gave up is still there afterwards, marked as cut short. In a
joined room it is also kept with the account (GET/POST `/media/gallery-speed-tests`, the newest 12, counts
and times only), so a test made in the headset can be read at the desk: **Performance**, **Results**,
**Copy this result**. **Use its settings** takes on what this device was seen to hold. Where even 16 screens
are a little uneven, a bigger wall or more scenery still counts as held when it keeps 95% of the smaller one's frames:
fewer videos would not have helped.

### Settings

They belong to the device and are not changed by opening a saved setup. Both profiles
start with full pictures and videos drawn 30 times a second; Quest 2 with 4 live videos, desktop with 6.

- *Live videos at most*, 0 to 6 (the room service lends one viewer 8 grants in all).
- *Picture detail*: full, medium or light, a share of each screen's width in pixels.
- *Videos drawn at most*: 30, 24 or 15 times a second.
- *Corners of the view in VR*: fixed foveation, only while in the gallery; left as the headset has it unless chosen.
- *Frames a second in VR*: *72, steadier* asks the headset for 72 while its wearer is in the gallery and gives its own
  rate back at the way out; it starts on for Quest 2, whose browser runs at 90. The speed test judges against whichever is on.
- *Seats, lights and trees round the screens*: see [Asset kits](#asset-kits).
- *Ease off by itself*: after three seconds under 88% of the display's rate the gallery
  copies videos to their screens half as often, then halves how many play, then leaves one and stills the scenery. It
  gives each back after 15 smooth seconds, and waits longer each time that turns out too soon. Off during the speed test.

### Readings

The desktop panel shows frame rate, late frames and the slowest one in twenty; the page's
own work a frame, and the graphics chip's where the browser tells it; draw calls and triangles; video
players in use and the frames they deliver; texture memory (screens and their smaller copies, videos, signs,
surroundings); how long pictures take to load; and screens on hold and why.

### What it costs

Counted on the flat page (WebKit, 1280 x 900, test patterns), before and after Phase 5. VR draws each view
twice.

| What is shown | Draw calls | Triangles | Textures |
| --- | --- | --- | --- |
| Wall, Cosmic Void, 16 screens | 92 → 14 | 81,300 → 8,500 | 37 MB |
| 36 screens | 111 → 15 | 81,600 → 8,700 | 41 MB |
| 64 screens | 110 → 15 | 81,900 → 9,100 | 50 MB |
| 100 screens | 110 → 15 | 82,400 → 9,600 | 59 MB |
| 200 screens | 110 → 15 | 83,600 → 11,000 | 84 MB |
| Wall, 36, Oceanic Dream | 113 → 17 | 119,400 → 11,200 | 41 MB |
| Wall, 36, Psychedelia | 115 → 18 | 128,900 → 20,700 | 41 MB |
| Wall, 36, Cloud Kingdom | 112 → 16 | 120,900 → 12,700 | 41 MB |
| Wall, 36, Bioluminescence | 114 → 17 | 123,000 → 14,600 | 41 MB |
| Wall, 36, The Void | 112 → 15 | 77,300 → 4,400 | 41 MB |
| Dreamscape, 36, all six | 82-87 → 19-23 | 88,000-103,500 → 6,600-22,100 | 41 MB |
| Museum hall, 36, all six | 99-103 → 29-31 | 102,800-117,400 → 17,100-31,000 | 52 MB |

The asset kits (Phase 3), counted the same way in WebKit from the same spots with 36 screens, before and after. *All* is
the desktop's furnishing:

| What is shown | Draw calls | Triangles |
| --- | --- | --- |
| Wall, Dark room, all | 13 → 13 | 6,500 → 12,300 |
| Wall, Dark room, without reflections and glow (Quest 2) | 13 → 12 | 6,500 → 12,100 |
| Wall, Oceanic Dream, all | 21 → 21 | 12,500 → 15,300 |
| Wall, Cloud Kingdom, all | 20 → 21 | 14,000 → 17,800 |
| Wall, Psychedelia, all | 24 → 24 | 23,500 → 28,000 |
| Wall, Bioluminescence, all | 21 → 19 | 15,900 → 26,200 |
| Dreamscape, Cosmic Void, all | 21 → 21 | 11,600 → 19,200 |
| Dreamscape, Cloud Kingdom from above, all | 28 → 21 | 15,800 → 28,600 |
| Museum hall | 31 → 26 | 24,100 → 25,700 |
| Museum room | 18 → 17 | 13,700 → 15,600 |

What this does to the frame rate of a real Quest 2 has not been measured.

A live video adds one draw call. The hub's own first view went from 125 to 89 draw calls with the first fix:

- **The dressing mirror** in the hub drew both eyes' reflections on every frame, wherever anyone was: setting a
  Babylon render target's refresh rate, even to 0, asks for one more drawing. About 60 draw calls and 35,000 to
  75,000 triangles nobody saw, in every room of the Holodeck. It is drawn only while the glass is in view.
- **Rings of light** were tori with as many sides round the wire as round the ring: 37,600 triangles for
  two lines on the floor. Six sides now.
- **Every screen** was a mesh, a material and a texture. Screens of one size are now layers of one texture array and
  instances of one mesh (`galleryScreenSheets.ts`): one draw call a size, however many. A new picture is uploaded once and
  faded in by the graphics chip, where it took four uploads. It is made in a worker and handed over a piece a frame. Each
  size has one flat texture that takes the pieces and is then copied into the array, which is drawn from all the time. The array's storage has a fixed size.
- What each screen shows is worked out ten times a second instead of every frame, and the lectern's board is no longer redrawn
  whenever the frame rate changes.

Screens draw at 1024 px wide for the giant, 640 midsize, 384 small, 256 auxiliary, and videos at 30 / 24 / 15 / 12
frames a second by tier. Nothing is built until the first visit.

### On the owner's Quest 2

2026-12-23, build 23f0886, at the headset's own 90 frames a second, test pictures and videos:

| What was shown | Frames a second | Middle frame | The page's own work | Draw calls, both eyes |
| --- | --- | --- | --- | --- |
| 16 screens, 1 video | 81 | 11.6 ms | 6.0 ms | 44 |
| 36 screens, 4 videos | 74 | 12.5 ms | 6.3 ms | 44 |
| 64 screens, 8 videos | 55 | 16.2 ms | 8.8 ms | 52 |
| 100 screens, 16 videos | 6 | 169 ms | 12.0 ms | 56 |
| 36 screens in the other five environments | 69-75 | 12.6-14.0 ms | 6.5-7.6 ms | 40-49 |
| Dreamscape, 36 | 74 | 13.0 ms | 6.7 ms | 46 |
| Museum, 36 | 63 | 14.9 ms | 8.5 ms | 78 |

From place to place a frame grew by about as much as the page's own work did, so that is what was cut next, for every room:

- **What to draw** (`drawList.ts`): Babylon asked all 568 objects of the Holodeck, for each eye, whether they were ready and in
  view, when 49 were drawn. It now gets one list a frame without what is switched off, invisible, or over 150 m away: 58.
- **The gloves** (`controllerHands.ts`) were 42 of those. Each colour of a glove is one object now, worked out only when a
  finger moves.

In an emulated Quest 2 that took the page's work a frame from 3.7 ms to 2.5.

The same day, build 03feaa1, at 72 frames a second, with 24 video frames a second and medium pictures:

| What was shown | Frames a second | Late | The page's own work |
| --- | --- | --- | --- |
| 16 screens, 1 video | 68.6 | 4.1% | 3.6 ms |
| 36 screens, 4 videos | 69.5 | 10.3% | 3.8 ms |
| 64 screens, 8 videos | 54 | 33% | 6.3 ms |
| 100 screens, 16 videos | 7 | 100% | 9.2 ms |
| 36 screens in the other five environments and the Dreamscape | 68-69 | 8-12% | about 4 ms |
| Museum, 36 | 65.7 | 8.9% | 6.0 ms |
| Wall with everything round it, 36 | 68.5 | 15.3% | 3.6 ms |
| 36 screens and 10, 20, 40, 80 pieces of scenery | 67, 67, 67, 61 | | |

Up to 40 pieces of scenery cost it next to nothing, and 4 videos did as well as 1.

The page's work was down to under a third of a frame, and still about 3 frames a second went missing in every step, whatever
was shown. Two things in the page fit that. Both were seen in an emulated Quest 2; that they are what the headset
stumbled over is inferred, and the next run there tells:

- **The test measured its own tablet.** Its page showed the frame rate as it went, so each missed frame changed the number,
  and each new number redrew the whole tablet: about twice a second. It now shows what the step before made, and nothing on it
  changes while a step is measured.
- **Videos that start together were copied together**: up to 8 in one frame, then none in the next two, at 24 of 72 a third
  of all frames. That is the share that came late with 8 videos. Each frame now takes its part, at most 3 of 8, and a video
  that is paused or has nothing new is left alone. This holds in the gallery at any time, not only in the test.

The late column above was counted before short frames were allowed to make up for long ones; the frame rates say that 3 to 5%
were truly missed in the steps with up to 4 videos, so none of them was smooth.

Later that day, build 5895faa, with both of these changed and the usual wall taken apart:

| What was shown | Frames a second | Late |
| --- | --- | --- |
| 36 screens, nothing changing | 71.8 | 0% |
| 36 screens, pictures changing, no video | 67.7 | 4.2% |
| 36 screens, 4 videos | 66.5 | 5.3% |
| 36 screens, 8 videos | 64.1 | 6.5% |
| 16 screens, 1 video | 68.1 | 3.7% |
| 64 screens, 8 videos | 21, stopped | 72% |
| 36 screens and 10, 20, 40, 80 pieces of scenery | 68, 68, 62, 55 | 5-17% |

So the wall itself, the room and the headset are fine, the tablet was not the main cause, and what costs the frames is **hanging a
new picture**: one frame in five right after one was late, against one in fifty otherwise. Until then the page painted each picture on a canvas from a copy
larger than its screen, handed the canvas over and had its smaller copies made, all in one frame: up to 3 MB. Now a worker decodes it,
sizes it and makes the smaller copies (`pictureMaker.ts`, `pictureLevels.ts`), and the page only hands over bytes, at most
192 KB a frame in a headset. In an emulated Quest 2 with 64 screens that took the slowest tenth of those frames from 15 ms of hanging to
1. The 64 screens had been measured while the wall was still going up, several pictures a frame; a step now waits for its
wall. How this does on the headset is not measured yet.
