// The ways the glen hears music (Conductor resonance-worlds t-016), declared for the Resonance
// Engine (docs/resonance-engine.md): `label` is what somebody watching sees, `follows` what in
// the music does it. hearing.ts is what each one does; hands (hands.ts) and the rare events
// (wonders.ts) bring their own.
import { WORLD_PALETTES } from '../resonance/color.ts'
import { defineEffect } from '../resonance/effects.ts'
import { MAX_BRIGHTNESS_SWING } from '../resonance/flash.ts'

/** Every note's own colour, gathered a little toward the gold and green of a wood in the evening. */
export const GLEN_PALETTE = WORLD_PALETTES.faerie
const nothing = { draws: 0, triangles: 0, particles: 0 }
/** Clouds of spores that can be in the air at once, the specks in one, and the last two of them, which are for hands. */
export const CLOUDS = 8, CLOUD_SPECKS = 34, HAND_CLOUDS = 2

export const BLOOM = defineEffect({
  id: 'faerie-bloom', label: 'Bellflowers open, each for one note, and shine from inside', follows: 'The melody and the chord under it.',
  channels: { open: { mix: { active: 0.55, noteSure: 0.6 }, up: 160, down: 900 } }, cost: nothing,
})
export const MUSHROOM_RUN = defineEffect({
  id: 'faerie-mushroom-run', label: 'A light runs along the trail of twelve mushrooms, cap by cap, from the last note to the new one', follows: 'The leading note, in steps of a semitone.',
  channels: { glow: { mix: { active: 0.5, noteSure: 0.7 }, up: 90, down: 700 } }, fires: { on: ['note'], gapMs: 180, when: { noteSure: 0.15 } }, cost: nothing,
})
export const FAIRY_DANCE = defineEffect({
  id: 'faerie-dance', label: 'Fairies dance in and out between the trees: a ring, a chain or a spiral', follows: 'Everything high, in time with the beat; a new figure for each part of the song.',
  channels: { sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 }, lively: { mix: { treble: 0.75, intensity: 0.4 }, up: 500, down: 1500 } }, fires: { on: ['section'], gapMs: 8000 }, cost: { draws: 1, triangles: 16 * 296, particles: 16 },
})
export const SPORES = defineEffect({
  id: 'faerie-spores', label: 'A puffball lets a cloud of glowing spores go', follows: 'Snares, claps and struck chords, left and right by turns.',
  channels: { size: { mix: { hitMid: 0.5, intensity: 0.6 }, up: 0, down: 400 } }, fires: { on: ['hit-mid'], gapMs: 340 }, cost: { draws: 0, triangles: CLOUDS * CLOUD_SPECKS * 2, particles: CLOUDS * CLOUD_SPECKS },
})
export const TREES_WAKE = defineEffect({
  id: 'faerie-trees-wake', label: 'Light climbs the veins of the great trees, and the Ancient Oak opens its eyes', follows: 'A long rise in the music, for as long as it climbs; at the top it looks at you.',
  channels: { climb: { mix: { build: 1, intensity: 0.12 }, up: 900, down: 3200 } }, fires: { on: ['crescendo'], gapMs: 12000 }, cost: nothing,
})
export const FERNS_UNFURL = defineEffect({
  id: 'faerie-ferns-unfurl', label: 'Ferns unroll, and lean from side to side', follows: 'Voices, guitars and everything in the middle.',
  channels: { open: { mix: { mid: 0.8, intensity: 0.4 }, up: 700, down: 2600 } }, cost: nothing,
})
export const LEAVES_LISTEN = defineEffect({
  id: 'faerie-leaves-listen', label: 'A band of light goes up and down through the leaves', follows: 'How high the melody lies.',
  channels: { glow: { mix: { active: 0.5, noteSure: 0.5, mid: 0.2 }, up: 400, down: 1500 } }, cost: nothing,
})
export const POOL_RINGS = defineEffect({
  id: 'faerie-pool-rings', label: 'Rings spread over the pool and break up the moon in it', follows: 'Each bass note and kick drum.',
  channels: { strength: { mix: { low: 0.65, intensity: 0.4 }, up: 40, down: 500 } }, fires: { on: ['hit-low'], gapMs: 400, when: { low: 0.25 } }, cost: nothing,
})
export const MIST_BREATHES = defineEffect({
  id: 'faerie-mist-breathes', label: 'Mist rises between the trees and takes on the colour of the song', follows: 'The harmony, and how full the music is over the last seconds.',
  channels: { amount: { mix: { energy: 0.8, active: 0.3 }, up: 1800, down: 4000 } }, cost: { draws: 0, triangles: 28, particles: 14 },
})
export const RUNES_LIGHT = defineEffect({
  id: 'faerie-runes-light', label: 'The altar\'s twelve runes and the lanterns on their vines light up, one for each note', follows: 'The notes sounding now.',
  channels: { glow: { mix: { active: 0.6, noteSure: 0.6 }, up: 100, down: 650 } }, cost: nothing,
})
export const STONES_STEP = defineEffect({
  id: 'faerie-stones-step', label: 'Light steps from stone to stone, away from the altar', follows: 'The beat, as soon as there is a sure one.',
  channels: { glow: { mix: { beatSure: 0.7, low: 0.35 }, up: 300, down: 900 } }, cost: nothing,
})
export const GRASS_WAVES = defineEffect({
  id: 'faerie-grass-waves', label: 'A wave goes out through the grass and the flowers nod as it passes', follows: 'Sub-bass, and the first beat of every bar.',
  channels: { strength: { mix: { sub: 0.6, bass: 0.3, intensity: 0.25 }, up: 60, down: 700 } }, fires: { on: ['beat'], gapMs: 1500 }, cost: nothing,
})
export const FIREFLIES = defineEffect({
  id: 'faerie-fireflies', label: 'Fireflies glitter', follows: 'Cymbals, strings and everything high.',
  channels: { spark: { mix: { treble: 0.7, hitHigh: 0.5 }, up: 20, down: 260 } }, cost: { draws: 1, triangles: 1400, particles: 700 },
})
export const PETALS_FALL = defineEffect({
  id: 'faerie-petals-fall', label: 'The blossom lets go all at once, and petals come down over the whole glen', follows: 'A drop.',
  channels: { strength: { mix: { surge: 1 }, up: 0, down: 900 } }, fires: { on: ['drop'], gapMs: 6000 }, cost: { draws: 0, triangles: 320, particles: 160 },
})
export const MOONLIGHT = defineEffect({
  id: 'faerie-moonlight', label: 'The shafts of moonlight widen, and draw in again', follows: 'How big the music is.',
  channels: { wide: { mix: { intensity: 1.1 }, up: 900, down: 2400, light: false }, bright: { mix: { energy: 1 }, peak: MAX_BRIGHTNESS_SWING, up: 900, down: 2400 } }, fullField: true, cost: nothing,
})
export const GLEN_AT_REST = defineEffect({
  id: 'faerie-at-rest', label: 'The glen goes back to its own evening: buds close, one slow light goes round the runes, and the oak sleeps', follows: 'Silence.',
  channels: { awake: { mix: { active: 1 }, up: 1500, down: 4500 } }, cost: nothing,
})
// ---- And six that say one part of the music each, so plainly that nobody has to look for it (t-030).
export const KICK_RINGS = defineEffect({
  id: 'faerie-kick-rings', label: 'A ring of light runs out through the moss, and the great toadstools bounce', follows: 'Every kick drum.',
  channels: { strength: { mix: { low: 0.6, intensity: 0.5 }, up: 20, down: 420 } }, fires: { on: ['hit-low'], gapMs: 430, when: { low: 0.2 } }, cost: { draws: 1, triangles: 9 * 440, particles: 0 },
})
export const SPIRES_CLIMB = defineEffect({
  id: 'faerie-spires-climb', label: 'Foxgloves light up from the foot, each as high as its note is loud', follows: 'The notes of the chord, like a graph of them.',
  channels: { much: { mix: { active: 0.6, mid: 0.35, intensity: 0.3 }, up: 200, down: 900 } }, cost: { draws: 5, triangles: 9000, particles: 0 },
})
export const TREES_SING = defineEffect({
  id: 'faerie-trees-sing', label: 'Every great tree has a note, and light stands in its bark and its leaves as high as that note', follows: 'The chord that is held, and how full it is.',
  channels: { much: { mix: { active: 0.45, energy: 0.5, mid: 0.25 }, up: 500, down: 1500 } }, cost: nothing,
})
export const VINES_RUN = defineEffect({
  id: 'faerie-vines-run', label: 'Light runs down the blossom that hangs from the branches', follows: 'Each new note of the melody, down the strands of that note.',
  channels: { much: { mix: { noteSure: 0.7, intensity: 0.4 }, up: 60, down: 700 } }, fires: { on: ['note'], gapMs: 160, when: { noteSure: 0.12 } }, cost: { draws: 3, triangles: 3800, particles: 0 },
})
export const DEW = defineEffect({
  id: 'faerie-dew', label: 'Dew glitters all over the moss', follows: 'Hi-hats, shakers and everything that is brushed.',
  channels: { glint: { mix: { hitHigh: 0.7, treble: 0.5 }, up: 15, down: 200 } }, cost: nothing,
})
export const FROGS_SING = defineEffect({
  id: 'faerie-frogs-sing', label: 'The frogs on the pool puff up their throats and hum', follows: 'The bass line.',
  channels: { swell: { mix: { bass: 0.8, low: 0.4 }, up: 60, down: 260 } }, cost: { draws: 1, triangles: 2500, particles: 0 },
})
export const GLEN_EFFECTS = [BLOOM, MUSHROOM_RUN, FAIRY_DANCE, SPORES, TREES_WAKE, FERNS_UNFURL, LEAVES_LISTEN, POOL_RINGS, MIST_BREATHES, RUNES_LIGHT, STONES_STEP, GRASS_WAVES, FIREFLIES, PETALS_FALL, MOONLIGHT, GLEN_AT_REST, KICK_RINGS, SPIRES_CLIMB, TREES_SING, VINES_RUN, DEW, FROGS_SING] as const
