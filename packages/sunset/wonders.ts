// The beach's rare events (Conductor resonance-worlds t-033). When each comes is the director's
// (packages/resonance/rare.ts); how much there is of it, at any second, is here in plain numbers,
// and sunsetShaders.ts draws it.
import { defineEffect } from '../resonance/effects.ts'
import type { EffectRack } from '../resonance/effects.ts'
import { RareDirector, defineRare, rareWish } from '../resonance/rare.ts'
import type { RareCalendar } from '../resonance/rareCalendar.ts'
import { smooth } from '../space-couch/sculpt.ts'

export const GREEN_FLASH = defineRare({
  id: 'sunset-green-flash', label: 'The air goes green from the horizon up, and a second sun rises beside the first, as green as a traffic light, and thinks better of it',
  follows: 'A long rise to its top, or a drop.',
  moments: [{ on: ['crescendo', 'drop'], now: { least: { active: 0.8 }, seconds: 0 } }, { now: { least: { intensity: 0.7 }, seconds: 8 }, after: { most: { intensity: 0.42 }, least: { active: 0.9 }, seconds: 4, within: 16 } }],
  chance: 0.2, lasts: 52, cooldown: 1100,
})
export const NANA = defineRare({
  id: 'sunset-nana', label: 'Somebody\'s grandmother, as tall as the weather, walks along the horizon in a print dress, stops before the sun, and waves',
  follows: 'A hush with clear notes after something loud, or a long passage of notes with no beat.',
  moments: [{ now: { most: { intensity: 0.36 }, least: { active: 0.85, noteSure: 0.32 }, seconds: 5 }, after: { least: { intensity: 0.55 }, seconds: 8, within: 14 } }, { now: { most: { intensity: 0.52, beatSure: 0.35 }, least: { active: 0.9, noteSure: 0.5 }, seconds: 40 } }],
  chance: 0.22, lasts: 74, cooldown: 1200,
})
export const GRUNION_RUN = defineRare({
  id: 'sunset-grunion-run', label: 'The grunion run: hundreds of small bright fish come out of the sea and dance in rings on the wet sand, on their tails',
  follows: 'A sure beat in full music that has gone on for half a minute.',
  moments: [{ now: { least: { beatSure: 0.6, intensity: 0.55 }, seconds: 30 } }], chance: 0.22, lasts: 64, cooldown: 1100,
})
export const ATOMIC_BLOOM = defineRare({
  id: 'sunset-atomic-bloom', label: 'Atomic Bloom: twelve luminous petals unfold around the setting sun',
  follows: 'A sustained, harmonically clear rise to a crescendo.',
  moments: [{ on: ['crescendo'], now: { least: { active: 0.8, intensity: 0.65, noteSure: 0.5 }, seconds: 4 } }],
  chance: 0.16, lasts: 48, cooldown: 1200,
})
export const CRYSTAL_RAIN = defineRare({
  id: 'sunset-crystal-rain', label: 'Crystal Rain: a soft shower of violet and icy blue crystals',
  follows: 'A long bright passage of high frequencies.',
  moments: [{ now: { least: { active: 0.85, treble: 0.66 }, seconds: 18 } }],
  chance: 0.18, lasts: 44, cooldown: 1000,
})
export const REVERSE_FALLOUT = defineRare({
  id: 'sunset-reverse-fallout', label: 'Reverse Fallout: the luminous grains lift back into the sky',
  follows: 'A quiet, sustained release after an intense stretch of music.',
  moments: [{ now: { least: { active: 0.85 }, most: { intensity: 0.38 }, seconds: 5 }, after: { least: { intensity: 0.72 }, seconds: 8, within: 18 } }],
  chance: 0.18, lasts: 50, cooldown: 1100,
})
export const MONUMENT_AWAKENING = defineRare({
  id: 'sunset-monument-awakening', label: 'Monument Awakening: light climbs the ruined atomic aerials, then ebbs',
  follows: 'A sustained deep bass pulse.',
  moments: [{ now: { least: { active: 0.85, sub: 0.65, beatSure: 0.55 }, seconds: 22 } }],
  chance: 0.16, lasts: 58, cooldown: 1200,
})
export const MIGRATION = defineRare({
  id: 'sunset-migration', label: 'Migration: a family of luminous sea creatures sails across the horizon',
  follows: 'A clear melody held over a steady, mid-energy pulse, away from the louder surf.',
  moments: [{ now: { least: { active: 0.85, beatSure: 0.5, noteSure: 0.64, intensity: 0.25 }, most: { intensity: 0.54 }, seconds: 27 } }],
  chance: 0.15, lasts: 64, cooldown: 1250,
})
export const LAST_BROADCAST = defineRare({
  id: 'sunset-last-broadcast', label: 'Last Broadcast: idle televisions tune together to an atomic station sign-off',
  follows: 'A soft, still-bright passage following louder music.',
  moments: [{ now: { least: { active: 0.8, treble: 0.35 }, most: { intensity: 0.32 }, seconds: 8 }, after: { least: { intensity: 0.58 }, seconds: 6, within: 21 } }],
  chance: 0.17, lasts: 46, cooldown: 1100,
})
export const SUPERNOVA_GARDEN = defineRare({
  id: 'sunset-supernova-garden', label: 'Supernova Garden: a wave of chromatic light opens the mutant blooms',
  follows: 'A long, loud harmonic crest.',
  moments: [{ on: ['crescendo'], now: { least: { active: 0.85, intensity: 0.69, noteSure: 0.56 }, seconds: 6 } }],
  chance: 0.14, lasts: 60, cooldown: 1350,
})
export const BEACH_WONDERS = [GREEN_FLASH, NANA, GRUNION_RUN, ATOMIC_BLOOM, CRYSTAL_RAIN, REVERSE_FALLOUT, MONUMENT_AWAKENING, MIGRATION, LAST_BROADCAST, SUPERNOVA_GARDEN] as const
// Keep the three original board calls first, then offer the new spectacles once each.
const CALL_ORDER = [GRUNION_RUN, NANA, GREEN_FLASH, ATOMIC_BLOOM, CRYSTAL_RAIN, REVERSE_FALLOUT, MONUMENT_AWAKENING, MIGRATION, LAST_BROADCAST, SUPERNOVA_GARDEN] as const
export type BeachWonderId = typeof BEACH_WONDERS[number]['id']
export const RARE_ON_THE_BEACH = defineEffect({
  whenReduced: true,
  id: 'sunset-rare-events', label: 'Now and then something that may not come again tonight', follows: 'The shape of the music, and luck.',
  channels: { heard: { mix: { active: 1 }, up: 900, down: 1600 } }, cost: { draws: 0, triangles: 600, particles: 300 },
})
const calm = () => ({
  /** x: how far up the second sun is; y: how dim the evening; z: how green. */ odd: [0, 0, 0, 0] as [number, number, number, number],
  /** Atomic Bloom, Crystal Rain, Reverse Fallout, Monument Awakening: bounded envelopes. */ spectacle: [0, 0, 0, 0] as [number, number, number, number],
  /** Migration light/travel, broadcast crossfade, and garden light. */
  finale: [0, 0, 0, 0] as [number, number, number, number],
  /** Where Nana is along the horizon, how far her arm is up, and how plain she is. */ visitor: [1.35, 0, 0, 0] as [number, number, number, number],
  /** How many fish are ashore, how far their rings have turned, and the beat they jump to. */ run: [0, 0, 0, 0] as [number, number, number, number],
})
/** Integrate falling particles' time: negative velocity during reverse fallout, with no coordinate jump. */
export const falloutStep = (time: number, dt: number, reverse: number) => time + Math.max(0, Math.min(0.2, dt)) * Math.max(-0.8, 1 - 3.8 * Math.max(0, Math.min(0.72, reverse)))
const PARTS: Record<BeachWonderId, readonly number[]> = { 'sunset-green-flash': [0, 11], 'sunset-nana': [0, 30], 'sunset-grunion-run': [0], 'sunset-atomic-bloom': [0, 20], 'sunset-crystal-rain': [0], 'sunset-reverse-fallout': [0], 'sunset-monument-awakening': [0, 25], 'sunset-migration': [], 'sunset-last-broadcast': [], 'sunset-supernova-garden': [] }
export class BeachWonders {
  readonly now = calm()
  readonly director: RareDirector
  /** Something begins, and once in the middle of it: for its sound. */
  onVoice: (id: BeachWonderId, part: number) => void = () => {}
  private off: (() => void) | null = null
  private wanted = 0; private parts = 0
  constructor(random?: () => number, calendar?: RareCalendar) { this.director = new RareDirector(BEACH_WONDERS, random, calendar) }
  get on(): BeachWonderId | null { return this.director.running?.id as BeachWonderId | undefined ?? null }
  mount(rack: EffectRack) {
    if (this.off) return
    this.off = rack.mount(RARE_ON_THE_BEACH, ({ sound, heard, profile, deltaMs }) => {
      const { creatures } = profile.settings, beats = sound.beatSure > 0.3 && sound.bpm ? sound.bpm / 60 : 1.2
      // Nobody comes to somebody who wants the beach to themselves; the sun does as it likes.
      if (this.director.update(heard, deltaMs, rareWish(profile), id => (id !== NANA.id && id !== GRUNION_RUN.id && id !== MIGRATION.id) || creatures >= 0.05)) { const { id, age } = this.director.running!; this.parts = PARTS[id as BeachWonderId].filter(at => age > at + 1).length }
      this.wanted += (this.director.wanted - this.wanted) * (1 - Math.exp(-deltaMs / 700)); this.tell(deltaMs / 1000, beats)
    })
  }
  leave() { if (!this.off) return; this.off(); this.off = null; this.director.leave(); this.called = 0; Object.assign(this.now, calm()); this.wanted = 0 }
  /** Whether the deep would still come if it were called. */
  get canCall() { return this.called < BEACH_WONDERS.length && !this.director.running }
  /** Somebody asked at the board. Each spectacle once a visit, and never over another. */
  call(): boolean { if (!this.off || !this.canCall) return false; const { id } = CALL_ORDER[this.called++]!; if (this.director.start(id, true)) { this.parts = 0; this.wanted = Math.max(this.wanted, 0.01) } return true }
  private called = 0
  /** Begins one whatever plays: for the tests, and for a visit that comes into the middle of one. */
  show(id: BeachWonderId, seed?: number) { this.director.begin(id, seed); this.parts = 0; this.wanted = Math.max(this.wanted, 0.01) }
  private tell(dt: number, beats: number) {
    const { now, director: { running, gentle } } = this, age = running?.age ?? 0, want = this.wanted, is = (id: BeachWonderId) => running?.id === id
    if (running) { const parts = PARTS[running.id as BeachWonderId]; if (this.parts < parts.length && age >= parts[this.parts]!) { const part = this.parts++; if (this.director.wanted) this.onVoice(running.id as BeachWonderId, part) } }
    // Slow envelopes, even for manually requested events. No beat-synchronous flashes.
    const spectacles = [ATOMIC_BLOOM, CRYSTAL_RAIN, REVERSE_FALLOUT, MONUMENT_AWAKENING] as const
    for (const [index, spec] of spectacles.entries()) {
      const hold = is(spec.id) ? want * smooth(0, gentle ? 18 : 10, age) * smooth(spec.lasts, spec.lasts - 14, age) : 0
      now.spectacle[index] = hold * (gentle ? 0.32 : 0.72)
    }
    const envelope = (spec: typeof MIGRATION | typeof LAST_BROADCAST | typeof SUPERNOVA_GARDEN) =>
      is(spec.id) ? want * smooth(0, gentle ? 19 : 11, age) * smooth(spec.lasts, spec.lasts - 14, age) * (gentle ? 0.32 : 0.72) : 0
    now.finale[0] = envelope(MIGRATION)
    now.finale[1] = now.finale[0] ? smooth(0, MIGRATION.lasts, age) : 0
    now.finale[2] = envelope(LAST_BROADCAST)
    now.finale[3] = envelope(SUPERNOVA_GARDEN)
    // The gentle ones come up slower than anybody could call a flash, and stay fainter.
    const flash = is(GREEN_FLASH.id) ? want : 0, L = GREEN_FLASH.lasts, slow = gentle ? 14 : 5
    now.odd[2] = flash * (gentle ? 0.45 : 1) * smooth(0, slow, age) * smooth(L, L - 14, age); now.odd[1] = flash * 0.55 * smooth(2, 10, age) * smooth(L, L - 10, age); now.odd[0] = flash * smooth(9, gentle ? 30 : 22, age) * smooth(L, L - 12, age)
    const nana = is(NANA.id) ? want : 0, N = NANA.lasts, walks = age < 28 ? smooth(0, 28, age) * 0.5 : 0.5 + 0.5 * smooth(46, N, age)
    now.visitor[0] = 1.25 - 2.45 * walks; now.visitor[3] = nana * smooth(0, 6, age) * smooth(N, N - 7, age) * (gentle ? 0.8 : 1); now.visitor[1] = smooth(29, gentle ? 35 : 32, age) * smooth(45, gentle ? 39 : 42, age) * (gentle ? 0.68 + 0.16 * Math.sin(age * 1.3) : 0.65 + 0.55 * Math.sin(age * 4.2))
    const run = is(GRUNION_RUN.id) ? want : 0, G = GRUNION_RUN.lasts; now.run[0] = run * smooth(0, gentle ? 18 : 9, age) * smooth(G, G - 10, age) * (gentle ? 0.7 : 1); now.run[1] = (now.run[1] + dt * (gentle ? 0.12 : 0.30 + 0.14 * beats)) % (Math.PI * 200); now.run[2] = (now.run[2] + dt * (gentle ? 0.4 : beats)) % 1000
  }
}
