// What each of the ocean's effects (effects.ts) does, as plain numbers: how far a ring of
// light has run, which figure a school swims, which ruin is awake. The rack writes them once
// a frame while somebody is inside, and abyssal.ts gives them to the shaders. Nothing here
// draws, so node can play it a song and look.
import { paletteFor } from '../resonance/profiles.ts'
import type { EffectSettings } from '../resonance/profiles.ts'
import type { EffectRack } from '../resonance/effects.ts'
import type { Resonance } from '../resonance/engine.ts'
import { WorldColor } from '../resonance/worldColor.ts'
import type { Rgb } from '../resonance/color.ts'
import { smooth } from '../space-couch/sculpt.ts'
import * as effects from './effects.ts'
import { LOOPS, MANTAS, SCHOOLS, figureOf } from './life.ts'
import { ARCH, FLOOR, ORGAN, PIECES, PILLARS, TEMPLE } from './plan.ts'
import type { Vec3 } from './plan.ts'

/** Where rings and drops start from: the seashell console, whence the music comes. */
export const HEART: Vec3 = [PIECES[0]!.at[0], 1.3, PIECES[0]!.at[2]]
const RINGS = 4, RING_SPEED = 15, RING_LIFE = 1.7
const WAVE_SPEED = 17, WAVE_LIFE = 2.6
export const PUFF_LIFE = 2.3
/** Left and right by turns, from the middle of the view outward; nobody on the steps sees the four behind them. */
const PUFFS_FROM = [11, 0, 10, 1, 9, 2, 8, 3].map(note => PILLARS[note]!)
/** Seconds that a school takes from one figure to the next, and from its rounds to its stage. */
const TURN = 2.2, COMES = 6
/** The tune over the last seconds, as a ribbon of fish carries it from its head to its tail. */
export const TUNE = 16, TUNE_STEP = 0.17
export const LOOP_SECONDS = LOOPS
/** The ruins that a song goes round, and how far the light reaches in each. */
export const AWAKE: readonly { id: string; at: readonly [number, number]; radius: number }[] = [
  { id: 'hall', at: [0, 0], radius: FLOOR.radius + 1 }, { id: 'arch', at: [0, ARCH.z], radius: ARCH.half + 4.5 },
  { id: 'organ', at: [ORGAN.at[0], ORGAN.at[2]], radius: 9 }, { id: 'temple', at: [TEMPLE.at[0], TEMPLE.at[2]], radius: TEMPLE.radius + 3 },
]
/** From one part of the song to the next. The hall and the arch, which everybody on the steps looks at, come round twice. */
export const ROUND = [0, 1, 2, 0, 1, 3] as const
/** `come`: how far it is on the way from its rounds to its stage, 0 to 1. */
export type SchoolState = { from: number; to: number; turn: number; come: number; tone: Rgb; worn: number }
export type RuinState = { ruin: number; glow: number; tone: Rgb }

/** Follows the beat when there is one, `every` beats to a turn, and its own `seconds` when there is none; it glides from the one to the other. */
export function keepTime(turn: number, seconds: number, beats: number, every: number, sure: number, dt: number, pace = 1): number {
  const off = ((beats / every - turn) % 1 + 1.5) % 1 - 0.5
  return turn + dt / seconds * pace * (1 - sure) + off * (1 - Math.exp(-dt / 0.25)) * sure
}
const fresh = () => ({
  swell: 0, spark: 0, music: 0, beat: 0, sure: 0, beats: 0, pillars: 0, corals: 0, awake: 0,
  /** 0 for listening, up to 1 as somebody turns the world all the way up: then the schools turn together and two ruins are awake at once. */
  wild: 0,
  /** Metres that the plankton has climbed, and how fast it climbs, 0 to 1. */
  risen: 0, climb: 0,
  dance: 0, danceTurn: 0,
  wide: 0, bright: 0, tide: 0, startle: 0,
  /** How far the day has drawn in for the music, how the skin of the water glows, and a snare that has just gone, all 0 to 1. */
  dusk: 0, surface: 0, snare: 0,
  wave: { radius: 0, lit: 0 },
  mantas: { sure: 0, power: 0, /** Seconds since the last loop began. */ loop: Infinity },
})
export class SeaHearing {
  readonly now = fresh()
  readonly notes = new Float32Array(12)
  /** What each coral's note has of it: it holds a little longer than the pillars do. */
  readonly chord = new Float32Array(12)
  readonly color = new WorldColor(effects.ABYSS_PALETTE)
  /** Metres run, and how bright; four at most. */
  readonly rings = { radius: new Array<number>(RINGS).fill(0), lit: new Array<number>(RINGS).fill(0), age: new Array<number>(RINGS).fill(RING_LIFE), strength: new Array<number>(RINGS).fill(0) }
  /** x, y, z and seconds old, by puff. */
  readonly puffs = Array.from({ length: effects.PUFFS }, () => ({ at: [0, -99, 0] as Vec3, age: PUFF_LIFE, size: 0 }))
  readonly schools: SchoolState[] = SCHOOLS.map(() => ({ from: 0, to: 0, turn: 1, come: 0, tone: [1, 1, 1], worn: 0 }))
  readonly tune = new Array<number>(TUNE).fill(0)
  /** The ruin that is awake, and the one before it, going out. */
  readonly ruins: [RuinState, RuinState] = [{ ruin: ROUND[0], glow: 0, tone: [...this.color.look.colors[0]] }, { ruin: ROUND[5], glow: 0, tone: [...this.color.look.colors[1]] }]
  /** How often each effect has gone off, for the tests and the page's own checks. */
  readonly went: Record<string, number> = {}
  private ring = 0
  private puff = 0
  private school = 0
  private part = 0
  private last: number | null = null
  private line = 0
  private lineAge = 0
  private wave = { age: WAVE_LIFE, strength: 0 }
  private away: (() => void)[] = []

