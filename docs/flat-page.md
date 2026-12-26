# The page round the picture

For anybody without a headset on. Owner direction, 2026-12-23: panels belong outside the picture, the lesser ones
in one dropdown; "Non-vr users should be given a flat interaction camera where they can teleport to different
locations"; and "We should have access to the real in vr tablet outside", next to the picture in landscape, with
"consistent tabs between vr and non". Later the same day he cut it down further: "efficient, minimal interface".

## What is where

- **The bar** at the top has what is outside the two screens and nothing else: show or hide the **tablet**, show or
  hide the **main screen** (one of the two always stays), how they stand, **Enter VR** where the browser has VR, and
  **full screen**.
- **How they stand:** Auto puts the tablet beside the picture or under it, whichever leaves the more useful picture
  (`pageShape.ts`); the button goes on to Side by side and Stacked, and is remembered on the device.
- **Full screen** hides the bar and fills the window, and asks the browser for the whole display too. An iPhone has no
  such thing for a page, and an iPad ends it on a swipe down; the page goes on filling its window there until the small
  button in its corner is pressed. On a computer Escape ends both. (`pageLayout.ts`)
- **The picture**, with nothing on it.
- **The tablet** has all the rest. Its corner, over the Settings tab, has the **account** and **More** (`tabletCorner.ts`).
  What needs a page (typing, lists, players) is a sheet that lies on the tablet's face under its tabs, one at a time
  (`sidePanels.ts`): its heading, a tab, the same corner button or Escape puts it away.
- **Signing in and joining a room** is the tablet's first screen for anybody who is not signed in, with a way past it;
  after that it is the account button in the corner. In a headset, where nobody can type, that button has a page with
  the room, Leave room and Sign out.
- **More** has media, Music, Chat & voice, Watch together, My avatar, Moving about (walk, turn, Tap to go, page
  walking speed, Start again), Controls, Find a place, Gallery fine tuning, Cube World practice, PC desktop, Saved
  layouts, All settings, Guestbooks and the Art Sorter.
- **Under the tablet**, only while there is a use for it: what is playing, a way out of the hunt or the gallery, and on
  a touch screen in the city the two buttons for powers (`powerButtons.ts`: hold to fly, swing, jump or leap, whichever
  was chosen on the tablet, and the big power).

Arranging a room is no longer offered here (same day: "I never use those options"). `#flat-arrange` stays in the
document, hidden, because the browser smoke moves shared objects with it.

## The tablet

It is the headset's tablet, not a copy. `creatorTablet.ts` draws one 768 x 512 canvas, `#tablet-face`, which stands on
the page; in a headset the tablet in the hand shows that same canvas as its texture. `pressAt` answers a press from a
controller's ray, a finger or a mouse, so a new page or button needs building once. `TABLET_TABS` in `toolkitState.ts`
is the only list of tabs: Powers, Places, Assets, Media, Effects, Library, Gallery, Looks, Settings. An
administrator has Messages too ([messages.md](messages.md)). The library scrolls by pulling it or with the
wheel. **Media** (`mediaTablet.ts`) starts and runs music, films and slideshows, and has the strength of the place's
effects and its screen; coming into a music world turns the tablet to it, unless somebody is on another page than
Powers or Places. It stays there on the way out, as the song does. The face is sent to the graphics card only while a headset is on.

Putting the tablet away is remembered on the device. It hides the entire tablet, including any open sheet, and
the world takes all its space. Reopening restores the sheet that was open. A click on a gallery screen while
the tablet is away brings the tablet out to Gallery fine tuning; it never creates a separate side panel.
Contextual world controls (such as holding a power or leaving a hunt) can remain as a compact HUD over the
world, not a separate display.

## Getting about

`flatCamera.ts` and, in `main.ts`, `goPlace` and `tapGround`:

- Drag with one finger or the mouse to look. On desktop the cursor stays put during the drag and is available again on release or Escape. Two fingers up or down, W A S D or the arrows under More, Moving about walk.
- A tap on the ground goes to that spot, up to 40 m, never through a wall. Doors, signs and buttons keep their own
  answer to a tap. **Tap to go: off** leaves every tap to those.
- **Places** lists every room and every place in the city, by street (`placesList.ts`, from the city's own list, so a
  new place is on it by itself), with a search. A press goes there.

**The tablet's Places tab** has the same list, in the headset and on the page (owner direction 2026-12-23: "We need a
teleportation tab on the tablet anyway. We should be able to teleport to any main locale"): the main places first, then
the city street by street, a picture for each and the one you are in marked. In a music world its map comes first,
with the other three beside it ([Finding your way](finding-your-way.md)). `placesTablet.ts` lays it out and draws it;
`placePictures.ts` fetches a page's pictures when it is opened. Walking stays one seamless space beside it (owner
direction 2026-12-19). The six places without a picture on Kind Robots' site have one of their own under
`/images/holodeck/places/` on its media host, read through `/kr-place`.

The arrow keys look round, and a gamepad does all of it: every control, place by place, is in [controls.md](controls.md).

## Checked by

`test/flat-page.test.ts`, `test/page-shape.test.ts`, `test/powers-tablet.test.ts` and `tests/toolkit-state.test.mjs`; in the browser smoke,
`page-tools.mjs` looks at the page at iPad, phone and computer size, signs nobody in, opens the sheets, tries every way to stand and full screen, presses every tab and taps the floor. Not tried on
a real iPad, phone or headset.
