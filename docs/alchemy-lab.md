# Alchemy Lab

A witch's laboratory with three hundred places on its shelves, four of them filled. Two globes go into the cauldron; whatever they make stays on its shelf for good. The design and roadmap are in Conductor's `projects/alchemy-lab/`; this says how the room is built.

**Coming and going.** Through its own gate in the hall; from **Places** on the page and the tablet; or by `?visit=alchemy-lab`. **Leave the laboratory** in the dock leads out again.

## The game (`packages/alchemy-lab/`)

Pure TypeScript, no engine, no page, no clock of its own.

| File | What it holds |
| --- | --- |
| `rules/` | The elements, recipes, riddles, hints, honors, looks, secrets, music and sounds: a copy of Kind Robots' `utils/alchemyLab`, which is where they are changed. `node tools/alchemy-lab-rules.mjs ../kind_robots` copies them again and `--check` compares. |
| `plan.json`, `plan.ts` | Where everything is. The Blender room (`tools/alchemy-set/`) reads the same file. An element's place never changes: thirty to a collection, five rows of six. |
| `keep.ts` | What was found, on this device and on the account. |
| `brew.ts` | The cauldron: takes exactly two, brews, shows, is empty again. The discovery is written down the moment the second one is in, so leaving halfway loses nothing. |
| `globes.ts` | Where every globe is: on its shelf, in a hand, in the air, on the floor, going home, growing back. |
| `lab.ts` | Those together, for hands or a pointer. |
| `home.ts` | Where everything goes in somebody's own room. |
| `wonders.ts` | What no recipe asks for: who has moved in, what is on the walls and the ceiling, and the globes that do something to the whole room. |
| `pages.ts` | The Grimoire: globes, riddles, shelves, honors, the owner's notes, settings. |

The room is `apps/client/src/lab*.ts`: `labRoom.ts` runs it, `labPage.ts` is the row of globes and the book on a page, `labShapes.ts` and `labShaders.ts` draw it, `labWonders.ts` draws what is hidden in it, `labCrowd.ts` puts many of one mesh in one call, `labPictures.ts` holds the paintings and `labPaint.ts` draws everything with words.

`stage.ts` is what a place has to say about itself to have all of this in it: the globes' places, the cauldron, the shelves, the book, and what is solid. The tower is one (`TOWER_STAGE` in `lab.ts`), somebody's own room is another (`home.ts`). The game, the save and the drawing do not know which they are in.

## Playing

| | Headset | Page |
| --- | --- | --- |
| Take a globe | Grip, near it or pointing at it from anywhere | Hold the mouse on it |
| Into the cauldron | Let go over it, throw it in, or point and press the trigger | Click it, drag it there, or press it in the row below |
| Take the first one back | Point at the cauldron and press the trigger | Click the cauldron |
| Read a riddle, then a hint | Point at its slab; trigger for a hint | Click its slab |
| Go to a collection | Walk, teleport, or trigger on its sign | Its sign, or ‹ › |
| Find one | The book: collections, kept close, newest, letters | The same book, with a search field |
| Break one | Throw it | **Smash it** in the book |

The book does everything without reaching, walking, throwing or a mouse, the keyboard alone included. A globe can be summoned from any shelf, so no place is out of reach for somebody seated. Settings has text size, contrast and less movement; less movement calms flames, steam, sparks and swirls. Nothing that matters is told by color or sound alone.

**Nothing can be lost or used up.** A globe is a picture of a discovery. Taking one leaves its place growing the same one again; a broken, dropped or brewed one is back on its shelf in under two seconds. At most eight are out of their places at once, and the oldest goes home first.

## Music and sounds

Everything heard is worked out on the spot, the same in both games: `rules/score.ts` writes an original piece bar by bar, `rules/instruments.ts` makes its eleven instruments a few milliseconds at a time once somebody has come in, and `rules/sound.ts` plays them. There is not one recording in it. More players join as shelves fill and as the music finds are made. **Mute** is on the page's top row, and **Mute everything** in the book's settings beside both volumes; all three are kept with the save.

## Hidden things

A finished collection has a string of lights, a light of its own on its shelves and one going round in each of its globes. Ten pages of the owner's notes are hidden in the room; the book's **Notes** has a clue for each, and `rules/secrets.ts` is the list, answers included. Everything that can be touched is also a key under **Notes**, by name, so none of it needs aim, a walk, a throw or a shake. Less movement keeps the lights still, the snow thin and the animals on their seats.

## Portable cauldron

**Assets → Party → Alchemy cauldron**, in any Holodeck place. The mini station appears a comfortable distance ahead and below the current seated or standing viewpoint; it stays fixed until dismissed. The Endless Ingredient Box shows up to five discovered globes at a time. Previous and Next roll through the whole unlocked collection, and pointing and pressing adds an ingredient without grabbing it. On the page the same box also has a keyboard-operable panel and wheel scrolling.

The second ingredient commits the discovery to the same Keeper and account save as the full Lab. The station's place, the ingredient preview and an unbrewed first ingredient do not persist. It has the laboratory's sounds and **Mute**, and leaves the music to whatever place it is in. **Dismiss**, **Stow cauldron** and leaving the place remove the station without changing progress.

## At home (passthrough AR)

