# WizBattle

Slime City's televised mutant combat sport, under Cube World. Death is just your
next mutation. A round goes on until one is left standing. Whoever wins it grows
nothing; everybody else must take one of three mutations before the next round,
and they stack until somebody has won enough rounds. Matches are against bots, or
among people with bots filling in, on the page and in a headset, in one arena.
Roadmap and design brief: `projects/wizbattle` in Conductor.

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
| Plant whatever you have grown | E, Q or right button | X, on the left controller |
| Another weapon | wheel, R, 1 to 7 | click the turning stick |
| Watch somebody else, once out | click, Space or R; the mouse turns the picture | through the glass |
| Choose a mutation | 1, 2, 3 or click | point and pull |
| End the match | G, or the board under the cards | the board under the cards |
| The tablet | beside the picture | [both sticks clicked together](toolkit-comfort.md#in-a-game); Y and B open nothing in a match |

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

Between bots a round takes about 18 seconds with the choosing, and a match to 5 about four and a half
minutes with five. Level on rounds, more splats is ahead.

## Powers

Everything pays while its owner is up; the tests check that nothing somebody grew
goes off only once they are out. What Silas asked for after his first match in a
headset (2026-12-24): sizes that change, bigger shots, bouncing, more effects.

- **Size** is `size` on a fighter, and it moves during a round. Gigantigoo and Tiny
  Terror set where it starts (0.35 to 2), Growth Spurt adds to it with every hit,
  Shrink Spit halves it for a while, and Nesting Doll lets a smaller one climb out
  once a round. It is how much there is to hit, how big their shots are, how high
  their eyes and hands are, and who treads on whom (twice as big, and it hurts).
  In a headset it is added to the wearer's own height, never multiplied with it.
- **Shots** are drawn as wide as they hit, up to 1.7 m, and a big one meets a wall
  with its side. Big Glob, Snowballer (they swell in flight) and Rubber Riot all
  make them bigger; the Bowling Gland rolls one along the floor.
- **Things that go off:** Pop Rocks, Bad Weather (from the ceiling, with a ring on
  the floor first), Plughole (pulls, slower than anybody runs, then blows), Belly
  Flop, Piñata.
- Worth trying together: Rubber Riot and Snowballer (Wrecking Ball), Big Glob and
  Multiball (Ball Pit), Gigantigoo and Belly Flop (Kaiju Landing), Gigantigoo and
  Shrink Spit (Fee Fi Fo), Plughole and Cinder Gland (Volcano).

## Planting

One button plants everything (`Match.deploy`): cubes, turrets, traps and mines.
Somebody with several plants whichever has been ready longest, `Match.plants` says
which that is, and holding the button puts them all down one after another.

Silas had mines in his headset and could not find the button (2026-12-24), so it is
now said three times. Whoever grows their first of a kind is told PRESS X, or E on
the page, and again as the next round begins. A label with the button and what it
plants hangs over the left hand until they have planted one. And the panel over the
hand names the button beside everything that has one. The first dash, double jump
and second weapon are explained the same way, and the button with nothing behind it
says so.

- **Gelatinous Cube:** slides after the nearest opponent at 2.5 m/s (they run 8.6),
  about a metre high, and goes off when touched or shot, or after 24 seconds. Two
  out at once, one more for each rank. It never hurts its owner, whose own shots go
  through it until somebody is close enough to it. With Rubber Riot it goes off into
  ten superballs (Bouncy Castle).
- **Mouth Trap:** pointed at a wall within 3 m it goes on that wall and bites
  whoever crosses the thread it stretches over the lane; otherwise it lies on the
  floor ahead and throws people into the air. A ring shows where it will go. It
  bites again after 3 seconds, can be jumped over, and dies to three shots. Two out
  at once, up to four. With a Cinder Gland it breathes fire (Dragon Breath).
- Bots keep away from cubes and shoot them; the worse they are, the later they see
  them. They do not see traps.

## Among people

Sign in and join the Holodeck room, then *With people* on the console. *Open a
match*, and everybody else in that room is told: a button over the picture on the
page, a card to point at in a headset, and either leads straight to it. It is
also in the list on their own console. Whoever opens it sets rounds, bots (0 to
7), their skill and how long the slowest choice may take, and starts it; eight
at most, people and bots together. If they go, the next person has those buttons.
One account on two devices is two contestants.

- **Slow to choose:** the round's survivor gets nothing, everybody else must take
  one of three, and the next round waits for them: 20 seconds after the round
  ended, then the first is taken. 10, 40 or no limit can be set.
- **Coming late:** they watch until the next round, then go in with as many
  mutations as whoever is in the middle has, and no rounds won. In a full match
  the worst bot gives up its place.
- **Leaving:** they are out at once. If they come back while it lasts, they get
  their body, mutations and rounds back. With one left, the match is over.
- **A dropped line:** a bot carries on in their body for 90 seconds, and they are
  back in it as soon as their page has called again, also after loading it anew.
- G, or the board, ends the match for whoever opened it; for a guest it leaves.
- Nothing stops for one person: letting go of the mouse leaves you standing there.
- Once every person is out and has chosen, the bots finish the round faster.

The room service runs the match (`apps/room-service/wiz-hall.ts`) and is the only
one that says where anybody is, who was hit and what is offered. Its socket is
`/wizbattle/live`, on the line every such game shares (`live-games.ts` there,
`liveLink.ts` and `gameInvite.ts` on the page): the first message signs in, with the room, and access to that
room is checked again with every heartbeat. A page sends its buttons sixty times
a second (`packages/wizbattle/wire.ts`); each step counts once, in its turn, and
nobody gets more steps than there were. Thirty times a second it is sent what has
changed, whatever that is, so mutations can come and go without a change here.
A page with other rules than the service (`RULES`) is told to load again.

On the page a `Mirror` (`packages/wizbattle/mirror.ts`) stands in for the match.
The others are shown about a fifteenth of a second behind, so that they move
smoothly; your own body and shots answer at once by the same rules, and are put
right if the service saw it otherwise. A shot flies its first steps among the
others as its owner saw them, at most a fifth of a second back, so that aiming
does not depend on the line. The other side of that: a shot can reach you just
after you thought you were round the corner.

People in WizBattle are not shown in the shared room meanwhile, nor the other way
round. A page is sent about 20 kB a second, and twice that with the wildest powers
up. Four matches fit in a room, eight on the machine.

## How it is made

- `packages/wizbattle` is the game and knows nothing of pictures: a seeded match
  of 60 steps a second whose whole state is plain JSON (`match.ts`), the maze from
  a page of grid paper (`arena.ts`), 45 mutations, seven weapons and 20 combos as
  data (`mutations.ts`), and bots that only act on what they could have seen or
  heard (`bots.ts`). The same seed and inputs give the same match, a saved one
  carries on where it stopped, and people's input is checked before it is used.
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
frames a second gets half the sparks (`data-wizbattle-sparks="fewer"`) and then
plainer walls (`data-wizbattle-walls="plain"`). What sparks cost is how much of the
view they cover, so `WizFx.most` holds a frame to so many whole views of paint,
fewer in a headset: over that, the big ones end sooner.

## Not known yet

Silas has played a match against bots in his headset, before the bigger powers, and
it ran great. How the new sizes feel from inside one, and the frame rate with the
wildest powers up, want another (t-015).

Among people only programs and test browsers have played. How a match feels over
a real network, and with two real headsets in it, wants an evening with friends.
