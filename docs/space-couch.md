# Space Couch

Owner direction, 2026-12-22: play Space Couch on a TV from a red couch, with a
secret armrest that opens onto a launch button. The ceiling opens, the couch
lifts off, and you see the ground, go through cloud, get really cold, then a
translucent bubble settles everything and you fly round a mini solar system on
the couch having encounters.

## Getting there and flying

Space Couch is the hub's south-east doorway. Walk in, or teleport to it.

| | Headset | Page |
| --- | --- | --- |
| Sit down | point at the couch and pull the trigger | click the couch, or Enter |
| Open the armrest | point at the right armrest, trigger | click it, or O |
| Launch, and later go home | press the red button with a hand, or trigger | click it, or L |
| Quick launch, with no ride up or down | the little screen in the armrest | click it, or K |
| Skip the ride up or down; with an autopilot, fly to the next stop | the small button behind it | click it, or N |
| Fly | left stick ahead, back and turn; right stick up, down and turn | W S, A D, Space and Q |
| Fire the armrests, in a fight | each trigger fires its own side, where that hand points | hold the mouse button or F, at the pointer |
| Reach between the cushions, at home | point at the gap beside you and pull the trigger | R |
| In a mission: duck | lower your head, or stick back | hold S, C or Shift |
| In a mission: move up when it is clear, or tell the squad who | stick forward | W |
| In a mission: leave | the button on the dial, twice | X, twice |
| Mine, scan or hook whatever is near | hold the trigger | hold F |
| Answer someone, buy, play | point at a row, trigger | click it, or its number; Enter to fly on |
| Stand up | push a stick, or the small button | W A S D, or Escape |

Seven encounters wait near gold lights. What some of them give you stays on the
couch until you land.

**From the city.** The room is also the living room of the house at the top of the
Superfamous city's Encore Avenue. Whoever walks in there has the city outside the
window and under the couch on the way up, and walks out to its street again.
From the hub, the same city is outside once it has been built that visit, and the
older farmland otherwise.

## What there is to do

Owner direction, the same evening: random encounters with pirates, the Space
Bastards (the police) and refugees, with moral choices; secret aliens to scan;
minerals for couch upgrades; a casino you can use; quests from the Serendipity
space bar; and upgrades to steer itself, go faster and get better gear and TVs.

- **Serendipity** is the pink light, on the shoulder of Ione, one of the
  planet-sized blue people of the game. The bar and the casino are one place.
  Barkeep Vox has jobs, buys minerals and sells upgrades; Ione has two jobs of
  their own, and the last one is about who gets to keep a casino on them.
- **Visitors** come alongside after half a minute or more of quiet flying. What
  you choose is remembered, brings different visitors later, and can send you
  to the camp by Pluto. Flying away for three seconds ends it at no cost.
- **Minerals** twinkle: springsteel in the belt, velvetite near warm worlds,
  lumenite near cold ones, and some lint. They grow back once you land.
- **Shy creatures** are the game's own species, each hidden once. Vox gives
  hints, and the best remote puts them on the map. Please keep where they are
  out of anything players read.
- **Bounties** (owner direction 2026-12-22, second message that evening) are on
  the board at Serendipity, one at a time: something lost to find, hook and
  bring back; crates to move from one port to another, which take up the hold;
  or somebody's fighters to see off. The armrests open into two blasters, one
  for each hand's trigger, or both on the mouse. Beaten recliners fold; nobody
  is killed. A popped bubble costs half the minerals aboard and a tow, and the
  job stays open. `bounties.ts` makes the boards and `dogfight.ts` is the fight.
- **Missions**: each outer port, and the casino, has trouble you can go in and
  help with, on its own card or as a bounty: water raiders at the oasis,
  poachers at the zoo, the old owners' hired necks at the Velvet Nebula, loan
  sharks on the terrace. A cover shooter in three stages with two friends,
  Marjoram and Bix. A bolt that meets something solid stops, so ducking is just
  where your head is: lower it, or pull the stick back. Blasters are set to
  nap and nobody is hurt. The place is laid round the rider, so nobody is
  moved. `skirmish.ts` is the rules, `arenas.ts` the places and people,
  `raids.ts` the words, `spaceCouchRaid.ts` the view; a place is only modelled
  once somebody says they will go in.
