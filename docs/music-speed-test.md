# The music worlds' speed test (Conductor resonance-worlds t-025)

One press, and it goes through every music world at every preset by itself, says how fast each is and what to turn down.
Roadmap: "Defaults for Quest 2 come from its numbers, with 72 frames a second as the floor."

**No headset has run it yet, so there are no numbers here and no defaults come from it.** An emulated headset draws in software: it shows that the test works, never how fast a world is.

## Running it

- Join your private room first: both sisters play only for somebody who is signed in, and the result reaches the account at once.
- In the headset, on the tablet: Looks > Sky and music > Music effects > Saved, more > **Speed test**.
- Or open the page with `?speed-test=music` and go into VR. It begins by itself after five seconds.
- On the page: Settings > Music effects > Speed test.

It takes four to ten minutes. Look straight ahead: there is nothing to press. **Stop** on the card ends it. At the end it brings whoever
ran it back to where they stood, with their own settings, and the card says what it found in a line for each world. Their settings
are never written while it runs, nor what rare events remember.

It makes no sound. The engine hears a song of its own (`speedSong.ts`: 124 beats a minute, a rise and then everything at
once), so that every device is measured with the same music, signed in or not, and hands move in circles for it.

## What is tried, in each world

Nine metres before the booth, both sisters playing, nothing rare by itself. The Dream Theatre has no booth: there it is the floor before the sofa,
with the screen hung and no film on it.

1. The four presets.
2. The largest rare event at its fullest, with Immersive, in a world that has one.
3. If a preset is late, one thing at a time turned down on the first late one of Immersive, Rave, Ambient and Sandbox: softer
   corners of the view, a little / half / the least of what drifts and grows (only as far as it takes), a quarter of the particles, a quarter of the
   creatures, nobody at the booth. All of it at once only if none was enough.
4. If the headset runs faster than 72 by itself, Immersive at that rate.

A headset is held to 72 where it offers that. Each step waits until the world stands and the sisters are at their booth, settles for two seconds (five on
arrival), and is measured for five. Smooth, uneven, slow and stopped mean what they do in [the gallery's test](infinite-gallery.md). A
step far too slow is stopped after three seconds, and livelier presets are then left out. Taking the headset off starts a step again; 90 seconds away ends the test.

## Where the results are

- On the device: its last five, on the page under Music effects > Speed test, as text to copy.
- With the account, once signed in to a private room: `POST /account/world-speed-tests` (`{"action":"load"}` or `{"action":"save","result":…}`), kept
  in `.world-speed-tests/<account>.json` beside the rooms. A test made while signed out goes there at the next sign-in. The room service has to be restarted once with the version that knows this route.
- On a public page, `/speed-results.json` at the Holodeck's own address, for anybody to read (owner decision 2026-12-26): the headset model, the Holodeck
  version and the frame rates of each step, of the ten newest tests in a headset with the song and both sisters. Nothing else gets there
  (`packages/resonance/worldSpeedPublic.ts`): no account, room, name, time, screen size or setting. The page's own server reads the same folder,
  so a test made before this existed is there too. From any computer: `node tools/speed-results.mjs --page https://<the Holodeck's address>`.
- On the PC that keeps the rooms: `node tools/speed-results.mjs` (`--rooms <folder>` if it is not `D:/holodeck-rooms`, `--all` for older ones).

A result holds counts, times, the kind of device and the build. No song, room, name or account.

## What a device begins with

**Use what it held**, on the card, keeps that for this device: which worlds get softer corners, how much drifts and grows, and
whether the music worlds ask for 72. It is offered only after every world was measured in VR, with the song and without reduced effects.

For every other headset of its kind, `tools/speed-results.mjs` prints a row for `DEVICE_STARTS` in `packages/resonance/worldStart.ts`. That table is empty
until there is a test from a real one. Until then what the worlds were built with holds: on a Quest 2, one step less of what drifts
and grows, and softer corners in the ocean and the club.

## Adding a world

A place in `packages/resonance/speedSpots.ts` (where to stand, what to look at, the largest rare event or null, whether it has amounts
to thin out) and a line in `speedPlaces` in `main.ts`. `test/world-speed.test.ts` fails without the first.

## Checks

`test/speed-page.test.ts` puts private things into everything that is kept and looks for them on the public page. `test/world-speed.test.ts` has the order, what a result speaks for, how it is kept, the song and the hands, with made-up devices. The browser check runs it from the
tablet on the page and in the emulated Quest 3 until a step is measured, stops it, and looks for the result with the account.
