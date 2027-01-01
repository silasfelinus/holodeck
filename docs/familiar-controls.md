# Debbie on the Familiar tablet

The **Familiar** tab is the same in immersive VR and the browser tablet.

- **Enable Debbie** turns on one local instance of the existing Debbie. It follows the player through supported Holodeck walkable areas, including the cat room, old hall and Slime City, without adding a character to a saved room.
- **Control Debbie** pauses her follow behavior. Left, Forward, Back and Right move Debbie a short step relative to the player's view, not the viewer. She can't step into a wall or beyond her current play area. **Return to follow** hands back control without replacing her.
- **Disable Debbie** stops and hides her. The cat-room starter continues its previous roaming demonstration until the player explicitly uses the Familiar controls.
- No familiar movement in passthrough or unsupported gameplay spaces in this first build; when back on a supported floor she can follow again. The toggle lives for the current player session and clears on sign-out. Account saves, prop reactions and AR registration are separate follow-ups.

For full stunt controls, start **Break a Leg! Movement Studio**. This tablet controls the companion only.

**Shorter / Taller** adjust Debbie from 10 to 48 inches (18 inches by default). Follow and manual movement check the resized body against virtual room geometry. If she cannot grow at her current spot, she stays at the last size. The choice lasts until sign-out or reload; it does not change Break a Leg! or enable registered AR geometry.

## Animate tab

Enable Debbie in **Familiar** and wait until she has a clear virtual or tracked
floor. Open **Animate**, choose **Debbie Danger**, and choose **Idle** or
**Walk in place**. **Preview once** plays one pass; **Play loop** repeats it;
**Stop** returns Debbie to her previous follow/manual behavior. Neither the
actor controls nor the clips move the player or apply baked root travel.

Leaving Animate, putting away the tablet, changing room or presentation,
losing the supporting tracking, disabling Debbie, or signing out stops the
clip. **Open Pose Studio** leads to the existing pose editor without importing,
rewriting, or publishing its browser-local drafts. Other actors are not shown
as selectable without an approved compatible rig and clip.

Local browser check: serve the built client on loopback with its pinned Debbie
asset and run `tests/animate-tablet-browser.mjs` from the client directory.
`HOLODECK_ANIMATE_ORIGIN`, `HOLODECK_TEST_CHROMIUM`, and
`HOLODECK_IWER_BUNDLE` configure the local browser; opt into a single device
with `HOLODECK_ANIMATE_MODE=desktop|vr|ar`. These runs emulate headset input
and do not verify a physical headset.
