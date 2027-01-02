# The Velvet Crypt

The glam club of 1974 from the Monstrique story, and the stage for its women.
None of them has an approved model yet (Conductor `MONSTRIQUE-BAND-3D.md`), so
Serendipity and Sabrina keep their places: each at a microphone, dancing the moves
of the woman she stands in for to whatever is playing, with that woman's own moment
on a drop. With no music they wait. An account without Sabrina has Serendipity
alone, and the second microphone waits.

In by its gate in the hall (between the Tarot Room and Slime City), by **The
Velvet Crypt** in the list of places, or with `?visit=velvet-crypt`. Out by the
door with the star, or by **Leave the club** on the page. The jukebox by the door
is the one shared player.

- `packages/velvet-crypt/plan.json`: where everything stands. `plan.ts` reads it
  for walls, floor and the sparks of the ball; `effect.ts` is what follows the music.
- `packages/choreography/band.ts` and `stagecraft.ts`: who they are, how each
  dances, and what she holds.
- `apps/client/src/bandFigure.ts`: a woman of the band on her own rig, and the microphones.
- `apps/client/src/velvetCrypt.ts`: the room and the show. `cryptPaint.ts`: its gate.
- The room is the set `velvet-crypt`, built by `tools/velvet-crypt-set`, kept with
  Kind Robots and checked against its digests. Until it is here, or if it never
  comes, plain walls stand in.

**Putting a woman of the band on stage**, once Silas has approved her model: add the
file to the Kind Robots set `monstrique-stage`, and give her spot in `plan.json` a
`look`: the `file`, where her `lips` are from the joint at the base of her skull, how
far her `front` stands out from her spine, and the light she needs (`lift`). She then
takes her place back from the sister in `by`. The two files already in that set are
first tries that were not approved; nothing loads them.

The show is at most about 145,000 triangles in 38 draws, half of it the sisters, plus
the jukebox. That is counted, not measured: no headset has been in here yet.
