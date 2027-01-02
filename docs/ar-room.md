# Your own room counts for toys

In AR, every wall, table, couch and the ceiling that the headset's room setup knows can count for toys (Conductor
hidden-worlds/t-073). They then bounce off them, roll along them and rest on them, and bubbles burst on them.

1. Set the room up once in the headset's own settings, furniture too. On a Quest that is its Space Setup.
2. In AR, open **Settings → Room comfort → Room for toys** and press **Find my room**. Everything it knows is outlined.
3. Press **Use all … for toys**. The outlines turn green and go after eight seconds; they come back with that page.

Each part has a button there, and the one you look at is marked with an eye and drawn white, so you can switch off the one
that is in the wrong place. **Stop using my room** and **Clear all FX** turn all of it off. Without any of this, toys know the
floor, as before.

- **Doors and windows stay open.** They are cut out of the wall they are in, so a ball thrown at one leaves.
- **It is gone the moment the headset loses the room.** What lay on a table falls to the floor. When the headset knows the
  room again it counts again without another yes, and what was switched off stays off, until AR ends.
- **Nothing of it is saved or sent.** It is read from the headset four times a second and lives in the page's memory.
- It is for toys only. It does not move the headset's boundary and it is no promise of what is really there: a table that was
  moved since the setup is still where it was.

Walls are flat rectangles, and a ceiling of another shape counts as the rectangle round it. Furniture is its top: the headset
gives no legs or sides through this door, so a ball can roll under a table, and it stops at its edge only from above.

## In the code

| File | Holds |
| --- | --- |
| `packages/hidden-worlds/quest-room-planes.ts` | The one reader of the headset's surfaces, shared with the Alchemy Lab at home. |
| `packages/hidden-worlds/toy-room.ts` | What counts, what it is called, doors cut out, the yes and the switches. |
| `packages/hidden-worlds/ar-toy-world.ts` | The same surfaces as a `World`. `changes` goes up when something to lie on has come or gone. |
| `apps/client/src/arRoomToys.ts`, `arRoomTablet.ts` | Outlines, and the tablet's page. |

Anything that takes a `World` gets the room with it: `trace` for what is in the way and `under(x, z, y)` for the highest thing to
stand on, a real table included. A `trace` that meets a real surface says so with `real`.

Tested with a made-up room in Node and in an emulated Quest 3 (`apps/client/tests/ar-room-browser.mjs`). Not tried in a real one.

## No recognized wall: make a virtual practice rectangle

In AR, open **Settings → Room comfort → Room for toys → Virtual walls**. Face what you want to call **Front**, stay in one
comfortable place, and choose **Preview from here**. This captures your current floor position and horizontal direction once.
Front, Back, Left and Right are four separate distances **in metres** from that point. Adjust them in quarter-metre steps.
The outlined rectangle is only a preview until you choose **Use virtual walls**. The resulting magenta outline is virtual
and affects toys only. It is not a Quest boundary, a measurement of your actual walls, or a safe place to walk.

Changing a number switches back to a non-colliding preview. **Remove virtual walls** clears the rectangle. Losing tracking,
resetting the spatial reference, leaving AR, **Clear all FX**, or confirming a recognized physical wall removes it too;
use a new preview when you want to place it again. Nothing is saved or sent.
