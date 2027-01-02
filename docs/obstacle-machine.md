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

## The Reluctant Pinball

The first whole run, in [`reluctant-pinball.ts`](../packages/hidden-worlds/reluctant-pinball.ts). Open `/plumber.html` and press **The Reluctant Pinball**, or go straight to `/plumber.html?course=reluctant-pinball`.

1. Walk left into the clear ball. The spring sends it through the tube and up the lift.
2. Hold left or right before the fork.
3. Flip her up into the target. A miss drops her on the belt, which brings her round for another go. The left side is kinder; the right side needs the flippers.
4. Once the target is lit, the belt turns round, the car wash opens, and the ball pops on the crash pad.

**Retry course** (X in VR) puts everything back at any moment. In VR the right stick walks and steers, and the two triggers are the flippers. It is plain layout data: **Edit layout** takes it apart.

## Using them

Open `/plumber.html`, then **Level designer → Edit layout**. Pick a piece, set it up and place it. A new piece joins the nearest free end; **Join to nearest end** does the same for a placed one. **Play layout** and walk Debbie in.

## Pieces

- **Spring launcher:** catches whoever rolls or walks in, winds up, and throws them forward.
- **Circus gate:** shut and solid until its trigger opens it.
- **Clear hamster ball:** walk up and climb in (F, left stick click, or the left trigger in VR). Steer it with the movement controls; climb out once it has nearly stopped. It pops open when it rolls onto a crash pad, and a fresh one waits where it started.
- **Ball lift:** carries whoever rolls in up to its exit, then comes back down.
- **Clear, sloped and curved tubes:** for the ball, or for Debbie on her own. Without the ball she slides down and can crawl back up.
- **Forked tube:** hold left or right before the split to choose; the signpost shows which way it is set. With no choice it goes the way its direction setting says.

- **Pinball table:** a tilted table with side walls that lead down to a padded drain. Flippers, bumpers and targets placed over it stand on it and tilt to match. On a table steering is only a nudge.
- **Bumper:** throws her away. Set how hard, how big, and what it leaves on her. Quick repeats get weaker, and each kick leans a little differently, so no two passes are alike.
- **Flipper:** Space or A swings every flipper; Q or LB the left ones and E or RB the right ones. In VR the left and right triggers. Early flips send her across the table, late ones straight up.
- **Target:** lights once and stays lit until reset, or for as long as its setting says.
- **Soft return belt:** catches her without a bounce and carries her along. Set to start with the targets, it takes her back the way she came until they are all lit.

- **Spinning brushes, soap bubbles, water jets and blow dryers:** four separate arches that snap end to end, in any order, each with a soft belt that carries her through on foot, tumbling or in the clear ball. Brushes loosen dirt, soap foams, water clears it and the dryer finishes with enormous hair, so skipping a stage shows on her. Steering back in the brushes earns exactly one more pass.

Machine tricks score through the existing trick engine (`machine-score.ts`): a launch, a bumper, a flipper shot and a target. A target pays once.

Nothing can trap a rider. A body that stalls inside a machine wriggles free, harder each time, and after three tries is carried back to the ball's stand. One that keeps moving but gets nowhere, such as between two bumpers, counts as stalled.

On a flat screen a ride-along camera follows through the clear walls. It can be turned off, starts off with reduced effects, and never touches a headset view.

## What Debbie wears

[`debbie-mess.ts`](../packages/hidden-worlds/debbie-mess.ts) is the one cosmetic state every piece shares: mud, slime, soap, water and blow-dried hair, each from 0 to 1. Nothing that moves, scores or stops her reads it.

- Mud and slime build up in layers. Brushes loosen them; only water clears them.
- Soap foams over the top and fades by itself.
- Water clears dirt and leaves her wet. Any swim does this. For a goldfish bowl, `inBowlWater` counts the water and not the glass; no act puts Debbie in a bowl yet.
- Time dries her quietly. A blow dryer does it with enormous hair.
- Reset clears everything. Reduced effects keeps the coats and the hair, and drops the loose bubbles, drips and wobble.

Try it under **Make a mess of Debbie** in Movement Studio. `messLook.ts` paints the coats in her own material, so they bend with her; while she is clean that code is compiled out.

These are simple shapes in a virtual room, tested in a desktop browser and a simulated headset (`apps/client/tests/reluctant-pinball.mjs`). Nothing here has been tried on a real one.
