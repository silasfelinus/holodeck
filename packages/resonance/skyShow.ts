// The show overhead (Conductor resonance-worlds t-030): what the music does above everybody's
// heads, the same six acts in every world and each world's own way of showing them (skyStyles.ts).
// Pure: when an act goes off, where it is and how bright, so that node can play it a song. The
// client draws it all as one mesh (skyShow.ts there). Metres are the world's own.
//
// Which acts lead changes with each part of the song, so that an album never looks like one
// long firework. Nobody has to wait for the music either: whoever points up and presses sends
// a light of their own, and what it draws stays up there for a while and sings with the rest.
import { defineEffect } from './effects.ts'
import type { EffectRack } from './effects.ts'
import type { Rgb } from './color.ts'
import type { Resonance } from './engine.ts'
import type { V3 } from './motion.ts'
import { ease, smooth, unit } from './spectrum.ts'
import type { SkyStyle } from './skyStyles.ts'
import type { WorldColor } from './worldColor.ts'

export const SKY = {
  veils: 3, veilSteps: 60, blooms: 12, comets: 8, cometSteps: 7, rings: 3, ringSteps: 60, stars: 170, line: 48,
} as const
/** Seconds that each stays, and how long the melody's line looks back. */
export const BLOOM_LIFE = 3.8, KEPT_LIFE = 45, RING_LIFE = 2.6, LINE_STEP = 0.14
/** The most that somebody's own can hang there at once; the oldest makes room. */
export const KEPT = 5
export const SKY_TRIANGLES = (sparks: number) => 2 * (SKY.veils * SKY.veilSteps + SKY.blooms * (sparks + 1) + SKY.comets * SKY.cometSteps + SKY.rings * SKY.ringSteps + SKY.stars + SKY.line)

export type SkyAct = 'veils' | 'rings' | 'blooms' | 'stars' | 'line' | 'comets'
/** Who leads in one part of a song; the others keep `BEHIND` of themselves. */
export const PROGRAMMES: readonly (readonly SkyAct[])[] = [['veils', 'stars'], ['blooms', 'rings'], ['line', 'comets', 'veils'], ['rings', 'veils', 'blooms'], ['line', 'stars', 'blooms'], ['comets', 'rings', 'veils']]
export const BEHIND = 0.42

export type Bloom = { at: V3; age: number; life: number; size: number; tone: Rgb; note: number; figure: number; strength: number; /** Somebody's own, which stays. */ kept: boolean }
export type Comet = { from: V3; to: V3; age: number; life: number; tone: Rgb; strength: number; /** What it opens into when it gets there. */ opens: { size: number; figure: number; note: number; kept: boolean } | null }
export type SkyRing = { age: number; strength: number; note: number }

const lose = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const norm = ([x, y, z]: V3): V3 => { const long = Math.hypot(x, y, z) || 1; return [x / long, y / long, z / long] }
/** A note that belongs to what is playing: the strongest few of the harmony by turns; with nothing playing, a scale that is never wrong. */
export function inTune(harmony: ArrayLike<number> | null, turn: number): number {
  const order = harmony ? Array.from({ length: 12 }, (_, n) => n).filter(n => harmony[n]! > 0.25 * Math.max(...Array.from(harmony))).sort((a, b) => harmony[b]! - harmony[a]!) : []
  const from = order.length >= 2 && harmony![order[0]!]! > 0.05 ? order.slice(0, 4) : [0, 2, 4, 7, 9]
  return from[((turn % from.length) + from.length) % from.length]!
}

