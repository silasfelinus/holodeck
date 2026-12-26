// What each of the theatre's effects (effects.ts) does, as plain numbers: how far a hoop has
// flown, how far round the worlds of the chandelier are, where the paper ship is. The rack
// writes them once a frame while somebody is inside, and dreamTheatre.ts gives them to the
// shaders. Nothing here draws, so node can play it a song and look.
import type { Rgb } from '../resonance/color.ts'
import { SILENCE } from '../resonance/engine.ts'
import type { Resonance } from '../resonance/engine.ts'
import type { EffectRack } from '../resonance/effects.ts'
import type { EffectSettings } from '../resonance/profiles.ts'
import { paletteFor } from '../resonance/profiles.ts'
import { OCTAVES } from '../resonance/pitch.ts'
import { WorldColor } from '../resonance/worldColor.ts'
import { smooth } from '../space-couch/sculpt.ts'
import * as effects from './effects.ts'
import type { Vec3 } from './plan.ts'

/** Hoops in the air at once, by turns from the left horn and the right. */
export const HOOPS = 6
export const HOOP_LIFE = 2.1
export const SHIP_SECONDS = 24
export const FALLING = 3
export const COMET_LIFE = 2.8

/** Follows the beat when there is one, `every` beats to a turn, and its own `seconds` when there is none; it glides from the one to the other. */
export function keepTime(turn: number, seconds: number, beats: number, every: number, sure: number, dt: number, pace = 1): number {
  const off = ((beats / every - turn) % 1 + 1.5) % 1 - 0.5
  return turn + dt / seconds * pace * (1 - sure) + off * (1 - Math.exp(-dt / 0.25)) * sure
}
const fresh = () => ({
  music: 0, open: 0, sway: 0, swell: 0, rays: 0, foot: 0, horn: 0, orrery: 0, worlds: 0, spark: 0, bulbs: 0, run: 0, shift: 0, shiftTurn: 0, rise: 0, wake: 0,
  cranes: 0, high: 0.5, apart: 0, lamps: 0, tails: 0, left: 0, right: 0, valves: 0, box: 0, /** Which side's boxes answer now. */ side: 0, tide: 0,
  /** Seconds since the ship set sail; Infinity while there is none. */
  ship: Infinity,
  /** How far the evening has gone, how its rim glows, how much of the town is lit, the strings and roses, the great lamps and how far round they are, the whale's lamps: all 0 to 1. */
  dusk: 0, rim: 0, town: 0, strings: 0, beams: 0, sweep: 0, whale: 0,
  /** For the Toy Orchestra; `…Now` is 1 in the frame of a stroke and dies away at once. */
  band: { bass: 0, chord: 0, tune: 0, hat: 0, kick: 0, snare: 0, kickNow: 0, snareNow: 0, hatNow: 0, fanfare: 0, beat: 0, awake: 0 },
})
export class DreamHearing {
  readonly now = fresh()
  /** For the rays in the floor, and for the footlights, which hold a little longer. */
  readonly notes = new Float32Array(12)
  readonly chord = new Float32Array(12)
  /** For the strings of bulbs and the roses. */
  readonly strung = new Float32Array(12)
  readonly color = new WorldColor(effects.DREAM_PALETTE)
  readonly hoops = Array.from({ length: HOOPS }, () => ({ age: HOOP_LIFE, strength: 0, tone: [1, 0.8, 0.5] as Rgb }))
  /** Where each sets off, on the sky, and how old it is. */
  readonly comets = Array.from({ length: FALLING }, () => ({ from: [0, 1, 1] as Vec3, age: COMET_LIFE }))
  /** How loud each octave is, C2 first, for the windows of the town. */
  readonly octaves = new Float32Array(OCTAVES)
  private readonly tops = new Float32Array(OCTAVES)
  /** Confetti: which cannon, or both, and how hard. */
  onConfetti: (side: number, strength: number) => void = () => {}
  /** The music as the effects are given it: somebody's own settings are in it already. */
  heard: Resonance = SILENCE
  private side = 0
  private blown = Infinity
  /** How often each effect has gone off, for the tests and the page's own checks. */
  readonly went: Record<string, number> = {}
  private hoop = 0
  private showers = 0
  private away: (() => void)[] = []

