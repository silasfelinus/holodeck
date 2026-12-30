# Visiting together: one song, one world, one Leviathan

Conductor `resonance-worlds/t-024`. Whoever plays music in a private room can play it for the room. Everybody who listens along
hears it in step, sees the same part of the song begin at the same moment, and meets the same rare events in the same place.

## Using it

1. Both sign in to the same private room, each with an account that has the music library.
2. One plays something and presses **Play for the room**: on the world's own player, beside the volume, in the **Music** panel of
   the page, or on the front of the music shelves on the tablet and the wall.
3. The other gets a button over the picture, or a card in front of them in a headset, for a while. After that **Listen along** is on the same
   players. Go to the same world by the Places list as usual.

Whoever plays for the room leads: the track, pause, the place in it. The others can pause for themselves, change their own volume, or
press **Listen alone** and find their own queue as they left it. **Stop for the room** ends it, and the music goes on for the one who had it.
Whoever loses the line for a moment hears their copy to its end meanwhile, and is back in step when the line is.

## Who hears what

| | |
| --- | --- |
| Anybody with an account in the room | Can play for the room. It gives nobody access to anything. |
| May open the track | Hears it, each from their own copy, through their own sign-in and grant, as alone. |
| May not open the track | Hears nothing, sees the world as it is without music, and reads that the track is not in their library: not which it is. The next track they may open brings them back. |
| A friend by a link | Reads that music is playing, and that it takes an account. As before they reach no library. |

No sound goes through the room service for this and no analysis of any. What does: which track, whether it runs, where it is
and at what time; that a new part of the song begins; and which rare event, when and where. It is kept in memory only, and gone with the one
who played.

## What is the same for everybody, and what stays one's own

- **The song** by the service's clock. A copy that is a little off plays up to 5% faster or slower until it is there; farther off it jumps. Tests hold two
  players to 30 milliseconds of each other. Headphones add a delay of their own that nobody can measure from here.
- **Its parts.** The engine of the one who leads hears that the song moves on, asks for a beat a little ahead, and all worlds change on it.
  Beats are counted from there, so what turns every so many beats turns together.
- **Its colours.** The chord is what each page hears, so it matches at once. The song's own look comes, with company, from the last 25 seconds or so instead
  of all of it, so that somebody who comes late sees the same after about half a minute.
- **Rare events.** In each world one person draws the lots for all: whoever plays for the room if they are there, or else whoever has been there longest.
  **It is their rarity that holds**, their cooldowns and their memory of songs. Conch, lucky cat and altar ask for everybody. Somebody who comes in the middle of one finds it as
  far as it is.
- **Where.** The whale crosses over the one who drew it, for everybody, and the Cat God looks at them.
- **One's own always:** rarity *never* (then none are shown), few creatures, reduced flashing and reduced effects with their calmer versions, colors, how strong everything is.
  The calmer whale passes beside each person as before. The sisters choose their own steps on each page.

Films in the Dream Theatre have **Watch together** for this. Their sections are not shared.

## Where it lives

| | |
| --- | --- |
| The messages | `packages/scene-protocol/together.ts` |
| Who listens, who draws the lots, what goes on in each world | `apps/room-service/songs.ts`; access and the line in `service.ts` |
| This page's end, and the words on the buttons | `apps/client/src/together.ts` |
| Following somebody's music | `apps/client/src/musicPlayer.ts`, `follow` |
| Parts, counts and looks in company | `packages/resonance/engine.ts`, `SongCompany` |
| Rare events in company | `packages/resonance/rare.ts`, `RareCompany` |

A world with rare events of its own joins with one line in `main.ts`: `together.shares(id, director)`.

## Evidence

`test/together.test.ts` runs whole pages against the service's bookkeeping, on lines with different delays, clocks that disagree and players that take a while over a
jump. The room service's integration test has the real line, sign-ins and libraries. `apps/client/tests/together.mjs`
has a page, an emulated Quest 3 and a guest in a browser. None of it is two real headsets in one room, or a commercial recording.


### A visitor following the room

An invited visitor can choose Watch the room screen or Listen with the room
while the authorized host presents ordinary media. The theatre and the world
listen affordance make the same local choice in the room. The visitor sees
only the active presentation and follows the host's play, pause and seek;
Stop following is local and doesn't change the host's player.

The short-lived HTTPS receipt is unique to the current visit socket and
presentation source. It cannot be used to browse the host's catalog, open a
different item, control the host's playback or extend access after departure.
Changing the item, ending the presentation or losing the host invalidates the
previous receipt. Adult shelves remain private; a film's ordinary age rating
does not by itself put it in an adult shelf.
