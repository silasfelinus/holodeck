# Controls

Owner direction, 2026-12-23: "we need a tab reachable in settings for control schemes. We should be supporting motion
controls, keyboard, keyboard + mouse, and various gamepads. With nice visual schema mapping controls."

## Where the maps are

**Settings → Controls** on the tablet, in a headset and on the page. On the page also **More → Controls**, the
Settings panel, the `/` key and a gamepad's View button. One page: down the left, the five ways to play (motion,
touch, keyboard, keyboard with mouse, gamepad); along the top, the place, which opens on the one you are in and turns
with the arrows beside it; beside a gamepad, which kind it is, and beside motion,
controllers or bare hands. What is plugged in or held picks its own.

## One table

`apps/client/src/controls.ts` holds every control: for each place, what can be done and the key, button, stick or
finger that does it. The page's keyboard and the gamepads act by it, and `controlsMap.ts` draws the maps from it, so a
change there changes both. The headset's buttons are still read where they are used; the table says what they do, with
the walking stick and the tablet's hand worked out as `tabletInput.ts` does. When a headset button gets another job,
change its row as well.

Bare hands have no rows of their own: `bareParts` turns a controller's into the gestures of [player-hands.md](player-hands.md),
with the same exceptions by place as `HandsHost.use` in `main.ts`.

The controllers are drawn from plain shapes. No maker's logo or trade dress.

## Keyboard

W A S D walk and the arrow keys look round (until this they walked too). A ring in the middle of the picture shows
what `Enter` or `E` presses; it goes when the mouse moves. `M` gives the arrow keys to the tablet, where `Enter`
presses and `Q` and `E` change tabs, and `M` or `Escape` gives them back.

## Gamepads

`padPlay.ts` reads the browser's Gamepad API: any gamepad that the browser reports with its *standard mapping*, which
covers Xbox, PlayStation, Switch Pro and Steam Deck controllers in the usual browsers. For one that comes without that
mapping the status line says so, and nothing is guessed.

The sticks walk and look as far as they are pushed. Every other button holds down the key that does the same thing at
that place, or presses at the ring, so a gamepad can do nothing that a keyboard cannot. **Menu** gives the gamepad to
the tablet and B gives it back. It is asleep in a headset, while the page is hidden, and in WizBattle, which reads its
own gamepad, thumbs and keys (`wizPad.ts`, `wizTouch.ts`, `wizOptions.ts`): change its rows with those.

## Giving a key or a button another job

The owner said yes to this on 2026-12-24. **Change keys** on the keyboard's maps and **Change** on a gamepad's: press what
to change (again for the next of its keys), then press the new key or button, or tap it on the picture. `Escape`
leaves it as it was. What is changed is gold on every map. **Reset here** puts one place back, and **Reset all** the rest.
It is kept in this browser (`holodeck.controls.v1`).

- A change is a trade: whatever was on the new key gets the old one, so nothing is ever on two keys, or on none.
- It holds for the place that is open. Walking, looking round, the tablet, this map, the way back out and a toy's two keys
  go along to every place that had them on the same key, unless something of that place's own is on the new one.
- The two sticks trade with each other, and with nothing else.
- `Escape`, `Ctrl`, `Alt`, `Caps Lock` and the function keys stay the browser's.
- WizBattle's keys stay in its own settings; its gamepad is changed here, but for the buttons drawn on its cards and
  menus. A game on a screen gets every key as it is. A headset's buttons and the mouse's cannot be changed.

`rebind.ts` holds the trades. `padPlay.ts` hears a key before the rest of the page does and passes on the standard one that
it stands for, so whatever answers keys goes on answering the ones in `controls.ts`: write new code against those.
Words that name a key on the page go through `bindings.words(place, text)`.

## Checked by

`test/controls.test.ts` (no key or button with two jobs at a place, the right names on each kind, every map fits),
`apps/client/tests/gamepad.mjs` in the browser regression, with a stand-in gamepad, and `tablet-hands.mjs` in the emulated
headset. Not tried with a real gamepad, on a real Steam Deck or in a real headset.