/** The effects of one world's sky, for the registry. */
export function skyEffects({ id, words }: Pick<SkyStyle, 'id' | 'words'>, triangles = 0) {
  const none = { draws: 0, triangles: 0, particles: 0 }
  return {
    veils: defineEffect({ id: 'sky-veils-' + id, label: words.veils, follows: 'The chord: each fold is one note, and climbs as that note sounds.',
      channels: { height: { mix: { mid: 0.55, intensity: 0.5 }, up: 260, down: 900 }, awake: { mix: { active: 1 }, up: 900, down: 2600 } }, cost: { draws: 1, triangles, particles: SKY.stars } }),
    rings: defineEffect({ id: 'sky-rings-' + id, label: words.rings, follows: 'Kick drums and bass notes.',
      channels: { strength: { mix: { low: 0.7, intensity: 0.4 }, up: 30, down: 500 } }, fires: { on: ['hit-low'], gapMs: 700, when: { low: 0.35 } }, cost: none }),
    blooms: defineEffect({ id: 'sky-blooms-' + id, label: words.blooms, follows: 'Snares and struck chords, one now and then; a whole volley for a drop, a crescendo or a new part of the song.',
      channels: { strength: { mix: { hitMid: 0.4, intensity: 0.75 }, up: 0, down: 500 } }, fires: { on: ['hit-mid', 'section', 'drop', 'crescendo'], gapMs: 420 }, cost: none }),
    stars: defineEffect({ id: 'sky-stars-' + id, label: words.stars, follows: 'Cymbals and everything high; each has a note of its own as well.',
      channels: { spark: { mix: { treble: 0.75, hitHigh: 0.5 }, up: 25, down: 320 } }, cost: none }),
    line: defineEffect({ id: 'sky-line-' + id, label: words.line, follows: 'The melody, drawn as it goes up and down.',
      channels: { sure: { mix: { noteSure: 1.5 }, up: 500, down: 1600 } }, cost: none }),
    comets: defineEffect({ id: 'sky-comets-' + id, label: words.comets, follows: 'Each new note of the melody.',
      channels: { strength: { mix: { noteSure: 0.6, intensity: 0.5 }, up: 100, down: 600 } }, fires: { on: ['note'], gapMs: 850, when: { noteSure: 0.15 } }, cost: none }),
  }
}

export class SkyShow {
  readonly style: SkyStyle
  /** 0 to 1 each: what the acts are at now. */
  readonly now = { veils: 0, height: 0, awake: 0, stars: 0, spark: 0, line: 0, rings: 0, /** Seconds of its own time, which does not run on for somebody who wants the world still. */ time: 0 }
  /** How much each act has of itself in this part of the song. */
  readonly share: Record<SkyAct, number> = { veils: 1, rings: 1, blooms: 1, stars: 1, line: 1, comets: 1 }
  /** Which note is how strong, C first, easing: no more than three rises a second (worldColor.ts). */
  readonly notes = new Float32Array(12)
  readonly blooms: Bloom[] = Array.from({ length: SKY.blooms }, () => ({ at: [0, -999, 0] as V3, age: Infinity, life: BLOOM_LIFE, size: 1, tone: [1, 1, 1], note: 0, figure: 0, strength: 0, kept: false }))
  readonly comets: Comet[] = Array.from({ length: SKY.comets }, () => ({ from: [0, -999, 0] as V3, to: [0, -999, 0] as V3, age: Infinity, life: 1, tone: [1, 1, 1], strength: 0, opens: null }))
  readonly rings: SkyRing[] = Array.from({ length: SKY.rings }, () => ({ age: Infinity, strength: 0, note: 0 }))
  /** The melody over the last seconds, newest first: how high it was, -1 to 1, how sure, and which note. */
  readonly line = Array.from({ length: SKY.line }, () => ({ high: 0, sure: 0, note: 0 }))
  /** How often each has gone off, for the tests and the page's own checks. */
  readonly went: Record<string, number> = {}
  /** One of somebody's own has left a hand, or has opened up there: for a sound of the world's own. */
  onSend: (from: V3, note: number) => void = () => {}
  onOpen: (at: V3, note: number) => void = () => {}
  private readonly color: WorldColor
  private readonly effects: ReturnType<typeof skyEffects>
  private eyes: V3 = [0, 1.6, 0]
  private look: V3 = [0, 0, 1]
  private harmony: ArrayLike<number> | null = null
  private playing = 0
  private soft = false
  private programme = 0
  private turn = 0
  private figure = 0
  private sent = 0
  private last: number | null = null
  private climb = 0
  /** The same with its corners rounded: how it is drawn. */
  private drawn = 0
  private lineAge = 0
  private away: (() => void)[] = []

