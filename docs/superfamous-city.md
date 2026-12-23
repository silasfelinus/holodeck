# The Superfamous city

A fame-mad superhero city at dusk (Conductor holodeck/t-053): electronic
billboards, cat shops, and stores for heroes and villains. It is its own space,
x > 300 in the Holodeck's metres (`CITY_SPACE` in `spaceLayout.ts`). Nothing in
it is shared with a room: each visitor has a city of their own.

**Getting in.** Walk into the pink SUPERFAMOUS gate in the launch hub, ahead of
the start and to the right, or press **Superfamous city** in the page's dock. The
arch behind you at the cafe leads back to the hub.

## Powers

Owner direction 2026-12-22: "abilities discoverable metroidvania style", "Find
flight later", "give me an admin toggle to have all powers". A visitor starts on
foot. Each power waits under a column of coloured light, and each opens places
the ones before it could not.

| Power | In the headset | On the page | What it opens |
| --- | --- | --- | --- |
| Fire | Hold the trigger, then throw or let go | Click | Paper walls |
| Stone | Point at the street, hold the trigger, lift | 2, then hold the button on the street | Low roofs, and a way past the critics |
| Air | Reach out a fist and squeeze; two fists go faster | Space up, C down, Shift fast | Everything high |
| Ice | Hand to your mouth, hold the trigger | 4, then hold the button | Walls of flames |

With air, letting go is hanging still: there is no falling. Without it a fall is
gentle. The walking stick walks on the street and flies in the air, and A on the
right controller goes up. The corners of the view close with speed; the board at
the cafe switches that off. A squeeze with the hand near the body still brings
the tablet.

The board at the cafe shows what has been found and has three buttons: soft
corners, start over (asks twice), and **All powers**, which only a signed-in Kind
Robots admin sees. That switch marks nothing as found.

Twelve glowing balls are hidden. They hum when one is near. Found balls, powers
and opened walls are remembered on the device (`localStorage`).

## How it is made

- `packages/superfamous/` is pure and tested: `plan.ts` (every part, solid, sign,
  screen, gate and shrine, the same for everyone), `shape.ts` (triangles with
  their light already on them), `solids.ts`, `flight.ts`, `fire.ts`, `powers.ts`,
  `hunt.ts` and `brands.ts` (invented shops and ads).
- `apps/client/src/superfamousCity.ts` draws it; `cityArt.ts` paints signs, ads
  and shop windows on canvases; `cityShaders.ts` has its unlit materials.
- Billboards of the game's own cast show the scenes Kind Robots already serves
  with the board game, through the read-only `/kr-cast` proxy. A drawing stands in
  for any that does not come.
- No image, model or sound file is stored here.

## Evidence

`test/superfamous-city.test.ts` floods the city on foot, with stone and in the
air, and checks the order of the powers, that every ball can be reached and that
none is in sight from the cafe. About 90,000 triangles in all, unlit, with one
texture at most per surface. The browser smoke walks to the first power and throws one
fireball. **Not yet tried on a physical headset**: frame rate on a Quest 2, how
the gestures feel, and comfort in flight.
