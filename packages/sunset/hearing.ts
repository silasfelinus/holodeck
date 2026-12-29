// What each of the beach's effects (effects.ts) does, as plain numbers: how far a ring has run
// out from the sun, where a wave is on its way in, how bright each lamp is. The rack writes them
// once a frame while somebody is there; sunsetBeach.ts gives them to the shaders and to whoever
// dances. Nothing here draws, so node can play it a song and look.
import { keepTime } from '../abyssal/hearing.ts'
import type { Rgb } from '../resonance/color.ts'
import type { EffectFrame, EffectRack } from '../resonance/effects.ts'
import { paletteFor } from '../resonance/profiles.ts'
import type { EffectSettings } from '../resonance/profiles.ts'
import { WorldColor } from '../resonance/worldColor.ts'
import { smooth } from '../space-couch/sculpt.ts'
import * as effects from './effects.ts'
import { LIT } from './kit.ts'
import type { Vec3 } from './plan.ts'

/** Lamps, by whose they are (kit.ts, LIT); the last eight are the four bands of the music and room for more. */
export const LAMPS = 56
export const SHOCKS = 3, SHOCK_LIFE = 1.5, SHOCK_SPEED = 0.62
export const KICKS = 2, KICK_LIFE = 2.1, KICK_SPEED = 13
/** Waves on their way in at once, where one gets up, where it is over, and how fast it comes. */
export const BREAKERS = 3, BREAKS_FROM = 47, BREAKS_TO = 18, BREAKER_SPEED = 4.4
export const BURSTS = 6, BURST_LIFE = 2.6, SPRAY = 240
/** Seconds between waves on a beach with no music on it. */
export const LULL = 9.5
type Four = [number, number, number, number]
const fresh = () => ({
  music: 0, awake: 0, wild: 0,
  /** x: how much brighter the sky is; y: how much of it is cloud. */ heat: [0, 0, 0, 0] as Four,
  /** What the rare events do: x a second sun, y dimmer, z greener. */ odd: [0, 0, 0, 0] as Four,
  spectacle: [0, 0, 0, 0] as Four,
  finale: [0, 0, 0, 0] as Four,
  sunUp: 0.105, /** Which way the slits have run, the glow of the beat, and the warning sign: turned how far, how plain. */ beatIn: [0, 0, 0, 0] as Four,
  /** How far mushroom clouds have gone up, and how hot they are. */ plume: [0, 0, 0, 0] as Four, veil: [0.14, 0.4, 0, 0] as Four, /** Where a bolt stands, how high, its own number, how bright. */ bolt: [0, 0.6, 0, 0] as Four,
  visitor: [0, 0, 0, 0] as Four, run: [0, 0, 0, 0] as Four, /** Where the lamp on Crabigail's back is, and which way it looks. */ lens: [0, -99, 0, 0] as Four,
  swell: 0.18, swash: 0, glitter: 0, seaRing: [0, 0, 0, 0] as Four,
  glass: 0, grains: 0, flakes: 0, fire: 0.18, tubes: 0, neon: 0, wind: 1,
  /** For whoever dances: beats, how sure they are, how lively it is; which figure, which before it, and how far over. */
  dance: { beats: 0, sure: 0, lively: 0.12, figure: 0, before: 0, turn: 1 },
  /** The serpent: how high the tune lies, and how wide his mouth is. */ sing: { high: 0.4, open: 0, note: 0, lit: 0 },
  /** Claws: 1 at a clap, and back. */ snap: 0, light: 0,
  band: { kick: 0, snare: 0, hat: 0, bass: 0, plays: 0, sax: 0, side: 0 },
})
export class BeachHearing {
  readonly now = fresh()
  readonly lamps = new Float32Array(LAMPS)
  /** What hands have lit, on top of the music: it goes out by itself. */
  readonly touched = new Float32Array(LAMPS)
  readonly notes = new Float32Array(12)
  readonly towers = new Float32Array(12)
  readonly opens = new Float32Array(12)
  readonly color = new WorldColor(effects.SUNSET_PALETTE)
  readonly shocks = Array.from({ length: SHOCKS }, () => ({ radius: 0, lit: 0, age: SHOCK_LIFE, strength: 0 }))
  readonly kicks = Array.from({ length: KICKS }, () => ({ radius: 0, lit: 0, age: KICK_LIFE, strength: 0 }))
  /** Waves: how far out, how high they stand, and how far they have toppled. */
  readonly breakers = Array.from({ length: BREAKERS }, (_, i) => ({ at: BREAKS_TO, high: 0, over: 0, seed: i * 2.1, strength: 0, on: false }))
  readonly bursts = Array.from({ length: BURSTS }, () => ({ at: [0, -99, 0] as Vec3, age: BURST_LIFE, size: 0, tone: [1, 0.9, 0.6] as Rgb }))
  /** How often each has gone off, for the tests and the page's own checks. */
  readonly went: Record<string, number> = {}
  harmony: ArrayLike<number> | null = null
  /** How wide the serpent means to open its mouth: a head of that size takes a moment over it. */
  private mouth = 0
  private shock = 0; private kick = 0; private burst = 0; private lull = 3; private bolts = 0; private seaRing = { age: 9, strength: 0 }
  private away: (() => void)[] = []