- **The flying living room**: five pieces of lost furniture drift about out
  there. Hold on to one to put it on the beam, and get it home: it stands in the
  room from then on, flies beside the couch on every trip, and each does one
  small thing for you.
- **Between the cushions**: every trip leaves something in the gap beside you.
  Reach in once you are home. Twelve finds, some alive; they live along the top
  of the couch's back.
- **Lost channels**: three stray televisions broadcast out there. The card says
  how well one is coming in, so warmer and colder lead to it; hold it steady to
  tune it in. All three together lead to Channel Zero, which is on no chart.
- **Comet surfing**: a comet goes round every minute or so. In its tail you go
  where it goes and catch comet ice, and leaving it gives a push. It is on the
  armrest map; a tap flies you to where it is going to be.
- **Ports**: Serendipity, the camp by Pluto, the Mirage (an oasis), the Zoo of
  Reasonable Animals, and the Velvet Nebula, a bordello kept to PG-13: velvet,
  a band, dancing, and being listened to, run by the people who work there.
- **Upgrades**: autopilot (then the armrest's map can be pointed at too), three
  sets of springs, a longer remote, static cling, a cargo ottoman, blasters, a thicker bubble, bubble wrap,
  the other cushion, a bigger TV and then one on an arm for playing out here,
  and a disco bubble.
- **The casino** takes the couch's own credits only, never money. Blackjack
  pays three to two and the dealer stands on every 17; one die doubles on 4, 5
  or 6, an even chance.

Credits, minerals, upgrades, jobs done and creatures found are kept in this
browser (`holodeck.space-couch.v1`) and sent nowhere. The Space Couch game's
own saves are never touched.

## How it is built

- `tools/space-couch-set/` models and lights the living room in Blender. The
  files live with Kind Robots (`public/holodeck/sets/space-couch/`);
  `spaceCouchSet.ts` loads them as someone nears the doorway, and the room built
  in code stands until they arrive, or if they never do.
- `packages/space-couch/` holds everything without a renderer: `room.ts` (the
  living room, couch and armrest), `voyage.ts` (the timing of the ride, and
  flight), `places.ts` (town, clouds, globe, solar system), `encounters.ts`,
  `figures.ts`, `cast.ts` (Ione, the camp, ships, minerals, creatures), and
  `sculpt.ts`, the small modeller they are made with. `cosmos.ts` is the one
  state behind everything in the section above, and the cards it shows; its
  parts are `ledger.ts` (what is owned), `wander.ts` (visits), `quests.ts`,
  `finds.ts` (where things are) and `casino.ts`. Shapes
  are built when the page runs, with their light painted into them; there are
  no model or picture files.
- `apps/client/src/spaceCouchRoom.ts` draws it and answers hands and keys,
  `spaceCouchXR.ts` is the headset's side, `spaceCouchScreens.ts` paints the
  TV, armrest screen and cards, `spaceCouchSound.ts` makes the sound.
- **The couch never moves.** The room, the ground and the planets move round
  it, so a rider keeps a floor, a rug and a couch that stay still under them.
  The couch stays level. The gentle comfort setting and slow walking speed
  slow the flight.
- With reduced motion switched on in the system, the ride up and down becomes a
  few still views with fades between them.
- The room stands 400 m north of the hub (`COUCH_SPACE`), so neither is drawn
  from the other. It is built on the first visit. The solar system is modelled
  meanwhile in a worker (`spaceCouch.worker.ts`, `sky.ts`), or one shape a
  frame where workers do not run.
- The swap from town to globe happens inside the cloud.

`docs/space-couch-authoring.md` describes the older synthetic spacecraft
preview, `?preview=space-couch`, which this does not use.

Tests: `test/space-couch-room.test.ts`, `test/space-couch-cosmos.test.ts`, and both a page and an emulated Quest 2 ride
in `apps/client/tests/space-couch-room.mjs`. Not yet tried on a real headset.

The TV plays the real Space Couch, on your own account (`docs/game-surfaces.md`):
point at it, or click it, to start. It waits while you fly.
