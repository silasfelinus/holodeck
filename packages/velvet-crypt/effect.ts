import { defineEffect } from '../resonance/effects.ts'

/** The house lights and the two on stage, as the rack knows them. Their light fills the view, so it follows only what cannot flash. */
export const VELVET_CRYPT = defineEffect({
  id: 'velvet-crypt', label: 'The show at the Velvet Crypt', fullField: true,
  follows: 'They sing and dance to the tempo and the bar, with something of their own on a drop; the bulbs, the curtain and the beams breathe with the beat and how full the song is.',
  channels: {
    bulbs: { mix: { beat: 0.5, energy: 0.5 }, rest: 0.82, peak: 1, up: 90, down: 420 },
    curtain: { mix: { energy: 0.6, surge: 0.4 }, rest: 0.82, peak: 1, up: 300, down: 900 },
    beams: { mix: { energy: 0.6, beat: 0.25, surge: 0.35 }, rest: 0.26, peak: 0.44, up: 180, down: 700 },
    sparks: { mix: { energy: 0.7, active: 0.3 }, rest: 0.3, peak: 0.5, up: 400, down: 900 },
  },
  // The room is one mesh, and so are its curtain, its lights and the ball; so is each microphone and shadow; the rest is both sisters with their hair.
  cost: { draws: 38, triangles: 145000, particles: 0 },
})
