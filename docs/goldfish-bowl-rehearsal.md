# Break a Leg! / Experimental goldfish bowl rehearsal

In **Movement Studio → Cat Room Playground**, use **Goldfish bowl rehearsal**.
Extract the verified _Goldfish Bowl – Verified Oval Breach_ pack, and select
these three files together with the local picker:

- `Autonomous Bowl - Oval Breaches.glb`
- `Takeoff-Fin-Flick.wav`
- `Reentry-Water-Slap.wav`

They are validated against the exact reviewed checksums before the GLB is
parsed. They are not uploaded, committed, shared to a room, or retained by the
page after a reload. Don't publish the archive to make this work. Without a pack,
the existing practice-pool entry is unchanged.

Climb the high board and land a clean dive. While Debbie is in the practice
pool, choose **Enter goldfish bowl rehearsal**. The five dancers follow their
authored staggered 12-second swim and oval jump cycle in the live 3D renderer,
with synchronized splash sounds. The rehearsal has two fixed views that you
switch yourself. Pause, replay, or **Return to practice pool** (also Escape)
without resetting Debbie's position. **Retry course** clears the unlock.
Reduced-motion mode enters paused. Splash audio follows the studio sound level
and mute when the scene is opened; if browser policy blocks sound, the visuals
stay usable. The headset camera is never involved in this flat prototype.

This is a scoped runtime proof of the reviewed dancers and shape changes. It is
not the full automatic dream reveal, Debbie's playable mermaid costume, the
scored swim route, the finale, or a headset playtest.

## Local verification

Build and preview the ordinary Holodeck client. Then from `apps/client` run
`BOWL_REHEARSAL_PACK=/absolute/path/to/extracted/oval-pack node tests/bowl-rehearsal.mjs http://127.0.0.1:5297`.
The test needs the actual private pack. If the build has no bundled Debbie, you
can also set `DEBBIE_REHEARSAL_FILE` to her unchanged `Debbie-Animated.glb`.
This fixture-dependent browser test isn't added to automatic CI.
