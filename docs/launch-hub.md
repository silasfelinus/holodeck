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
  Hub Styles, Kind Robots World (coming soon, does not open).
- **Opening a doorway:** walk into it, point a controller at it and pull the
  trigger, or click it on desktop from within 6 m (a click to focus the canvas
  from across the hall does nothing).
  - Media Room uses the private room you just left when returning from the same
    tab, and obtains a fresh authorized room ticket. Without that same-tab
    session, it opens the Join a room drawer for sign-in (leaving XR first).
    In the private room, select the **Return to Hub** sign above the cinema with
    an XR controller, or use the matching desktop header button. Returning and
    re-entering with a valid session do not close the headset session. Reloading
    the page or explicitly choosing **Leave room** discards the return session.
  - Cube World leaves VR if needed and opens Cube World on this page; its own
    Enter VR button takes it back into the headset.
  - Arcade Hall, Space Couch, Tarot Room and Hub Styles leave VR if needed and
    open their existing desktop previews (`?preview=arcade`, `space-couch`,
    `tarot`, `nexus`). Those previews are still flat authoring pages.
- **Unchanged:** the spawn pose and reset, the teleport floor mesh
  (`walkable-floor`, now the octagonal floor), the Mushroom Throne and private 3D
  viewer positions, and server-side room access and permissions.

Physical headset alignment and comfort still require a playtest. The browser
smoke exercises flat hub re-entry and emulated Quest controller travel via the
in-room sign and the Media Room portal.
