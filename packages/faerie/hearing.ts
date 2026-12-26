// What each of the glen's effects (effects.ts) does, as plain numbers: how far a flower has
// opened, which mushroom the light has come to, how high it stands in the trees. The rack writes
// them once a frame while somebody is there; faerieGlen.ts gives them to the shaders. Nothing
// here draws, so node can play it a song and look.
import { keepTime } from '../abyssal/hearing.ts'
import type { Rgb } from '../resonance/color.ts'
import type { EffectFrame, EffectRack } from '../resonance/effects.ts'
import { paletteFor } from '../resonance/profiles.ts'
import type { EffectSettings } from '../resonance/profiles.ts'
import { WorldColor } from '../resonance/worldColor.ts'
import { smooth } from '../space-couch/sculpt.ts'
import * as effects from './effects.ts'
import { FIGURES } from './life.ts'
import { GLEN, POOL, PUFFS } from './plan.ts'
import type { Vec3 } from './plan.ts'

export const RINGS = 4, RING_LIFE = 3.2, RING_SPEED = 1.7
export const CLOUD_LIFE = 3.4
/** Metres a second that a wave goes through the grass, and how long it is on its way. */
export const WAVE_SPEED = 7.5, WAVE_LIFE = 2.6
export const PETAL_LIFE = 11
/** Rings of the kick drum in the moss at once, how fast they go and how long they last; and how long light takes down a strand of blossom. */
export const KICKS = 2, KICK_SPEED = 11, KICK_LIFE = 1.7, RUN_DOWN = 1.15
/** Seconds from one mushroom to the next. */
export const RUN_STEP = 0.075
const fresh = () => ({
  music: 0, awake: 0, wild: 0,
  bloom: 0, trail: 0, ferns: 0, leaves: 0, /** Where the band of light stands in the leaves, 0 low to 1 high. */ band: 0.4,
  /** 0 to 1: how far light has climbed; the oak's eyes open over the second half. */ climb: 0, /** Seconds since the last crescendo reached its top. */ topped: Infinity,
  mist: 0, runes: 0, stones: 0, stonesTurn: 0, spark: 0, wide: 0, bright: 0,
  wave: { radius: 0, lit: 0 },
  petals: { age: PETAL_LIFE, strength: 0 },
  kicks: Array.from({ length: KICKS }, () => ({ radius: 0, lit: 0 })), /** The great toadstools: 1 at a kick, and back. */ bounce: 0,
  spires: 0, trees: 0, dew: 0, frogs: 0,
  fairies: { figure: 0, before: 0, turn: 1, beats: 0, sure: 0, lively: 0, come: 0 },
})
export class GlenHearing {
  readonly now = fresh()
  /** The twelve notes as runes and lanterns have them, as flowers have them, and as the mushrooms of the trail do. */
  readonly notes = new Float32Array(12)
  readonly blooms = new Float32Array(12)
  readonly caps = new Float32Array(12)
  /** How far light has run down the blossom of each note: 0 at the top, 1 and past it gone; and how bright it runs. */
  readonly runs = new Float32Array(12).fill(9)
  readonly runLit = new Float32Array(12)
  readonly color = new WorldColor(effects.GLEN_PALETTE)
  /** Rings on the pool: where each began, how far it has run, how bright. */
  readonly rings = Array.from({ length: RINGS }, () => ({ at: [POOL.at[0], POOL.at[2]] as [number, number], age: RING_LIFE, strength: 0 }))
  readonly clouds = Array.from({ length: effects.CLOUDS }, () => ({ at: [0, -99, 0] as Vec3, age: CLOUD_LIFE, size: 0, tone: [1, 0.9, 0.6] as Rgb }))
  /** How often each effect has gone off, for the tests and the page's own checks. */
  readonly went: Record<string, number> = {}
  private ring = 0; private cloud = 0; private handCloud = 0
  private run = { at: 0, goal: 0, wait: 0 }
  private wave = { age: WAVE_LIFE, strength: 0 }
  private readonly beats = Array.from({ length: KICKS }, () => ({ age: KICK_LIFE, strength: 0 }))
  private beat = 0
  /** What plays now, for what somebody strikes to be in tune with. */
  harmony: ArrayLike<number> | null = null
  private away: (() => void)[] = []

  get on() { return this.away.length > 0 }
  private count(id: string) { this.went[id] = (this.went[id] ?? 0) + 1 }
  /** A ring on the pool, from the music or from a hand. */
  ripple(x: number, z: number, strength: number) { Object.assign(this.rings[this.ring]!, { at: [x, z], age: 0, strength }); this.ring = (this.ring + 1) % RINGS; this.count('ripple') }
  /** A cloud of light, by hand: it has its own two, so that no drum takes them. */
  puff(at: Vec3, tone: Rgb, size = 0.7) { const c = this.clouds[effects.CLOUDS - effects.HAND_CLOUDS + this.handCloud]!; this.handCloud = (this.handCloud + 1) % effects.HAND_CLOUDS; Object.assign(c, { at: [...at], age: 0, size, tone: [...tone] }) }

