// The music, for the items in somebody's hands (Conductor resonance-worlds/t-031): one
// effect on the Resonance Engine's own rack, so that how strong everything is, reduced
// flashing and reduced effects are the visitor's own here as everywhere.
import { defineEffect } from '../../../packages/resonance/index.ts'
import type { EffectRack, WorldColor } from '../../../packages/resonance/index.ts'
import { IDLE, quiet } from '../../../packages/toys/song.ts'
import type { PartySong } from '../../../packages/toys/song.ts'

export const PARTY_ITEMS = defineEffect({
  id: 'party-items', label: 'What you hold answers the song', follows: 'Sparks the cymbals, paint and squares their own notes, fire the bass, confetti the drop.',
  channels: {
    on: { mix: { active: 1 }, up: 600, down: 1500 },
    low: { mix: { low: 0.8, hitLow: 0.3 }, up: 40, down: 380 }, mid: { mix: { mid: 1 }, up: 80, down: 420 }, high: { mix: { treble: 0.7, hitHigh: 0.5 }, up: 25, down: 260 },
    big: { mix: { intensity: 0.9, build: 0.2, surge: 0.3 }, up: 200, down: 900 },
  },
  fires: { on: ['drop', 'section', 'crescendo'], gapMs: 4000 },
  // Drawn by the items while they are out, and by no world.
  cost: { draws: 0, triangles: 0, particles: 0 },
})
export function hearSong(rack: EffectRack, colors: WorldColor): PartySong {
  const song = quiet()
  let phase = 0
  rack.mount(PARTY_ITEMS, ({ values, fired, sound, profile, deltaMs }) => {
    const seconds = deltaMs / 1000, known = sound.bpm && sound.beatSure > 0.3 ? sound.bpm : null
    Object.assign(song, { on: values.on, low: values.low, mid: values.mid, high: values.high, big: values.big, bpm: known, harmony: sound.harmony, notes: colors.notes, moment: fired, soft: profile.settings.soft, still: !!profile.reduced })
    // It goes on evenly, and leans until it turns when the beat does.
    let by = seconds * (known ? known / 60 : IDLE)
    if (known) { const off = ((sound.beatPhase - (phase % 1) + 1.5) % 1) - 0.5; by = Math.max(0, by + off * Math.min(1, seconds * 4)) }
    phase += by; song.beats = phase
  })
  return song
}
