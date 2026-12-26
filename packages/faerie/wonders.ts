// The glen's rare events (Conductor resonance-worlds t-017). When each comes is the director's
// (packages/resonance/rare.ts); how much there is of it, at any second, is here in plain
// numbers, and faerieShaders.ts and faerieGlen.ts draw it.
//
// Owner design: "Hundreds of tiny lights assemble into a spectacular dance around the glen."
import { defineEffect } from '../resonance/effects.ts'
import type { EffectRack } from '../resonance/effects.ts'
import { RareDirector, defineRare, rareWish } from '../resonance/rare.ts'
import type { RareCalendar } from '../resonance/rareCalendar.ts'
import { smooth } from '../space-couch/sculpt.ts'
import { FOLK, FOLK_LASTS, LIGHTS } from './life.ts'
import type { Gathering } from './life.ts'

export const FAIRY_GATHERING = defineRare({
  id: 'faerie-gathering', label: 'Hundreds of tiny lights come from between the trees, dance in rings round the glen, wind up into a tower over the altar and open there as a flower of twelve petals',
  follows: 'A long rise to its top, or a sure beat in full music that has gone on for half a minute.',
  moments: [
    { on: ['crescendo'], now: { least: { active: 0.8 }, seconds: 0 } },
    { now: { least: { beatSure: 0.6, intensity: 0.55 }, seconds: 30 } },
  ],
  chance: 0.22, lasts: 78, cooldown: 1200,
})
export const LANTERN_MIGRATION = defineRare({
  id: 'faerie-lantern-migration', label: 'The acorn folk come out from behind the oak, fourteen of them in a row, and carry their lanterns through the clearing and away under the arch',
  follows: 'A hush with clear notes after something loud, or a long passage of notes with no beat.',
  moments: [
    { now: { most: { intensity: 0.34 }, least: { active: 0.85, noteSure: 0.35 }, seconds: 5 }, after: { least: { intensity: 0.55 }, seconds: 8, within: 14 } },
    { now: { most: { intensity: 0.5, beatSure: 0.35 }, least: { active: 0.9, noteSure: 0.55 }, seconds: 40 } },
  ],
  chance: 0.22, lasts: Math.ceil(FOLK_LASTS) + 1, cooldown: 1080,
})
export const GROVE_WAKES = defineRare({
  id: 'faerie-grove-wakes', label: 'Every great tree wakes at once: light climbs all of them, the oak opens its eyes wide, every flower opens, and petals come down',
  follows: 'A drop, or a quiet passage that has grown to the full height of the song.',
  moments: [
    { on: ['drop'], now: { least: { active: 0.8 }, seconds: 0 } },
    { now: { least: { intensity: 0.7 }, seconds: 6 }, after: { most: { intensity: 0.42 }, least: { active: 0.9 }, seconds: 4, within: 16 } },
  ],
  chance: 0.18, lasts: 46, cooldown: 1080,
})
export const GLEN_WONDERS = [FAIRY_GATHERING, LANTERN_MIGRATION, GROVE_WAKES] as const
export type GlenWonderId = typeof GLEN_WONDERS[number]['id']
export const RARE_IN_THE_GLEN = defineEffect({
  whenReduced: true,
  id: 'faerie-rare-events', label: 'Now and then something that may not come again tonight', follows: 'The shape of the music, and luck.',
  channels: { heard: { mix: { active: 1 }, up: 900, down: 1600 } }, cost: { draws: 1, triangles: FOLK * 900 + LIGHTS * 2, particles: LIGHTS },
})
const calm = () => ({
  /** 0 to 1: how far the evening is dimmed for the Gathering, and how awake the grove is. */
  dim: 0, grove: 0,
  gather: { come: 0, tower: 0, flower: 0, turn: 0 } as Gathering,
  petals: 0, petalAge: 0,
  /** Seconds since the first of the acorn folk set out, or -1, and how bright their lanterns are. */
  folk: -1, lanterns: 0,
  /** How much they rock from foot to foot. */
  sway: 1,
})
/** When each is heard: as it begins, and in the middle of it. */
const PARTS: Record<GlenWonderId, readonly number[]> = { 'faerie-gathering': [0, 32, 50], 'faerie-lantern-migration': [0], 'faerie-grove-wakes': [0] }
/** How fast the gathering turns, to so many beats a second and with its flower so far open. */
const gatherTurn = (beats: number, flower: number) => (0.10 + 0.13 * beats) * (1 - 0.6 * flower)
export class GlenWonders {
  readonly now = calm()
  readonly director: RareDirector
  /** Something begins, and once in the middle of it: for its sound. */
  onVoice: (id: GlenWonderId, part: number) => void = () => {}
  private off: (() => void) | null = null
  private wanted = 0
  private parts = 0
  /** The altar calls one Gathering each time somebody comes. */
  private called = false
  constructor(random?: () => number, calendar?: RareCalendar) { this.director = new RareDirector(GLEN_WONDERS, random, calendar) }
  get on(): GlenWonderId | null { return this.director.running?.id as GlenWonderId | undefined ?? null }
  /** Whether the altar can still call. */
  get canCall() { return !this.called && !this.director.running }
  mount(rack: EffectRack) {
    if (this.off) return
    this.off = rack.mount(RARE_IN_THE_GLEN, ({ sound, heard, profile, deltaMs }) => {
      const { creatures } = profile.settings
      // Nobody comes to somebody who wants the wood to themselves; the trees wake all the same.
      if (this.director.update(heard, deltaMs, rareWish(profile), id => id === GROVE_WAKES.id || creatures >= 0.05)) this.begins(sound.beatSure > 0.3 && sound.bpm ? sound.bpm / 60 : 1.2)
      const here = this.director.wanted || (!profile.reacting && this.called && this.on === FAIRY_GATHERING.id ? 1 : 0)
      this.wanted += (here - this.wanted) * (1 - Math.exp(-deltaMs / 700))
      this.tell(deltaMs / 1000, sound.beatSure > 0.3 && sound.bpm ? sound.bpm / 60 : 1.2)
    })
  }
  leave() { if (!this.off) return; this.off(); this.off = null; this.director.leave(); Object.assign(this.now, calm()); this.wanted = 0; this.called = false }
  /** Somebody asked at the altar. Once a visit, and never over another. */
  call(): boolean { if (!this.off || !this.canCall) return false; this.called = true; if (this.director.start(FAIRY_GATHERING.id, true)) this.shown(); return true }
  /** Begins one whatever plays: for the altar and the tests, and later for a visit that comes into the middle of one. */
  show(id: GlenWonderId, seed?: number) { this.director.begin(id, seed); this.shown() }
  private shown() { this.parts = 0; this.wanted = Math.max(this.wanted, 0.01) }
  /** One begins, or somebody comes into the middle of one: then what was heard is over, and the dance has turned as far as it has for the others. */
  private begins(beats: number) {
    const { id, age, place } = this.director.running!
    this.parts = (PARTS[id as GlenWonderId]).filter(at => age > at + 1).length
    if (!place || id !== FAIRY_GATHERING.id) return
    const g = this.now.gather; g.turn = 0
    for (let at = 0; at < age; at += 0.25) g.turn += 0.25 * (this.director.gentle ? 0.04 : gatherTurn(beats, smooth(48, 57, at)))
  }