  constructor(style: SkyStyle, color: WorldColor, triangles = 0) { this.style = style; this.color = color; this.effects = skyEffects(style, triangles) }
  get on() { return this.away.length > 0 }
  private count(id: string) { this.went[id] = (this.went[id] ?? 0) + 1 }

  mount(rack: EffectRack) {
    if (this.on) return
    const { now, effects } = this
    this.away = [
      rack.mount(effects.veils, ({ values, sound, profile, deltaMs }) => {
        this.hear(sound, profile.settings.soft || !!profile.reduced, deltaMs)
        now.veils = values.awake * this.share.veils; now.height = values.height; now.awake = values.awake
        const strength = profile.reacting ? Math.min(1, profile.strength * 1.3) : 0
        for (let n = 0; n < 12; n++) this.notes[n] = this.color.notes[n]! * strength
      }),
      rack.mount(effects.rings, ({ values, fired, sound }) => {
        now.rings = values.strength * this.share.rings
        if (!fired || (this.share.rings < 0.7 && this.turn++ % 2)) return
        const ring = this.rings.reduce((a, b) => b.age > a.age ? b : a); this.count('ring')
        ring.age = 0; ring.strength = (0.35 + 0.65 * values.strength) * this.share.rings; ring.note = sound.note ?? ring.note
      }),
      rack.mount(effects.blooms, ({ values, fired, sound }) => {
        if (!fired) return
        const volley = sound.events.some(e => e === 'section' || e === 'drop' || e === 'crescendo'), led = this.share.blooms
        // A snare falls twice in every bar: most of them are let go, and nearly all while others lead.
        if (!volley && lose(++this.turn) > 0.16 + 0.44 * led * led * values.strength) return
        const many = volley ? this.soft ? 1 : 3 + Math.round(2 * values.strength) : 1
        if (volley) this.count('volley')
        for (let i = 0; i < many; i++) this.rise({ delay: i * 0.22, strength: 0.5 + 0.5 * values.strength, size: (volley ? 1.25 : 0.8) * (0.8 + 0.4 * lose(this.turn * 3 + i)), figure: volley || led > 0.8 ? this.next() : -1 })
      }),
      rack.mount(effects.stars, ({ values }) => { now.spark = values.spark; now.stars = 0.3 + 0.7 * this.share.stars * now.awake }),
      rack.mount(effects.line, ({ values, sound, deltaMs }) => {
        now.line = values.sure * this.share.line
        // Up when the tune steps up, down when it steps down, and slowly back to the middle.
        if (sound.note !== null && sound.note !== this.last) { if (this.last !== null) this.climb += (((sound.note - this.last + 18) % 12) - 6) / 4.5; this.last = sound.note }
        this.climb = Math.max(-1, Math.min(1, ease(this.climb, (sound.height - 0.5) * 1.2, deltaMs, 1700))); this.drawn = ease(this.drawn, this.climb, deltaMs, 190)
        for (this.lineAge += deltaMs / 1000; this.lineAge >= LINE_STEP; this.lineAge -= LINE_STEP) { const old = this.line.pop()!; old.high = this.drawn; old.sure = Math.min(1, values.sure * 1.4); old.note = sound.note ?? old.note; this.line.unshift(old) }
      }),
      rack.mount(effects.comets, ({ values, fired, sound }) => {
        if (!fired || lose(++this.turn) > 0.2 + 0.8 * this.share.comets ** 1.5) return
        const { style, look } = this, side = lose(this.turn * 7) < 0.5 ? -1 : 1, yaw = Math.atan2(look[0], look[2]) + (lose(this.turn * 5) - 0.5) * 1.6, high = style.low + (style.high - style.low) * (0.45 + 0.5 * lose(this.turn * 11)), far = style.radius * (0.72 + 0.2 * lose(this.turn * 13)), at = (a: number, y: number): V3 => [this.style.middle[0] + Math.sin(a) * far, y, this.style.middle[2] + Math.cos(a) * far]
        this.count('comet'); this.fly({ from: at(yaw - side * 0.42, high), to: at(yaw + side * 0.42, high - (style.high - style.low) * 0.3 * style.comets), life: 1.5, tone: [...this.color.note(sound.note ?? 0)], strength: 0.4 + 0.6 * values.strength * this.share.comets, opens: null })
      }),
    ]
  }
  leave() {
    if (!this.on) return
    for (const gone of this.away) gone()
    this.away = []; Object.assign(this.now, { veils: 0, height: 0, awake: 0, stars: 0, spark: 0, line: 0, rings: 0 }); this.notes.fill(0)
    for (const b of this.blooms) b.age = Infinity
    for (const c of this.comets) c.age = Infinity
    for (const r of this.rings) r.age = Infinity
    for (const p of this.line) p.sure = 0
    this.last = null; this.climb = 0
  }

