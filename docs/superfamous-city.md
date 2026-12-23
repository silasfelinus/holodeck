# The Superfamous city

A fame-mad superhero city at dusk (Conductor holodeck/t-053): electronic
billboards, cat shops, and stores for heroes and villains. It is its own space,
x > 300 in the Holodeck's metres (`CITY_SPACE` in `spaceLayout.ts`). Nothing in
it is shared with a room: each visitor has a city of their own.

**Getting in.** Walk into the pink SUPERFAMOUS gate in the launch hub, ahead of
the start and to the right, or press **Superfamous city** in the page's dock. The
arch behind you at the cafe leads back to the hub.

## Powers

Owner direction 2026-12-22: "let's not bother unlocking them. But each one must
be special and have a gimmick ... Maybe a few are special and hidden". So
everything below is there from the first step, except true flight.

The **grip moves you**, by whichever way of moving is chosen:

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Jetpack | Squeeze to fire; the push is away from where the hand points | Hold Space, lean with WASD | **The Runway**: 15 rings against the clock |
| Swing | Point at a building, squeeze, let go to fly on | F or the right button, let go to fly on | **No Pavement**: metres until you touch the street |
| Speed | Push the stick; A jumps | W, Space jumps | **Rush Hour**: below |
| True flight (hidden) | Reach out a fist and squeeze; two go faster | Look and go, Space up, C down, Shift fast | |

The **trigger casts**, by where the hand is:

| | In the headset | On the page | What it is good for |
| --- | --- | --- | --- |
| Fire | Hold, then throw or let go | Click | Paper walls, camera drones, other people's ads |
| Stone | Point at the street, hold, lift | Hold the button on the street | Low roofs, and a way past the critics |
| Ice | Hand to your mouth, hold | Hold the button | Walls of flames |

**X on the left controller** (P on the page) opens the deck: every power, the
three games with their best scores, the tablet, and for a signed-in Kind Robots
admin **All powers**, which switches the hidden ones on without marking them
found. In the city a grip never brings the tablet; the tile on the deck does. On
the page 1 to 4 choose how to move, 5 to 7 the spell, and R starts Rush Hour.

**Rush Hour** makes up a street as fast as it is run. Lean or push the stick to
dodge, A jumps, and duck (or pull the stick back) under the banners. Three knocks
end it, and a near miss is worth ten metres. The runner is not moved: the street
comes to them, and the city is where they left it afterwards. The five best runs
are kept on the device with three letters each, arcade style.

Twelve glowing balls are hidden. They hum when one is near. Found balls, the
hidden power, opened walls and best scores are remembered on the device
(`localStorage`). The corners of the view close with speed; the board at the cafe
switches that off, and its **Start over** hides everything again (it asks twice).

## How it is made

- `packages/superfamous/` is pure and tested: `plan.ts` (every part, solid, sign,
  screen, gate and shrine, the same for everyone), `shape.ts` (triangles with
  their light already on them), `solids.ts`, `moves.ts` (jetpack, lines, running, the
  ring course and the scores), `rush.ts` (Rush Hour), `flight.ts`, `fire.ts`,
  `powers.ts` (spells and what is hidden), `hunt.ts`, `set.ts` (reads the Blender
  set) and `brands.ts` (invented shops and ads).
- `apps/client/src/superfamousCity.ts` draws it, `rushHour.ts` the running street
  and `cityDeck.ts` the panels; `cityArt.ts` paints signs, ads
  and shop windows on canvases; `cityShaders.ts` has its unlit materials.
- Billboards of the game's own cast show the scenes Kind Robots already serves
  with the board game, through the read-only `/kr-cast` proxy. A drawing stands in
  for any that does not come.
- **The Blender set.** `tools/superfamous-city/` builds the same plan in Blender
  with modelled cats, doughnut, statue and cafe, and lights it with Cycles; its
  README has the steps. The headset fetches it from Kind Robots
  (`/superfamous/city/`, through the read-only `/kr-city` proxy) and builds the
  city from the plan alone when it does not come within five seconds.
- No image, model or sound file is stored here.

## Evidence

`test/superfamous-city.test.ts` floods the city on foot, with stone and in the
air, and checks that every ball can be reached and that none is in sight from the
cafe. `test/superfamous-moves.test.ts` flies the jetpack, swings the length of the
avenue without touching the street or entering a wall, checks that every ring
hangs free, and has a simple runner finish 1,500 m of six different Rush Hours
that a visitor standing still cannot. The browser smoke takes off, throws one
fireball, and starts and leaves Rush Hour. About 110,000 triangles in all, unlit,
with one texture at most per surface. **Not yet tried on a physical headset**:
frame rate on a Quest 2, how the gestures feel, and comfort at speed.
