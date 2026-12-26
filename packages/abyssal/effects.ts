// The ways the ocean hears music (Conductor resonance-worlds t-010), declared for the
// Resonance Engine (docs/resonance-engine.md). `label` is what somebody watching sees and
// `follows` what in the music does it. They move and light what is there already, so none of
// them adds a drawing; hearing.ts is what each one does. Hands (t-011) and the rare
// events (wonders.ts) bring their own.
import { defineEffect } from '../resonance/effects.ts'
import { WORLD_PALETTES } from '../resonance/color.ts'
import { MAX_BRIGHTNESS_SWING } from '../resonance/flash.ts'

/** Every note's own colour, gathered a little toward the blue of deep water. */
export const ABYSS_PALETTE = WORLD_PALETTES.abyssal
const nothing = { draws: 0, triangles: 0, particles: 0 }
/** Eight puffs of twelve bubbles, waiting in the mesh of the plankton. */
export const PUFFS = 8, PUFF_BUBBLES = 12

export const DEEP_SWELL = defineEffect({
  id: 'abyss-deep-swell', label: 'Kelp, corals and drifting light lean over in one long swell', follows: 'Sub-bass, the lowest there is.',
  channels: { swell: { mix: { sub: 0.9, bass: 0.2 }, up: 260, down: 1400 } }, cost: nothing,
})
export const BASS_RIPPLES = defineEffect({
  id: 'abyss-bass-ripples', label: 'Rings of light run out over the sea floor from the shell, and lift what grows there as they pass', follows: 'Each bass note and kick drum.',
  channels: { strength: { mix: { low: 0.65, intensity: 0.4 }, up: 40, down: 500 } }, fires: { on: ['hit-low'], gapMs: 420, when: { low: 0.3 } }, cost: nothing,
})
export const GARDEN_DANCE = defineEffect({
  id: 'abyss-garden-dance', label: 'The gardens dance from side to side', follows: 'Voices, guitars and everything in the middle, in time with the beat.',
  channels: { sure: { mix: { beatSure: 1 }, up: 1200, down: 2000 }, sway: { mix: { mid: 0.8, intensity: 0.25 }, up: 220, down: 800 } }, cost: nothing,
})
export const JELLYFISH_KEEP_TIME = defineEffect({
  id: 'abyss-jellyfish-keep-time', label: 'Jellyfish beat their bells in time and light up', follows: 'The beat, as soon as there is a sure one.',
  channels: { sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 }, glow: { mix: { beat: 0.75, intensity: 0.25 }, up: 30, down: 320 } }, cost: nothing,
})
export const TWELVE_PILLARS = defineEffect({
  id: 'abyss-twelve-pillars', label: 'Each of the twelve pillars lights up for its own note, and so does its pipe of the organ', follows: 'The notes sounding now.',
  channels: { glow: { mix: { active: 0.6, noteSure: 0.6 }, up: 120, down: 700 } }, cost: nothing,
})
export const CORAL_CHORDS = defineEffect({
  id: 'abyss-coral-chords', label: 'Corals light up all over the gardens, each for one note and in its colour', follows: 'The notes being played, held as long as a chord is.',
  channels: { glow: { mix: { active: 0.5, mid: 0.35, intensity: 0.4 }, up: 200, down: 1200 } }, cost: nothing,
})
export const PLANKTON_SPARKS = defineEffect({
  id: 'abyss-plankton-sparks', label: 'Plankton glitters, and the tips of the corals with it', follows: 'Cymbals, strings and everything high.',
  channels: { spark: { mix: { treble: 0.7, hitHigh: 0.5 }, up: 20, down: 260 } }, cost: nothing,
})
export const SCHOOL_FIGURES = defineEffect({
  id: 'abyss-school-figures', label: 'Schools of fish swim figures: a ring, a ball, a spiral, a star, an eight, or a ribbon that rises and falls with the tune', follows: 'The melody. Its leading note chooses the figure and the colour, one school after another.',
  channels: { sure: { mix: { noteSure: 1.6 }, up: 700, down: 3500 } }, fires: { on: ['note'], gapMs: 2400, when: { noteSure: 0.2 } }, cost: nothing,
})
export const MANTAS_IN_TIME = defineEffect({
  id: 'abyss-mantas-in-time', label: 'Manta rays beat their wings once in four beats, light along the edge, and loop the loop', follows: 'The tempo, and a loop for each new part of the song.',
  channels: { sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 }, power: { mix: { intensity: 0.7, bass: 0.35 }, up: 500, down: 1500 } }, fires: { on: ['section'], gapMs: 9000 }, cost: nothing,
})
export const RUINS_BY_SECTION = defineEffect({
  id: 'abyss-ruins-by-section', label: 'Light wakes in the seams of one ruin and moves on to the next: the hall, the arch, the organ or the temple', follows: 'The parts of the song: a verse, a chorus, a break.',
  channels: { glow: { mix: { active: 0.6, intensity: 0.5 }, up: 1400, down: 2600 } }, fires: { on: ['section'] }, cost: nothing,
})
export const DRUM_BUBBLES = defineEffect({
  id: 'abyss-drum-bubbles', label: 'Bubbles leave the feet of two pillars, one left and one right, and the squid overhead jet off', follows: 'Snares, claps and struck chords.',
  channels: { size: { mix: { hitMid: 0.5, intensity: 0.6 }, up: 0, down: 400 } }, fires: { on: ['hit-mid'], gapMs: 380 }, cost: { draws: 0, triangles: PUFFS * PUFF_BUBBLES * 2, particles: PUFFS * PUFF_BUBBLES },
})
export const RISING_PLANKTON = defineEffect({
  id: 'abyss-rising-plankton', label: 'All the plankton streams upward and grows brighter', follows: 'A long rise in the music, for as long as it climbs.',
  channels: { climb: { mix: { build: 1 }, up: 700, down: 1800 } }, cost: nothing,
})
export const DROP_WAVE = defineEffect({
  id: 'abyss-drop-wave', label: 'A great ball of light bursts from the shell through the water, and the fish scatter before it', follows: 'A drop.',
  channels: { strength: { mix: { surge: 1 }, up: 0, down: 700 } }, fires: { on: ['drop'], gapMs: 4000 }, cost: nothing,
})
export const SONG_IN_THE_WATER = defineEffect({
  // A colour that eases (worldColor.ts), laid on so that the water gets no lighter or darker by it.
  id: 'abyss-song-in-the-water', label: 'The far water takes on the colour of the song', follows: 'The harmony, slowly.',
  channels: { amount: { mix: { active: 0.6, noteSure: 0.8 }, up: 2200, down: 4000, light: false } }, fullField: true, cost: nothing,
})
export const DAYLIGHT_OPENS = defineEffect({
  id: 'abyss-daylight-opens', label: 'The shafts of daylight open wide, and draw in again', follows: 'How big the music is.',
  channels: { wide: { mix: { intensity: 1.1 }, up: 900, down: 2400, light: false }, bright: { mix: { energy: 1 }, peak: MAX_BRIGHTNESS_SWING, up: 900, down: 2400 } }, fullField: true, cost: nothing,
})
export const LIGHTS_OUT = defineEffect({
  // Slow both ways: this is an evening, not a lamp.
  id: 'abyss-lights-out', label: 'The day draws in and what glows comes out; the skin of the water takes the colour of the song', follows: 'That there is music, and how big it is.',
  channels: { dusk: { mix: { active: 1.3 }, up: 3500, down: 6000, light: false }, surface: { mix: { beat: 0.6, intensity: 0.5 }, peak: MAX_BRIGHTNESS_SWING, up: 260, down: 900 } }, fullField: true, cost: nothing,
})
export const SEA_AT_REST = defineEffect({
  id: 'abyss-sea-at-rest', label: 'The sea comes to rest: one slow light goes round the pillars, everything breathes together, and the fish string out in long lines', follows: 'Silence.',
  // How awake the sea is; what is left of it is rest, which is all there is for somebody with effects off.
  channels: { awake: { mix: { active: 1 }, up: 1500, down: 4500 } }, cost: nothing,
})
export const OCEAN_EFFECTS = [SONG_IN_THE_WATER, DEEP_SWELL, BASS_RIPPLES, GARDEN_DANCE, JELLYFISH_KEEP_TIME, TWELVE_PILLARS, CORAL_CHORDS, PLANKTON_SPARKS, SCHOOL_FIGURES, MANTAS_IN_TIME, RUINS_BY_SECTION, DRUM_BUBBLES, RISING_PLANKTON, DROP_WAVE, DAYLIGHT_OPENS, LIGHTS_OUT, SEA_AT_REST] as const
