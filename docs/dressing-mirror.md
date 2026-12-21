# Dressing mirror: one reflection per eye

Owner feedback from Quest tests on 2026-12-21: the hub's dressing mirror was
"really funky, like wobbly", the body in it had its arms limp at its sides, a
magnifier made the glass "even more funky", and a fixed-camera picture came
out all white (its unlit glass added the picture on top of a near-white base
colour). Owner then asked for the common process for VR mirrors.

## How the glass is drawn now

- **The usual VR mirror.** For each eye, a camera stands at that eye's
  reflection behind the glass and faces back into the room, with an
  off-centre frustum whose edges are exactly the glass and whose near plane is
  the glass itself (`mirrorEye`, unit tested against where a real mirror shows
  each point). It draws into its own 512×768 texture before the eyes render.
  The glass has one face per eye, on the per-eye layers the stereo video
  screen uses, so each eye sees only its own reflection; together they give
  the reflection real depth. The faces are mirrored in x and shown unlit, so
  the picture lands on the glass with plain texture coordinates, with nothing
  in screen space to drift. Flat mode draws one view on the left face. Up close
  both redraw every frame; across the hall each eye redraws every third frame,
  the two eyes on different frames; and not at all
  from behind, beyond 9 m or facing away (`mirrorRefresh`).
- **No magnifier.** Removed.
- **Your body settles.** Its size settles over a few seconds instead of
  following your head height every frame, and the body turns after the head,
  the head bone taking up to a neck's worth of the difference
  (`followViewer`). Its eyes still sit where yours are.
- **Arms that follow your gloves.** In VR the body's arms bend so each wrist
  meets your glove's cuff (`rigReach.ts`). Your real gloves appear at the ends
  of the arms, so the rig's own glove shapes are hidden while your hands are
  tracked. Flat mode keeps the arms at rest.

## Why the true reflection wobbled

A true mirror in VR has to be drawn separately for each eye from that eye's
own position, then laid over the glass in that eye's screen space. Any
mismatch between the picture an eye gets and where that eye actually is (an
eye seeing the other eye's picture, a picture from a frame earlier, or a
transform added on top) shows as the image sliding against the frame as you
move: wobble. The first version redrew every third eye turn across the hall,
so the eyes alternated pictures. The magnifier stretched each eye's picture
about that eye's own line into the glass, so every small head movement moved
the stretch centre and the two eyes disagreed even more. Drawing each eye
from its own reflected position with a frustum fitted to the glass, and
laying the result on the glass by texture coordinates, avoids that class of
problem.

Unit tests cover each eye's mirror view, the settling body and the arm reach.
Not yet tried on a physical Quest.
