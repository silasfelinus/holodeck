# Dressing mirror: steady, magnified, and moving with you

Owner feedback from a Quest test on 2026-12-21: the hub's dressing mirror was
"really funky, like wobbly", needed "some magnification, not a lot, but
enough", and showed your body with its arms limp at its sides. The mirror is
still Babylon's `MirrorTexture` on the glass (see
[player-avatar-account.md](player-avatar-account.md)); these are the changes.

- **One eye's picture per eye.** Babylon redraws a reflection once per eye
  turn. Across the hall the mirror redrew every third turn, so the picture
  alternated between the left and right eyes' views and shimmered. Up close
  each eye still draws its own reflection every frame; further off the redraw
  rate is a whole number of frames times the eye count, so it always comes
  from the same eye (`mirrorRenderRate`). No extra drawing.
- **Your body settles.** The reflected body used to resize with your head
  height every frame (leaning in to look made it shrink) and turned its whole
  body with every glance. Its size now settles over a few seconds, the body
  turns after the head, and the head bone takes up the difference up to a
  neck's worth (`followViewer`). Its eyes still meet yours.
- **Gentle magnification.** The reflected world is stretched sideways by 1.25
  about the line from the drawing eye straight into the glass
  (`magnifyMatrix`, applied after Babylon's mirror view). Because it is fixed
  to that line and not to where you look, turning your head does not slide the
  image, and each eye's line gives the reflection a closer, magnified feel
  like a make-up mirror. Edges of the room fall outside the glass a little
  sooner. `MIRROR_MAGNIFY` sets the amount.
- **Arms that follow your gloves.** In VR the body's arms bend so each wrist
  meets your glove's cuff (`rigReach.ts`). Your real gloves are what the glass
  shows at the ends of your arms, so the rig's own glove shapes are hidden in
  the reflection while your hands are tracked. Flat mode keeps the arms at
  rest.

Unit tests cover the redraw rate, the magnification matrix, the settling body
and the arm reach. The look and comfort on a real Quest, and the frame rate
with two eye draws up close, are unverified.