  /** What every act needs to know of the song: which part this is, and what is in tune. */
  private hear(sound: Resonance, soft: boolean, deltaMs: number) {
    this.soft = soft; this.harmony = sound.active > 0.2 ? sound.harmony : null; this.playing = sound.active
    if (sound.events.includes('start') || sound.events.includes('section')) this.programme = (this.programme + 1 + Math.floor(lose(sound.section * 3 + this.programme) * (PROGRAMMES.length - 1))) % PROGRAMMES.length
    const lead = PROGRAMMES[this.programme]!, all = smooth((sound.intensity - 0.72) / 0.28)
    // The bigger it gets, the fewer stand back.
    for (const act of Object.keys(this.share) as SkyAct[]) this.share[act] = ease(this.share[act], lead.includes(act) ? 1 : BEHIND + 0.3 * all, deltaMs, 1800)
  }
  private next() { return this.figure++ % this.style.figures.length }

  /** Somewhere near where they look, never right over their heads nor in each other's way. */
  private spot(seed: number): V3 {
    const { style, look, eyes } = this, yaw = Math.atan2(look[0], look[2]) + (lose(seed) - 0.5) * 1.9, far = style.radius * (0.5 + 0.34 * lose(seed + 0.5)), high = style.low + (style.high - style.low) * (0.3 + 0.6 * lose(seed + 0.9))
    return [style.middle[0] * 0.6 + eyes[0] * 0.4 + Math.sin(yaw) * far, high, style.middle[2] * 0.6 + eyes[2] * 0.4 + Math.cos(yaw) * far]
  }
  private rise({ delay, strength, size, figure }: { delay: number; strength: number; size: number; figure: number }) {
    let at = this.spot(++this.sent * 1.37)
    for (let tries = 0; tries < 6 && this.blooms.some(b => b.age < b.life * 0.6 && Math.hypot(...b.at.map((v, i) => v - at[i]!)) < this.style.bloom * 2.1); tries++) at = this.spot(++this.sent * 1.37)
    const note = inTune(this.harmony, this.sent); this.count('bloom')
    this.fly({ from: [at[0] * 0.92, at[1] - (this.style.high - this.style.low) * 0.55, at[2] * 0.92], to: at, life: 0.7, tone: [...this.color.note(note)], strength: strength * 0.6, opens: { size, figure, note, kept: false } }, -delay)
  }
  private fly(comet: Omit<Comet, 'age'>, age = 0) { Object.assign(this.comets.reduce((a, b) => (b.age - b.life > a.age - a.life ? b : a)), comet, { age }) }
  private open(at: V3, tone: Rgb, strength: number, { size, figure, note, kept }: NonNullable<Comet['opens']>) {
    const mine = this.blooms.filter(b => b.kept && b.age < b.life).sort((a, b) => b.age - a.age)
    if (kept && mine.length >= KEPT) mine[0]!.life = Math.min(mine[0]!.life, mine[0]!.age + 1.2)
    // The music never takes the place of what somebody hung there.
    const free = this.blooms.filter(b => !b.kept || b.age >= b.life), to = (free.length ? free : this.blooms).reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a))
    Object.assign(to, { at, tone, strength, size, figure, note, kept, age: 0, life: kept ? KEPT_LIFE : BLOOM_LIFE })
  }

  /** Opens one of somebody's own right there: something they threw has arrived. */
  hang(at: V3, note: number) { this.count('hung'); this.open(at, [...this.color.note(note)], 1, { size: 0.85, figure: this.next(), note, kept: true }); this.onOpen(at, note) }
  /** From something that was struck, straight up: it opens overhead and is gone again. */
  flare(from: V3, note: number) {
    const { style } = this, high = Math.max(from[1] + 4, style.low + (style.high - style.low) * (0.25 + 0.3 * lose(++this.sent * 1.9))), tone: Rgb = [...this.color.note(note)]; this.count('flare')
    this.fly({ from: [...from], to: [from[0] * 0.95, high, from[2] * 0.95], life: 0.4 + (high - from[1]) / 34, tone, strength: 0.9, opens: { size: 0.62, figure: -1, note, kept: false } })
  }
  /** Whether a press that way is one for the sky: up, and at nothing else. */
  static up(way: readonly number[]) { return way[1]! / (Math.hypot(way[0]!, way[1]!, way[2]!) || 1) > 0.36 }
  /** Sends one up from a hand. False when that way is no sky. */
  launch(from: V3, way: readonly number[]): boolean {
    if (!SkyShow.up(way)) return false
    const w = norm([way[0]!, way[1]!, way[2]!]), { style } = this
    // As far as the sky goes that way, and nearer if it would be out of reach.
    let far = Math.min(style.radius * 0.72, Math.max(4, (style.low + (style.high - style.low) * 0.72 - from[1]) / w[1]))
    far = Math.max(style.bloom * 2.2, far)
    const note = inTune(this.harmony, this.sent++)
    this.count('sent'); this.onSend(from, note)
    this.fly({ from: [from[0] + w[0] * 0.3, from[1] + w[1] * 0.3, from[2] + w[2] * 0.3], to: [from[0] + w[0] * far, from[1] + w[1] * far, from[2] + w[2] * far], life: 0.45 + far / 42, tone: [...this.color.note(note)], strength: 1, opens: { size: 1, figure: this.next(), note, kept: true } })
    return true
  }

  /** Once a frame. `pace` 0 keeps it still: only what somebody sends moves then. */
  step(deltaMs: number, eyes: V3, look: V3, pace = 1) {
    const dt = Math.max(0, Math.min(0.1, deltaMs / 1000)); this.eyes = eyes; if (Math.hypot(look[0], look[2]) > 0.05) this.look = look
    this.now.time = (this.now.time + dt * pace) % 3600
    for (const b of this.blooms) b.age += dt
    for (const r of this.rings) r.age += dt
    for (const c of this.comets) {
      const before = c.age; c.age += dt
      if (c.opens && before < c.life && c.age >= c.life) { const { opens } = c; c.opens = null; this.open(c.to, c.tone, opens.kept ? 1 : c.strength / 0.6, opens); if (opens.kept) this.onOpen(c.to, opens.note) }
    }
  }
  /** How bright a bloom is and how far open, 0 to 1 each, and how far it has come apart. With reduced flashing it only swells. */
  shows(b: Bloom): { lit: number; open: number; loose: number } {
    if (!(b.age < b.life)) return { lit: 0, open: 0, loose: 0 }
    const swell = this.soft ? 0.9 : 0.16, open = 1 - Math.exp(-b.age * (this.soft ? 1.8 : 4.2)), left = b.life - b.age
    if (b.kept) { const sings = 0.42 + 0.3 * Math.exp(-b.age * 0.8) + 0.5 * (this.notes[b.note] ?? 0) * this.playing; return { lit: smooth(b.age / swell) * smooth(left / 2.5) * Math.min(1, sings), open, loose: smooth(1 - left / 2.5) } }
    return { lit: b.strength * smooth(b.age / swell) * smooth(left / (b.life * 0.62)), open, loose: smooth((b.age - 1.7) / (b.life - 1.5)) }
  }
  ringLit(r: SkyRing) { return r.age < RING_LIFE ? unit(r.strength) * smooth(r.age / (this.soft ? 0.7 : 0.14)) * (1 - r.age / RING_LIFE) ** 1.3 : 0 }
  cometLit(c: Comet) { return c.age >= 0 && c.age < c.life + 0.5 ? c.strength * smooth(c.age / 0.12) * smooth((c.life + 0.5 - c.age) / 0.5) : 0 }
}