  /** A drum of the glen's own is struck: a ring runs out through the moss for it as for any kick. */
  thump(_at: Vec3, strength: number) { const b = this.beats[this.beat++ % KICKS]!; b.age = 0; b.strength = strength; this.now.bounce = Math.max(this.now.bounce, 0.5 * strength); this.count('thump') }

  /** Puts them on the rack. `follow` hears somebody's own settings, `each` everything the rack knows, once a frame. */
  mount(rack: EffectRack, follow: (settings: EffectSettings) => void, each: (frame: EffectFrame) => void = () => {}) {
    if (this.on) return
    const { now } = this
    this.away = [
      rack.mount(effects.MIST_BREATHES, frame => {
        const { values, sound, profile, deltaMs } = frame
        follow(profile.settings); this.harmony = sound.active > 0.2 ? sound.harmony : null; now.music = sound.active; now.wild = profile.reacting ? smooth(0.78, 1, profile.strength) : 0
        this.color.setPalette(paletteFor(profile.settings, effects.GLEN_PALETTE)); this.color.update(sound, deltaMs, profile.reacting)
        now.mist = values.amount; each(frame as unknown as EffectFrame)
      }),
      rack.mount(effects.BLOOM, ({ values }) => { now.bloom = values.open; for (let n = 0; n < 12; n++) this.blooms[n] = Math.min(1, this.color.notes[n]! * 1.25) * values.open }),
      rack.mount(effects.MUSHROOM_RUN, ({ values, fired, sound, deltaMs }) => {
        const { run, caps } = this, dt = deltaMs / 1000
        now.trail = values.glow
        if (fired && sound.note !== null && sound.note !== run.goal) { this.count('run'); run.goal = sound.note }
        for (let n = 0; n < 12; n++) caps[n]! *= Math.exp(-dt / 0.55)
        run.wait -= dt
        // One cap at a time, never a jump: that is what makes a run of it.
        while (run.wait <= 0) { run.wait += RUN_STEP; if (run.at !== run.goal) { run.at += Math.sign(run.goal - run.at); caps[run.at] = Math.max(caps[run.at]!, 0.85 * values.glow) } }
        caps[run.goal] = Math.max(caps[run.goal]!, run.at === run.goal ? values.glow * Math.min(1, sound.noteSure * 1.6) : 0)
      }),
      rack.mount(effects.FAIRY_DANCE, ({ values, fired, sound, profile, deltaMs }) => {
        const f = now.fairies, dt = deltaMs / 1000
        f.sure = values.sure; f.lively = values.lively
        f.beats = keepTime(f.beats / 8, 6.4, sound.beatCount + sound.beatPhase, 8, values.sure, dt) * 8
        const wants = profile.reacting && sound.active > 0.5 ? 1 : 0; f.come = Math.max(0, Math.min(1, f.come + (wants ? dt / 5 : -dt / 7)))
        // Heard with others, it goes by the part of the song, so that everybody sees them dance the same.
        const figure = sound.shared ? sound.section % FIGURES.length : fired ? (f.figure + 1) % FIGURES.length : f.figure
        if (figure !== f.figure && f.turn >= 1) { this.count('figure'); f.before = f.figure; f.figure = figure; f.turn = 0 }
        f.turn = Math.min(1, f.turn + dt / 3.5)
      }),
      rack.mount(effects.SPORES, ({ values, fired, deltaMs }) => {
        for (const c of this.clouds) c.age = Math.min(CLOUD_LIFE, c.age + deltaMs / 1000)
        if (!fired) return
        this.count('spores')
        const free = effects.CLOUDS - effects.HAND_CLOUDS, from = PUFFS[this.cloud % PUFFS.length]!, c = this.clouds[this.cloud % free]!, tone = this.color.look.colors[this.cloud % 3]!; this.cloud++
        c.at = [from[0], 0.3, from[2]]; c.age = 0; c.size = 0.5 + 0.5 * values.size; c.tone = [0, 1, 2].map(i => 0.45 * [1, 0.86, 0.55][i]! + 0.55 * tone[i]!) as Rgb
      }),
      rack.mount(effects.TREES_WAKE, ({ values, fired, deltaMs }) => { now.climb = values.climb; now.topped += deltaMs / 1000; if (fired) { this.count('wake'); now.topped = 0 } }),
      rack.mount(effects.FERNS_UNFURL, ({ values }) => { now.ferns = values.open }),
      rack.mount(effects.LEAVES_LISTEN, ({ values, sound, deltaMs }) => { now.leaves = values.glow; now.band += (sound.height - now.band) * (1 - Math.exp(-deltaMs / 420)) }),
      rack.mount(effects.POOL_RINGS, ({ values, fired, deltaMs }) => {
        for (const r of this.rings) r.age = Math.min(RING_LIFE, r.age + deltaMs / 1000)
        if (fired) { const a = this.ring * 2.4; this.ripple(POOL.at[0] + Math.sin(a) * 1.5, POOL.at[2] + Math.cos(a) * 1.5, 0.35 + 0.65 * values.strength) }
      }),
      rack.mount(effects.RUNES_LIGHT, ({ values, sound }) => { now.runes = values.glow; for (let n = 0; n < 12; n++) this.notes[n] = sound.chroma[n]! ** 2 * values.glow }),
      rack.mount(effects.STONES_STEP, ({ values, sound, deltaMs }) => { now.stones = values.glow; now.stonesTurn = keepTime(now.stonesTurn, 3.2, sound.beatCount + sound.beatPhase, 4, Math.min(1, sound.beatSure), deltaMs / 1000) }),
      rack.mount(effects.GRASS_WAVES, ({ values, fired, sound, deltaMs }) => {
        const { wave } = this
        if (fired && (wave.age >= WAVE_LIFE * 0.7 || sound.beatCount % 4 === 0)) { this.count('wave'); wave.age = 0; wave.strength = 0.3 + 0.7 * values.strength }
        wave.age = Math.min(WAVE_LIFE, wave.age + deltaMs / 1000); now.wave.radius = 1 + wave.age * WAVE_SPEED; now.wave.lit = wave.strength * smooth(0, 0.12, wave.age) * (1 - wave.age / WAVE_LIFE)
      }),
      rack.mount(effects.FIREFLIES, ({ values }) => { now.spark = values.spark }),
      rack.mount(effects.PETALS_FALL, ({ values, fired, deltaMs }) => { const p = now.petals; if (fired) { this.count('petals'); p.age = 0; p.strength = Math.min(1, 0.5 + values.strength) } p.age = Math.min(PETAL_LIFE, p.age + deltaMs / 1000) }),
      rack.mount(effects.MOONLIGHT, ({ values }) => { now.wide = values.wide; now.bright = values.bright }),
      rack.mount(effects.GLEN_AT_REST, ({ values }) => { now.awake = values.awake }),
      rack.mount(effects.KICK_RINGS, ({ values, fired, profile, deltaMs }) => {
        const dt = deltaMs / 1000, soft = profile.settings.soft || !!profile.reduced
        if (fired) { this.count('kick'); const b = this.beats[this.beat++ % KICKS]!; b.age = 0; b.strength = (0.4 + 0.6 * values.strength) * (soft ? 0.5 : 1); now.bounce = Math.max(now.bounce, b.strength) }
        now.bounce *= Math.exp(-dt / 0.16)
        this.beats.forEach((b, i) => { b.age = Math.min(KICK_LIFE, b.age + dt); now.kicks[i]!.radius = 0.6 + b.age * KICK_SPEED; now.kicks[i]!.lit = b.strength * smooth(0, soft ? 0.4 : 0.07, b.age) * (1 - b.age / KICK_LIFE) ** 1.2 })
      }),
      rack.mount(effects.SPIRES_CLIMB, ({ values }) => { now.spires = values.much }),
      rack.mount(effects.TREES_SING, ({ values }) => { now.trees = values.much }),
      rack.mount(effects.VINES_RUN, ({ values, fired, sound, deltaMs }) => {
        for (let n = 0; n < 12; n++) this.runs[n] = Math.min(9, this.runs[n]! + deltaMs / 1000 / RUN_DOWN)
        if (fired && sound.note !== null) { this.count('strand'); this.runs[sound.note] = 0; this.runLit[sound.note] = 0.5 + 0.5 * values.much }
      }),
      rack.mount(effects.DEW, ({ values }) => { now.dew = values.glint }),
      rack.mount(effects.FROGS_SING, ({ values }) => { now.frogs = values.swell }),
    ]
  }
  /** Takes them off again; the glen is at rest when somebody comes back. */
  leave() {
    if (!this.on) return
    for (const gone of this.away) gone()
    this.away = []; Object.assign(this.now, fresh()); this.notes.fill(0); this.blooms.fill(0); this.caps.fill(0); this.runs.fill(9); this.harmony = null
    for (const b of this.beats) b.age = KICK_LIFE
    for (const r of this.rings) r.age = RING_LIFE
    for (const c of this.clouds) c.age = CLOUD_LIFE
    this.wave.age = WAVE_LIFE; this.run = { at: 0, goal: 0, wait: 0 }
  }
  /** What the mist is given of the song: a colour without any light of its own. */
  tide(): Vec3 { const [r, g, b] = this.color.mix, light = 0.2126 * r + 0.7152 * g + 0.0722 * b; return [r, g, b].map(c => (c - light) * this.now.mist) as Vec3 }
}
/** Where the wave through the grass begins: at the altar, whence the music comes. */
export const HEART: Vec3 = [GLEN.altar[0], 1.2, GLEN.altar[2]]
