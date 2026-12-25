# Faerie Frequency: hands and the Fairy Gathering

The glen should feel like it notices you, without asking for a particular
gesture, a high reach, or a loud sound. This is the next interactive pass
for Conductor resonance-worlds/t-017. It is not part of the Christmas build.

## Six interactions

| Where | What to try | What answers |
| --- | --- | --- |
| Entrance arch | Trace a short curve or hold trigger while tracing | A soft ribbon follows the path and fades behind you. |
| Bellflower beds | Cup one hand or hold trigger over a closed bloom | One local flower opens; letting go releases its glow. |
| Mushroom trail | Brush across two or more caps | Caps light in sweep order, without needing fast movement. |
| Luminous pool | Lower a hand or aim and press at the surface | A low, expanding ring disturbs the reflected canopy. |
| Moth clearing | Stay still and hold an open palm or trigger | A moth settles nearby; movement lets it go, no failure timer. |
| Ancient oak | Open both hands, or choose Wake the Oak on the altar | Light travels up its trunk and wakes the canopy. |

Use the existing motion recognizer and spectral inputs. Choose one target per
gesture; a crystal, tablet control, or opening doorway wins over scenery.
Bound every trail and burst, clear it on leaving, and keep input local in
this pass. The interaction is readable with no music, and never starts a
new track. Every interaction has a one-hand/controller fallback; don't
make the player reach toward their feet or rotate the camera unexpectedly.

## Three events

- **Fairy Gathering:** a quiet convergence at the central clearing. A few
  wisps arrive first; hold still or press Gather at the altar to see the
  full scene. One opt-in trigger per visit; exiting cancels it.
- **Lantern Migration:** far-tree lights travel between trunks on a broad
  phrase rise, not on an individual beat. Gentle fades at the edges.
- **The Grove Wakes:** the oak casts a slow canopy-wide wash on a sustained
  crescendo. With reduced flashing, all hard pulses are replaced by fades.

Start with local event state and a common cooldown; don't add a second
scheduler or claim synchronization until t-024. Quiet mode preserves each
interaction and event without bursts or rapid contrast changes.

## Booth and the sisters

Put the booth near the oak sideways to the arrival sightline, leaving the
route to the altar and the return plaque clear. Reuse the existing sisters'
rigs and DJ behavior, with distinct woodland palettes and readable
silhouettes. Keep the existing music player as the only transport. Booth
controls open it and do not widen media access. The optional theater uses
the existing screen system, not a second player.

## Acceptance and playtest

Test each interaction once with music stopped; then repeat with an
authorized track and verify that the music changes its look, not its
availability. Check seated reach, trigger and hand input, single-handed
use, accidental presses on nearby doors, and reduced-flashing mode. Verify
events do not stack indefinitely and clean up on exit. Exercise entry and
exit on desktop and both Quest emulator profiles. On physical hardware
record frame timing and comfort separately for Quest 2 and Quest 3; device
emulation does not establish a performance budget.
