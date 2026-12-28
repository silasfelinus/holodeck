# Finders Keepers

A scavenger hunt on the player's own floor, for the Department of Misplaced Things. The design is in Conductor's `projects/finders-keepers/`; this says how it is built.

## The rules (`packages/finders-keepers/`)

Pure TypeScript: no Babylon, no page, no clock of its own. The client draws what it says.

| File | What it holds |
| --- | --- |
| `contract.ts` | What a location is made of, what an assignment is, what is kept of a run. `checkRoom` says in words what is wrong with one. |
| `space.ts` | The floor. A walker has a clear square with everything in a ring round it, inside the square and within an arm's length of the clear part. Somebody who stands or sits has it round their front and fetches things with a ray. `squareIn` finds the largest square in a headset's own boundary. |
| `heap.ts` | A slope of loose stuff in columns: a haystack, or drifts of ducks in foam. One location can have two, before and behind. |
| `rack.ts` | A wall of shelves in bays: rows of boards as high as arms go, a place for each thing, and what has to be opened first. |
| `place.ts` | Fills a location from a seed. The same seed, floor and eye height is the same room everywhere. |
| `check.ts` | Proves a filled room fair: everything asked for is in reach, under no more cover than allowed, touching nothing. The tests run it over 2,700 rooms; `node tools/finders-keepers-sweep.ts 1000` takes a longer look. |
| `sky.ts` | Hangs constellations over somebody from a seed, and proves that no other two stars could be taken for the right ones (below). |
| `figures.ts` | The constellations: stars, lines, the pair, and a picture as plain strokes. |
| `run.ts` | Time, answers, mistakes, streaks, medals. An answer is a name: one thing fed to CHOMP, or a line between two stars (`answerOf`). A hunt with nothing to pick up uses it as it is. |
| `loose.ts` | Throws. Only what a hand has touched moves. What comes down on a shelf finds a free spot there. A near miss goes into CHOMP, and nothing ends up out of reach. What `floats` may be thrown over the edge: gone, unless it was asked for, and then it comes back. |
| `shift.ts` | A hunt while it is played: the run, the throws, and what is in whose hand. It says everything that happens as a short list, and is the same for one and for two. |
| `records.ts` | Points, which runs count, the boards, and playing a receipt again to see that it adds up. |
| `wire.ts` | What a page and the room service say to each other, and `HUNT_RULES`, by which a page from before an update is told to load again. |
| `words.ts` | The Department's and CHOMP's lines that belong to no location, and the memo that opens an assignment. |
| `shape.ts` | Draws a model from a list of simple solids, pen line included, as one mesh. |
| `rooms/` | The locations. |

## Another location

One file in `rooms/` that exports a `HuntRoom`: its things, where they can lie, its assignments and its lines. No code. A thing is either a short list of solids or the ID of an approved asset. Add it to the tests' list; they then sweep its assignments on every floor and at every eye height.

**Many copies of one thing.** The ducks are one `HuntItem` with `tints` and `traits`: a coat, a face and something to wear, each a list of options with a name. An option is a cell of the painted sheet (`cell`), a few more solids (`model`), or both. An assignment `asks` for so many lines of so many attributes, and `place.ts` draws the lines from the seed, then sees to it that every wanted copy answers one line and no other copy answers any. `near` is the share of the rest that is nearly right, `only` keeps traits out, `facing` turns so many of a hundred toward the player, and `odd` is an assignment with one thing in it that is not like the others. `coarse` is a plainer mesh for copies that lie under others.

**Things on shelves.** A zone of kind `rack` is a wall of shelves with trunks or drawers at its foot and a few curtains, others every time. Everything on it stands on a place of its own, so nothing is ever inside its neighbour, and `home` is where it goes when somebody with a mouse puts it down. Whatever has to be opened is a `Nook`: a drawer, a roll top or a curtain. `tucked` is how many of the wanted things are in one. `Shift.pull` opens and shuts them, for both people in a hunt for two; one drawer at a time in a chest, since the one above would hide the one below. A thing in a nook has its place where it is once that is open, and how it gets there is only drawn (`huntNooks.ts`), so the sweep proves that every handle can be reached both ways.

**Lists of several kinds, and riddles.** `asks.of` draws each line of the manifest from another kind of thing. The last `riddles` of them have no picture and no name, only what `clue` says for the thing and for each trait asked for; the board shows what it was once one has been handed in. The test sees to it that no hint says its own answer and that no two are the same. `lump` puts everything that is wanted on one line with a hint, for contraband that somebody has to recognise. `watches` makes a thing turn to whoever is there, always or only while nobody looks.

A hunt's things are made on the device and are never objects of a shared room.

## The night sky

Constellation Prize (`rooms/stars.ts`) has nothing to pick up. A chart in the off hand, or in the corner of a page, shows a constellation with two of its stars marked, one red in a ring and one teal in a square, so that color is never all there is to go by. Find it overhead and join the same two, in either order: point at each and press, or press on one and let go on the other. Any other two are a wrong line. That costs points and a remark, and only in Advanced Stargazing is the third one the last. On a match the constellation lights up as its picture.

