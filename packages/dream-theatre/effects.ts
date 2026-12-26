// The ways the Dream Theatre hears music and films (Conductor resonance-worlds t-021),
// declared for the Resonance Engine (docs/resonance-engine.md). `label` is what somebody
// watching sees and `follows` what in the sound does it; hearing.ts is what each one does.
// Most move what stands there already; what is drawn for them alone says so in its cost.
import { WORLD_PALETTES } from '../resonance/color.ts'
import { defineEffect } from '../resonance/effects.ts'
import { MAX_BRIGHTNESS_SWING } from '../resonance/flash.ts'

/** Footlights: amber, crimson and velvet, with a cool spotlight. */
export const DREAM_PALETTE = WORLD_PALETTES.theatre
const nothing = { draws: 0, triangles: 0, particles: 0 }

export const VELVET = defineEffect({
  id: 'dream-velvet', label: 'The velvet curtain draws open, and sways in its folds', follows: 'Something begins to play; then the low end.',
  channels: { open: { mix: { active: 1 }, up: 1500, down: 3500 }, sway: { mix: { low: 0.8, intensity: 0.2 }, up: 140, down: 700 } }, cost: nothing,
})
export const CLOUD_SEA = defineEffect({
  id: 'dream-cloud-sea', label: 'The sea of clouds rolls in long swells, and the opera boxes ride on it', follows: 'Sub-bass, the lowest there is.',
  channels: { swell: { mix: { sub: 0.9, bass: 0.25 }, up: 280, down: 1500 } }, cost: nothing,
})
export const SUNBURST = defineEffect({
  id: 'dream-sunburst', label: 'Twelve rays of the sunburst in the floor light up, each for its own note', follows: 'The notes sounding now.',
  channels: { glow: { mix: { active: 0.6, noteSure: 0.6 }, up: 120, down: 700 } }, cost: nothing,
})
export const FOOTLIGHTS = defineEffect({
  id: 'dream-footlights', label: 'The footlights glow in the colours of the chord, and their light climbs the curtain', follows: 'The harmony, held as long as a chord is.',
  channels: { glow: { mix: { active: 0.5, mid: 0.35, intensity: 0.4 }, up: 220, down: 1200 } }, cost: nothing,
})
export const HORN_HOOPS = defineEffect({
  id: 'dream-horn-hoops', label: 'The gramophone horns swell and blow hoops of light over the floor', follows: 'Each bass note and kick drum.',
  channels: { strength: { mix: { low: 0.65, intensity: 0.4 }, up: 40, down: 420 } }, fires: { on: ['hit-low'], gapMs: 420, when: { low: 0.3 } }, cost: { draws: 1, triangles: 1152, particles: 0 },
})
export const ORRERY_TURNS = defineEffect({
  id: 'dream-orrery', label: 'The six worlds of the chandelier go round their lamp in time', follows: 'The tempo, as soon as there is a sure one.',
  channels: { sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 }, glow: { mix: { mid: 0.6, intensity: 0.35 }, up: 260, down: 900 } }, cost: nothing,
})
export const PAPER_STARS = defineEffect({
  id: 'dream-paper-stars', label: 'The stars on their strings glitter', follows: 'Cymbals, strings and everything high.',
  channels: { spark: { mix: { treble: 0.7, hitHigh: 0.5 }, up: 20, down: 260 } }, cost: nothing,
})
export const MARQUEE_BULBS = defineEffect({
  id: 'dream-marquee-bulbs', label: 'Bulbs run along the edges of the painted clouds and round the arch', follows: 'The beat for their pace, voices and guitars for their light.',
  channels: { run: { mix: { mid: 0.7, intensity: 0.4 }, up: 200, down: 1000 } }, cost: nothing,
})
export const SCENE_SHIFT = defineEffect({
  id: 'dream-scene-shift', label: 'The painted clouds slide to and fro past one another, like a sea on a stage', follows: 'Everything in the middle, in time with the beat.',
  channels: { sway: { mix: { mid: 0.7, intensity: 0.35 }, up: 400, down: 1400 }, sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 } }, cost: nothing,
})
export const MOON_RISES = defineEffect({
  id: 'dream-moon', label: 'The paper moon is hauled up on her ropes, and opens an eye', follows: 'How big the music is; a long rise wakes her.',
  channels: { rise: { mix: { intensity: 1.05 }, up: 3000, down: 6000 }, wake: { mix: { build: 1.1, surge: 0.8 }, up: 500, down: 3500 } }, cost: nothing,
})
export const PAPER_CRANES = defineEffect({
  id: 'dream-cranes', label: 'Paper cranes circle the theatre, higher and lower with the tune', follows: 'The melody.',
  channels: { sure: { mix: { noteSure: 1.2, active: 0.2 }, up: 900, down: 3500 }, high: { mix: { height: 1 }, up: 1200, down: 1600 } }, cost: nothing,
})
export const ARCH_OPENS = defineEffect({
  id: 'dream-arch', label: 'The gilded arch comes apart, piece by piece, and settles again', follows: 'A long rise, for as long as it climbs, and the drop after it.',
  channels: { apart: { mix: { build: 0.8, surge: 0.9 }, up: 800, down: 2600 } }, cost: nothing,
})
export const PAPER_SHIP = defineEffect({
  id: 'dream-paper-ship', label: 'A paper ship sails across behind the arch, between the clouds', follows: 'A new part of the song.',
  channels: { lamps: { mix: { active: 0.6, intensity: 0.4 }, up: 900, down: 2400 } }, fires: { on: ['section'], gapMs: 26_000 }, cost: nothing,
})
export const COMETS = defineEffect({
  id: 'dream-comets', label: 'Comets fall over the clouds', follows: 'A drop, or the top of a crescendo.',
  channels: { tails: { mix: { energy: 1 }, up: 900, down: 2400 } }, fires: { on: ['drop', 'crescendo'], gapMs: 7000 }, cost: nothing,
})
export const NEEDLES = defineEffect({
  id: 'dream-needles', label: 'The needles of the hi-fi swing, its valves glow and its reels turn', follows: 'The low end on the left, everything in the middle on the right.',
  channels: { left: { mix: { low: 0.9 }, up: 60, down: 320 }, right: { mix: { mid: 0.9 }, up: 60, down: 320 }, valves: { mix: { energy: 0.8, active: 0.25 }, up: 500, down: 1800 } }, cost: nothing,
})
export const BOX_LAMPS = defineEffect({
  id: 'dream-box-lamps', label: 'Lamps in the opera boxes answer one another across the hall', follows: 'Snares, claps and struck chords.',
  channels: { lamp: { mix: { hitMid: 0.6, mid: 0.3 }, up: 60, down: 520 } }, fires: { on: ['hit-mid'], gapMs: 380 }, cost: nothing,
})
export const SONG_IN_THE_SKY = defineEffect({
  // A colour that eases (worldColor.ts), laid on so that the sky gets no lighter or darker by it.
  id: 'dream-song-in-the-sky', label: 'The evening takes on the colour of the song', follows: 'The harmony, slowly.',
  channels: { amount: { mix: { active: 0.6, noteSure: 0.8 }, up: 2200, down: 4000, light: false } }, fullField: true, cost: nothing,
})
export const EVENING_FALLS = defineEffect({
  // Slow both ways: this is an evening, not a lamp.
  id: 'dream-evening-falls', label: 'Night comes on over the hall, so that everything with a light of its own stands out', follows: 'That there is music, and how big it is.',
  channels: { dusk: { mix: { active: 1.3 }, up: 3500, down: 6000, light: false }, rim: { mix: { intensity: 0.8 }, peak: MAX_BRIGHTNESS_SWING, up: 900, down: 2400 } }, fullField: true, cost: nothing,
})
export const TOY_ORCHESTRA = defineEffect({
  id: 'dream-toy-orchestra', label: 'Seven wind-up toys play along, each with its own part of the music', follows: 'Bass for the bear, kick and snare for the badger, chords for the frog, the tune for the fox, cymbals for the hare, a drop or a new part for the toad; and the beat for the heron who conducts them.',
  channels: {
    bass: { mix: { low: 0.9 }, up: 60, down: 260 }, chord: { mix: { mid: 0.6, intensity: 0.4 }, up: 160, down: 600 }, tune: { mix: { noteSure: 1.2 }, up: 160, down: 700 }, hat: { mix: { treble: 0.8 }, up: 30, down: 220 },
    kick: { mix: { hitLow: 1 }, up: 0, down: 160 }, snare: { mix: { hitMid: 1 }, up: 0, down: 160 }, shine: { mix: { hitHigh: 1 }, up: 0, down: 160 }, fanfare: { mix: { surge: 1 }, up: 60, down: 1400 }, beat: { mix: { beat: 1 }, up: 40, down: 300 }, awake: { mix: { active: 1 }, up: 700, down: 1800 },
  }, fires: { on: ['section', 'drop', 'crescendo'], gapMs: 5000 }, cost: { draws: 1, triangles: 22_000, particles: 0 },
})
export const CONFETTI = defineEffect({
  id: 'dream-confetti', label: 'A cannon at one end of the stage throws confetti, and then the one at the other', follows: 'Snares, claps and struck chords; both at once for a drop.',
  channels: { strength: { mix: { hitMid: 0.4, intensity: 0.75 }, up: 0, down: 500 } }, fires: { on: ['hit-mid', 'drop', 'crescendo'], gapMs: 900, when: { intensity: 0.35 } }, cost: { draws: 1, triangles: 1700, particles: 850 },
})
export const PAPER_TOWN = defineEffect({
  id: 'dream-paper-town', label: 'A paper town on the clouds lights its windows, street by street, like a graph', follows: 'Low notes at one end of the town and high ones at the other.',
  channels: { lights: { mix: { active: 0.7, energy: 0.5 }, up: 300, down: 1500 } }, cost: { draws: 1, triangles: 7000, particles: 0 },
})
export const STRINGS_OF_LIGHT = defineEffect({
  id: 'dream-strings-of-light', label: 'Twelve strings of bulbs overhead and the roses on the rail light and open, each for its own note', follows: 'The chord.',
  channels: { glow: { mix: { active: 0.5, mid: 0.4, intensity: 0.5 }, up: 120, down: 900 } }, cost: { draws: 3, triangles: 25_000, particles: 0 },
})
export const SEARCHLIGHTS = defineEffect({
  id: 'dream-searchlights', label: 'Four great lamps sweep the evening, and swell', follows: 'The beat for their pace, the kick drum for their light.',
  channels: { glow: { mix: { low: 0.55, intensity: 0.55 }, up: 90, down: 700 }, sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 } }, cost: { draws: 1, triangles: 64, particles: 0 },
})
export const PAPER_WHALE = defineEffect({
  id: 'dream-paper-whale', label: 'A paper whale swims round the hall, and its twelve lamps light one by one', follows: 'The melody, note by note.',
  channels: { glow: { mix: { noteSure: 1.2, active: 0.2 }, up: 300, down: 1600 } }, cost: { draws: 1, triangles: 3200, particles: 0 },
})
export const DREAM_EFFECTS = [SONG_IN_THE_SKY, VELVET, CLOUD_SEA, SUNBURST, FOOTLIGHTS, HORN_HOOPS, ORRERY_TURNS, PAPER_STARS, MARQUEE_BULBS, SCENE_SHIFT, MOON_RISES, PAPER_CRANES, ARCH_OPENS, PAPER_SHIP, COMETS, NEEDLES, BOX_LAMPS, EVENING_FALLS, TOY_ORCHESTRA, CONFETTI, PAPER_TOWN, STRINGS_OF_LIGHT, SEARCHLIGHTS, PAPER_WHALE] as const
