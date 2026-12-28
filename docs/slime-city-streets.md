# The streets of Slime City

The place bible for the hub city. Owner direction, 2026-12-23: "the city in
Superfamous should be slime city, or at least one of the Burroughs. Slime city has
a lot more personality for the level design, and still can focus on the glitz over
substance, commercialism, etc, with even more poignant and interesting designs and
locations. Think transmetropolitan meets tmnt meets Grr martins wild cards." And:
"it was originally 'Slim City' on the signs, but they've all been defaced by now."
And of Superfamous: "far above the grit and grime of slime city, if they can avoid it."

Those three books and shows are a mood and nothing more: no name, character, place
or design of theirs is used. How the city works (powers, games, getting about) is in
[superfamous-city.md](superfamous-city.md); the card table under it is in
[slime-city-room.md](slime-city-room.md).

## The idea

Some years ago the council had a brilliant one: a leaner city. They changed the name to
Slim City, put it on two dozen signs, and cut everything extra: the sewers, every
other streetlight, the park, joy without a permit. What nobody was paid to pump away
came up. The tower built to celebrate it is still there, with the mascot on top.

Then everybody who lives here corrected the signs. **Each added E was made by whoever
holds that street, out of what they had to hand**, and no two are alike: claw marks,
lipstick, a welded girder, a tentacle, an unpaid invoice. If a new civic sign goes up,
it gets an E of its own (`EMark` in `packages/superfamous/civic.ts`; a test counts them).

The rule for everything else: **somebody is selling it.** A shop, poster or screen has
an offer, a lie and a reason to laugh. Gross is fine and gore is not; every joke is
aimed at money, landlords and management, and none at anybody's body.

## Whose street it is

Six of the card game's seven districts meet round the seventh, the Pitworks, whose
hole is under the crossing. Names, crews and districts are the game's own.

| Turf | Crew | Where | What it looks like | Its shops, for instance |
| --- | --- | --- | --- | --- |
| Chimera Heights | Gene Riot Catgirls | North | Teal and violet labs with growths coming through the wall | Nine Lives Clinic, No Patent Pending, Clone & Groom |
| The Foundry | Ironjaw Chrome Lizards | West | Rust, rivets, split pipes, union banners | Chrome Jaw Dental, Slag & Sandwich, Six Years Overtime |
| The Undertow | Undertow Intelligence | South | Wet blue brick, portholes, things that listen | We Saw You Optical, The Sewer Sommelier, Eel Mail |
| Redline Riot | Anarkiss | East | Hot reds, bulbs, bunting, a cannon | Fishnet & Fuse, The Short Fuse, The Trapdoor |
| Needle Alley | Queen Pin and the Bloodfairies | North-east | Purple and pink, pins, amplifiers on every ledge | Safety Pin Hotel, Blood Type Records, Earplug Emporium |
| Crown Market | The Meat Exchange | South-east | Gold leaf over old butchers' tile | Meat Exchange Loans, Halo Outlet, The Fine Print |

`turf.ts` has their colours and what each builds with; `lots.ts` says which building
stands where. The streets out of the crossing are **Splice Avenue** (north), **Fuse
Street** (east), **The Long Drain** (south) and **Slag Causeway** (west).

## What to look for

| | Where | |
| --- | --- | --- |
| **Slim Tower** | North-west corner of the crossing | The council's celebration of itself. Slimmy, the mascot, is on the roof, melting, one eye on its way down his face |
| **Gutter Glam** | North-east corner | A department store under a lipstick twenty metres high, half used |
| **KSLM 66.6, The Ooze** | South-west corner | The news. The Eye on its roof does not blink, and follows whoever is in town |
| **The Sewer Sommelier** | South-east corner | Reserve drainwater by the glass, on a terrace |
| **The service lift** | On that terrace | White, gilded and none of it for you: the way up to Superfamous |
| **The Jaws** | South-west | The Ironjaws' own smile in steel, wide enough to fly through |
| **The Incinerator** | North-east | Where everything extra was sent. Still lit |
| **Brinewater Market** | West | Butchers, inside the ribs of something that died there |
| **The Lungs of the City** | North-west | The park, going by the sign. The trees breathe. The founder's statue has been improved |
| **The Beautiful Catastrophe** | East | Anarkiss, under canvas, nightly, uninsured |
| **The Shift Clock** | West | Ten to five, for six years |
| **Splice Residences** | North | Two towers that share a heart |
| **The Maw Line** | Overhead | The train is a worm. It has a mouth at both ends, since nobody has found out which is the front |
| **Cabs** | Everywhere | Hermit crabs, with meters |
| **Prime Cuts** | Three corners | The Meat Exchange's greeter |

