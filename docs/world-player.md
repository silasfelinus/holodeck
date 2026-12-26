# The music player that stands in a world

Conductor `resonance-worlds/t-005`. Every music world has a player that belongs there: a seashell console, a
wooden altar, DJ decks, a hi-fi. They are one player in different bodies. A world brings only the shape; what it
shows, what it does and how it answers a hand are the same everywhere, and it all works the
[one music player](music-player.md) there is.

The plain one stands in a joined room in the old hall, left of the entrance: the **jukebox**.

## Using it

Its face shows the cover, the track, how far it is and what is left, with volume, shuffle, back, play, on, repeat,
star and stop. Below are the shelves: **Albums**, **Playlists**, **Artists**, **Favorites** and **Queue**, a page at a
time, with the alphabet along the foot to jump. Pressing a track plays on from there. **Library** opens everything
else, folders and search, where the library is shown. With nothing on, **Shuffle everything** starts.

| | |
| --- | --- |
| Page | Click. The wheel turns the pages of a shelf. |
| Controller or bare hand, pointing | Trigger or pinch. The thumbstick, pushed aside, turns the pages. |
| Touching | A finger on the face, as on a phone: slide along the volume or the track, sweep a page aside. |
| The body itself | Its own knobs: on the jukebox three brass buttons for back, play and on. |

A shelf opened here does not turn the page of the library on the tablet or the wall. All worlds share one desk, so
what you were looking at is still there in the next. Like the rest of the player it is private: nobody else in the room
sees or hears it, unless **Play for the room** is pressed. That key, or **Listen along** when somebody else plays, stands
beside the volume: [visiting together](visiting-together.md).

## Giving a world its own

Describe the body (`apps/client/src/worldPlayerBody.ts`), in metres, its origin on the floor and its front toward −z:

```ts
const SHELL: PlayerBody = {
  face: { at: [0, 1.6, 0.1], width: 0.9, lean: 0.3, opens: 3, look: { ...colors and fonts } },
  knobs: [{ does: 'previous', at: [-0.2, 0.95, -0.3], radius: 0.06 }, ...],
  cover: { at: [0, 1.05, -0.25], radius: 0.11, lean: 0.55 },
}
```

- `face`: where the face stands and in which colors. With `opens` it is a sheet of light that rises for somebody that
  close and closes behind them; without, it is always there. `look.clear` lets the world show through a ground with
  an alpha. `raise()` opens it for somebody farther off, such as in a seat.
- `knobs`: parts of the body that do one thing each, as balls round them.
- `cover`: a round place for the album's picture. With `record` it is a record that turns while music plays.

Then stand it there and pass it what people do:

```ts
const player = new WorldPlayer(scene, mediaBrowser.desk, mediaBrowser.pictures, SHELL, 'shell')
player.stand(position, rotation)            // away() when the world is left
player.update(eyes, now)                    // each frame
player.press(ray, hit)                      // a click, a trigger or a pinch; true when it was on the player
player.aim(ray)                             // lights what is pointed at; null for nothing
player.stick(side, ray, x, now); player.wheel(ray, distance, now)
player.touch(tips)                          // fingertips; answers the hands to buzz
```

If the world does not draw the body itself, the last argument of the constructor does (`jukebox.ts` is the example); its
`beat` hears whether music runs and which knob is down. `player.root` is where the body's space begins.

## What it costs

The face is one 1,024 × 768 picture, drawn when something on it changes and never for the passing time, which has a
small picture of its own once a second. The timeline, the time, the light under a pointer and the cover are a plane or
disc each: 4 draws at rest and 6 at most, beside the body. Farther than 12 m off it looks for changes once a second.

## Evidence and limits

`test/world-player.test.ts` and `test/jukebox.test.ts` cover the face, the shelves and the knobs without a scene. The
browser smoke clicks through the jukebox's shelves, the library, shuffle and stop on the page, and in an emulated Quest 3 opens
a shelf with the trigger and closes it with a fingertip. Sweeping, a leaning body, and a face that opens and closes
were checked on the real module in an engine without a screen. **Not tried in a physical headset.**

Text cannot be typed here; search is in the library. Whole libraries without tags have no albums or artists: use
**Library**, Folders.
