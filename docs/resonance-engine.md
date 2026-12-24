# The Resonance Engine (Conductor resonance-worlds t-002)

One listener for every world. It turns whatever is playing into plain signals, and a
registry of effects says, in data, what follows them. The skies, room light, glowing trim
and floor ripples of [dynamic skies](dynamic-sky.md) run on it. A new world adds effects;
nothing in a world listens to the music by itself, and there is no second analyser.

| Part | Where |
| --- | --- |
| What is playing, and reading its spectra | `apps/client/src/roomEars.ts` |
| The engine: spectra in, signals out. Pure, tested in node | `packages/resonance/engine.ts`, with `spectrum.ts`, `tempo.ts`, `pitch.ts` |
| Notes to colours, and world palettes | `packages/resonance/color.ts` |
| The flash limit | `packages/resonance/flash.ts` |
| Declaring and running effects | `packages/resonance/effects.ts` |
| Effects any room can use | `packages/resonance/roomEffects.ts` |
| Those effects at work in the rooms | `apps/client/src/roomResonance.ts` |
| The sisters' dancing, one effect on the same rack ([how](sisters-dance.md)) | `packages/choreography`, `apps/client/src/sistersDance.ts` |
| Presets and a person's own settings for each world | `packages/resonance/profiles.ts`, [effect profiles](effect-profiles.md) |

## What it hears

| In the music | Signal | How |
| --- | --- | --- |
| Sub-bass (24 to 60 Hz), bass (60 to 160) | `sub`, `bass`; `low` for both together | `low` is the quick one; the pair arrive about a tenth of a second later |
| Midrange (160 to 2,500 Hz), treble (to 10 kHz) | `mid`, `treble` | Each against its own slowly falling peak, so a quiet recording moves as much as a loud one |
| Beat and tempo | `beat`, `beatPhase`, `beatCount`, `bpm`, `beatSure` | How the strikes of the last seven seconds repeat, 60 to 190 a minute; beats are then predicted |
| Percussion | `hitLow`, `hitMid`, `hitHigh`, and an event for each | Sudden rises in three parts of the spectrum |
| Pitch | `chroma` (the notes now), `harmony` (the last few seconds), `note`, `home`, `noteSure`, `octaves`, `height` | All twelve pitch classes from the spectrum's peaks, less the overtones of lower notes, tuned to the recording |
| A song's own look | `signature` | The twelve notes over the piece so far |
| Intensity | `intensity`, `energy` | Loudness within this piece's own range, and how busy it is |
| Crescendo | `build`, event `crescendo` | It keeps getting louder for nine seconds or more, and not in one step |
| Drop | `surge`, event `drop` | Suddenly much louder than the last few seconds |
| Transitions | `section`, `sectionAge`, event `section` | The last 2.5 seconds are unlike the ten before; it waits for the next beat. At least 9 seconds apart. If nothing changes for 48 seconds the scenery moves on by itself |
| Silence | `calm`, `active`, events `start` and `silence` | Two seconds without sound; everything eases back to a world's own movement |

This is not transcription. In a full mix the leading note is an impression, and `noteSure` says
how good a one: drums and noise bring it to nothing, and an effect that uses colour should
weigh it. `beatSure` does the same for tempo. While no tempo is known, `beat` follows single
strikes in the low end.

Two spectra are read: a quick one of 2,048 samples each frame for timing, and a careful one of
8,192 about twenty times a second, because close notes can only be told apart over a longer
stretch of sound.

**Colours.** `PITCH_HUES` gives each note its hue: the rainbow in semitone steps from C = red.
Another chart replaces it there and nowhere else. A world's `Palette` gathers the hues round its
own colour without ever changing their order.

## Declaring an effect

```ts
export const SPORE_PUFF = defineEffect({
  id: 'spore-puff', label: 'Mushrooms puff spores', follows: 'Kick drums.',
  channels: { size: { mix: { low: 0.8, intensity: 0.2 }, rest: 0.2, peak: 1, up: 50, down: 400 } },
  fires: { on: ['hit-low'], gapMs: 300, when: { low: 0.4 } },
  cost: { draws: 1, triangles: 200, particles: 64 },
})
const away = rack.mount(SPORE_PUFF, ({ values, fired, sound }) => { /* draw */ })
```

The rack eases each channel, applies the person's own strength, bass response and reduced flashing,
hands the rest of their settings to every effect (`profile.settings`), holds bursts apart, and adds up the cost of everything mounted, for a world's Quest 2 budget. `mount` returns
the function that takes the effect away.

## Safety

- `beat` leaves the engine already inside the limit of three flashes a second.
- An effect that fills the view says `fullField: true`. It may follow only slow signals and the
  limited beat, and each channel may swing 20% at most unless it is marked as changing no light. Declared on anything that could flash,
  it refuses to load.
- A colour that fills the view travels at most 150 degrees of the colour circle a second.
- Reduced flashing takes beats, strikes and drops out of `frame.sound` and lets the bands only swell,
  so read the sound from the frame. Things that dance can still follow `beatPhase` and `bpm`.
- Reduced effects, or sky effects off, bring every effect to rest.

## What it listens to, and what it never does

The music player, the jukebox, film and shared video sound, and the Band Stage. Each keeps its
one route to the speakers. A browser without `captureStream()` shows the calm world, and the Sky
and music page says why. Nothing heard is sent or kept.

Microphones are never a source. The Band Stage's microphone (`bandMic.ts`), the city's shout meter
(`cityActs.ts`) and the hero games' pitch listener (`packages/hero/nam/listen.ts`) measure a person,
to score them or to hear a shout, so they stay as they are. `bandAudio.ts` holds a tap, not an
analyser of its own: it is how the band's sound reaches the engine. Beat Breaker keeps its offline
analyser (`packages/cube-world/beatChart.ts`), because its charts and saved scores depend on it.

## Evidence

`test/resonance.test.ts` runs the engine on synthetic music with known notes, tempo and form.
On the seven Triangle Hero songs, plainly synthesised, the tempo is right 90 to 96% of the time in
five of them, 62% in the slow, free Spoonlight Sonata and almost never in The Long Rest, which
is mostly silence. The estimator before it managed 88% in one song and 0 to 47% in the others.
87 to 100% of its predicted beats fall within 75 ms of the written ones.

Not measured: commercial recordings, and a physical Quest 2 or 3 (frame time, and the delay from
sound to light).
