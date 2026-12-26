# The Resonance Engine (Conductor resonance-worlds t-002)

One listener for every world. It turns whatever is playing into plain signals, and a
registry of effects says, in data, what follows them. The skies, room light, glowing trim
and floor ripples of [dynamic skies](dynamic-sky.md) run on it. A new world adds effects;
nothing in a world listens to the music by itself, and there is no second analyser. The first of the
music worlds on it is the [Abyssal Symphony](abyssal-symphony.md).

| Part | Where |
| --- | --- |
| What is playing, and reading its spectra | `apps/client/src/roomEars.ts` |
| The engine: spectra in, signals out. Pure, tested in node | `packages/resonance/engine.ts`, with `spectrum.ts`, `tempo.ts`, `pitch.ts` |
| Notes to colours, note shapes, and world palettes | `packages/resonance/color.ts` |
| A world's colours in motion: the chord, its mix, and the song's own look | `packages/resonance/worldColor.ts` |
| The song's flower, a flat ring of light | `packages/resonance/flower.ts` |
| The flash limit | `packages/resonance/flash.ts` |
| Declaring and running effects | `packages/resonance/effects.ts` |
| Rare events: moments in the music, lots, cooldowns and how often ([how](rare-events.md)) | `packages/resonance/rare.ts`, `rareCalendar.ts`, `rarity.ts` |
| How fast each world is, and what to turn down ([the speed test](music-speed-test.md)) | `packages/resonance/worldSpeed.ts`, `speedSpots.ts`, `speedSong.ts`, `worldStart.ts` |
| Effects any room can use | `packages/resonance/roomEffects.ts` |
| Those effects at work in the rooms | `apps/client/src/roomResonance.ts` |
| What hands and bodies do, and the light they make | `packages/resonance/motion.ts`, [hands and bodies](motion-magic.md) |
| The sisters' dancing, one effect on the same rack ([how](sisters-dance.md)) | `packages/choreography`, `apps/client/src/sistersDance.ts` |
| Presets and a person's own settings for each world | `packages/resonance/profiles.ts`, [effect profiles](effect-profiles.md) |
| What the music does overhead, and things in the air to bat about ([the sky show](sky-show.md)) | `packages/resonance/skyShow.ts`, `skyStyles.ts`, `skyFigures.ts`, `floaters.ts`; drawn by `apps/client/src/skyShow.ts`, `floaterMesh.ts` |
| Screens for films, concerts and album covers in the worlds | [theatre screens](theatre-screens.md) |

## What it hears

| In the music | Signal | How |
| --- | --- | --- |
| Sub-bass (24 to 60 Hz), bass (60 to 160) | `sub`, `bass`; `low` for both together | `low` is the quick one; the pair arrive about a tenth of a second later |
| Midrange (160 to 2,500 Hz), treble (to 10 kHz) | `mid`, `treble` | Each between the quietest and the loudest it has been over the last five seconds or so, on top of a little that stays for as long as it sounds at all. A quiet recording moves as much as a loud one, and a record mastered to be loud moves too, though it never leaves the top tenth of the scale |
| Beat and tempo | `beat`, `beatPhase`, `beatCount`, `bpm`, `beatSure` | How the strikes of the last seven seconds repeat, 60 to 190 a minute; beats are then predicted |
| Percussion | `hitLow`, `hitMid`, `hitHigh`, and an event for each | Sudden rises in three parts of the spectrum |
| Pitch | `chroma` (the notes now), `harmony` (the last few seconds), `note`, `home`, `noteSure`, `octaves`, `height` | All twelve pitch classes from the spectrum's peaks, less the overtones of lower notes, tuned to the recording |
| A song's own look | `signature`, `signatureSure` | The twelve notes over the piece so far, and how settled that is; a piece heard before, while the page is open, goes on from where it was |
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

## Colours (resonance-worlds t-007)

`PITCH_HUES` gives each note its hue: the rainbow in semitone steps from C = red. Another chart
replaces it there and nowhere else.

A world's `Palette` gathers those hues round its own colour without ever changing their order:
`WORLD_PALETTES` holds `rainbow` (the rooms today), `abyssal`, `faerie`, `neon` and `theatre`. In
every one of them any two notes stay at least 0.05 apart in OKLab, two to three times the least an
eye tells apart, low, middle or high. Low notes are deep, high ones bright; `noteSize` makes their
marks broad or fine.

```ts
const color = new WorldColor('abyssal')
color.setPalette(paletteFor(profile.settings, WORLD_PALETTES.abyssal))   // the world's, or the one somebody chose
color.update(resonance.sound, deltaMs, profile.reacting)   // once a frame
```

| It gives | What it is | For |
| --- | --- | --- |
| `mix` | The chord as one light | Water, fog, large lights |
| `voices` | Up to three notes of the chord, each with its `share`; a voice keeps its note while it sounds | Three groups of anything |
| `notes`, `note(pitch)` | How strongly each of the twelve sounds, and its colour at this height | Things that belong to one note |
| `look` | The song: three `colors` with their `shares`, twelve `petals`, and how `sure` it is | Anything that should stay the same all song long |

With no music, everything rests in the world's own colour.

**A song's look** is made of its twelve notes over the whole piece, so it takes shape in the first
half minute and then hardly moves. It is the same each time the song is played. While the page is
open the engine remembers the last 64 pieces, so a song heard again opens in its colours. That
memory is never stored or sent.

**Shapes say it too**, for anybody who cannot tell the colours apart. `noteShape` gives each note a
place on a clock, C at the top and a semitone an hour, and a figure: two to seven round lobes from
C to F, as many sharp points from F sharp to B. `songOutline` is the song's flower, twelve petals
as long as its notes are common. The floor ripples in the rooms are that flower, C towards +z, with a wide
bright petal for each note sounding.

**No colour can flash.** `mix`, `voices` and `look` are `SteadyColor`s: each eases straight to a goal
that may change once in 340 ms at most, and a flash takes two changes. So they may fill the view.
One note's own level starts to rise three times a second at most. A test plays random notes, songs
and heights as often as every frame and counts flashes the way WCAG 2.2 does, saturated red included.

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
  so read the sound from the frame, and movement from `frame.motion`. Things that dance can still follow `beatPhase` and `bpm`.
- Reduced effects, or sky effects off, bring every effect to rest. With reduced effects one marked `whenReduced` goes on hearing, for a calmer version of its own:
  only [rare events](rare-events.md) are.

## What it listens to, and what it never does

The [music player](music-player.md), film and shared video sound, and the Band Stage. Each keeps its
one route to the speakers. A browser without `captureStream()` shows the calm world, and the Sky
and music page says why. Nothing heard is sent or kept. When people [listen together](visiting-together.md), the time at which a part of the song
begins is sent, and nothing else that was heard.

Movement is no sound: [hands and bodies](motion-magic.md) come to the same effects beside it, as `frame.motion`.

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

`test/resonance-color.test.ts` plays fifteen pieces: the seven Triangle Hero songs and eight old
tunes, among them pairs in the same key. Each played again, at a third of the volume, comes out less
than half as far from itself as the two most alike pieces are from each other.

Not measured: commercial recordings, and a physical Quest 2 or 3 (frame time, and the delay from
sound to light).