The cemetery (Famous Last Words), Accident Labs and the Biological Menagerie lie at
the ends of three streets and are for fighting in. The animals in the Menagerie are
never to be hurt.

## Where the drain comes out

Everything that goes down The Long Drain comes up again at the south end, either side of
the Menagerie, and things grow on it. Nobody fights at either place.

- **Slime City Farm**, to the east. One small field, fenced for one small haystack. The
  haystack did not stop: it is on its fourth load, 18 metres high, leans on its props and
  has begun on the barn. Corn with eyes, pumpkins that carved themselves, cabbages with
  ideas, beans that wave. The two-headed scarecrow is the last member of the council still
  at his post. A pump brings up what the field drinks.
- **Overflow Wood**, to the west. The Drain's own pipe empties into a stream, and the
  stream feeds mushrooms as high as houses, trees that have been drinking, and hollow
  logs, one to walk through. Its lanterns were not hung by anybody.

Something else has come up, in the east. At the end of the side street behind The Beautiful
Catastrophe sits **a rubber duck as high as the circus**, in a top hat and a monocle, in what is
left of its own foam. The bathroom floor came with it. The gate is two taps, both cold; smaller
ducks have been queueing since Thursday; the plughole in its chest is open (`pond.ts`).

And something was not there last week. Straight across from the duck, at the west end of its
own side street, behind the cemetery's back wall, stands **a shop with a mouth for a door**:
two green eyes for windows upstairs, a clock on its turret that has seen the time, porcelain
cats on every ledge and a hat that has slipped. Two larger cats hold up the gate. Dolls wait
beside the carpet for somebody to take them back (`curio.ts`).

At the other end of the shop's street, one block from the duck, the Department has put up its own
observatory: **a telescope as long as a train, the wrong way round**, so that its large end stands
at street level and can be walked into. Something at the other end is looking back. There are deck
chairs, a bucket of stars and rules about both (`observatory.ts`).

Each keeps room for a way in to **Finders Keepers**, which is a project of its own
(Conductor `finders-keepers`): The Haystack Incident at the farm, Fairy Difficult in the
wood, What the Duck?! in the duck, Curiosities & Questionable Decisions in the shop. `outskirts()` in `packages/superfamous/outskirts.ts` gives each an `entrance`, which
says where its poster, medals, best time and quick start go on a bare plank wall, where
somebody stands to read them, and which mouth will open. All but the wood's are open: `huntDoor.ts`
hangs their boards and leads in (`docs/finders-keepers.md`). The wood's stays
nailed up until its hunt is built, with a notice from the Department of Misplaced Things.

## Superfamous, above

Over the smog, 88 metres up, it is a clean gold evening. Superfamous stands there on
four legs that turn from rust to gilding where the smog stops, with its lights on
underneath for the people it does not look at, and a pipe for what it has finished
with. Its board game is laid on one terrace that visitors from below are let on to. The
lift goes up; a hatch goes down. Whoever flies through the smog gets there too.

Its people do not come down. If they ever do, that is a story, not scenery.

## What is the game's and what was made up here

From Slime City's cards and lore (`utils/slimeCity` in Kind Robots): the districts, the
crews and their characters' trades, the Pitworks and its pit, KSLM and the news in the
card texts, the ten billboard pictures, the green-lit look.

Made up for these streets, and open to change by the owner: what "slim" meant (a budget,
never a body), the council, Slimmy, the shops' names, the posters and ads, the street
names, the monuments other than the Jaws' and the Eye's crews, the train and cabs, the farm
and the wood (the owner asked for both; their look was made up here), and how
Superfamous hangs over it all.

## How it is drawn

Like the cards: flat paint, light in steps, pen strokes where it runs out, ink round
every edge, and slime on whatever stands still.

- `packages/superfamous/plan.ts` is every part, sign, screen and solid. `civic.ts`,
  `brands.ts`, `turf.ts` and `lots.ts` are what is written and who by.
- `streetShaders.ts` draws it, unlit: the light was worked out beforehand and comes
  with each point. `streetArt.ts` paints signs, posters, windows and ads on canvases,
  `cityArt.ts` the ground and sky, `cityMovers.ts` shapes what moves.
- `tools/superfamous-city/` sculpts the monuments and works out the light in Blender;
  `tools/slime-streets/` draws the twelve inked tiles that walls are made of. The
  results are in Kind Robots under `public/holodeck/sets/slime-city-streets/` and are
  fetched like any room's (`roomSet.ts`). Without them the city stands, plainer, from
  its plan.
- **To add a shop, poster, ad or sign**, add a line to its list; the sheet has room or
  the test says so. **To move or add a building** is to change the plan: build and
  deliver the Blender set again (its README), or the plain city is shown.
