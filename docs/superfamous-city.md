# The city: getting about, powers and games

The hub (Conductor holodeck/t-053). It was built as Superfamous's city and has been
Slime City since 2026-12-23; what it looks like, whose street is whose and why every
sign has been written on is in [slime-city-streets.md](slime-city-streets.md). Files,
folders and stored settings keep their older name, `superfamous`. It is its own space,
x > 300 in the Holodeck's metres (`CITY_SPACE` in `spaceLayout.ts`). Nothing in
it is shared with a room: each visitor has a city of their own.

**Getting in.** It is where the Holodeck starts, in the middle of the crossing.
The hall that was the start before it is through the arch by the Sewer Sommelier, on the
corner behind and to the right, or **The old hall** in the page's Places and on the
deck; its SLIME CITY gate leads back. `?start=hall` in the page's address
starts there, `?start=wasteland` in Zuzu's wasteland, and `?start=abyssal` in the Abyssal Symphony.

## The town

Owner direction 2026-12-22: "connect each game in our play section to their
eventual location in the city ... This will become the new hub, so we want a
design where the places can be found in a 360 degree field." Every game of Kind
Robots' Play section, the studios beside it and every room of the Holodeck has an
address (`packages/superfamous/town.ts`), on four streets:

| Street | What is there |
| --- | --- |
| Splice Avenue, north | The Space Couch's house, Kind Robots Arcade, Prom of Doom, Save the Plumber, Mandarin Tutor, Space Princess, Hopeful Hues, Bhop Ring, Bespoke Abode, Cube World, Hybridizer |
| Fuse Street, east | Kind Band, the lift to Superfamous, Video Studio, Art Studio, Media Room, Infinite Gallery, Sliding Tile Gallery, through the accident in the laboratory [Zuzu's wasteland](zuzu-wasteland.md), and at the end of the side street behind the circus What the Duck?! |
| The Long Drain, south | Slime City's manhole, Checkmate Chaos, Chessweeper, The Ruler Is Hooked, Downward Mobility, Cthulhuquarium, Ecotone, and past the last houses Slime City Farm and Overflow Wood |
| Slag Causeway, west | Kind Tarot, Crystal Street, Monstrique, Deepheart, Memory Dungeon, and past the cemetery the sluice with [the Abyssal Symphony](abyssal-symphony.md) in it; where the street stops, the drain to [Nuclear Sunset](nuclear-sunset.md) |

- **The ring.** Signs hang round the middle, each in the direction its place
  really lies, near ones lowest, with how far it is. Point at one and press to be
  put down at that door; or walk, or fly.
- **The deck.** A tap of X on the left controller, P on the page: its Places tab lists
  every address by street, and the middle.
- **A shop front** has the game's own picture and title from Kind Robots. Within
  a few metres its screen is the real game, played like every other game surface
  (`apps/client/src/gameSurface.ts`). All fronts share
  one screen, which waits at the nearest, so a street of games costs one.
- **Rooms** (Media Room, Kind Band, Cube World, Infinite Gallery) have an open
  doorway. Walk in, and the room's own doorway leads back out to the street.
- **Slime City** is down an open manhole in the alley between The Ruler Is Hooked
  and Cthulhuquarium: step into it. Its ladder, by the wall of tanks, leads up.
- **Superfamous**, the board game, is laid on a terrace above the smog. Step into the
  white lift on the Sommelier's terrace, or choose its sign; the hatch up there leads down.
- **The Space Couch's house** is at the top of Splice Avenue. Its living room is
  the couch's own room, seen through the open door; the city stands round it while
  somebody is in there, and falls away below as the couch lifts off through the
  roof (`townHouse.ts`).
- **The farm and the wood** are open ground at the south end, with a gate each, and **the pond**
  is at the east end, with **the curio shop** across from it in the west and **the observatory** at the other end of its street (`outskirts.ts`, `pond.ts`, `curio.ts`, `observatory.ts`; [what is there](slime-city-streets.md#where-the-drain-comes-out)).
  [Finders Keepers](finders-keepers.md) is played from the farm, the pond, the shop and the observatory.
- **The outfall** (`outfall.ts`), where Slag Causeway stops, is a storm drain with an evening sun at its other end: walk in
  and you are on [the beach](nuclear-sunset.md).
- **The sluice** (`sluice.ts`), at the west end south of the cemetery, has the sea standing in it: walk in
  and you are in the [Abyssal Symphony](abyssal-symphony.md).

To add a place: one entry in `PLACES`, on a shop front of the plan that nobody has
yet, a game in `packages/scene-protocol/games.ts` if it plays one, and something
for the top of its board in `townFronts.ts`. `test/superfamous-town.test.ts`
checks the rest: that it stands on a real front, can be walked to, has a sign that
hides no other, and that no game is left without an address.

## Your art on the billboards

Owner direction 2026-12-22: "Swap advertisements on billboards for random rotating art
from folders, same as endless gallery. Customizable frequency of billboards."

The deck's **Billboards** page (X on the left controller, P on the page) says how many
of the billboards show art (none, a quarter, half, most, all), about how long each
picture stays (10 seconds to 10 minutes, each screen a little different, so the city
never flips at once) and which folders it comes from: up to eight of the city's own,
or, until some are chosen, those of the Infinite Gallery's slideshows. **New art now**
swaps every picture. The choices stay on the device.

Pictures are the visitor's own media, through the private room they have joined, with
the gallery's own rules: shuffled without repeats, never cropped, 4,000 pictures at most,
and nothing that mature settings hide. A mature folder shows only while the device's
mature switch is on: turned off, its pictures and its name are gone at once, the other
folders' art stays up, and the choice waits for the next time. Without a room, or with nothing to show, the
ads are there. They are also there while a screen has been hit, shouted at or
is celebrating. `billboards.ts` holds the choices and the shuffle (the gallery's
`timeline.ts`), `cityBillboards.ts` loads and hangs the pictures (the gallery's
`galleryMedia.ts` and `galleryScreenSheets.ts`): two more draw calls for all of them,
and about 65 MB of graphics memory while art is up.

## Powers

Owner direction 2026-12-22: "let's not bother unlocking them. But each one must
be special and have a gimmick ... Maybe a few are special and hidden", then "we
could have a set of mobility power choices", with frog leaping among them, and
four slots ("Yes, those four"). So everything below is there from the first step,
except true flight, and a hero carries one power in each slot:

**Mobility**, on either grip (on the page, keys 1 to 6):

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Jetpack | Squeeze to fire; the push is away from where the hand points | Hold Space, lean with WASD | **The Runway**: 15 rings against the clock |
| Swing | A ring shows what your line would catch. Squeeze, pull your arm back (or A) to be reeled in, let go to fly on | Hold right mouse or F for the web; Space reels in. Left drag only looks. Let go to fly on. | **No Pavement**: metres until you touch the street |
| Speed | Push the stick; A jumps | W, Space jumps | **Rush Hour**: below |
| Frog leap | Hold and point where to land, let go; a frog hangs on a wall for a few seconds and can leap on from it | The same with F | **Lily Pads**: from pad to pad before they sink |
| Zip | Hold and point, let go and you are there, in the air too, where you hang long enough to aim the next one. It finds drones and foes by itself and goes into them | The same with F | **Nine Lives**: into them before they have aimed |
| True flight (hidden) | Reach out a fist and squeeze; two go faster | Look and go, Space up, C down, Shift fast | |

**The line, the leap and the zip** were gone over after "the web power and zip powers need finessing" (owner
direction 2026-12-24). A line now pulls with speed and not by moving them, so there is no jerk as it takes hold and all of that
speed is theirs when they let go; a fall is turned into going forward; it lifts them off the street, comes off walls again,
and looks further round for something to hang from. A leap falls twice as fast, goes under or over what is in its way, lands where the ring was
and stays there. A zip is a dash of a fifth of a second, or at once with gentle comfort. Aiming either one takes the tremble out of
the hand and forgets the jerk of its opening. The numbers are `SWING`, `LEAP`, `STEADY` and `BLINK`.

**Hover** is a switch on the deck's Powers page (H on the page), off to begin with and kept
on the device (owner direction 2026-12-22: "Optional hover mode when flying"). With it on, letting
go of the jetpack in the air leaves you there, hands free. The stick drifts, squeezing flies on, and A
drops you (on the page C sinks). True flight always hangs still.

**Attack**, on the right trigger (keys 7 and 8):

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Magic | Throw fire, lift stone from the street, breathe ice from a hand at your mouth. Or draw: a ring is three fires, a mountain a stone wall, a zigzag freezes all round | Click; Z fire, X stone, V ice | **Spell Duel**: answer each spell of The Understudy with the shape that beats it |
| Super shout | Hold the trigger and yell | The same | **Glass Houses**: windows in 40 seconds |

**Utility**, on the left trigger (keys 9 and 0):

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Telekinesis | Hold it on a taxi, a drone or a foe, then fling | The same with the button | **Return to Sender**: catch what Dr. Overnight throws, and throw it back |
| Slow time | Hold it; only the visitor stays quick | Hold the button | **Hold That Thought**: pluck shots out of the air |

**Big power**, with a touch on the round button on your left wrist, or X held on the left
controller (keys minus, equals and backslash choose, B uses it), for 35 seconds, and then both triggers do it:

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Change size | You shoot up to seven metres at once. Hold both triggers, pull the hands apart or push them together: from 29 cm to 12 m | Hold the button, with Shift to shrink | **Bad Press**: swat camera drones from round a giant's head |
| Spare arms | Four more arms carry you over cabs. Walk into a wall to go up it, pull the stick back to come down, A pushes off, the grip leaps. The trigger grabs a cab, a drone or a foe and throws it, and punches when there is nothing to grab | W and S into a wall, Space pushes off, F leaps, hold the button on a cab and let go to throw it, click to punch | **Social Climber**: gold on the walls, higher all the time |
| Black hole | Hold the trigger and it grows in the hand; throw it. It drags in cabs, drones, foes and litter, and after five seconds brings them all up again. Two that come near each other are one | Hold the button, let go to throw | **Cheese Heist**: keep clockwork rats off your cheese |

A big power is charged by **fame**: drones popped, foes beaten, ads hit, rings, long swings,
leaps, glowing balls and finished games, and slowly by itself. It has to be full to start.
A game lends the powers it needs and leaves the charge alone.

**Spare arms and the black hole** came in the place of beast mode and the cats (owner direction 2026-12-24: "beast mode
is boring and needs to be replaced", "The cat summoning power is silly but we need something else"). The arms are `arms.ts`: `Carry` moves the body,
`Spares` keeps the four hands on whatever they can reach, two at a time, and whoever falls from high up is caught. The view never tilts on a
wall. A hole is `hole.ts`, and what may go into it is chosen in `cityActs.ts`: never an animal, never a passer-by. Nine Lives went to the zip and Cheese Heist to the
hole, with the scores they had.

**The button on the left wrist** shows it (owner direction 2026-12-24: "I still have no idea why my left
arm pulses but it looks like it should be interactive but isn't"): the big power's own picture, a ring that
fills, and in words what it is waiting for. Filling, it says how full, `62%` and `FAME`; full, it says the
power's name and `TOUCH ME`; at work, `STOP` and the seconds left. A finger of the other hand presses it, bare
or gloved, and so does that hand's pointer from close by. It swells as a finger comes near, and its halo beats
only until it has been used once. `cityMeter.ts` draws it and `touch.ts` tells a press from two hands that
happen to meet.

**The tablet's Powers tab** (owner direction 2026-12-23: "We need superpowers, with pictures on a
dedicated tab on the tablet. Primary tab, on by default for testing"). It is the tablet's first
tab and what the tablet opens on: a picture of every power, by the button that uses it, with the
chosen ones marked. A press chooses, the same choice as on the deck. Powers work in the city only;
anywhere else the tab still chooses, says so, and has a way to the city. The page shows the same
tablet beside the picture ([the page](flat-page.md)). `powersTablet.ts` lays the tab out and draws
it, and `powerPictures.ts` reads the pictures from Kind Robots' media host
(`/images/holodeck/powers/`, asked for in Conductor's `projects/art-prompts.yaml`) through the
page's `/kr-power` proxy. A picture that does not come leaves the power's own colour.

**While powers are being tested every one is on for everybody**, true flight and an always charged big
power included, with nothing marked as found. An admin's **All powers** on the deck turns that off
for the device, and it stays off there. To end the testing for everybody, change the default of
`ALL_POWERS_KEY` in `superfamousCity.ts`.

Which power is in which slot, and which hand uses a slot, are the two tables in
`packages/superfamous/slots.ts`: a slot is added or split there.

**A tap of X on the left controller** (P on the page) opens the deck: every slot, the
fifteen games with their best scores, the tablet, and for a signed-in Kind Robots
admin **All powers**, which switches the hidden one on without marking it found and
keeps the big power charged (on to begin with, while powers are being tested). X also calls off a game, except in a fight, which waits while
you choose another power. In VR, right trigger attacks, left trigger uses the
utility power, and grip uses the movement power. Tap B for your big power or
use the left wrist meter; holding B is for voice, not powers. A double tap on
either stick opens the tablet in that hand or puts it away. The deck also has a tablet tile. R on the page starts Rush Hour. The five best scores of each game are kept
on the device with three letters each, arcade style.

## Places to fight

Owner direction 2026-12-22: "Some City locations should be conducive to combat":
a cemetery with "reanimated zombies", a lab with "bio mutants", a zoo with "aliens
:don't hurt animals". They lie at the ends of the avenues. Walking in begins the
fight, and going well away for seven seconds ends it with the score so far. The deck
starts one too, and puts you at its gate.

| | Where | Who comes | What is special |
| --- | --- | --- | --- |
| **Dead Famous** | FAMOUS LAST WORDS, a cemetery, west | Zombies in the tuxedos they were buried in | Knocked down, they lie for five seconds and get up again. Fire, a throw, or one more blow while they lie there finishes them |
| **Side Effects** | ACCIDENT LABS, east | Mutants with three eyes | Each comes apart into two small quick ones |
| **Visiting Hours** | THE BIOLOGICAL MENAGERIE, south | Alien tourists and their saucer | They beam the animals up. Stop one and the animal is put down; let it finish, and that costs a life. So does hitting an animal, which then runs. One being lifted cannot be hurt |

Three lives, waves that grow, and one life back after each. Every power works on
them: fire, a stone raised under them, ice (frozen ones break easily), a shout,
telekinesis on them or a taxi into them, spare arms, a giant's fists and feet, a black hole, a zip, and
running through or leaping onto them. They bite, throw bones, slime and small stars,
and shoot at whoever sits on a roof.

**The microphone** is opened only while the trigger is held with Super shout
in hand, and closed when it is let go. Only loudness is read; nothing is recorded or
sent. Without a microphone, holding the trigger longer makes a louder shout.

**Size** moves the visitor's eyes and leaves the city alone (owner direction 2026-12-24: "Is there a reason the
growing effect looks like the city is shrinking instead of me growing?" There was: the city was scaled down
about their feet, and the camera stayed where it was, as he worked out the same day: "the viewport shrinking or
rising as it changes height" is what it should do). Now the eyes go up and down, the city keeps its size and its distance, and a giant has a body to go with
it: gloved fists as large as they reach, arms, a chest, and two feet that come down one after the other, with
a thud, dust, and cabs that hop. The way up comes in three spurts and never faster than a fast lift, slower with
gentle comfort. A nod stays a nod, and so large a body walks slower for its length. The street's floating name
signs are put away above somebody's own size. Somebody
tiny has their eyes 28 cm above the street, scurries, and has hands no smaller than half, since nobody can look at
their own fingers from seven centimetres; with the tablet out they are half their height, so that it is not under the street. When the charge runs out they
are their own size again, and nobody grows where there is no room. `giant.ts` has the numbers and the feet,
`cityGiant.ts` the body.

**Rush Hour** makes up a street as fast as it is run. Lean or push the stick to
dodge, A jumps, and duck (or pull the stick back) under the banners. Three knocks
end it, and a near miss is worth ten metres. The runner is not moved: the street
comes to them, and the city is where they left it afterwards.

Twelve glowing balls are hidden. They hum when one is near. Found balls, the
hidden power, opened walls and best scores are remembered on the device
(`localStorage`). The corners of the view close with speed; the board on the terrace
switches that off, and its **Start over** hides everything again (it asks twice).

## How it is made

- `packages/superfamous/` is pure and tested: `plan.ts` (every part, solid, sign,
  screen, gate and shrine, the same for everyone), `shape.ts` (triangles with
  their light already on them), `solids.ts`, `moves.ts` (jetpack, lines, running, the
  ring course and the scores), `rush.ts` (Rush Hour), `flight.ts`, `fire.ts`,
  `powers.ts` (spells and what is hidden), `runes.ts` (drawn shapes), `bouts.ts`,
  `places.ts` and `fight.ts` (the three places, apart from `plan.ts` so that the
  Blender set still fits it, and the rules of their fights), `outskirts.ts`, `pond.ts`, `curio.ts` and `observatory.ts` (the farm,
  the wood, the duck's bath, the curio shop and the observatory, apart from it too),
  `loose.ts` and `shout.ts` (the acts and their games), `giant.ts` and `touch.ts` (a giant's eyes and feet, the wrist button), `arms.ts` (spare arms and Social Climber), `hole.ts` (black holes), `wild.ts` (size, the zip and the
  rats), `leap.ts` (frogs), `slots.ts` (what a hero carries), `billboards.ts`, `hunt.ts`, `set.ts` (reads the Blender
  set), `turf.ts`, `lots.ts`, `civic.ts` and `brands.ts` (whose street it is, and what is
  written on it).
- `apps/client/src/superfamousCity.ts` draws it, `cityActs.ts` the acts and their
  games, `cityGiant.ts` a giant's body, `cityMeter.ts` the wrist button, `citySpares.ts` the spare arms, `cityHoles.ts` the black holes, `rushHour.ts` the running street
  and `cityDeck.ts` the panels; `streetArt.ts` paints signs, ads
  and shop windows on canvases, `cityArt.ts` ground and sky; `streetShaders.ts` and
  `cityShaders.ts` have its unlit materials, `cityMovers.ts` its train, cabs and eyes.
- Ten billboards show scenes from the Slime City cards that Kind Robots already serves,
  through the read-only `/kr-play` proxy. A drawing stands in for any that does not come.
- **The Blender set.** `tools/superfamous-city/` builds the same plan in Blender
  with the monuments sculpted, and lights it with Cycles; `tools/slime-streets/` draws
  the tiles. Its README has the steps. The headset fetches the set like any room's
  (`roomSet.ts`) and builds the city from the plan alone when it does not come within
  eight seconds.
- No image, model or sound file is stored here.

## Evidence

`test/superfamous-city.test.ts` floods the city on foot, with stone and in the
air, and checks that every ball can be reached and that none is in sight from the
terrace. `test/superfamous-moves.test.ts` flies the jetpack, swings the length of the
avenue without touching the street or entering a wall, checks that every ring
hangs free, and has a simple runner finish 1,500 m of six different Rush Hours
that a visitor standing still cannot. `test/superfamous-acts.test.ts`,
`test/superfamous-wild.test.ts`, `test/superfamous-spares.test.ts`, `test/superfamous-giant.test.ts` and `test/superfamous-slots.test.ts` play the rules of the other games.
`test/superfamous-fights.test.ts` checks that nothing of the three places stands in the city's blocks, that
everybody who comes can reach the visitor, and that one who fights clears waves.
`test/superfamous-outskirts.test.ts` walks in by all three gates and checks that the wall kept for each way in is
bare, in sight and in reach. The browser smoke takes off, throws one
fireball, and starts and leaves Rush Hour. About 160,000 triangles in all in
the Blender set, in ten pieces, unlit; a wall reads two of one sheet of tiles. **Not yet tried on a physical headset**:
frame rate on a Quest 2, how the gestures feel, and comfort at speed.
