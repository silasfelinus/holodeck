# Obstacle machine pieces

Break a Leg!'s obstacle machine is built from reusable pieces. A course is a stunt layout that places them; no piece knows which course it is in. Design and catalog: [OBSTACLE-MACHINE.md](https://github.com/silasfelinus/conductor/blob/main/projects/break-a-leg/OBSTACLE-MACHINE.md).

## The contract

[`machine-piece.ts`](../packages/hidden-worlds/machine-piece.ts) lists every kind. In a layout a piece is an ordinary placed piece (`id`, `kind`, `x`, `y`, `z`, `turn`) with an optional `set` holding only what differs from its defaults:

| Setting | Meaning |
| --- | --- |
| `size` | Width, height and length in metres, inside the kind's limits. |
| `pitch` | Tilt in degrees. Raises the far end. |
| `trigger` | `always`, `touch`, `use` (the player presses) or `targets` (every target in the layout is lit). |
| `speed` | Metres per second it gives to whoever rides it. Nothing may exceed 5. |
| `dir` | 1 or -1: which way it runs, swings or sends. |
| `delay` | Seconds of visible wind-up before it acts. |
| `hold` | Seconds it stays on. 0 stays on until reset. |
| `angle` | Degrees of swing. |
| `coat` | What it leaves on Debbie. Cosmetic only. |

A kind accepts only the settings it declares; anything else is refused when a layout loads. Layouts stay version 1, and layouts saved before machines load unchanged.

**Joining.** Every kind declares entry and exit points. `snapPiece` moves, and if needed quarter-turns, a piece so its nearest free end meets another's. Joined ends are worked out from positions, so layouts never store links. One piece setting off another is the chain system (roadmap t-161), not part of this contract.

**Running.** [`machine-run.ts`](../packages/hidden-worlds/machine-run.ts) moves one body through the pieces in fixed 120ths of a second, so the same inputs repeat exactly at any frame rate. Each piece rests, winds up, acts, holds and returns. Reset puts all of them back. On foot Debbie uses the ordinary floor controller until a piece takes her, and gets it back when she comes to rest.

**Drawing.** `apps/client/src/stuntMachines.ts` builds each piece from simple shapes as one painted mesh plus its moving parts.

To add a kind: add its entry to `MACHINES`, its behavior to `RULES`, and its shape to `BUILD`. The level designer's tray and settings form fill themselves from the contract.

## Using them

Open `/plumber.html`, then **Level designer → Edit layout**. Pick a piece, set it up and place it. A new piece joins the nearest free end; **Join to nearest end** does the same for a placed one. **Play layout** and walk Debbie in.

## Pieces

- **Spring launcher:** catches whoever rolls or walks in, winds up, and throws them forward.
- **Circus gate:** shut and solid until its trigger opens it.

These are simple shapes in a virtual room, tested in a desktop browser. Nothing here has been tried on a headset.