  get on() { return this.away.length > 0 }
  private count(id: string) { this.went[id] = (this.went[id] ?? 0) + 1 }
  /** Sand, sparks or confetti, from one place. */
  puff(at: Vec3, tone: Rgb, size = 0.7) { Object.assign(this.bursts[this.burst++ % BURSTS]!, { at: [...at], age: 0, size, tone: [...tone] }) }
  /** A ring over the sand, by hand. */
  thump(strength: number) { const k = this.kicks[this.kick++ % KICKS]!; k.age = 0; k.strength = strength; this.count('thump') }
  /** A ring on the sea, from there out: something large has slapped it. */
  slap(x: number, z: number, strength: number) { this.now.seaRing[0] = x; this.now.seaRing[1] = z; this.seaRing = { age: 0, strength }; this.count('slap') }
  /** One more wave. False when three are on their way already. */
  roll(strength: number): boolean {
    const free = this.breakers.find(b => !b.on), last = Math.max(-1, ...this.breakers.filter(b => b.on).map(b => b.at)); if (!free || last > BREAKS_FROM - 8) return false
    Object.assign(free, { on: true, at: BREAKS_FROM, strength, seed: (free.seed * 1.7 + 0.9) % 6.28 }); this.lull = 0; this.count('wave'); return true
  }