- **Stars are points, not paint.** `sky.ts` gives each a direction from the eyes, and `check.ts` proves a sky as it does a room: every chart has its pair up there, every two stars are far enough apart to be told from each other, and no other two could be the marked ones, however the sky is turned. A forgery (`dots` and `advanced`) is a constellation with two stars out of place, by more than anybody would let pass. The sweep takes `stars` like any location: `node tools/finders-keepers-sweep.ts 100 1 stars`.
- **Where they hang.** In the first three assignments every figure is ahead and above, in a band that somebody sitting can look at. After that they are in every direction, underfoot too.
- **The sky turns, nobody else does.** In a headset the right stick turns it round and tips it by steps, and a grip takes hold of it, so nothing has to be reached by turning round or bending. On a page a mouse, a finger or the arrow keys look anywhere, straight down included, and Enter takes the star in the middle.
- **The Earth is in the way.** An assignment with `show` opens with it: `EARTH` in `rooms/stars.ts` has the lines and their times, `huntNight.ts` the planet, the bomb and the lawn, `Night` in `huntSets.ts` moves them. The clock waits until it is over. Everybody has left for lunch before it goes. The floor, the lawn and the board hold still throughout, nothing flashes, and with reduced motion there is a puff of smoke and no blast. Whoever has seen it once gets Seen it. Carry on, on the board; in a hunt for two either can press it.

**Another constellation** is one entry in `FIGURES`. `test/constellations.test.ts` says what is wrong with one.

## On stage (`apps/client/src/hunt*.ts`)

| File | What it does |
| --- | --- |
| `huntRoom.ts` | Holds a location, its assignment and the hands, rays and mouse that play it. |
| `huntPartner.ts` | Whoever hunts along: a colleague in red or teal, where the other person's head and hands are. |
| `huntLink.ts` | This page's line to the room service. `liveLink.ts` under it, and the invitation in `gameInvite.ts`, are WizBattle's too. |
| `huntChomp.ts` | CHOMP: what it looks at, how it chews, spits, sneezes and sulks. |
| `huntBoard.ts` | The clerk's board, bubbles, labels and signs, painted on canvas. |
| `huntFarm.ts`, `huntBath.ts`, `huntShop.ts`, `huntNight.ts` | What stands round each location, as lists of solids: the field, a bathtub somebody chose in 1974, a shop with its shelves, and a hill at night with a spare planet. |
| `huntSky.ts` | The stars over somebody: what is pointed at, the lines between them, the pictures that light up, and the chart. |
| `huntNooks.ts` | Drawers, roll tops and curtains: how they open, and which one a hand or a ray is at. |
| `huntSets.ts` | What each location's surroundings do by themselves, and what dresses its slopes. |
| `huntSkins.ts` | A sheet of eight coats and eight faces for each kind that has them, painted on canvas. |
| `huntBatch.ts`, `huntFlock.ts` | Copies of one mesh drawn at once, rewritten only where something happened; and a flock of them for the speed test. |
| `huntShaders.ts` | The look: cel paint in three steps, hatching, a pen line, a sky off a record sleeve. Out of doors the sun lights everything; in the shop a lamp does, from where it hangs. |
| `huntSound.ts` | Every sound and the hold music, made on the spot. |
| `huntDoor.ts` | The ways in at Slime City Farm, behind the circus, behind the cemetery and at the observatory. |

It has a space of its own (`HUNT_SPACE`, zone `finders-keepers`), far south of the hall. Sticks do not walk there and nothing teleports: the floor is the real one.

