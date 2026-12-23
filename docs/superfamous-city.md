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
everything below is there from the first step, except true flight, and nearly
everything has a game.

The **grip moves you**, by whichever way of moving is chosen:

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Jetpack | Squeeze to fire; the push is away from where the hand points | Hold Space, lean with WASD | **The Runway**: 15 rings against the clock |
| Swing | Point at a building, squeeze, let go to fly on | F or the right button, let go to fly on | **No Pavement**: metres until you touch the street |
| Speed | Push the stick; A jumps | W, Space jumps | **Rush Hour**: below |
| Blink | Hold to aim, let go to be there; it finds a drone or a foe by itself | The same with F | Half of Nine Lives |
| True flight (hidden) | Reach out a fist and squeeze; two go faster | Look and go, Space up, C down, Shift fast | |

The **trigger does things**, by whichever act is chosen:

| | In the headset | On the page | Its game |
| --- | --- | --- | --- |
| Magic | Throw fire, lift stone from the street, breathe ice from a hand at your mouth. Or draw: a ring is three fires, a mountain a stone wall, a zigzag freezes all round | Click; Z fire, X stone, V ice | **Spell Duel**: answer each spell of The Understudy with the shape that beats it |
| Telekinesis | Hold the trigger on a taxi or a drone, then fling | The same with the button | **Return to Sender**: catch what Dr. Overnight throws, and throw it back |
| Slow time | Hold a trigger; only the visitor stays quick | Hold the button | **Hold That Thought**: pluck shots out of the air |
| Super shout | Hold the trigger and yell | The same | **Glass Houses**: windows in 40 seconds |
| Change size | Hold both triggers, pull the hands apart or push them together: from 29 cm to 12 m | Hold the button, with Shift to shrink | **Bad Press**: swat camera drones from round a giant's head |
| Beast mode | Hold the trigger and slash; choosing it chooses Blink too | Click | **Nine Lives**: be beside them and slash before they have aimed |
| Call the cats | Hold the trigger, throw the yarn; up to three come, chase drones and like to be stroked | Click | **Cheese Heist**: send cats after rats |

**X on the left controller** (P on the page) opens the deck: every power, the ten
games with their best scores, the tablet, and for a signed-in Kind Robots admin
**All powers**, which switches the hidden one on without marking it found. X also
calls off a game. In the city a grip never brings the tablet; the tile on the deck
does. On the page 1 to 5 choose how to move, 6 to 0, minus and equals what a click
does, and R starts Rush Hour. The five best scores of each game are kept on the
device with three letters each, arcade style.

**The microphone** is opened only while the trigger is held with Super shout
chosen, and closed when it is let go. Only loudness is read; nothing is recorded or
sent. Without a microphone, holding the trigger longer makes a louder shout.

**Size** does not touch the headset: the city's own root is scaled about the
visitor's feet, so a giant sees a small city with their own eyes. For somebody tiny
it is moved back under them every 80 m, so that nobody walks out of the space.
Other powers bring them back to their own size, and nobody grows where there is no
room.

**Rush Hour** makes up a street as fast as it is run. Lean or push the stick to
dodge, A jumps, and duck (or pull the stick back) under the banners. Three knocks
end it, and a near miss is worth ten metres. The runner is not moved: the street
comes to them, and the city is where they left it afterwards.

Twelve glowing balls are hidden. They hum when one is near. Found balls, the
hidden power, opened walls and best scores are remembered on the device
(`localStorage`). The corners of the view close with speed; the board at the cafe
switches that off, and its **Start over** hides everything again (it asks twice).

## How it is made

- `packages/superfamous/` is pure and tested: `plan.ts` (every part, solid, sign,
  screen, gate and shrine, the same for everyone), `shape.ts` (triangles with
  their light already on them), `solids.ts`, `moves.ts` (jetpack, lines, running, the
  ring course and the scores), `rush.ts` (Rush Hour), `flight.ts`, `fire.ts`,
  `powers.ts` (spells and what is hidden), `runes.ts` (drawn shapes), `bouts.ts`,
  `loose.ts` and `shout.ts` (the acts and their games), `wild.ts` (size, blink, claws
  and cats), `hunt.ts`, `set.ts` (reads the Blender
  set) and `brands.ts` (invented shops and ads).
- `apps/client/src/superfamousCity.ts` draws it, `cityActs.ts` the acts and their
  games, `rushHour.ts` the running street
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
that a visitor standing still cannot. `test/superfamous-acts.test.ts` and
`test/superfamous-wild.test.ts` play the rules of the other games. The browser smoke takes off, throws one
fireball, and starts and leaves Rush Hour. About 110,000 triangles in all, unlit,
with one texture at most per surface. **Not yet tried on a physical headset**:
frame rate on a Quest 2, how the gestures feel, and comfort at speed.
