# Dressing mirror: a picture that looks like a mirror

Owner feedback from Quest tests on 2026-12-21: the hub's dressing mirror was
"really funky, like wobbly", the body in it had its arms limp at its sides,
and a magnifier added the same morning made the glass "even more funky".
Owner direction the same day: make it act "like a mirror looks", not "like a
mirror acts".

## What the glass shows now

- **A picture, not a reflection.** A fixed camera at the glass looks out into
  the hub (`glassCamera`: about eye height, a 54° view that shows a person a
  metre or two away from head to knee) and draws into a 512×768 texture shown
  unlit on the glass, flipped left to right so your raised right hand appears
  on the right, as in a mirror. It is a scene-level render target, drawn once
  a frame before both eyes, so both eyes see the same flat picture. It does
  not change with where your head is, so nothing in it can swim. Up close it
  redraws every frame, across the hall every third frame, and not at all from
  behind, beyond 9 m or facing away (`mirrorRefresh`).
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
the stretch centre and the two eyes disagreed even more. A fixed camera
avoids the whole class of problem; the cost is that the glass has no depth and
does not change angle as you walk past it.

Unit tests cover the camera placement, the settling body and the arm reach.
Not yet tried on a physical Quest.
