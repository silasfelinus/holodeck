# Kind Robots launch hub

Owner direction 2026-12-19: the room every visitor starts in is now the Kind
Robots launch hub, replacing the First Light Threshold. It is local and needs no
credentials, like the Threshold before it.

## One continuous space

Owner direction 2026-12-19 (later the same day): the rooms that are built are
one seamless space. Each room's rules apply when you walk into it, nothing
teleports you between rooms, and nothing closes the page or the VR session.

- **Layout** (`spaceLayout.ts`, unit tested in `test/space-layout.test.ts`):
  the hall stands south of the world origin, centred at z -14.8. Its north
  doorway, straight ahead of the spawn, stands open with no membrane and leads
  into the Media Room wing, a 13 m by 7.6 m room built around the origin. The
  east doorway, to the right of the spawn, leads into the Cube World wing, a
  12 m by 12.7 m studio. The Media Room's placement is chosen so that
  a default room's spawn (two metres inside the doorway), screen,
  jukebox and poster wall already stand, so a joined room keeps its own
  coordinates and nothing about it moves. The wing's walls and floor merge
  into the hall's meshes and materials.
- **Joining a private room no longer swaps the scene.** The hall stays where it
  is and the room's objects, lights, people and media stations appear inside
  the Media Room. Joining from the flat page starts at the room's entrance;
  joining while in the headset moves nobody. Leaving, losing or being refused a
  room empties the Media Room and leaves the visitor standing where they are,
  still in VR.
- **Room rules by position** (`data-zone` on the canvas: `hub`, `media-room`
  or `cube-world`): the joined room's background and ambient light apply
  inside the Media Room, the studio's violet in Cube World and the hall's
  everywhere else. Hub doorways answer clicks and controller rays only from
  inside the hall.
- **Cube World room** (`cubeRoom.ts`): a stage, crowd and scoreboard in the
  Cubic Broadcasting Network look. Point at the scoreboard and pull the
  trigger, or click it, to start, pause or restart a sixty-second unranked
  practice using the same rules as the flat Cube World page; while it runs, a
  trigger is a shot. Walking out pauses it. It is local: nothing is sent to a
  room, and it needs no sign-in (`data-cube-room` shows the phase). The flat
  Cube World page, with Carnage, Splatter Sprint, server replay and room
  rankings, still opens from the page's Cube World button.
- **Before sign-in** the Media Room shows its screen station switched off and a
  sign saying that the private library opens after Sign in with Kind Robots on
  the Holodeck page. Walking through the doorway on the flat page opens the
  Join a room drawer. Sign-in itself is unchanged and still happens on the
  page, not in the headset.
- **Not yet part of the space:** Cube World's Carnage, Sprint and ranked modes
  (flat page only), and rooms whose spawn is not the default one, which appear
  at their own coordinates and may not line up with the Media Room's walls.

- **Shape:** an octagonal hall about 17 m across, built from Babylon primitives
  (no generated meshes). The centre holds a low dais, a console with the glowing
  seed orb, a halo ring with one orbiting marker per room, and a KIND ROBOTS title
  facing the spawn. Static parts merge into one mesh per material; the layout and
  its Quest 2 budget are unit tested in `test/launch-hub.test.ts`.
- **Doorways:** all eight walls hold a doorway with a lit frame, a sign
  and a coloured guide line on the floor from the core. Destinations, clockwise
  from straight ahead: Media Room, Arcade Hall, Cube World, Space Couch, Band
  Stage (behind the spawn), Tarot Room, Slime City, Kind Robots World. Signs say
  which are not built.
- **Slime City** (owner direction 2026-12-23) stands west of the hall, behind a
  curtain of slime (`docs/slime-city-room.md`). It took the wall of the unbuilt
  Hub Styles, whose flat preview is still at `?preview=nexus`.
- **The Infinite Gallery's gate** (owner direction 2026-12-21) stands free in the
  hall between the Media Room and Kind Robots World routes, in place of one
  planter, because all eight walls are taken. It opens like any doorway, moves
  the visitor to the gallery's own space, and returns them in front of it
  (`HUB_GATE`, `hubGateReturn`). Its frame uses the hall's glow and its sign and
  picture are one texture, so the hall stays at its 40 draw-call budget. The
  dressing mirror stands 0.4 m further left so it does not hide the gate from
  the spawn. A new destination needs its way in here, inside the hall. Another
  gate needs only its id in `HUB_GATES` and a half side in `HUB_SIDES`. The halo
  ring's markers are one mesh, which leaves the hall under its draw-call budget.
- **The Superfamous gate** (owner direction 2026-12-22) is its twin on the other
  side of the Media Room's doorway, between it and the Arcade Hall. It leads to
  the city in `superfamous-city.md`; the arch at the city's cafe leads back.
- **The Alchemy Lab's gate** stands in the hall beside those three; it leads into
  the tower in `alchemy-lab.md`. The dressing mirror moved again, and is narrower,
  so that it hides none of them.
- **Space Princess VR's gate** stands between Cube World and the Space Couch, a
  short look to the right of where somebody arrives; it leads to the captain's
  chair in `space-princess.md`. It took the place of one more planter.
- **The Velvet Crypt's gate** stands across the hall from it, between the Tarot
  Room and Slime City, in place of another; it leads to the club in `velvet-crypt.md`.
- **Opening a doorway:** walk into it, point a controller at it and pull the
  trigger, or click it on desktop from within 6 m (a click to focus the canvas
  from across the hall does nothing).
  - Media Room has no membrane: walk in. With no room joined, walking through
    on the flat page fires a cancelable `holodeck:enter-room` window event and,
    unhandled, opens the Join a room drawer.
  - Cube World has no membrane either: walk into its studio.
  - Space Couch steps into its living room (`docs/space-couch.md`). The room
    stands in a place of its own, 400 m north, because its ceiling opens onto a
    sky; going through keeps heading and stride, like any doorway.
  - Arcade Hall, Tarot Room and Kind Robots World are not built: the doorway
    says so. On the flat page the status line also links the existing flat
    authoring preview (`?preview=arcade`, `tarot`) in a new tab.
- **A doorway never closes the page or ends the VR session** (owner direction
  2026-12-19). A room that is not here yet shows a notice in its doorway for a
  few seconds (`data-hub-notice` on the canvas) and the visitor stays in the hub.
- **Floors:** teleport and placement picks use the hall's octagonal floor
  (`walkable-floor`) and the Media Room's (`walkable-floor-media-room`). The
  Mushroom Throne stays in the hall; private 3D playback opens inside the
  Media Room, right of its entrance.

Not verified on a physical headset. The browser smoke covers the local scene,
movement and reset, and an emulated Quest walking from the Media Room into the
hall and back while staying in VR and in the room; it does not open doorways.

### Guestbooks

Use **Guestbooks** under the page's More or **Guestbook** on the tablet's Media tab. The current location opens its book first; the Hall and City buttons switch books. Sign in and join the shared room before reading or writing. Notes are visible to that room's members, not posted publicly and not carried into other rooms. Text can be removed by its author or the room owner from the browser. Unlike room chat, guestbook notes survive a reboot. The room service stores up to 2,000 signatures per book, reads 40 at a time and accepts one note per member every 10 seconds.
