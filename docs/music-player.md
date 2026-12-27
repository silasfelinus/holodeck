# The music player

Conductor `resonance-worlds/t-003`. Holodeck has one music player
(`apps/client/src/musicPlayer.ts`). The Music panel on the page, the library, the
tablet, the poster wall and the jukebox are all ways of working it, so there is one
queue and one sound. A world's own player ([world-player.md](world-player.md)) is another way
of working it, never a second one.

## Where the music goes

With the listener. It plays in stereo wherever they stand, and goes on:

- from place to place, and in and out of VR;
- through a lost connection to the room service;
- from one private room straight into another with the same sign-in.

It makes way for a film, an audiobook, the room's film with its sound on, and the
band, and goes on when they are over. Pressing Play meanwhile wins. Photos and comics
can be looked at with music on. It lies lower while somebody speaks. WizBattle's and
Finders Keepers' own background tunes are quiet while it plays.

Leaving the room stops it and keeps the queue and the place on this device. Back within
ten minutes, it goes on by itself; later than that, or on the next visit, it waits for
Play. **Stop** forgets the queue's place. Signing out leaves nothing of it on the page.
Nothing else ever starts sound without a press.

Entering VR readies the browser audio graph but does not play anything.
If Shuffle finds a song but the browser blocks playback, press **Play** on
that selection. If the media element takes more than ten seconds to start,
the player stops waiting and gives the same retry control without picking a
new song. Library access and media-format errors are reported separately.

## Finding music

**Music** in the library opens on its shelves, the same on the page, the tablet and the
wall:

| Shelf | What is in it |
| --- | --- |
| Albums, Artists | From the files' own tags. Opening one lists its tracks; pressing a track plays on from there. |
| Shuffle everything | One random track after another from the whole library. |
| Favorites | The tracks you starred. |
| Playlists | The queues you saved in the Music panel. |
| Queue | What plays now and next. × takes a track out. |
| Folders | The library as it is on the disk. |

The search box searches file names, titles, artists and albums. **+** on a track puts it
at the end of the queue; **Next** in the Music panel puts it right after this one. A queue
holds 500 tracks, a saved playlist 200.

Covers come from a picture beside the files, or from the one inside the file (MP3, FLAC
and M4A; not Ogg or Opus). An MP3 with a large picture in its tag is now read for its
title, artist and album too: the first catalog refresh after this update looks at those
files once more.

## Controls

- **Page**: the Music panel has the cover, place in the track, volume, queue, search,
  playlists and star. Its **Sound** part has the crossfade and even loudness, and saves
  the settings to the account.
- **Tablet**: the **Media** tab shows the cover, title and timeline, and with music on one
  row: Shuffle, Repeat, star, Queue, volume down and up. **Shuffle my music** starts it from
  nothing, also under a slideshow. The rest is in the Library.
- **Jukebox**, and later the console of each music world: all of it, with shelves on its
  own face ([world-player.md](world-player.md)). The sound does not come from the cabinet.
- **Controller**: X plays and pauses, twice for the next track.

## The sound

Two audio elements take turns. The next track is opened about 25 seconds before it is
needed. Once something was pressed, both run through one Web Audio graph:

```
element → its loudness → its fade ┐
                                  ├ bus → volume → speakers
element → its loudness → its fade ┘   └ the Resonance Engine
```

- **Crossfade**: off, or 2 to 12 seconds (4 at first), equal power. Never between two
  tracks that follow each other on one album, and never over more than a quarter of a
  short track.
- **Even loudness** (on at first): each track is measured while it plays, after
  ITU-R BS.1770, and brought to −16 LUFS. A new track moves to its level slowly; what was
  measured is remembered on this device, by a piece of its opaque ID, for next time. A
  quiet track is not raised past its own peaks.
- The [Resonance Engine](resonance-engine.md) hears the bus, before the volume: one steady
  source through a change of track.

Without Web Audio the elements play by themselves; only the even loudness is missing.

## Limits

- Each listener hears only their own music, unless somebody plays it for the room and they listen
  along, each from their own copy: [visiting together](visiting-together.md).
- The files, the access checks and the playback grants are the private catalog's, as
  before ([personal-music.md](personal-music.md), [holodeck-media.md](holodeck-media.md)).
  Tracks from mature libraries are never written into the saved queue, and stop when mature
  media is switched off.
- Kind Band's Music Manager is not built yet. When it is, it can fill in a track's title,
  artist, album and cover in `mediaLibrary.ts`'s `trackOf`; nothing here waits for it.
- Spotify does not allow its sound to be mixed or analysed by another app, so it cannot
  be a source.
- Not measured on a physical headset, or on a commercial collection.

`test/music-player.test.ts`, `music-queue.test.ts`, `music-level.test.ts` and
`track-picture.test.ts` cover it without sound; the browser smoke plays through the page,
the library, the wall and the jukebox.
