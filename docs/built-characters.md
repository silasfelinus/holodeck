# Characters from Animator Studio (holodeck t-177)

An administrator builds a character at Kind Robots (Animator Studio, Build), opens **Saved** and presses
**Send to Holodeck**. That puts a light copy of it beside the saved one: about 9,000 to 12,000 triangles, two to four
draw calls, 22 joints, five moves and under 2 MB. Until then, and after **Take out**, nothing of it can be seen here.

On the tablet: **Assets > 3D models > Characters**. **Place here** stands one about 1.6 m ahead, facing you, in any
world of the room you are in. **Come here** brings one that is already here, **Send away** takes it out of the room.
Everybody who can enter the room sees them, except guests who came by a link. Only an administrator who may edit the
room can place, bring or send away.

- The room's scene keeps `built-<maker>-<character>` as an ordinary prop, with the same revisions and undo as the rest.
  The model stays with Kind Robots and is read with each viewer's own sign-in (`GET /api/holodeck/characters/:ref`).
- A reference is not pinned to one version. Update the character there, and whoever enters next sees the new look.
- A maker may take one out while a room still names it. Its spot is then empty and the room opens as before: `authorize`
  lets the reference stand, and the model route is what says no.
- `builtCast.ts` keeps each figure between revisions, so moving one fetches nothing. They hold still beyond 16 m and are
  hidden beyond 60 m. A room holds at most six (`MAX_CAST`).

Seen in an emulated Quest 3 only. How six of them run on a real headset is not measured.
