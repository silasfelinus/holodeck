# Quest 3 setup

Owner note 2026-12-18 PT: a Meta Quest 3 joins the two Quest 2 headsets. Quest 3 is
a supported target; Quest 2 remains the performance floor (72 FPS budget), so scene
and texture budgets do not rise for Quest 3.

## What already works in code

- Controller detection accepts both `oculus-touch` (Quest 2) and `meta-quest-touch`
  profiles, so Quest 3 Touch Plus controllers drive the same hands, grip tools and
  Touch B hold-to-talk as Quest 2.
- The CI browser smoke runs a second emulated headset (IWER `metaQuest3`) in the same
  room beside the emulated Quest 2: it joins, renders immersive frames, reports two
  `meta-quest-touch-plus` hands and exits cleanly. Emulator results are not physical
  evidence for either device.

## First physical session checklist

1. Finish Quest 3 setup in the Meta Horizon app and update the headset system software.
2. Join the same Wi-Fi as the Quest 2 headsets.
3. Open Meta Quest Browser and go to the same trusted HTTPS Holodeck address the
   Quest 2 already uses. A certificate warning means the device is not on the trusted
   path; stop rather than bypass it.
4. Join the room, then press **Enter VR**. Allow the immersive-session prompt.
5. Check: both gloves appear, the trigger selects, Y + a left-stick click together opens
   the tablet, holding one of them talks after voice consent, and a Quest 2 in the same room sees you.
6. Exit VR from the app and once with the system menu; the page should return to
   **Enter VR** with no hands left behind.

Record what was actually observed per device (frame rate, comfort, controllers,
passthrough boundary behavior) in the playtest handoff. Anything not tried stays an
explicit evidence gap.

Not covered yet: hand tracking without controllers, mixed-reality passthrough, and
Quest 3 specific refresh rates (90/120 Hz). Those are optional follow-ups, not gates.
