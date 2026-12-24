# The page round the picture

For anybody without a headset on. Owner direction, 2026-12-23: panels belong outside the picture, the lesser ones
in one dropdown; "Non-vr users should be given a flat interaction camera where they can teleport to different
locations"; and "We should have access to the real in vr tablet outside", next to the picture in landscape, with
"consistent tabs between vr and non".

## What is where

- **Top row:** media, **Places**, **Music**, **Chat & voice**, **More**, **Hide tablet** and, where the browser has
  VR, **Enter VR**. More holds Watch together, PC desktop, Gallery fine tuning, Cube World practice, My avatar, Saved
  layouts, Settings, Guestbooks, the Art Sorter, Leave room and Sign out.
- **Sign-in** stands open on one line under it until somebody is in a room, and then goes.
- **The picture**, with nothing on it.
- **Beside it, the tablet**, and under the tablet whichever panel is open. On a narrow or upright screen they stand
  below the picture. `sidePanels.ts` opens one panel at a time; a panel's heading closes it.
- **The dock:** walking and turning, in the city two buttons for powers without a keyboard (`powerButtons.ts`: hold to
  fly, swing, jump or leap, whichever was chosen on the tablet, and the big power), **Tap to go**, a way out of the hunt and the gallery, **Start again**, Cube World,
  and the status line.

Arranging a room is no longer offered here (same day: "I never use those options"). `#flat-arrange` stays in the
document, hidden, because the browser smoke moves shared objects with it.

## The tablet

It is the headset's tablet, not a copy. `creatorTablet.ts` draws one 768 x 512 canvas, `#tablet-face`, which stands on
the page; in a headset the tablet in the hand shows that same canvas as its texture. `pressAt` answers a press from a
controller's ray, a finger or a mouse, so a new page or button needs building once. `TABLET_TABS` in `toolkitState.ts`
is the only list of tabs: Powers, Places, Assets, Menu, Library, Gallery, Looks, Settings. An
administrator has Messages too ([messages.md](messages.md)). The library scrolls by pulling it or with the
wheel. The face is sent to the graphics card only while a headset is on.

**Hide tablet** puts away the tablet and nothing else, and is remembered on the device. With the tablet away, a click on
a screen in the gallery opens Gallery fine tuning instead, and the gallery's lectern board is away too.

## Getting about

`flatCamera.ts` and, in `main.ts`, `goPlace` and `tapGround`:

- Drag with one finger or the mouse to look. On desktop the cursor stays put during the drag and is available again on release or Escape. Two fingers up or down, W A S D or the dock's arrows walk.
- A tap on the ground goes to that spot, up to 40 m, never through a wall. Doors, signs and buttons keep their own
  answer to a tap. **Tap to go: off** leaves every tap to those.
- **Places** lists every room and every place in the city, by street (`placesList.ts`, from the city's own list, so a
  new place is on it by itself), with a search. A press goes there.

**The tablet's Places tab** has the same list, in the headset and on the page (owner direction 2026-12-23: "We need a
teleportation tab on the tablet anyway. We should be able to teleport to any main locale"): the main places first, then
the city street by street, a picture for each and the one you are in marked. `placesTablet.ts` lays it out and draws it;
`placePictures.ts` fetches a page's pictures when it is opened. Walking stays one seamless space beside it (owner
direction 2026-12-19). The six places without a picture on Kind Robots' site have one of their own under
`/images/holodeck/places/` on its media host, read through `/kr-place`.

The arrow keys look round, and a gamepad does all of it: every control, place by place, is in [controls.md](controls.md).

## Checked by

`test/flat-page.test.ts`, `test/powers-tablet.test.ts` and `tests/toolkit-state.test.mjs`; in the browser smoke,
`page-tools.mjs` looks at the page at iPad, phone and computer size, presses every tab and taps the floor. Not tried on
a real iPad, phone or headset.
