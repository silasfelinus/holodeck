# Finding your way in the music worlds (Conductor resonance-worlds t-029)

After his first visit the owner asked for "teleport links with images for each of the other soundscape rooms" and "an
indicator of where to find [the audio controls] on the map inside each level", and had "never found out how to activate
or see the theater screens". Three of the four worlds begin with their screen off, and its one switch was three pages into the
tablet.

| What | Where in the world | Part |
| --- | --- | --- |
| **Guide board**: a picture of each of the other three worlds, a map, and rows for the music player and the screen | beside the way in, a little to one side; over people's heads in Neon Neko Underground | `apps/client/src/guideBoard.ts`, painted by `wayDraw.ts` |
| **Mark** over the music player, with a thread of light down to it | as large to the eye from across the world as from near by; a press takes one there | `guideBoard.ts` |
| **Open the theatre screen**, between the four corners where it will hang | where the chosen place for the screen is, while it is off | `guideBoard.ts` |
| **Bar under an open screen**: choose, pause, next, smaller, larger, move, before me, close | its foot; goes 6 seconds into a film, and comes back when pointed at or paused | `guideBoard.ts` |
| **Map on the tablet's Places tab** | its first page, in a music world, beside the other three | `placesTablet.ts` |

Where each board stands, what the player is called there and the shapes of each map are data in
`packages/resonance/wayfinding.ts`, taken from the worlds' own plans. A new world with a screen needs an entry there; the
tests ask for one.

- The mark is gone for whoever stands at the player, during a film, and wherever it would hang before an open
  screen or its bar. It is faint while music plays.
- Whoever isn't in a private room reads on the board, and on the empty screen, that music and films need one, and a press opens the
  sign-in page.
- The pictures are `public/holodeck-worlds/<world>.webp` in Kind Robots, read through `/kr-play`. Until one has come its
  tile shows the world's colours and name.
- A press on the player's open face, a tablet or a menu comes before anything here.
- `data-way` on the canvas says what answers, where it is in the world and on the page, and what answered last.

Tests: `test/wayfinding.test.ts` (boards clear of posts, seats and paths; everything drawn answers where it is drawn) and
`apps/client/tests/wayfinding.mjs` (by click on the page and by trigger in an emulated headset, in all four worlds).