The same entry while AR is on, or **AR** pressed while standing in the laboratory, and the whole laboratory comes to the room somebody is in (`home.ts`, `apps/client/src/homeLab.ts`): one cauldron, one save, one set of rules, the same hands, book, sounds and hidden things.

- **The cauldron** stands on the table in front of them, or on any top between knee and chest height, and in the air within reach where no table is known. The book is to its left and the ingredient box to its right.
- **The shelves** hang on the clearest stretch of a real wall, clear of doors, windows and furniture, and where neither the cauldron nor the book is in front of them from that seat. One collection hangs at a time; ‹ and › beside its name, the book or a new discovery change it. A low or narrow wall gets smaller shelves.
- **Move the cauldron** and **Move the shelves** under the box show an outline where a hand points; the next press puts it there, a second press of the key calls it off.
- **Globes** come to the hand from anywhere by pointing and gripping. One that is put down on real furniture stays there. Thrown, it breaks on the room's own walls and floor, not on cushions, and grows back.
- **Nothing needs standing up.** Everything can be pointed at, and the book and box are in reach of a chair.
- **Music** is softer than in the tower, and silent while somebody's own music plays.

It builds on Hidden Worlds: `QuestRoomPlaneReader` and `RoomModel` say what the room is, and the laboratory and each of its animals are in the register of everything drawn (`arEffects.ts`), so **Clear all FX**, lost tracking, less movement and fewer creatures hold for it as for everything else. The room is read only while the laboratory is being set out, is held in memory until it is put away, and is never written down, sent or saved. A new place for the headset's zero, or coming back another day, sets it out afresh.

## Saves

On this device under `holodeck.alchemy-lab.v1`, and for somebody signed in on the Kind Robots account through the room service (`POST /account/alchemy-lab`), in the same record that the browser game uses. Records are merged, never replaced: what either had found stays found. Offline, busy or refused, the device keeps its own and tries again.

## What it costs to draw

The room's own files come from Kind Robots' `public/holodeck/sets/alchemy-lab/`, all or nothing. Until they are there a plain tower of the same plan, built in code, is the room. Paintings come one by one from `public/alchemy-lab/art/globe/`; from Kind Robots' main where the site has no way through; an element without one has a felt figure in its own colors, and a painting that is merged later appears by itself.

Floor for all of this is a Quest 2 at 72 frames a second. Budget: **24 draws and 190,000 triangles** for each eye, whatever has been found.

- One wedge is drawn twelve times, one collection's shelves once for each in sight, everything single is one mesh. All light is baked; the brew's glow is a second bake, tinted.
- All globes are one draw for the glass and one for the feet. The painting inside is not geometry: a half ball finds, for each eye, where the picture behind the glass would be. That gives it depth and the outline of a true ball at a tenth of the triangles.
- **Culling:** collections that cannot be in view (`inView` in `lab.ts`: 82° to either side of straight ahead) have no shelves, globes, slabs or plates drawn. At the cauldron that leaves three to seven of the ten.
- **Levels of detail:** a globe on a shelf has 128-pixel paintings and few sides; one that is held, pointed at or on the workbench has the 512-pixel painting and a finer ball. Sixteen large paintings are kept; the one unused for longest makes room.
- Words are drawn once into one sheet, ten places a frame, those in view first.
- What is hidden costs at most seven draws when all of it has been found: a mesh for each of four animals, one for the whole ceiling, one for the portrait and one for the box behind it. The spells are a few lines in shaders that are running anyway, and the lights share one call with flames and steam.
- Loose things are bounded: eight globes, a fixed number of shards and sparks, none of it older than three seconds. No physics engine.

Measured with every shelf full, without a headset:

| From | Collections drawn | Draws | Triangles |
| --- | --- | --- | --- |
| The cauldron, turning all the way round: the most at once | 3 to 7 | 18 | 159,000 |
| Behind the book, everything in view | 10 | 18 | 184,000 |

At home with every shelf full, seated, turning about: at most 22 draws and 27,000 triangles, the box and its keys included.

A held globe, shards, a card or words in the air add up to one draw each. **Not measured:** the frame rate on a real Quest 2.

## Tests

- `test/alchemy-lab.test.ts`: places, the cauldron, globes under random play for minutes at a time, throws and breaks, double use, interruptions, two devices, the book's every page, what is culled, and that the rules are still Kind Robots' own.
- `apps/room-service/tests/room-service.integration.ts`: account saves, a conflict, an outage.
- `apps/client/tests/alchemy-lab.mjs`, part of the browser regression: brewed by mouse, by keyboard and in an emulated Quest 2, and the budget above with every shelf full. By itself: `npm --prefix apps/client run test:browser -- --alchemy-lab`.
- `test/alchemy-home.test.ts`: the laboratory set out in Hidden Worlds' invented rooms, seated and standing: reach, free wall, sight lines, the air when nothing is known, throws at real walls, cushions, and that a save holds no part of a room.
- `apps/client/tests/alchemy-home.mjs`: an emulated Quest 3 in an invented living room with a table, couch, window and door, played with a hand from a chair. It needs a preview of the built client at `HOLODECK_ALCHEMY_PORTABLE_ORIGIN` and the pinned emulator at `HOLODECK_IWER_BUNDLE`; `HOLODECK_HOME_PART` is `hand`, `full` or `air` for one part of it. `alchemy-portable-browser.mjs`, run the same way, covers the portable station.
