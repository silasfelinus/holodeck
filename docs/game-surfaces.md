# Kind Robots games on tables and screens

A headset browser cannot show an ordinary web page inside a VR session. So the
real game page runs on the Holodeck PC, in a hidden Chrome or Edge, and its
picture and sound are streamed to a surface in a room. Presses, scrolling and
keys go back. The game is Kind Robots' own: its rules, saves, rewards and art
are untouched, and nothing of it is copied here (roadmap t-045).

## Put a game in a room

```ts
const table = games.add({ name: 'slime-table', game: 'slime-city', width: 1.5 })
table.root.parent = room        // the picture faces the root's -z, 16:10
table.active = visitorIsInRoom  // each frame, or when it changes
```

`games` is the page's one `GameTables` (`gameSurface.ts`, made in `main.ts`),
which handles the mouse, keyboard, controller rays, touch, stick scrolling and
sound for every surface. `paint` draws the card shown while nobody plays, on a
1280 by 800 canvas, in the room's own style; `onChange` says when play starts
and stops. A new game is one line in `GAMES` (`packages/scene-protocol/games.ts`).

- One game per person at a time: sitting down at one surface gets up from another.
- Walk away and the game waits two minutes on the PC where it was.
- **Flat page:** click the picture, and the mouse, wheel and keyboard are the
  game's until you click somewhere else.
- **Headset:** point and pull the trigger, or touch the picture with the end of
  the controller. The pointing hand's stick scrolls, and does not walk or teleport.

## On the PC

Nothing to set up where Chrome or Edge is installed: the room service finds it,
starts it when the first person sits down and closes it a minute after the last
gets up. `HOLODECK_GAMES=0` switches games off, and `HOLODECK_GAME_BROWSER`
names another browser. Three people can play at once.

## Sign-in and limits

- Only accounts that may sign in to Holodeck (Kind Robots admins and family) get
  a seat, by a single-use ticket, and their sign-in is checked again while they
  play. A game is private: its picture goes to that account alone.
- Each account has its own private browser context. The person's own Kind Robots
  session is put there, for the Kind Robots site only, so their collection and
  saves are there without a second sign-in. The context and everything in it is
  thrown away when they get up. The session is never written to a log or a file
  by Holodeck.
- The page is locked to its game. A link out of it leads back to its start,
  other sites do not open, windows it opens are closed, nothing is downloaded.
- A client names a game from the list. It never sends an address, a script or a
  browser option. The browser is driven over a private pipe, not a network port.

## How it works

`apps/room-service/game-browser.ts` drives the browser with the DevTools
protocol and runs a small script, in a world the page cannot see, that captures
the tab and encodes it with the browser's own encoders: H.264 (hardware decoded
on Quest) or VP8, and Opus for sound. `games.ts` holds the seats. The client
(`gameClient.ts`) decodes with WebCodecs and uploads each picture straight to
the texture. `POST /games/ticket` and the `/games/play` socket carry it.

## Not tested yet

A physical headset, and Chrome or Edge on Windows. Tested here: the real Slime
City page from kindrobots.org in Chromium on Linux.

## Flat-screen Play and returning to the map

Looking around is not Play. Walking past a shop, picking it on the Places list,
or dragging the view does not leave Holodeck. On a phone or computer, tap or
click a nearby game screen, or use its **Play [game]** button. This opens the
allowlisted game on Kind Robots in the same tab, at its normal size, on the
browser's own session. Individual cabinets open their exact Arcade game.
Guests and signed-in players follow the same access and save rules as at the
regular Kind Robots game URL. Nothing relays credentials or starts a stream.

The game can show **Back to Holodeck** when launched this way. Browser Back
also works. The tab retains the map position and view locally, and consumes
that information when returning; it is never part of the game's address.
Without a retained position, the normal map still opens. The change does not
alter native Holodeck games, VR controls, or the in-world session bridge for
other surfaces such as tools.
