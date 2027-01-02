# Familiars on the tablet

The **Familiar** tab is the same in immersive VR, in passthrough and on the page. Each familiar has a card with its
picture, its name and one word for what it is doing.

- **Tap a card** to call that familiar out, or to choose which one the buttons speak to.
- Left alone it **does as it likes**: it explores, looks about, rests, plays and shows off, follows when you leave, and
  steps out of your way. It never repeats the same idle twice running.
- **Come here** brings it to your side, whatever it was doing. If there is no way to walk there, it turns up beside you.
- **Steer** lets Left, Forward, Back and Right move it a short step, as you see it. It stops at walls. **Let it roam**
  hands it back where it stands.
- **Stroke it**: put a hand on it in a headset, or click it on the page.
- **Send home** puts it away. Signing out sends everybody home.
- **Shorter / Taller** change its size: Debbie from 10 to 48 inches, a cat from 6 to 39. It cannot grow where it does not fit.

In your own room (passthrough) a familiar keeps to one spot of tracked floor, because nothing there is known to be
clear. It still idles, plays, turns to you and answers. Walking there is Conductor holodeck-residents t-023.
In games and other places without a floor for it, it waits outside.

## How it decides

`packages/hidden-worlds/familiar-mind.ts` keeps five needs (energy, curiosity, company, mood and fun), a temper, and a
list of moves the body has. `familiar-motion.ts` owns its feet: where it goes, the call, the hand, and keeping clear of
the player. `familiar-route.ts` finds a way round furniture a few checks a frame, and a route is checked again step by
step as it is walked. None of them knows which body it is. `apps/client/src/familiarBody.ts` plays the clips and lays
poses over them; `debbieMoves.ts` is Debbie's list. A new familiar needs a list of moves and a rig, nothing else.

`test/familiar-life.test.ts` holds Debbie to her promise: in three minutes alone, at least four places and six different things.

## A cat from your own 3D library

The second card is a cat from a 3D library that is private to the signed-in account. The first tap looks there for models
with cat or kitten in their name or folder, skips the ones without a skeleton, and brings out the first that can walk.
Libraries shared with others are not searched. **◀ ▶** change to another cat, and the one you chose is remembered for
that account in that browser. The page says which things it has no clip for; it then uses the nearest one it has. Only you
can see it, and it goes the moment you sign out. See [the private familiar boundary](private-familiar-runtime.md).

For full stunt controls, start **Break a Leg! Movement Studio**. This tablet controls the companion only.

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
