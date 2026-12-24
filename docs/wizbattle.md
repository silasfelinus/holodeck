# WizBattle

Slime City's televised mutant combat sport, under Cube World. Death is just your
next mutation. A round goes on until one is left standing. Whoever wins it grows
nothing; everybody else must take one of three mutations before the next round,
and they stack until somebody has won enough rounds. Roadmap and design brief: `projects/wizbattle` in
Conductor. This is its first playable slice: matches against bots, on the page
and in a headset, in one arena.

## The way in

Slime City, up Splice Avenue to Cube World, in by the shop door (or through the
old hall's east doorway). The sewer mouth stands on the studio's right-hand side.
Walk into it, or click it or a doorman. *Leave* on the console, X on the page and
its Places or the tablet all lead out; the studio's own door still leads back to
wherever it was entered from.

## Playing

First to win 5, 10 or 20 rounds, or endless; one to seven bots, easy, normal or hard; eight
coats. The choice is kept in this browser (`holodeck.wizbattle.v2`) and nothing
else is: scores, saves and unlockables are a later milestone, and everybody
starts every match equal.

| | Page | Headset |
| --- | --- | --- |
| Move, look | WASD, mouse (or arrow keys, or drag) | walking stick, your head; other stick turns 45° |
| Shoot | click or F | trigger, from whichever hand pulled it |
| Jump, dash | Space, Shift | A, either grip |
| Plant mines and turrets | E, Q or right button | X |
| Another weapon | wheel, R, 1 to 6 | click the turning stick |
| Watch somebody else, once out | click, Space or R; the mouse turns the picture | through the glass |
| Choose a mutation | 1, 2, 3 or click | point and pull |
| End the match | G, or the board under the cards | the board under the cards |

Drains wrap: down one is out of the one across, and shots go too.

A round:

- Whoever goes out sees their three at once, and the next round waits until every
  one of them has chosen. The winner is never offered any. A match can be given
  `patience`, seconds after which the first is taken for somebody who walked away;
  against bots there is none.
- Exactly one is always left. The round is over at the moment only one is up, so
  nothing the last of the others leaves behind can take the winner along.
- The last two stand in a light that shows over the walls, and bots go looking
  there. After 50 seconds the drains back up and hurt everybody more every second.
- Once the only person is out and has chosen, the rest is shown faster.

Between bots a round takes about 13 seconds, and a match to 5 about four minutes
with five and six with eight. Level on rounds, more splats is ahead.

## How it is made

- `packages/wizbattle` is the game and knows nothing of pictures: a seeded match
  of 60 steps a second whose whole state is plain JSON (`match.ts`), the maze from
  a page of grid paper (`arena.ts`), 34 mutations, six weapons and nine combos as
  data (`mutations.ts`), and bots that only act on what they could have seen or
  heard (`bots.ts`). The same seed and inputs give the same match, a saved one
  carries on where it stopped, and people's input is checked before it is used,
  so the room service can run it for several people (t-008).
- `apps/client/src/wizBattle.ts` draws a match and passes input in. It decides
  nothing. `wizArena.ts` turns the grid paper into walls and works their light out
  once, `wizBodies.ts` grows a body from its list of mutations, `wizFx.ts` is
  everything that flies, `wizHud.ts` every word, `wizAudio.ts` every sound,
  `wizShaders.ts` the ink. There is no image, model or sound file.
- A new mutation is one entry in `MUTATIONS`, with what it does as numbers in
  `buildOf`, and something that shows in `growBody`. A new arena is one entry in
  `ARENAS`: its plan must be the same turned half round, or the tests say so.

## Budget

A match of eight with turrets out is about 30 draw calls and 70,000 triangles an
eye, and the rules and draw lists of a frame take about 0.2 ms on a desktop CPU.
The walls are painted by arithmetic, which is what a Quest 2 will feel: in a
headset the edges of the view are drawn coarser, and one that keeps missing 72
frames a second gets plainer walls (`data-wizbattle-walls="plain"`).

## Not known yet

Bots and an emulated headset have played this; no person in a real headset has.
Comfort, frame rate on a Quest 2, the size of the cards and how fast is too fast
want a playtest (t-015).