  get on() { return this.away.length > 0 }
  /** Puts them on the rack. `follow` hears somebody's own settings. */
  mount(rack: EffectRack, follow: (settings: EffectSettings) => void, hears: (sound: Resonance) => void = () => {}) {
    if (this.on) return
    const { now } = this, count = (id: string) => { this.went[id] = (this.went[id] ?? 0) + 1 }
    this.away = [
      rack.mount(effects.SONG_IN_THE_WATER, ({ values, sound, profile, deltaMs }) => {
        follow(profile.settings); hears(sound); now.music = sound.active; now.wild = profile.reacting ? smooth(0.78, 1, profile.strength) : 0
        this.color.setPalette(paletteFor(profile.settings, effects.ABYSS_PALETTE)); this.color.update(sound, deltaMs, profile.reacting)
        now.tide = values.amount
      }),
      rack.mount(effects.DEEP_SWELL, ({ values }) => { now.swell = values.swell }),
      rack.mount(effects.BASS_RIPPLES, ({ values, fired, deltaMs }) => {
        const { rings } = this
        if (fired) { count('ripple'); rings.age[this.ring] = 0; rings.strength[this.ring] = 0.35 + 0.65 * values.strength; this.ring = (this.ring + 1) % RINGS }
        for (let i = 0; i < RINGS; i++) { const age = rings.age[i] = Math.min(RING_LIFE, rings.age[i]! + deltaMs / 1000); rings.radius[i] = 0.6 + age * RING_SPEED; rings.lit[i] = rings.strength[i]! * smooth(0, 0.08, age) * (1 - age / RING_LIFE) ** 0.8 * Math.min(1, values.strength * 4) * (1 + 0.6 * now.wild) }
      }),
      rack.mount(effects.GARDEN_DANCE, ({ values, sound, deltaMs }) => { now.dance = values.sway; now.danceTurn = keepTime(now.danceTurn, 2.4, sound.beatCount + sound.beatPhase, 2, values.sure, deltaMs / 1000) }),
      rack.mount(effects.JELLYFISH_KEEP_TIME, ({ values, sound }) => { now.sure = values.sure; now.beat = values.glow; now.beats = sound.beatCount + sound.beatPhase }),
      rack.mount(effects.TWELVE_PILLARS, ({ values, sound }) => { now.pillars = values.glow; for (let n = 0; n < 12; n++) this.notes[n] = sound.chroma[n]! ** 2 * values.glow }),
      rack.mount(effects.CORAL_CHORDS, ({ values }) => { now.corals = values.glow; for (let n = 0; n < 12; n++) this.chord[n] = this.color.notes[n]! * values.glow }),
      rack.mount(effects.PLANKTON_SPARKS, ({ values }) => { now.spark = values.spark }),
      rack.mount(effects.SCHOOL_FIGURES, ({ values, fired, sound, deltaMs }) => {
        const dt = deltaMs / 1000, { schools, tune } = this
        // The tune as a line: up when it steps up, down when it steps down, and slowly back to where it lies.
        if (sound.note !== null && sound.note !== this.last) { if (this.last !== null) this.line += (((sound.note - this.last + 18) % 12) - 6) / 5; this.last = sound.note }
        this.line += ((sound.height - 0.5) * 1.2 - this.line) * (1 - Math.exp(-dt / 1.6)); this.line = Math.max(-1, Math.min(1, this.line))
        for (this.lineAge += dt; this.lineAge >= TUNE_STEP; this.lineAge -= TUNE_STEP) { tune.pop(); tune.unshift(this.line * Math.min(1, values.sure * 1.5)) }
        const sings = values.sure > 0.12
        if (fired && sings && sound.note !== null) {
          const next = figureOf(sound.note), color = this.color.note(sound.note)
          schools.forEach((s, i) => {
            if ((i !== this.school && now.wild < 0.5) || s.turn < 1) return
            count('figure'); for (let c = 0; c < 3; c++) s.tone[c] = color[c]!
            if (!s.come) Object.assign(s, { from: next, to: next, come: 1e-4 }); else if (next !== s.to) Object.assign(s, { from: s.to, to: next, turn: 0 })
          })
          this.school = (this.school + 1) % schools.length
        }
        for (const s of schools) {
          s.come = s.come && Math.max(0, Math.min(1, s.come + (sings ? dt : -dt) / COMES)); s.turn = Math.min(1, s.turn + dt / TURN)
          s.worn += ((sings && s.come ? Math.min(1, values.sure * 1.6) : 0) - s.worn) * (1 - Math.exp(-dt / 0.9))
        }
      }),
      rack.mount(effects.MANTAS_IN_TIME, ({ values, fired, deltaMs }) => { now.mantas.sure = values.sure; now.mantas.power = values.power; now.mantas.loop += deltaMs / 1000; if (fired) { count('loop'); now.mantas.loop = 0 } }),
      rack.mount(effects.RUINS_BY_SECTION, ({ values, fired, sound, deltaMs }) => {
        const [awake, before] = this.ruins, ease = (seconds: number) => 1 - Math.exp(-deltaMs / 1000 / seconds)
        // Heard with others, it goes by the part of the song, so that somebody who comes late finds the same one awake.
        const part = sound.shared ? sound.section % ROUND.length : fired ? (this.part + 1) % ROUND.length : this.part
        if (part !== this.part) { count('ruin'); Object.assign(before, { ruin: awake.ruin, glow: awake.glow }); before.tone = [...awake.tone]; this.part = part; awake.ruin = ROUND[this.part]!; awake.glow = 0 }
        awake.glow += (values.glow - awake.glow) * ease(1.1); before.glow += (values.glow * 0.7 * now.wild - before.glow) * ease(1.4)
        // Each takes the colour of the song, one note of it further on at every turn.
        const goal = this.color.look.colors[this.part % 3]!; for (let i = 0; i < 3; i++) awake.tone[i]! += (goal[i]! - awake.tone[i]!) * ease(1.2)
      }),
      rack.mount(effects.LIGHTS_OUT, ({ values }) => { now.dusk = values.dusk; now.surface = values.surface }),
      rack.mount(effects.DRUM_BUBBLES, ({ values, fired, deltaMs }) => {
        now.snare = fired ? 0.5 + 0.5 * values.size : 0
        for (const p of this.puffs) p.age = Math.min(PUFF_LIFE, p.age + deltaMs / 1000)
        if (!fired) return
        count('puff')
        // One on either side of whoever looks north.
        for (let side = 0; side < 2; side++) { const { at, yaw } = PUFFS_FROM[this.puff % PUFFS_FROM.length]!; this.bubbles([at[0] - Math.sin(yaw) * 1.25, 0.25, at[2] - Math.cos(yaw) * 1.25], 0.45 + 0.55 * values.size) }
      }),
      rack.mount(effects.RISING_PLANKTON, ({ values, deltaMs }) => { now.climb = values.climb; now.risen = (now.risen + values.climb * 2.6 * deltaMs / 1000) % 12 }),
      rack.mount(effects.DROP_WAVE, ({ values, fired, deltaMs }) => {
        const { wave } = this
        if (fired) { count('wave'); wave.age = 0; wave.strength = Math.min(1, 0.4 + values.strength) }
        wave.age = Math.min(WAVE_LIFE, wave.age + deltaMs / 1000)
        now.wave.radius = wave.age * WAVE_SPEED; now.wave.lit = wave.strength * smooth(0, 0.1, wave.age) * (1 - wave.age / WAVE_LIFE)
        // The fish are off as it reaches them, and take their time to come back.
        now.startle = wave.strength * smooth(0.25, 0.75, wave.age) * (1 - smooth(1.1, WAVE_LIFE, wave.age))
      }),
      rack.mount(effects.DAYLIGHT_OPENS, ({ values }) => { now.wide = values.wide; now.bright = values.bright }),
      rack.mount(effects.SEA_AT_REST, ({ values }) => { now.awake = values.awake }),
    ]
  }
  /** A puff of bubbles from there: a drum's, or somebody's own. */
  bubbles(at: Vec3, size: number) { Object.assign(this.puffs[this.puff++ % this.puffs.length]!, { at, age: 0, size }) }
  /** Takes them off again; the sea is at rest when somebody comes back. */
  leave() {
    if (!this.on) return
    for (const gone of this.away) gone()
    this.away = []; Object.assign(this.now, fresh()); this.notes.fill(0); this.chord.fill(0); this.rings.lit.fill(0); this.rings.age.fill(RING_LIFE); this.tune.fill(0)
    for (const p of this.puffs) p.age = PUFF_LIFE
    for (const s of this.schools) Object.assign(s, { from: 0, to: 0, turn: 1, come: 0, worn: 0 })
    for (const r of this.ruins) r.glow = 0
    this.wave.age = WAVE_LIFE; this.last = null; this.line = 0
  }
  /** What the water is given of the song: a colour without any light of its own, so that nothing gets brighter or darker by it. */
  tide(): Vec3 { const [r, g, b] = this.color.mix, light = 0.2126 * r + 0.7152 * g + 0.0722 * b; return [r, g, b].map(c => (c - light) * this.now.tide) as Vec3 }
  /** How far round its loop a manta is, 0 to 1; they follow one another. */
  looping(manta: number) { const t = (this.now.mantas.loop - manta % MANTAS.length * 0.7) / LOOPS; return t > 0 && t < 1 ? smooth(0, 1, t) : 0 }
}
