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
  into the Media Room wing, a 13 m by 7.6 m room built around the origin. That
  is where a default room's spawn (two metres inside the doorway), screen,
  jukebox and poster wall already stand, so a joined room keeps its own
  coordinates and nothing about it moves. The wing's walls and floor merge
  into the hall's meshes and materials.
- **Joining a private room no longer swaps the scene.** The hall stays where it
  is and the room's objects, lights, people and media stations appear inside
  the Media Room. Joining from the flat page starts at the room's entrance;
  joining while in the headset moves nobody. Leaving, losing or being refused a
  room empties the Media Room and leaves the visitor standing where they are,
  still in VR.
- **Room rules by position** (`data-zone` on the canvas: `hub` or
  `media-room`): the joined room's background and ambient light apply inside
  the Media Room and the hall's everywhere else. Hub doorways answer clicks and
  controller rays only from inside the hall.
- **Before sign-in** the Media Room shows its screen station switched off and a
  sign saying that the private library opens after Sign in with Kind Robots on
  the Holodeck page. Walking through the doorway on the flat page opens the
  Join a room drawer. Sign-in itself is unchanged and still happens on the
  page, not in the headset.
- **Not yet part of the space:** Cube World (still its own flat scene, opened
  from the page), and rooms whose spawn is not the default one, which appear
  at their own coordinates and may not line up with the wing's walls.

- **Shape:** an octagonal hall about 17 m across, built from Babylon primitives
  (no generated meshes). The centre holds a low dais, a console with the glowing
  seed orb, a halo ring with one orbiting marker per room, and a KIND ROBOTS title
  facing the spawn. Static parts merge into one mesh per material; the layout and
  its Quest 2 budget are unit tested in `test/launch-hub.test.ts`.
- **Doorways:** seven of the eight walls hold a doorway with a lit frame, a sign
  and a coloured guide line on the floor from the core. The wall behind the spawn
  stays plain. Destinations, clockwise from straight ahead:
  Media Room, Cube World, Arcade Hall, Space Couch, (spawn wall), Tarot Room,
  Hub Styles, Kind Robots World. The last five are not built; their signs say so.
- **Opening a doorway:** walk into it, point a controller at it and pull the
  trigger, or click it on desktop from within 6 m (a click to focus the canvas
  from across the hall does nothing).
  - Media Room has no membrane: walk in. With no room joined, walking through
    on the flat page fires a cancelable `holodeck:enter-room` window event and,
    unhandled, opens the Join a room drawer.
  - Cube World opens on this page from the flat page. In the headset it says it
    is not in the headset yet.
  - Arcade Hall, Space Couch, Tarot Room, Hub Styles and Kind Robots World are
    not built: the doorway says so. On the flat page the status line also links
    the existing flat authoring preview (`?preview=arcade`, `space-couch`,
    `tarot`, `nexus`) in a new tab.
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
