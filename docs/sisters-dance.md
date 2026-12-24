# The sisters dance (Conductor resonance-worlds t-013)

Play music anywhere in the hall and Serendipity and Sabrina dance to it, each in her own way, on the
models and rigs they already have. When it stops, or its tempo is not certain, they go back to idling.

| Part | Where |
| --- | --- |
| A pose, as numbers any humanoid rig can take | `packages/choreography/pose.ts` |
| From a pose to a rig's bones: hands and feet are placed, elbows and knees follow | `packages/choreography/rig.ts` |
| The moves, as poses on counts | `packages/choreography/moves.ts` |
| Counting along with the music | `packages/choreography/clock.ts` |
| Which move, when, how big | `packages/choreography/dancer.ts`, and both sisters together in `troupe.ts` |
| At work in the hall | `apps/client/src/sistersDance.ts`, `sisterModels.ts` |

There are no clip files. Both sisters' files hold idling, talking and listening only, so the dances are
written as moves in code: 16 lower halves (feet, hips), 21 upper halves (ribs, arms, head, face) and 8
moments. A move is a function of counts, not of seconds, which is why it fits any tempo. The dance takes the
bones over from the clips, and hands them back the same way.

## What follows what

| In the music | In the dancing |
| --- | --- |
| Beat | Poses land on it. Her own count runs smoothly and is steered onto the engine's |
| Tempo | 60 to 146 a minute at each beat; faster songs at every other beat. A move too quick for a song is taken at half speed |
| Bar | Guessed from where chords change and the low drum falls. A phrase makes up the difference at its end |
| Phrase | Four eights. The first comes back mirrored, then something answers it |
| New section | A flourish at once (a spin, a hair toss, a finger pointed at you), and other moves from the next bar |
| Intensity | Which moves, and how big |
| Long rise | Arms gather and go up with it |
| Drop | Serendipity leaps or pumps a fist, Sabrina strikes a pose |
| Tempo lost | They dance on for six seconds, then idle |

**Serendipity** snaps into a pose, springs a little past it and bounces: the monkey, the swim, the twist, the
pony. **Sabrina** glides, holds, and lets her hips do it: velvet arms, a strut, a hand through her hair. Now and
then they fall into step for a phrase, one the mirror of the other.

Somebody talking with a sister has all of her attention: she stops dancing until they are done. While they
dance they stand a little further apart, so open arms do not meet.

In a music world they have a booth of their own, and walk down from it to dance: [the DJ booth](dj-booth.md).

## Settings

How big they dance follows the intensity each person sets for the place, in its preset or by hand ([effect
profiles](effect-profiles.md)): low is a gentle sway, full is all of it, and none is no dancing. With reduced
flashing on they still dance, without the leap on a drop. `mountSistersDance` answers an object whose
`intensity` sets it apart from the rest where a profile wants that. Reduced effects, or sky effects off, stop
the dancing like every other effect. It draws nothing extra.

## Adding a move

Add it to `LOWERS` or `UPPERS`: eight counts, home on the first, no further than a step, with the energy it
suits and how fond each sister is of it. `test/choreography.test.ts` then checks it on both rigs: feet on the
floor, hands out of her body, nothing faster than a person.

## Evidence

- Through the real engine on five of the repository's own songs, plainly synthesised, they were within a seventh
  of a beat all the time they danced. The bar was found in three of the five.
- Two hours of phrases without one coming back; a pair of moves returns after five minutes at the soonest.
- The client's own code was run on both real models without a screen, and looked at through a small software renderer.

Not tried: a headset, a browser with these models, commercial recordings. Both sisters dancing cost well under
a tenth of a millisecond a frame on the machine that ran the tests; a Quest 2 has not been measured. Songs in three are
danced in four: on the beat, but not on the bar.