  /** Puts them on the rack. `follow` hears somebody's own settings, `each` everything the rack knows, once a frame. */
  mount(rack: EffectRack, follow: (settings: EffectSettings) => void, each: (frame: EffectFrame) => void = () => {}) {
    if (this.on) return
    const { now } = this
    this.away = [
      rack.mount(effects.BEACH_AT_REST, frame => {
        const { values, sound, profile, deltaMs } = frame
        follow(profile.settings); this.harmony = sound.active > 0.2 ? sound.harmony : null; now.music = sound.active; now.awake = values.awake; now.wild = profile.reacting ? smooth(0.78, 1, profile.strength) : 0
        this.color.setPalette(paletteFor(profile.settings, effects.SUNSET_PALETTE)); this.color.update(sound, deltaMs, profile.reacting); each(frame as unknown as EffectFrame)
      }),
      rack.mount(effects.SKY_BURNS, ({ values }) => { now.heat[0] = values.bright; now.heat[1] = values.cover; now.sunUp = 0.105 + 0.030 * values.cover - 0.010 * values.sunk }),
      rack.mount(effects.CORONA, ({ values, sound }) => { for (let n = 0; n < 12; n++) this.notes[n] = Math.min(1, this.color.notes[n]! * 0.85 + 0.35 * sound.chroma[n]! ** 2) * values.much }),
      rack.mount(effects.SHOCK_RINGS, ({ values, fired, profile, deltaMs }) => {
        const dt = deltaMs / 1000, soft = profile.settings.soft || !!profile.reduced
        if (fired) { this.count('shock'); const s = this.shocks[this.shock++ % SHOCKS]!; s.age = 0; s.strength = (0.35 + 0.65 * values.strength) * (soft ? 0.45 : 1) }
        for (const s of this.shocks) { s.age = Math.min(SHOCK_LIFE, s.age + dt); s.radius = 0.24 + s.age * SHOCK_SPEED; s.lit = s.strength * smooth(0, soft ? 0.4 : 0.06, s.age) * (1 - s.age / SHOCK_LIFE) ** 1.3 }
      }),
      rack.mount(effects.SUN_SLITS, ({ values, sound, profile, deltaMs }) => { const b = now.beatIn; b[0] = keepTime(b[0], 9, (sound.beatCount + sound.beatPhase), 8, values.sure, deltaMs / 1000) % 64; b[1] = values.glow * (profile.settings.soft ? 0.4 : 1) }),
      rack.mount(effects.PLUMES, ({ values, fired, sound, deltaMs }) => { if (fired) this.count('plume'); now.plume[0] = values.climb; now.plume[1] = values.hot; now.beatIn[2] = (now.beatIn[2] + deltaMs / 1000 * 0.25) % (Math.PI * 2); now.beatIn[3] += ((sound.build > 0.62 ? 1 : 0) - now.beatIn[3]) * (1 - Math.exp(-deltaMs / 900)) }),
      rack.mount(effects.FALLOUT_VEILS, ({ values, sound, deltaMs }) => { now.veil[0] = values.much; now.veil[1] += (sound.height - now.veil[1]) * (1 - Math.exp(-deltaMs / 700)); now.veil[2] = 0.35 * sound.hitHigh }),
      rack.mount(effects.GREEN_BOLTS, ({ values, fired, profile, deltaMs }) => {
        const b = now.bolt; b[3] *= Math.exp(-deltaMs / 170)
        if (fired && !profile.settings.soft && !profile.reduced) { this.count('bolt'); const k = this.bolts++; b[0] = -1.15 + 2.3 * ((k * 0.618) % 1); b[1] = 0.45 + 0.25 * ((k * 0.37) % 1); b[2] = (k * 0.731) % 1; b[3] = 0.35 + 0.5 * values.much }
      }),
      rack.mount(effects.FALLOUT, ({ values }) => { now.flakes = values.spark }),
      rack.mount(effects.SWELL, ({ values }) => { now.swell = values.high }),
      rack.mount(effects.BREAKERS_ROLL, ({ values, fired, sound, deltaMs }) => {
        this.lull += deltaMs / 1000; const strength = 0.45 + 0.75 * values.high
        if ((fired && sound.beatCount % 8 === 0) || this.lull > (sound.active > 0.5 ? 5.2 : LULL)) this.roll(sound.active > 0.3 ? strength : 0.5)
        this.waves(deltaMs / 1000)
      }),
      rack.mount(effects.GLITTER_ROAD, ({ values }) => { now.glitter = values.wide }),
      rack.mount(effects.KICK_RINGS, ({ values, fired, profile, deltaMs }) => {
        const dt = deltaMs / 1000, soft = profile.settings.soft || !!profile.reduced
        if (fired) { this.count('kick'); const k = this.kicks[this.kick++ % KICKS]!; k.age = 0; k.strength = (0.4 + 0.6 * values.strength) * (soft ? 0.5 : 1); now.band.kick = 1 }
        now.band.kick *= Math.exp(-dt / 0.12)
        for (const k of this.kicks) { k.age = Math.min(KICK_LIFE, k.age + dt); k.radius = 0.8 + k.age * KICK_SPEED; k.lit = k.strength * smooth(0, soft ? 0.4 : 0.07, k.age) * (1 - k.age / KICK_LIFE) ** 1.2 }
      }),
      rack.mount(effects.SAND_IS_GLASS, ({ values }) => { now.glass = values.glow }),
      rack.mount(effects.GRAINS, ({ values, sound, deltaMs }) => { now.grains = values.glint; now.band.hat = Math.max(sound.hitHigh, now.band.hat * Math.exp(-deltaMs / 110)) }),
      rack.mount(effects.BOARDS_LIGHT, ({ values, sound }) => { for (let n = 0; n < 12; n++) this.lamps[LIT.board + n] = Math.min(1.1, sound.chroma[n]! ** 1.6 * values.glow) }),
      rack.mount(effects.CASTLE_CLIMBS, ({ values, deltaMs }) => { for (let n = 0; n < 12; n++) this.towers[n]! += (this.color.notes[n]! * values.high - this.towers[n]!) * (1 - Math.exp(-deltaMs / 110)) }),
      rack.mount(effects.ANEMONES_OPEN, ({ values }) => { for (let n = 0; n < 12; n++) this.opens[n] = Math.min(1, this.color.notes[n]! * 1.2) * values.open }),
      rack.mount(effects.LAMPS_LIGHT, ({ values, sound }) => {
        const { lamps } = this; now.neon = values.neon; now.fire = values.fire; now.tubes = values.tubes
        ;[sound.sub, sound.bass, sound.mid, sound.treble].forEach((v, i) => { lamps[48 + i] = Math.min(1, 0.06 + v * (1.0 + 0.25 * i)) })
      }),
      rack.mount(effects.MONSTERS_DANCE, ({ values, fired, sound, deltaMs }) => {
        const d = now.dance, dt = deltaMs / 1000; d.sure = values.sure; d.lively = values.lively; d.beats = keepTime(d.beats / 8, 6, sound.beatCount + sound.beatPhase, 8, values.sure, dt) * 8
        // Heard with others, it goes by the part of the song, so that everybody sees them dance the same.
        const figure = sound.shared ? sound.section % FIGURES : fired ? (d.figure + 1) % FIGURES : d.figure
        if (figure !== d.figure && d.turn >= 1) { this.count('figure'); d.before = d.figure; d.figure = figure; d.turn = 0 }
        d.turn = Math.min(1, d.turn + dt / 2.2)
      }),
      rack.mount(effects.SERPENT_SINGS, ({ values, fired, sound, deltaMs }) => { const s = now.sing, dt = deltaMs / 1000; s.high += (sound.height - s.high) * (1 - Math.exp(-dt / 0.45)); s.lit = values.sings; if (fired && sound.note !== null) { this.count('sung'); s.note = sound.note; this.mouth = 0.45 + 0.55 * values.sings } this.mouth += (values.sings * 0.30 - this.mouth) * (1 - Math.exp(-dt / 0.24)); s.open += (this.mouth - s.open) * (1 - Math.exp(-dt / 0.05)) }),
      rack.mount(effects.CLAWS_CLAP, ({ fired, deltaMs }) => { const dt = deltaMs / 1000; if (fired) { this.count('snap'); now.snap = 1; now.band.snare = 1; now.band.side = 1 - now.band.side } now.snap *= Math.exp(-dt / 0.14); now.band.snare *= Math.exp(-dt / 0.12); now.light = (now.light + dt * (0.5 + 1.1 * now.dance.lively)) % (Math.PI * 2) }),
      rack.mount(effects.BAND_PLAYS, ({ values }) => { Object.assign(now.band, { bass: values.bass, plays: values.plays, sax: values.sax }) }),
    ]
  }
  /** Waves come in, stand up, topple over and run up the sand. */
  private waves(dt: number) {
    const { now } = this; let up = 0
    for (const b of this.breakers) {
      if (!b.on) { b.high = b.over = 0; continue }
      b.at -= BREAKER_SPEED * dt; const t = (BREAKS_FROM - b.at) / (BREAKS_FROM - BREAKS_TO)
      b.high = b.strength * 2.1 * smooth(0, 0.42, t) * smooth(1, 0.72, t); b.over = smooth(0.50, 0.74, t) * smooth(1.02, 0.9, t)
      if (t > 0.86) up = Math.max(up, b.strength * smooth(0.86, 1.0, t)); if (t >= 1.05) b.on = false
    }
    now.swash += (Math.min(1, up) - now.swash) * (1 - Math.exp(-dt / (up > now.swash ? 0.7 : 2.2)))
  }
  /** Once a frame, after the rack: what goes on by itself, and every lamp. */
  step(dt: number, seconds: number, pace = 1) {
    const { now, lamps, touched, notes } = this, ring = this.seaRing
    for (const b of this.bursts) b.age = Math.min(BURST_LIFE, b.age + dt)
    ring.age += dt; now.seaRing[2] = ring.age * 9; now.seaRing[3] = ring.strength * smooth(0, 0.1, ring.age) * Math.max(0, 1 - ring.age / 3.2)
    now.wind = (0.65 + 0.35 * Math.sin(seconds * 0.23) + 0.6 * now.awake * now.dance.lively) * pace
    for (let i = 0; i < LAMPS; i++) touched[i]! *= Math.exp(-dt / 0.55)
    // With no music one slow light goes round the twelve, and nothing is quite out.
    const rest = 1 - now.awake, round = (n: number) => 0.05 + 0.24 * rest * Math.max(0, Math.cos(seconds * 0.5 - n * 0.5236)) ** 6, blink = (n: number) => 0.55 + 0.45 * Math.sin(seconds * (2.1 + n) + n * 3)
    for (let n = 0; n < 12; n++) { lamps[n] = Math.min(1.2, notes[n]! + round(n)); lamps[LIT.board + n] = Math.max(lamps[LIT.board + n]!, round(n)) }
    for (let i = 0; i < 4; i++) lamps[LIT.drum + i] = 0.16 + 0.75 * (notes[[0, 4, 7, 9][i]!] ?? 0)
    lamps[LIT.always] = 0.85; lamps[LIT.neon] = 0.55 + 0.5 * now.neon; lamps[LIT.bass] = 0.25 + 0.85 * now.glass; lamps[LIT.snare] = 0.25 + 0.75 * now.band.snare; lamps[LIT.fire] = 0.5 + 0.6 * now.fire; lamps[LIT.beacon] = 0.55 + 0.5 * now.beatIn[1]; lamps[LIT.lamps] = 0.35; lamps[LIT.bingo] = 0.5 + 0.35 * now.neon
    for (let i = 0; i < 5; i++) lamps[LIT.cabana + i] = 0.5 + 0.18 * blink(i * 0.3) + 0.3 * now.neon
    lamps[LIT.tube] = 0.8; lamps[LIT.torch] = 0.62 + 0.18 * blink(1.3) + 0.35 * now.fire; lamps[LIT.dial] = 0.7; lamps[LIT.hat] = 0.4 + 0.6 * now.band.hat
    for (let i = 0; i < 4; i++) if (!this.on) lamps[48 + i] = 0.12
    for (let i = 0; i < LAMPS; i++) lamps[i] = Math.min(1.35, Math.max(lamps[i]!, touched[i]!))
  }
  /** Takes them off again; the beach is at rest when somebody comes back. */
  leave() {
    if (!this.on) return
    for (const gone of this.away) gone()
    this.away = []; Object.assign(this.now, fresh()); this.lamps.fill(0); this.touched.fill(0); this.notes.fill(0); this.towers.fill(0); this.opens.fill(0); this.harmony = null
    for (const s of this.shocks) s.age = SHOCK_LIFE
    for (const k of this.kicks) k.age = KICK_LIFE
    for (const b of this.breakers) b.on = false
    for (const b of this.bursts) b.age = BURST_LIFE
  }
}
/** How many figures the monsters have (dance.ts). */
export const FIGURES = 4
