// The first ways the sanctuary hears music, declared for the Resonance Engine
// (docs/resonance-engine.md). They light and move what is there already, so they add no
// drawing of their own. The rest of the twelve are Conductor resonance-worlds t-010.
import { defineEffect } from '../resonance/effects.ts'
import type { Palette } from '../resonance/color.ts'

/** Every note's own colour, gathered a little toward the blue of deep water. */
export const ABYSS_PALETTE: Palette = { center: 205, pull: 0.42, saturation: 0.62, value: 1 }
const nothing = { draws: 0, triangles: 0, particles: 0 }

export const DEEP_SWELL = defineEffect({
  id: 'abyss-deep-swell', label: 'Kelp, corals and drifting light lean over in one long swell', follows: 'Sub-bass and bass.',
  channels: { swell: { mix: { sub: 0.7, bass: 0.35 }, up: 260, down: 1400 } }, cost: nothing,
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
  id: 'abyss-coral-chords', label: 'The gardens glow in the colours of the chord', follows: 'The harmony of the last few seconds.',
  channels: { glow: { mix: { active: 0.4, mid: 0.4, intensity: 0.4 }, up: 200, down: 1200 } }, cost: nothing,
})
export const PLANKTON_SPARKS = defineEffect({
  id: 'abyss-plankton-sparks', label: 'Plankton glitters', follows: 'Cymbals, strings and everything high.',
  channels: { spark: { mix: { treble: 0.7, hitHigh: 0.5 }, up: 20, down: 260 } }, cost: nothing,
})
