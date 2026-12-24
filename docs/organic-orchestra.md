# The Organic Orchestra Engine

`packages/organic-orchestra` makes sound out of what happens in a game: effects, music and everything in between, from one
library and to one beat. It was written for Alien Midwife (Silas's design: `projects/alien-midwife/AUDIO-DESIGN.md` in
Conductor) and knows nothing of that game, of Babylon or of the page. The Resonance Engine (`packages/resonance`) is its
opposite: that one listens to music and moves a room; this one makes sound out of a room.

| File | What it is |
| --- | --- |
| `bench.ts` | Tools for drawing a sound: tones, air, struck things, bubbles, vowels, rooms |
| `recipe.ts` | A recipe, a take, and where each take came from |
| `body.ts`, `machine.ts`, `toon.ts` | The shared library: organic, mechanical, cartoon, and a few real instruments |
| `kit.ts` | Recordings: one long file and a list that says what is where in it, and whose it was |
| `shelf.ts` | Which sounds a machine keeps, making them in a worker, and picking one that was not just heard |
| `orchestra.ts` | The conductor: beat, key, score, cues on the beat or at once, silences, standing back |
| `gags.ts` | Things that happen offstage, in time |
| `answer.ts` | Call and response |
| `desk.ts` | Web Audio (buses, voices, both ears, the room, the stopper), and a paper desk for tests and recordings |
| `measure.ts` | Loudness, pitch and likeness, for the checks |

## Drawn sounds, and recorded ones

A take is a recipe, a number and a version, so the same take is the same sound on every machine, sample for sample. That
is its provenance too: `Shelf.manifest()` lists the recipe, family, tags, seed, version and note of every one.

Some things have to be recognised, and only the real thing will do. A **kit** is a list (`kit.json`) and one long file of
takes, kept with Kind Robots' public files and never here; `fetchKit` checks its size and digest, `decodeKit` finds the click
at its start (decoders add silence of their own), and `Shelf.stock` puts the takes on the shelf in place of what was drawn.
Each keeps the title, the maker and the licence of the recording it was cut from. Without the kit every recipe still has its
drawn stand-in, so nothing is ever missing, only less like food.

## Using it

```ts
const shelf = new Shelf([BODY, MACHINE, TOON, MY_OWN], { share: 0.5 })
const orchestra = new Orchestra(shelf, new WebDesk(context), SCORE)
orchestra.play('squelch', { at: [1, 1, 0] })                    // now, from over there
orchestra.play('stab', { note: 7, when: 'beat' })               // on the next beat, a G
orchestra.hush(1.5)                                             // nobody plays
orchestra.update(state, { at: ear, ahead }, seconds)            // once a frame
```

A **score** is a list of layers and a function from the game's state to a scene (tempo, heat, chords). Each layer says how
much of it there should be and, a sixteenth at a time, what it plays. Layers fade in and out by themselves; `rests` lets one
sit out a phrase now and then.

`orchestra.turn(4, 2)` says when the third bar of the next four comes round. Alien Midwife's riot stops its whole band there
and drops its biggest crash into the gap (`BREAK` in `score.ts`, `mischief` in `sound.ts`).

**Buses:** `clue` (what a puzzle is told by, never turned away, and the music bows to it), `foley`, `voice`, `toon`
(what is only implied) and `score`. **Voices** are limited, and the least important gives way. `share` is how much of the
library is kept: 0.35 for an old headset, 0.7 on a computer.

## Listening to it

`packages/alien-midwife/audition.ts` plays any scene, layer, event, offstage gag or single take without the game. Kind Robots
draws it at `/admin/organic-orchestra`, for administrators. `Orchestra.solo`, `muted` and `level` are what its buttons use.

## Checks

`test/organic-orchestra.test.ts` measures the library (clipping, loudness, pitch, likeness, the same twice) and the engine
(beat, silence, seats, space). `test/alien-midwife-sound.test.ts` plays whole pretend shifts onto the paper desk: missing
cues, repetition, loudness, voice limits, scene order and intensity, each baby's part leaving with it, and the Resonator
heard above everything. None of them can say whether it is funny: ears do that.
