import { defineEffect } from '../resonance/effects.ts'

/** The dancing as the rack knows it: what it follows, and that it draws nothing the sisters did not already. */
export const SISTERS_DANCE = defineEffect({
  id: 'sisters-dance', label: 'Serendipity and Sabrina dance',
  follows: 'The tempo and the bar; new moves with each new part of the song, a rise lifts them, a drop sets them off.',
  channels: {}, cost: { draws: 0, triangles: 0, particles: 0 },
})
