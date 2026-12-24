// The effects Holodeck had before the Resonance Engine (Conductor holodeck
// t-105), declared for it. Any world can mount them; new worlds add their own
// lists beside this one.
import { defineEffect } from './effects.ts'
import { MAX_BRIGHTNESS_SWING } from './flash.ts'
import { FLOWER_TRIANGLES } from './flower.ts'

export const LIVING_SKY = defineEffect({
  id: 'living-sky', label: 'The sky moves and takes the colour of the music',
  follows: 'Bass, mids, treble and beats move the pattern; the chord and the song\'s own colours fill it; a new section changes it.',
  channels: { brightness: { mix: { beat: 0.7, energy: 0.3 }, peak: MAX_BRIGHTNESS_SWING } },
  fullField: true, cost: { draws: 1, triangles: 2304, particles: 0 },
})
/** Lights follow the same capped swing as the sky, at half its size. */
export const ROOM_LIGHT = defineEffect({
  id: 'room-light', label: 'The room brightens a little on the beat', follows: 'Beats and slow loudness.',
  channels: { brightness: { mix: { beat: 0.7, energy: 0.3 }, peak: MAX_BRIGHTNESS_SWING / 2 } },
  fullField: true, cost: { draws: 0, triangles: 0, particles: 0 },
})
export const GLOWING_TRIM = defineEffect({
  id: 'glowing-trim', label: 'Glowing trim swells', follows: 'Beats and bass.',
  channels: { glow: { mix: { beat: 0.75, low: 0.35 } } },
  cost: { draws: 0, triangles: 0, particles: 0 },
})
export const FLOOR_RIPPLES = defineEffect({
  id: 'floor-ripples', label: 'Flowers of light spread over the floor', follows: 'Beats, in the shape of the song, with a bright petal for each note sounding.',
  channels: {}, fires: { on: ['beat'] },
  cost: { draws: 3, triangles: 3 * FLOWER_TRIANGLES, particles: 0 },
})
