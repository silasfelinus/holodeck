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

| | Keys and mouse | Controller | Thumbs | Headset |
| --- | --- | --- | --- | --- |
| Move, look | WASD, mouse (or arrow keys, or drag) | left stick, right stick | left thumb anywhere on its side, right thumb anywhere on its own | walking stick, your head; the other stick turns |
| Shoot | click or F | RT | *Shoot*, which also looks as the thumb slides | trigger, from whichever hand pulled it |
| Jump, dash; some of [what people grow](#getting-about) wants them held | Space, Shift | A; B or LT | their own buttons | A, either grip |
| Tongue, once grown | C, or press the wheel | LB | its own button, once there is one | B |
| Plant turrets, cubes, traps and mines | E, Q or right button | X or RB | its own button, once there is something to plant | X |
| First or third person | V | click the right stick | *3rd* and *1st*, beside the pause | on the console, or *Comfort* between rounds |
| Another weapon | wheel, R, 1 to 7 | Y; LB is the one before, until there is a tongue | its own button, once there is another | click the turning stick |
| Watch somebody else, once out | click, Space or R; the mouse turns the picture | A | tap | through the glass |
| Choose a mutation | 1, 2, 3, click, or arrows and Enter | X, Y, B, or the cross and A | tap | point and pull |
| Pause, settings | Esc | Start | the button in the corner | *Comfort* on the console, and beside *End the match* between rounds |
| End the match | G, or the pause menu | the pause menu | the pause menu | the board under the cards |
| The tablet | with the page, when paused | with the page, when paused | with the page, when paused | [both sticks clicked together](toolkit-comfort.md#in-a-game); Y and B open nothing in a match, and one that is out is put away as a round begins |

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
Then his Mutation Mayhem design: every power combines with every other, and by the
end nobody looks like, or carries, what they started with.

- **Shots are made of parts.** A mutation gives so much of one or more parts (it
  bounces, it splits, it comes home, it leaves acid), a shot carries everything
  its owner has when it leaves, and each part does its bit at its own moment. So
  any mix works without anybody having written it down, also on what comes out of
  a shot, up to four generations on.
- **It shows.** Every mutation puts something on the gun (barrels, tanks, coils,
  eyes that blink) and on the body, and what a shot looks like comes from its
  parts. After eight or so the thing in your own hand is hardly a pistol.
- **Named combinations** pay extra. Silas's four: The Pinball Wizard (Rubber Riot,
  Snowballer, Short Fuse), The Pollinator (Nosy Goo, Family Tree, Fruit Flies), The
  Space Janitor (Event Horizon, Homesick, Big Boot) and The Terraformer (Slime
  Mould, Jelly Floor, and any one of Big Glob, Snowballer or Soap Gland). A card
  says when it completes one.
- **Jelly Floor** sets shots that miss into slabs to climb, stand and heal on,
  whoever's they are. **Pocket Sand** covers part of the view with goo, never all
  of it. **Elsewhere** moves whoever is hit across the arena at once.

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

## Getting about

The third part of the Mutation Mayhem design, the five that Silas put first: ways to move
that no legs have, each of them a fight of its own and each with something to be done about
it. They are a family like the others (*Itchy Feet*), so they turn up on cards, on the
Laboratory's rack and in build codes by themselves. `packages/wizbattle/moves.ts` has the
rules and every number, `wizMoves.ts` what it all looks and sounds like.

| | How | What it does to others | What others can do |
| --- | --- | --- | --- |
| **Rocket Butt** | Hold jump in the air. A tap is still a jump. Fuel for 1.65 seconds, half a second more a rank; it fills up on the ground, and is the bar under the health. | It starts with a bang, and burns whoever is under it, up to 3.8 m down. | Stay out from under it: whoever is up there is over the walls for all to see. |
| **Frog Legs** | Hold jump on the ground, 0.7 seconds for all of it, and let go. A full leap clears a wall. Off walls and floors it goes on by itself, three times, five with a second rank; hold jump while coming down to stay down. | Whoever is landed on is hurt, by how fast, and is one more thing to bounce off. | The crouch shows, with a ring that closes and turns gold. |
| **Burrow** | A tap of the dash is a dash; hold it, and they dig in, for up to 2.3 seconds (0.9 more with a second rank), faster than anybody runs and under the walls inside the maze. Let go and they burst out. | The burst throws and hurts whoever stands there. | A heap with two eyes goes along the floor, and turned earth shows for 2.6 seconds where it went. Shoot the heap, or set anything off by it, and they are thrown out with nothing ready. Down there they cannot shoot. |
| **Grapple Tongue** | A button of its own. On a wall or a ceiling it pulls its owner there, and over the edge; a jump lets go. | Somebody caught is pulled in, hurt, and cannot shoot for a quarter of a second. | Be big: whoever is much bigger stays where they are, and it is the other one who comes. |
| **Blink** | The dash is a step through nothing, 5 m and 1.7 more a rank, up a ledge and never through a wall. | What was there a moment ago stands there still, and goes off after 0.45 seconds. | A ring on the floor closes as it is about to. |

Three combinations need only these. **Living Artillery** (Frog Legs and Belly Flop): every
bounce is an explosion. **Aerial Bomber** (Rocket Butt and Mine Clutch): bombs fall out as
long as it burns and there is height to drop them from. **Ambush Engineer** (Burrow and Spore
Turret): every way out leaves a turret behind.

*Among people* a page works its own body out ahead by the same lines, so none of this waits for
the network; what it does to anybody else is the service's to say. *Bots* use all five when it
helps them: over a wall to somebody they know of, away under the floor when they are losing.

*For a stomach.* Being thrown over a wall is not running down a lane, and not everybody wants to
come along. `leaps` in the settings and on the page of comfort says how such moves are shown, in
first and third person, on a page and in a headset (`wizSteady.ts`):

- **Dark edges**, the usual: the edges of the view close while it lasts, whatever is set for
  running.
- **Still picture, in steps:** the picture stays where it was and moves up to the body in cuts,
  each behind a blink, three a second at the most, with stillness between; on the way down too,
  until there is a floor. A tunnel is seen from standing height. The gun still hits what the mark
  lies on. In a headset *Less motion*, and the Holodeck's own gentle setting, bring this along.
- **All of it:** just that.

A blink, going in, coming out and being pulled out of the floor are always cuts behind closed
eyes in a headset. On the table in a headset's third person nothing of the wearer's ever moves.

## The pushcart

Silas (2026-12-24): "Pushcart mini gun? It rapid fires, but steers and turns like a
cow." So it is a gun on two wheels in front of whoever has it, and a cow besides.

- **Only the gun is slow.** It comes round after where its owner aims; nobody's
  view, head or camera ever waits for it. A gold ring shows where it points by now.
  Shots go there, and not where somebody looks.
- **It has a front.** Shots into its shield do about a third. From behind, which is
  where a cow cannot look, everything counts. Putting it away and getting it out
  again does not turn it.
- **It is a weapon like any other:** whatever its owner has grown is in its shots
  and bolted to the cow. Twenty shots a second is under the most that anything
  fires (thirty); past that every shot is worse instead. *Stampede* (with Twitch
  Gland or Afterburner) makes it turn and roll half as fast again.
- Bots keep it for a distance, drop it when somebody gets round it, and, apart from
  easy ones, go round other people's.

Everything about it is a number in `mutations.ts`: `CART` and `WEAPONS.cart`.

| | | |
| --- | --- | --- |
| `turn` | 1.25 | radians a second at the most: about 72 degrees, so 2.8 s to turn right round |
| `eager` | 3 | how soon it is up to that |
| `ahead`, `back`, `side` | 0.78, 0.42, 0.3 | shares of a run, by which way it points |
| `push` | 13 | how fast it gets rolling and stops (legs do 80) |
| `spin`, `out` | 0.5 s, 0.4 s | to its full rate, and to get it out |
| `wide`, `through` | 1.1, 0.3 | how far round the shield goes to either side (radians), and what gets through |
| `rate`, `damage` | 20, 13 | against 5.5 and 15 for the gun everybody starts with |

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

*Invite* in the lobby, for whoever's room it is, copies a link for somebody who has
no account. It leads straight to this match, and the console shows the address and
the code to say aloud: see [inviting friends](invites.md). Friends who are in
already can open and join matches like anybody else.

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
round. A page is sent 17 to 50 kB a second, and more with the wildest powers up
(see Limits). Four matches fit in a room, eight on the machine.

## The Laboratory

A room to try any build in, without a match: nobody wins, nothing counts, and
whatever is grown stays on until it is taken off. In by its own door across the
studio from the sewer mouth, or by *Laboratory* on the console. G, or *Leave* on
the rack, goes back to the console.

| | Keys and mouse | Controller | Thumbs | Headset |
| --- | --- | --- | --- | --- |
| Call the rack, or send it away | Tab or B | Back (View) | *Mutate* | point at the wrist display and pull |
| Press something on it | click, or arrows and Enter | the cross and A | tap | point and pull |
| Put the room straight | T | on the rack | on the rack | on the rack |
| Undo the last change | Backspace, with the rack up | on the rack | on the rack | on the rack |

- **The rack** has every mutation by its family, one press a rank, and a smaller
  button beside it to take a rank off. Gun and body change there and then, and
  whoever they would turn into turns round beside it. Under *Combos* are all the
  named ones: before one is found it shows only which families it takes; after
  that one press grows what is missing. While the rack is up, the dummies hold their fire.
- **Dummies** stand, walk to and fro, or shoot back, and *Tough* gives them 600
  health. The strip over the picture says how much is being done a second, and the most
  so far with this build. Whoever goes down is back after 1.2 seconds, the visitor too.
- **Builds:** eight to begin with, among them Silas's four, and five places to
  keep one's own (`holodeck.wizbattle.lab.v1` in this browser, with the last build
  and the combos found).
