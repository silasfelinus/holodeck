# Slime City (t-052)

Owner direction, 2026-12-23: the look of the cards, "the gritty adult western
cartoon style about bioengineered mutants on the cards, not a cutesy slime game";
first "to be able to play the games on a table in a slime city room", with "some
slime effects, dripping animations, and something gross, but the important thing
is we're setting a mood, it can be a single room with view to sewers".

**Way in:** the hub's west wall, on the left at the start. A curtain of slime hangs
in the doorway and draws up for whoever comes near.

**What is there:** a brick drain turned card den. The real game (`/play/slime-city`
on Kind Robots) lies on a slab in the middle; `docs/game-surfaces.md` says how it
gets there and how hands, mouse and keys reach it. Behind the table a broken wall
looks out over the sewer, four outfalls and the city at the far end. Specimen
tanks, a butcher's bar and a toilet in use stand round it, and something has grown
in the corner by the window. Its eyes follow whoever is in the room, and now and
then the game.

**From the city.** An open manhole in an alley of the city's south street leads down a
ladder into the room, beside the tanks, and up again (`packages/superfamous/manhole.ts`).

## How it is made

| | |
|---|---|
| `apps/client/src/slimeCityPlan.json` | Where things stand. Read by the client and by Blender, so both agree |
| `apps/client/src/slimeCityLayout.ts` | What is solid, how a drip falls, when the curtain opens. Unit tested |
| `tools/slime-set/` | Blender: every shape, the inked tiles and the light, worked out once |
| `apps/client/src/slimeShaders.ts` | The look: light in steps, pen strokes where it runs out, ink round the edges |
| `apps/client/src/slimeRoom.ts` | Puts it together and moves what moves |
| `apps/client/src/slimeSound.ts` | Water, a humming pipe and each drip as it lands, made on the spot |

The files Blender makes are not kept here. They are in Kind Robots under
`public/holodeck/sets/slime-city/`. `roomSet.ts` asks the Kind Robots site for them
(through `/kr-room`) and, until that site has been updated, takes the same files
from its public repository on GitHub. Each is checked against its digest. Without
them a plain room of the same plan stands, and the game can still be played.
Another room can use `fetchRoomSet` in the same way.

## Cost

About 15 draw calls and 160,000 triangles in the whole room, no live lamps, no shadows and no
mirrors. From the hall it is one: nothing behind the curtain is drawn while it hangs, and
once a visitor is well inside, the hall and the other rooms are left out in turn
(`DrawList.hide`). `test/slime-city.test.ts` covers the plan.

In an emulated Quest 2, standing at the table and pulling the trigger opens the live game, passes
its intro and picks a crew. Nothing here has been seen on a physical headset yet.