  private tell(dt: number, beats: number) {
    const { now, director: { running } } = this, age = running?.age ?? 0, want = this.wanted, { gentle } = this.director, is = (id: GlenWonderId) => running?.id === id
    const gathering = is(FAIRY_GATHERING.id), g = now.gather
    if (gathering) {
      const L = FAIRY_GATHERING.lasts
      // A few first, and when nothing has frightened them, everybody.
      if (gentle) {
        // Fewer of them, who hardly turn, do not wind up into a tower, and open slowly.
        g.come = 0.6 * smooth(0, 22, age) * smooth(L, L - 18, age) * want
        g.tower = 0; g.flower = smooth(32, 58, age); g.turn += dt * 0.04
      } else {
        g.come = (0.16 * smooth(0, 5, age) + 0.84 * smooth(6, 18, age)) * smooth(L, L - 11, age) * want
        g.tower = smooth(32, 42, age); g.flower = smooth(48, 57, age); g.turn += dt * gatherTurn(beats, g.flower)
      }
    } else { g.come = 0; g.tower = g.flower = 0; g.turn %= Math.PI * 200 }
    now.dim = gathering ? (gentle ? 0.5 * smooth(2, 24, age) * smooth(FAIRY_GATHERING.lasts, FAIRY_GATHERING.lasts - 18, age) : smooth(4, 14, age) * smooth(FAIRY_GATHERING.lasts, FAIRY_GATHERING.lasts - 9, age)) * want : 0
    const grove = is(GROVE_WAKES.id)
    now.grove = grove ? (gentle ? 0.6 * smooth(0, 16, age) * smooth(GROVE_WAKES.lasts, GROVE_WAKES.lasts - 18, age) : smooth(0, 6, age) * smooth(GROVE_WAKES.lasts, GROVE_WAKES.lasts - 12, age)) * want : 0
    now.petals = grove && !gentle ? want : 0; now.petalAge = grove ? age % 11 : 0
    const walk = is(LANTERN_MIGRATION.id); now.folk = walk ? age : -1; now.lanterns = walk ? (gentle ? 0.65 * smooth(0, 8, age) : 1) * want : 0; now.sway = gentle ? 0 : 1
    const at = running ? PARTS[running.id as GlenWonderId] : []
    if (running && this.parts < at.length && age >= at[this.parts]!) this.onVoice(running.id as GlenWonderId, this.parts++)
  }
}
