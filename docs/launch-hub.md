# Kind Robots launch hub

Owner direction 2026-12-19: the room every visitor starts in is now the Kind
Robots launch hub, replacing the First Light Threshold. It is local and needs no
credentials, like the Threshold before it. Joining a private room still swaps in
that room's authoritative scene.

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
  - Media Room fires a cancelable `holodeck:enter-room` window event so the room
    access work can take VR entry over. Unhandled, on the flat page it opens
    the Join a room drawer; in the headset it says to sign in on the page first.
  - Cube World opens on this page from the flat page. In the headset it says it
    is not in the headset yet.
  - Arcade Hall, Space Couch, Tarot Room, Hub Styles and Kind Robots World are
    not built: the doorway says so. On the flat page the status line also links
    the existing flat authoring preview (`?preview=arcade`, `space-couch`,
    `tarot`, `nexus`) in a new tab.
- **A doorway never closes the page or ends the VR session** (owner direction
  2026-12-19). A room that is not here yet shows a notice in its doorway for a
  few seconds (`data-hub-notice` on the canvas) and the visitor stays in the hub.
- **Unchanged:** the spawn pose and reset, the teleport floor mesh
  (`walkable-floor`, now the octagonal floor), the Mushroom Throne and private 3D
  viewer positions, and every shared-room behaviour.

Not verified on a physical headset. The browser smoke covers the local scene,
movement and reset, and the emulated Quest session; it does not open doorways.