  get on() { return this.away.length > 0 }
  /** Puts them on the rack. `follow` hears somebody's own settings. */
  mount(rack: EffectRack, follow: (settings: EffectSettings) => void) {
    if (this.on) return
    const { now } = this, count = (id: string) => { this.went[id] = (this.went[id] ?? 0) + 1 }
    this.away = [
      rack.mount(effects.SONG_IN_THE_SKY, ({ values, sound, profile, deltaMs }) => {
        this.heard = sound; follow(profile.settings); now.music = sound.active; now.tide = values.amount
        this.color.setPalette(paletteFor(profile.settings, effects.DREAM_PALETTE)); this.color.update(sound, deltaMs, profile.reacting)
      }),
      // All the way, whatever strength somebody likes their effects.
      rack.mount(effects.VELVET, ({ values, profile }) => { now.open = Math.min(1, values.open / Math.max(0.05, profile.strength)); now.sway = values.sway }),
      rack.mount(effects.CLOUD_SEA, ({ values }) => { now.swell = values.swell }),
      rack.mount(effects.SUNBURST, ({ values, sound }) => { now.rays = values.glow; for (let n = 0; n < 12; n++) this.notes[n] = sound.chroma[n]! ** 2 * values.glow }),
      rack.mount(effects.FOOTLIGHTS, ({ values }) => { now.foot = values.glow; for (let n = 0; n < 12; n++) this.chord[n] = this.color.notes[n]! * values.glow }),
      rack.mount(effects.HORN_HOOPS, ({ values, fired, deltaMs }) => {
        now.horn = values.strength
        for (const h of this.hoops) h.age = Math.min(HOOP_LIFE, h.age + deltaMs / 1000)
        if (!fired) return
        count('hoop')
        const h = this.hoops[this.hoop++ % HOOPS]!; h.age = 0; h.strength = 0.4 + 0.6 * values.strength; h.tone = [...this.color.mix]
      }),
      rack.mount(effects.ORRERY_TURNS, ({ values, sound, deltaMs }) => { now.worlds = values.glow; now.orrery = keepTime(now.orrery, 26, sound.beatCount + sound.beatPhase, 32, values.sure, deltaMs / 1000) }),
      rack.mount(effects.PAPER_STARS, ({ values }) => { now.spark = values.spark }),
      rack.mount(effects.MARQUEE_BULBS, ({ values, sound, deltaMs }) => { now.bulbs = values.run; now.run = keepTime(now.run, 2.2, sound.beatCount + sound.beatPhase, 2, sound.beatSure, deltaMs / 1000) }),
      rack.mount(effects.SCENE_SHIFT, ({ values, sound, deltaMs }) => { now.shift = values.sway; now.shiftTurn = keepTime(now.shiftTurn, 7, sound.beatCount + sound.beatPhase, 8, values.sure, deltaMs / 1000) }),
      rack.mount(effects.MOON_RISES, ({ values }) => { now.rise = values.rise; now.wake = values.wake }),
      rack.mount(effects.PAPER_CRANES, ({ values }) => { now.cranes = values.sure; now.high = 0.5 + (values.high - 0.5) * Math.min(1, values.sure * 1.5) }),
      rack.mount(effects.ARCH_OPENS, ({ values }) => { now.apart = values.apart }),
      rack.mount(effects.PAPER_SHIP, ({ values, fired, deltaMs }) => {
        now.lamps = values.lamps; now.ship += deltaMs / 1000
        if (now.ship > SHIP_SECONDS) now.ship = Infinity
        if (fired && now.ship === Infinity) { count('ship'); now.ship = 0 }
      }),
      rack.mount(effects.COMETS, ({ values, fired, deltaMs }) => {
        now.tails = values.tails
        for (const c of this.comets) c.age = Math.min(COMET_LIFE, c.age + deltaMs / 1000)
        if (!fired) return
        count('comet'); this.falls()
      }),
      rack.mount(effects.NEEDLES, ({ values }) => { now.left = values.left; now.right = values.right; now.valves = values.valves }),
      rack.mount(effects.EVENING_FALLS, ({ values }) => { now.dusk = values.dusk; now.rim = values.rim }),
      rack.mount(effects.TOY_ORCHESTRA, ({ values, fired, sound, profile, deltaMs }) => {
        const { band } = this.now, much = profile.reacting ? Math.min(1, profile.strength * 1.5) : 0, hit = (on: string, was: number, value: number) => much && (sound.events as readonly string[]).includes(on) ? Math.min(1, 0.55 + value) * much : was * Math.exp(-deltaMs / 50)
        band.kickNow = hit('hit-low', band.kickNow, values.kick); band.snareNow = hit('hit-mid', band.snareNow, values.snare); band.hatNow = hit('hit-high', band.hatNow, values.shine)
        this.blown = fired ? 0 : this.blown + deltaMs / 1000; if (fired) count('fanfare')
        Object.assign(band, { bass: values.bass, chord: values.chord, tune: values.tune, hat: values.hat, kick: values.kick, snare: values.snare, beat: values.beat, awake: values.awake, fanfare: Math.max(values.fanfare, this.blown < 2.2 ? 1 - smooth(1.6, 2.2, this.blown) : 0) })
      }),
      rack.mount(effects.CONFETTI, ({ values, fired, sound }) => {
        if (!fired) return
        count('confetti')
        if (sound.events.includes('drop') || sound.events.includes('crescendo')) { this.onConfetti(0, 1); this.onConfetti(1, 1) } else this.onConfetti(this.side = 1 - this.side, values.strength)
      }),
      rack.mount(effects.PAPER_TOWN, ({ values, sound, deltaMs }) => {
        // Each column against the loudest that octave has lately been, or the high ones would hardly light.
        now.town = values.lights; const most = Math.max(0.2, ...sound.octaves), k = 1 - Math.exp(-deltaMs / 140)
        for (let i = 0; i < OCTAVES; i++) { const loud = sound.octaves[i]!; this.tops[i] = Math.max(loud, most * 0.3, this.tops[i]! * Math.exp(-deltaMs / 9000)); this.octaves[i]! += (loud / this.tops[i]! * values.lights - this.octaves[i]!) * k }
      }),
      rack.mount(effects.STRINGS_OF_LIGHT, ({ values }) => { now.strings = values.glow; for (let n = 0; n < 12; n++) this.strung[n] = this.color.notes[n]! * values.glow }),
      rack.mount(effects.SEARCHLIGHTS, ({ values, sound, deltaMs }) => { now.beams = values.glow; now.sweep = keepTime(now.sweep, 17, sound.beatCount + sound.beatPhase, 16, values.sure, deltaMs / 1000) }),
      rack.mount(effects.PAPER_WHALE, ({ values }) => { now.whale = values.glow }),
      rack.mount(effects.BOX_LAMPS, ({ values, fired }) => { now.box = values.lamp; if (fired) { count('lamp'); now.side = 1 - now.side } }),
    ]
  }
  /** One after another, from the left and the right of the stage by turns. */
  private falls() { this.showers++; this.comets.forEach((c, i) => { const s = (i + this.showers) % 2 ? 1 : -1; c.age = -i * 0.55; c.from = [s * (0.5 + 0.28 * i), 0.62 + 0.13 * ((i * 2 + this.showers) % 3), 1] }) }
  /** Takes them off again; the house is at rest when somebody comes back. */
  leave() {
    if (!this.on) return
    for (const gone of this.away) gone()
    this.away = []; this.heard = SILENCE; Object.assign(this.now, fresh()); this.notes.fill(0); this.chord.fill(0); this.strung.fill(0); this.octaves.fill(0); this.blown = Infinity
    for (const h of this.hoops) h.age = HOOP_LIFE
    for (const c of this.comets) c.age = COMET_LIFE
  }
  /** Somebody's own hoop from one of the horns. */
  blow(horn: number, strength: number, tone: Rgb) { while (this.hoop % 2 !== horn) this.hoop++; const h = this.hoops[this.hoop++ % HOOPS]!; h.age = 0; h.strength = strength; h.tone = tone }
  /** Comets that somebody asked for. */
  shower() { this.falls(); this.now.tails = Math.max(this.now.tails, 0.6) }
  /** What the sky is given of the song: a colour without any light of its own, so that nothing gets brighter or darker by it. */
  tide(): Vec3 { const [r, g, b] = this.color.mix, light = 0.2126 * r + 0.7152 * g + 0.0722 * b; return [r, g, b].map(c => (c - light) * this.now.tide) as Vec3 }
  /** How bright a hoop is, and how far it has flown, 0 to 1. */
  flying(i: number): { t: number; lit: number } { const { age, strength } = this.hoops[i]!, t = age / HOOP_LIFE; return { t, lit: strength * smooth(0, 0.08, t) * (1 - t) ** 1.3 } }
  /** The ship's way across, -1 to 1, and null while she lies in harbour. */
  sailing(): number | null { return this.now.ship === Infinity ? null : this.now.ship / SHIP_SECONDS * 2 - 1 }
}
