# The DJ booth and the dance floor (Conductor resonance-worlds t-014)

Serendipity and Sabrina are the resident DJs of the music worlds. They come to the booth, work its decks and
mixer in time with whatever is playing, take turns, and walk down to the dance floor and back. The first booth
stands in [the Abyssal Symphony](abyssal-symphony.md). It plays nothing itself: their hands follow the music and
never change it.

| Part | Where |
| --- | --- |
| The booth's measures: stage, desk, decks, mixer, floor, ways between them | `packages/choreography/booth.ts` |
| What hands do at the desk, idle moments, hello and goodbye | `packages/choreography/console.ts` |
| Walking, with feet that stay where they are put | `packages/choreography/walk.ts` |
| Who comes, who plays, who dances, and whom they answer | `packages/choreography/residency.ts` |
| At work in a world | `apps/client/src/residentDjs.ts` |
| The Abyssal Symphony's own | `packages/abyssal/booth.ts`, `BOOTH` in its `plan.ts` |
| The Faerie Frequency's own | `packages/faerie/booth.ts`, `BOOTH` in its `plan.ts` |
| Nuclear Sunset's own | `packages/sunset/booth.ts`, `BOOTH` in its `plan.ts` |

## An evening

- **Coming:** nobody is there until somebody is within 25 m (a world can say otherwise: on the beach, 32). Serendipity comes first and waves on the way up; Sabrina
  comes a little later, and lets them look when she is at her place.
- **Together:** 96 to 192 counts side by side. One of them has the set for 32 counts at a time, the other leans on
  the desk, watches her work or dances where she stands.
- **Apart:** 56 to 96 counts with one on the dance floor and the other at both decks. A new part of the song, or a
  drop, is when they change. The desk is never left while music plays.
- **With you:** a click or a trigger on one of them asks her down to dance for a little over a minute, facing you; again,
  and she goes back. Whoever stands on the dance floor alone while music plays gets company after six seconds, and
  whoever dances there gets a cheer from the desk.
- **Quiet:** they come back to the desk, tidy it, turn a platter by hand, look at their nails.
- **Going:** a goodbye at 9.5 m. Whoever is no longer asked for walks off; nobody vanishes in front of anybody.

A long rise in the music has whoever plays wind up the knobs with both hands until it drops. Tempo and beat are those of
[their dancing](sisters-dance.md); so are the moves on the floor.

## Who is there

The setting **Resident DJ** in Music effects ([profiles](effect-profiles.md)), for each person: both, one of them, or nobody.
`djsFor` leaves Sabrina out for an account that does not allow mature content. Serendipity then has the whole desk,
goes from one deck to the other, and has her own turns on the floor; nothing shows that anybody is missing.
While they are at a booth they are not in the hall. Each headset has its own evening; nothing of it is shared with a room yet.

## A booth in another world

The measures are the same everywhere, because arms are; the look is the world's.

1. Choose a level place with 6 m before it, and give it a middle and a yaw. `STAGE`, `DESK` and `FLOOR` say what must be
   where, and `backstage()` where they come from: somewhere behind, best out of sight.
2. Draw what stands still in any shape that keeps clear of the desk top and the way down its ramps.
3. Draw what hands move as one mesh in booth space with a `ControlPart` for each platter, channel fader, knob and the
   crossfader. `setControls` puts them where the hands have them.
4. A row in `residents` in `main.ts`: the zone, and `new ResidentDjs({ at, yaw, desk, costume }, figures, troupe, canvas)`. Whoever leaves a booth changes before anybody comes to another; the world's own `press` calls `pressDjs` first.
5. List `djs` in the world's `controls`.
6. Dress them: [costumes](costumes.md) has the steps. Without a `costume` they come in their own clothes.

To add something to do at the desk, add it to `DESK_MOVES`: eight counts, a hand on `h.deck`, `h.fader`, `h.turnKnob`, `h.across` or
`h.edge`, or free, and how fond each is of it. `test/dj-booth.test.ts` then holds it to both rigs.

## Evidence

- `test/dj-booth.test.ts`, on both real rigs: hands within 6 cm of what they hold, never inside the desk; no hip faster
  than 3.4 m/s and no hand faster than 14; under a tenth of the planted feet slip; they never come within 0.6 m of one another.
- The client's own code with both real models, looked at through a small software renderer.
- `apps/client/tests/abyssal.mjs` walks up on the page and in an emulated Quest, and has Serendipity come down.

Not tried: a physical headset, commercial recordings. Frame time on a Quest 2 has not been measured.