- **Codes** look like `WIZ-1CHVFGBKMY-VP`: a rank, three letters for each mutation at
  that rank, and two that check the rest. The letters come from the mutation's id, so a
  new mutation changes no code, and renaming an id breaks the codes it is in. A code is
  only ever read as that list, held to each mutation's most, and says so when it is
  miscopied or has a mutation this page does not know yet.
- **The first lesson** goes through walking, shooting, climbing, a drain, going
  down and the choice of three, using what was chosen, and putting the room straight.

It is a `Match` with `sandbox` on (`packages/wizbattle/lab.ts`), so a power does
there exactly what it does in a match. The room is `LABORATORY` in `arena.ts`, codes
and builds are `builds.ts`, the lesson `lesson.ts`. What is on the rack
(`wizRack.ts`) is read from `MUTATIONS`, `COMBOS` and `FAMILIES`: whatever is added to
those hangs there by itself. `wizLab.ts` draws it.

## On each device

**The whole picture.** Owner direction 2026-12-24: "absolutely no messenger button,
website navigation, Holodeck tablet or unrelated interface overlay during active
combat. Restore them when the battle ends or the player intentionally pauses."
While a battle is on (choosing between rounds included), `<html
data-wizbattle-view="battle">` lays the picture over the window and hides whatever
else the page has, without naming any of it, so what the page grows later is hidden
too. It asks for the whole display at the press that starts or resumes a match; Esc
leaves that and pauses. An iPhone's browser gives no page the whole display: there
it is the whole window. `wizStage.ts`.