**Coming and going.** Walk into the haystack at Slime City Farm, the plughole of the duck behind the circus (on the ring of signs and on the deck's Fuse Street page as What the Duck?!), the mouth of the curio shop behind the cemetery (Slag Causeway, The Curio Shop) or the large end of the telescope one street from the duck (Constellation Prize), point at the hole or the poster, or press START there to begin at once. The page also has a button, `?visit=finders-keepers` opens Holodeck in the haystack, `?visit=what-the-duck` in the bath, `?visit=curio-shop` in the shop and `?visit=constellation-prize` under the stars, which are the links for cards on Kind Robots. All jobs on the clerk's board leads from one location to the others: that row is the launcher, and a new location joins it by its place in `ROOMS`. Leaving sets somebody down where they came from. `enter`, `update(inside, ...)` and `wear(headset)` are all the client calls; leaving, taking the headset off or hiding the page puts the clock on hold and lets go of whatever is held.

**The floor.** With a headset boundary (`bounded-floor`) the largest square of 2, 2.5 or 3 metres in it is found and the field is turned to lie over it. Without one the board asks somebody to stand in the middle, once. Where 2 metres do not fit, everything comes to them instead: they stand or sit, point, squeeze, and the right stick turns them.

**What is kept.** Settings and the best run of each assignment, on this device (`holodeck.finders-keepers.v1`). The records are the room's (below). A finished run is told to the page as a `holodeck:hunt-result` event with its seed, so the same room can be made again.

**Cost.** The haystack's largest assignment draws about 86,000 triangles in some 40 draws. The bath's largest, 304 to 326 ducks, draws about 300,000 in some 55, of which the ducks and what they wear are 190,000. The shop's largest has some 170 things on its shelves and at most about 205,000 triangles with everything open at once, in some 70 draws; what is behind something shut is not drawn. The night sky is the lightest: 11,000 to 35,000 triangles in some 30 draws, with the Earth coming apart in it. Only what was touched is written again: ducks that lie still cost their drawing and nothing else.

**How many ducks.** No headset has measured this yet. The counts in `rooms/ducks.ts` (54 to 60 about in the first job, 326 at most in the last) are an estimate of what holds 72 frames a second on a Quest 2, from the triangles and draws above. The gallery's speed test (`docs/infinite-gallery.md`) ends with 100, 200, 300, 500 and 900 ducks by themselves: run it on the headset, and set the counts by what stays smooth.

## Two people

Both are signed in to the same Holodeck room. One presses Hunt with someone on the board and then Ask for a colleague. Everybody else in the room gets an invitation, a button over the picture on a page and a card in a headset, and whoever takes it stands in the same hunt, from wherever they were. The board's own list of open hunts leads there too. A page and a headset play together, in every location, and somebody can come in while it is running.

- They share one room, one clock and one list. Where an assignment has several lines, A list each on the board gives each their own half: the other half is on the other's board, so they have to talk.
- A thing is in one hand at a time, and can be taken out of the other's with a hand (not with a ray).
- Either can press anything on the board. Hold, please stops it for both; nothing else does.
- The floor is the smaller of the two, for the lower eyes, and for somebody sitting if one of them sits. A page has no floor and asks for nothing.
- A line that drops keeps its place for 90 seconds; what was in those hands lies where it was let go. Whoever leaves ends it for themselves alone, and the other goes on.
- On a page a colleague between the eyes and what the mouse points at steps out of the picture.

The room service runs the hunt (`apps/room-service/hunt-hall.ts`, socket `/finders-keepers/live`): it has the only `Shift` that counts. A page has a mirror of it, in which its own hands act at once, and sends what they did with a number. What it hears about a thing is skipped when it has done something newer to that thing. When the service refuses something, it sends the whole state. Heads and hands go across 18 times a second and are only drawn. `apps/room-service/live-games.ts` is the socket itself, for any game: sign-in, heartbeat, access to the room, clock. WizBattle runs on it as well, and a third game needs a hall and nothing else.

## Employee Performance Records

A board for each assignment with a clock, three times over: Headset, Page and Pairs. A headset and a mouse are not the same work, and a run two people had a hand in is always the pair's. Each person, or each pair, has their best run on it.

- 200 points for each thing found, 10 for each second left once all are found, 50 off for each thing sent back.
- A run counts when everything was found, or when time ran out with at least one thing found.
- They are kept with the room on the service (`records-finders-keepers.json`), so they outlast every visit, device and restart, and only people who may be in the room see them. Nothing goes to Kind Robots' public boards.
- Take my name off removes somebody from every board of this game, pairs included, and files nothing more until they put it back.
- A line on the board is a button: it makes the same room again, from its seed.

A hunt for two is scored by the service that ran it. A hunt for one runs on the page, which hands in a receipt: the seed, and what CHOMP was given when. The service fills the same room, plays the receipt again and holds it against its own clock. That catches a made-up score. It does not catch a page that keeps quiet about a mistake, which is good enough among people who share a room. `apps/room-service/game-records.ts` holds boards for any game; WizBattle's (wizbattle/t-013) can use it as it is.

**What has been tried.** Two pages, and a page with an emulated Quest 2, through a real room service: joining, handing over, a dropped line, leaving, a restart. The smoke does the second on every change. No two real headsets have played yet, so how a hand-over and a throw feel between two people, and the frame rate with both there, are open. A colleague adds five draws and about 3,400 triangles.

**What the city is asked for.** Each attraction gets what the farm has in `outskirts.ts`: an `Entrance` with a mouth, a place to stand, and bare wall for a poster (1.9 x 2.6 m), medals and a best time (1.9 x 0.8 m each) and a START button in reach (1.5 x 0.8 m). `huntDoor.ts` fills it.

| Attraction | Nearest thing in Slime City on 2026-12-23 |
| --- | --- |
| The Haystack Incident | Slime City Farm: open |
| Fairy Difficult | Overflow Wood: room is kept |
| Curiosities & Questionable Decisions | Behind the cemetery, at the end of the side street: open (`curio.ts`) |
| What the Duck?! | Behind The Beautiful Catastrophe, at the end of the side street: open (`pond.ts`) |
| Constellation Prize | One street from the duck, at the east end: open (`observatory.ts`) |
| The Inconvenience Store | Crown Market |
| Atlantis Lost & Found | The Long Drain |
| Labsolutely Not | Accident Labs |
| The Museum of Everything Else | The crossing where visitors arrive |

The central launcher is the row of locations on the clerk's board; the city's own list of places goes to each door.