**Settings** are on the console, in the pause menu, and in a headset on the page of
comfort. They stay in this browser (`holodeck.wizbattle.options.v1`, `wizOptions.ts`)
and change nothing about the rules: field of view, speeds, keys, touch buttons (size,
and dragged to wherever), aiming by turning the device, the map, less motion; how
[leaps and flights](#getting-about) are shown; in a headset turning by 30, 45 or 90 degrees or smoothly, edges that close while moving,
playing sitting down, and the size of the wrist display.

**Third person.** From behind one's own mutant, for comfort as much as for looks. On the
console before a match (*You see it in*), in the lobby, in the pause menu, and by the
buttons above at any time; it is kept with the other settings, and so is how far behind.
`wizThird.ts` has the numbers.

- *It stays quiet.* The picture goes after the body with its speed evened out (`ease`),
  keeps its height over an ordinary jump, takes half a second over a change of size, never
  bobs, shakes or widens, and never turns by itself. A drain or a new round is a cut behind
  closed eyes, not a flight. Watching the others is softer too.
- *Walls give way, and not the picture.* In a maze the usual camera is pushed into its
  owner's neck at every corner. Here it stays where it is, and the walls and posters
  between it and the body are left out (`CUT_GLSL`, only in third person's own shader). What
  stands beside the line of sight, and everything beyond, stays.
- *The shot goes where the mark is* (`aimFrom`): what the mark lies on is worked out from the
  picture, and the gun is pointed at that. A red mark shows a corner that the gun would hit
  first.
- *It sees no more than its mutant does.* Those eyes are higher and further back, so
  opponents, and what they have planted, are shown only when the body could see some of them
  (`Sight`). The rules are as always: the same inputs, and the same gun in the same place.
- *In a headset it is a table* (`wizTable.ts`). A picture that follows somebody through a maze
  moves the whole world past a wearer who stands still, however smoothly. So the wearer stays
  in the box, where they stand between rounds anyway, and the arena is a model in front of
  them at a ninth of its size: their mutant is a hand high, walls are drawn low enough to look
  over, and the maze slides under the rim only when the mutant nears it. The walking stick
  walks the mutant the way the wearer looks, a hand points at what to shoot, and the turning
  stick turns the table. The headset's own position is never touched. Everything under `root`
  is the arena and gets small with it, `stand` is the room and does not; code that has to know
  where a hand is in the arena asks `Table.in`. Leaving fragments out is slow on a Quest 2, but
  a model covers far less of the view than a maze round somebody does.
- *Ranked play*, when there is any, asks `VIEWS` which views it allows, and gets first person
  only.

Comfort was built on what Xbox's accessibility guideline 117 asks for (a choice of view, and
no bob, shake or camera that moves by itself) and Meta's on locomotion (short, even changes
of speed, a steady height, cuts in place of flights).

**Headset.** A grip closed behind the shoulder takes the next weapon from the back, and one
closed down by the floor plants; anywhere else it is the dash. The buttons do all of it too.
Health, the round, what is ready and the map are on the wrist that does
not shoot. Look at it, and everything grown so far is listed under it. Words that used
to hang in front of the face are over that wrist, with a tap in the hand, or on the
glass between rounds.

**The same for everybody.** Every device sends the same inputs to the same rules.
Hands reach as far as arms do (`cleanInput`), and real steps in a room count as a
lunge and then a walk (`PACE.lunge`, `PACE.walk`), never as running. The map shows only
what anybody could have heard or seen from where they are: whoever shoots near by, the
last two of a round, a grudge. Thumbs and sticks get a little help: the view slows over
somebody in plain sight and follows a part of their pace, and does nothing while its
owner does nothing (`wizAim.ts`). Whoever opens a match among people says whether it is
for everybody, for headsets or for screens. Watching from above is only for whoever is out.

## How it is made

- `packages/wizbattle` is the game and knows nothing of pictures: a seeded match
  of 60 steps a second whose whole state is plain JSON (`match.ts`), the maze from
  a page of grid paper (`arena.ts`), what shots are made of (`parts.ts`), 68
  mutations, eight weapons and 34 combos as data (`mutations.ts`), ways to get about (`moves.ts`), and bots that only act on what they could have seen or
  heard (`bots.ts`). The same seed and inputs give the same match, a saved one
  carries on where it stopped, and people's input is checked before it is used.
- `apps/client/src/wizBattle.ts` draws a match and passes input in. It decides
  nothing. `wizArena.ts` turns the grid paper into walls and works their light out
  once, `wizBodies.ts` grows a body from its list of mutations and `wizGuns.ts` what
  they put on it and on the gun, `wizShots.ts` draws a shot from its parts with
  `wizFx.ts`, `wizHud.ts` every word, `wizAudio.ts` every sound,
  `wizMoves.ts` jets, tongues and tunnels, `wizSteady.ts` how to be spared them,
  `wizShaders.ts` the ink, `wizMap.ts` the map. `wizStage.ts` is the page round it, `wizTouch.ts`
  thumbs, `wizPad.ts` a controller. There is no image, model or sound file.
- **A new mutation** is one entry in `MUTATIONS`: `adds` says how much of which
  parts and body numbers each rank gives (`first`, what the first rank gives once),
  `looks` what it puts on the gun and the body. No code names it, and the
  tests try it together with every other.
- **A new kind of effect** is one entry in `PARTS`, with what it does at any of six
  moments of a shot's life: `leave`, `drift`, `fly`, `hit`, `stay`, `end`. It must
  not ask which mutation it came from, nor which others are there. It may only
  make shots through `Match.another`, `brood` and `twin`, and explosions through
  `Match.explode`, because those keep to the limits below.
- **A new combination** is one entry in `COMBOS`: what it needs, and what it adds.
- A new arena is one entry in
  `ARENAS`: its plan must be the same turned half round, or the tests say so.

## Limits

A wild build should look like too much and never be too much. `LIMITS` in
`match.ts` has the numbers, and the tests hold eight people with everything at
once to them.

- **Shots:** 200 in the air, shared fairly: whoever has more than their share makes
  no more little ones. What does not fit is not lost: the shots that are there get
  bigger and hurt more by as much.
- **Chains:** what comes out of a shot is a generation on, and after four nothing
  comes out any more. So nothing breeds for ever, whatever is stacked.
- **Explosions:** seven a step; the rest go off in the next steps, as a rumble.
- **Physics:** a shot meets walls by the arena's own grid and people by capsules;
  no part adds a body for a physics engine. Slabs, puddles, cubes, traps, turrets
  open drains and what blinks leave each have a most, and the oldest goes when it is reached.
- **Network:** parts are sent once, when a shot appears; after that only what its
  flight does not already say. Eight hard bots with everything take about 200 kB a
  second for each page (it was 260 before there were parts), ordinary builds 17
  to 50.
- **Prediction:** a page flies its own shots ahead by the same rules, but whatever
  makes something new or waits for somebody (splitting, hatching, hanging, drains)
  is left to the service, so a guess never shows what does not happen.

## Budget

A match of eight with turrets out is about 30 draw calls and 70,000 triangles an
eye, and the rules and draw lists of a frame take about 0.2 ms on a desktop CPU, 0.35 with everything stacked.
The walls are painted by arithmetic, which is what a Quest 2 will feel: in a
headset the edges of the view are drawn coarser, and one that keeps missing 72
frames a second gets half the sparks (`data-wizbattle-sparks="fewer"`) and then
plainer walls (`data-wizbattle-walls="plain"`). What sparks cost is how much of the
view they cover, so `WizFx.most` holds a frame to so many whole views of paint,
fewer in a headset: over that, the big ones end sooner.

## Not known yet

Silas has played a match against bots in his headset, before the bigger powers, and
it ran great. How the new sizes feel from inside one, and the frame rate with the
wildest powers up, want another (t-015). So do being moved by Elsewhere, goo over
the view, climbing jelly, pushing a cow, and how big a gun in the hand is too big,
the wrist display, smooth turning and the closing edges, and above all the five ways of getting about: a leap, a jet and a tongue in first
person are the strongest motion the game has, and whether dark edges are enough, or cuts are kinder,
only somebody wearing it can say. Third person has been
looked at in pictures and by a test browser: how restful it is, and how far behind is best, is for
people to say. Touch, tilt, the whole display and a controller have been tried by tests
and not yet by a person with a phone, a tablet or a controller in their hands.

Among people only programs and test browsers have played. How a match feels over
a real network, and with two real headsets in it, wants an evening with friends.
