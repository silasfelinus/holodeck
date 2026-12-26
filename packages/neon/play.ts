// What there is to play with in Neon Neko Underground, and how each part of the music shows on
// the roof (Conductor resonance-worlds t-030). Its owner after his first visit in a headset: "Every
// room need more interactibles and every room needs more vibrant and expressive audio
// responses." So nearly everything one can point at answers, in tune with the song; and kick,
// snare, cymbals, chord and melody each have something of their own that nobody has to look for.
// Pure, in the club's own metres: neonClub.ts draws and sounds what this says.
import { WORLD_PALETTES, noteColor } from '../resonance/color.ts'
import type { Rgb } from '../resonance/color.ts'
import { defineEffect } from '../resonance/effects.ts'
import type { EffectRack } from '../resonance/effects.ts'
import { SILENCE } from '../resonance/engine.ts'
import type { Resonance } from '../resonance/engine.ts'
import type { FloaterHand, FloaterStyle } from '../resonance/floaters.ts'
import { inTune } from '../resonance/skyShow.ts'
import type { Vec3 } from './blob.ts'
import { BEANS, CANNONS, CANNON_HIGH, DRONES, GRID, LANTERNS, PADS, PAW, RAIL, RAIN_SIGN, SIGNS, TILES, TREES, droneAt, onPaw, padAt, placed, shipAt, unplaced } from './plan.ts'

// ---- One part of the music each. What stands here only to be played on is counted with the kick.
export const KICK = defineEffect({ id: 'neon-kick', label: 'A ring of light runs out over the roof from the booth, and the speakers punch', follows: 'Every kick drum.',
  channels: { strength: { mix: { low: 0.6, intensity: 0.5 }, up: 20, down: 420 }, punch: { mix: { hitLow: 1 }, up: 12, down: 230, light: false } }, fires: { on: ['hit-low'], gapMs: 380, when: { low: 0.2 } }, cost: { draws: 3, triangles: 2900, particles: 0 } })
export const SNARE = defineEffect({ id: 'neon-snare', label: 'The paper lanterns jump on their strings, and one neon sign after another flares up', follows: 'Snares and claps.',
  channels: { jump: { mix: { hitMid: 1 }, up: 15, down: 320, light: false } }, fires: { on: ['hit-mid'], gapMs: 360 }, cost: { draws: 2, triangles: 9_600, particles: 0 } })
export const HATS = defineEffect({ id: 'neon-hats', label: 'Sparks run along the rail, and the drones blink', follows: 'Hi-hats, cymbals and everything high.',
  channels: { glint: { mix: { hitHigh: 0.75, treble: 0.5 }, up: 15, down: 200 } }, cost: { draws: 1, triangles: 3700, particles: 0 } })
export const GARDEN = defineEffect({ id: 'neon-garden', label: 'Each cherry tree has a note and lights up from inside as that note sounds; light climbs the vines', follows: 'The chord.',
  channels: { much: { mix: { active: 0.5, mid: 0.4, energy: 0.35 }, up: 260, down: 1100 } }, cost: { draws: 8, triangles: 25_000, particles: 0 } })
export const TUNE = defineEffect({ id: 'neon-tune', label: 'Each new note sends a bike of light round the rail, and a wave through the traffic', follows: 'The melody.',
  channels: { sure: { mix: { noteSure: 0.8, intensity: 0.4 }, up: 60, down: 700 } }, fires: { on: ['note'], gapMs: 240, when: { noteSure: 0.12 } }, cost: { draws: 1, triangles: 260, particles: 0 } })
export const BOARDS_PLAY = defineEffect({ id: 'neon-boards', label: 'Great screens over the city show the song: a cat that sings it, its notes in a ring, its bars and its wave', follows: 'Everything; each part of a song has another picture.',
  channels: { mouth: { mix: { noteSure: 0.7, mid: 0.4 }, up: 60, down: 260, light: false }, awake: { mix: { active: 1 }, up: 700, down: 2400 } }, cost: { draws: 3, triangles: 2700, particles: 0 } })
export const FOG = defineEffect({ id: 'neon-fog', label: 'All four fog cannons go off, and confetti falls', follows: 'Drops, crescendos and a new part of the song.',
  channels: { much: { mix: { intensity: 1 }, up: 0, down: 600, light: false } }, fires: { on: ['drop', 'crescendo', 'section'], gapMs: 5200 }, cost: { draws: 3, triangles: 2800, particles: 230 } })
export const PLAY_EFFECTS = [KICK, SNARE, HATS, GARDEN, TUNE, BOARDS_PLAY, FOG] as const

/** Balls of light to bat about, over the open part of the floor and at the height of a hand. */
export const BALLS: FloaterStyle = { look: 'holo', many: 14, size: [0.13, 0.24], middle: [0, -4.2], ring: [2.2, 6.4], high: [1, 2.1], glides: 1.2, lifts: 0.8 }

// ---- The beat machine
export const ROWS = ['kick', 'clap', 'hat', 'meow', 'bass'] as const
export type Row = typeof ROWS[number]
/** Beats to begin with, a row to a string. */
export const BEATS: readonly (readonly string[])[] = [
  ['x.x.x.x.', '..x...x.', '.x.x.x.x', '.......x', 'x..x..x.'], ['x..x..x.', '..x...x.', 'xxxxxxxx', '...x....', 'x..x..xx'],
  ['x...x...', '....x...', 'x.xxx.xx', '.x...x..', 'x.....x.'], ['xx..x.x.', '..x..xx.', '.x.x.x.x', '..x....x', 'x.x..x..'],
]
/** Seconds that it goes on by itself after the last touch, and the last of them in which it fades. */
export const PLAYS_ON = 75, FADES = 8
/** Beats a minute with no music to keep to. */
const OWN_PACE = 112

export type Answer =
  | { kind: 'pad'; index: number; row: Row; on: boolean; note: number; at: Vec3 } | { kind: 'ear'; index: number; at: Vec3 } | { kind: 'step'; row: Row; note: number; at: Vec3; loud: number }
  | { kind: 'bean'; index: number; note: number; at: Vec3; hard: number } | { kind: 'cannon'; index: number; at: Vec3 } | { kind: 'sign'; index: number; note: number; at: Vec3; on: boolean }
  | { kind: 'tree'; index: number; note: number; at: Vec3 } | { kind: 'lantern'; index: number; note: number; at: Vec3 } | { kind: 'drone'; index: number; at: Vec3 } | { kind: 'ship'; note: number; at: Vec3 }
  | { kind: 'tile'; note: number; at: Vec3 }
export type What = Exclude<Answer['kind'], 'step'>
export type Aim = { what: What; index: number; far: number; at: Vec3 }
export type Burst = { at: Vec3; age: number; /** 0 confetti, 1 petals. */ kind: number; tone: Rgb; much: number }
/** Seconds: a burst, a plume of fog, a drone's loop, a ring over the roof, a bike on the rail, and rain. */
export const BURST_LIFE = 4.2, PLUME = 2.9, LOOP = 1.15, RING = 1.7, BIKE = 3.2, RAIN = 80
export const BURSTS = 6, RINGS = 3, BIKES = 6
const REACH = 16, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ease = (now: number, to: number, dt: number, s: number) => now + (to - now) * (1 - Math.exp(-dt / s))
const dot = (a: Readonly<Vec3>, b: Readonly<Vec3>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export class ClubPlay {
  /** Which pads are down, and how brightly each is lit by a hand or by the bar going past. */
  readonly pads = Uint8Array.from({ length: PADS }, (_, i) => +(BEATS[0]![Math.floor(i / GRID.steps)]![i % GRID.steps] === 'x'))
  readonly padLit = new Float32Array(PADS + 2)
  /** The step that sounds now; seconds that the machine still plays. */
  step_ = 0; runs = 0
  readonly beans = new Float32Array(BEANS.length)
  /** Seconds since each went off. */
  readonly cannons = new Float32Array(CANNONS.length).fill(99)
  readonly fired = new Float32Array(CANNONS.length)
  /** Whether somebody has switched a sign on, how brightly it burns, and whether it swings. */
  readonly signOn = new Uint8Array(SIGNS.length).fill(1)
  readonly signs = new Float32Array(SIGNS.length)
  private readonly flare = new Float32Array(SIGNS.length)
  /** How much each is shaking. */
  readonly trees = new Float32Array(TREES.length)
  readonly lanterns = new Float32Array(LANTERNS.length)
  /** Seconds left of each drone's loop. */
  readonly loops = new Float32Array(DRONES)
  readonly bursts: Burst[] = Array.from({ length: BURSTS }, () => ({ at: [0, -99, 0], age: 99, kind: 0, tone: [1, 1, 1], much: 0 }))
  readonly rings = Array.from({ length: RINGS }, () => ({ age: 99, much: 0 }))
  readonly bikes = Array.from({ length: BIKES }, () => ({ from: 0, way: 1, age: 99, much: 0, note: 0 }))
  /** What the music does here now, 0 to 1 each. */
  readonly now = { kick: 0, punch: 0, jump: 0, glint: 0, garden: 0, tune: 0, mouth: 0, awake: 0 }
  /** Seconds left of rain, and how much of it there is. */
  rain = 0; wet = 0
  /** How far the traffic has come, and which picture is on the great screens. */
  travel = 0; picture = 0; turned = 1
  /** Seconds since somebody hailed the airship. */
  hailed = 99
  time = 0; ownTime = 0
  readonly went: Record<string, number> = {}
  onAnswer: (answer: Answer, side: string | null) => void = () => {}
  /** Each note as somebody's own colours have it. */
  tone: (note: number) => Rgb = note => noteColor(note, WORLD_PALETTES.neon, 0.62)
  sound: Resonance = SILENCE
  private away: (() => void)[] = []
  private soft = false
  private turn = 0
  private beat = 1
  private clock = 0
  private counted = -1
  private sign = 0
  private readonly was = new Map<string, Vec3>()
  private readonly held = new Map<string, string>()

  get on() { return this.away.length > 0 }
  private count(id: string) { this.went[id] = (this.went[id] ?? 0) + 1 }
  private note(step = this.turn++) { return inTune(this.sound.active > 0.2 ? this.sound.harmony : null, step) }

  mount(rack: EffectRack) {
    if (this.on) return
    const { now } = this
    this.away = [
      rack.mount(KICK, ({ values, fired, sound, profile }) => {
        this.sound = sound; this.soft = profile.settings.soft; now.kick = values.strength; now.punch = values.punch
        if (fired && !this.soft) this.shock(0.35 + 0.65 * values.strength)
      }),
      rack.mount(SNARE, ({ values, fired }) => {
        now.jump = this.soft ? values.jump * 0.4 : values.jump; if (!fired) return
        this.sign = (this.sign + 3) % SIGNS.length; this.flare[this.sign] = this.soft ? 0.3 : 0.75
        LANTERNS.forEach((_, i) => { if ((i + this.sign) % 2) this.lanterns[i] = Math.max(this.lanterns[i]!, 0.35) })
      }),
      rack.mount(HATS, ({ values }) => { now.glint = this.soft ? values.glint * 0.4 : values.glint }),
      rack.mount(GARDEN, ({ values }) => { now.garden = values.much }),
      rack.mount(TUNE, ({ values, fired, sound }) => {
        now.tune = values.sure; if (!fired) return
        const bike = this.bikes.reduce((a, b) => b.age > a.age ? b : a), n = ++this.turn
        Object.assign(bike, { from: RAIL * (n % 2 ? 0.5 : 0) + (n * 7.3) % 20, way: n % 3 ? 1 : -1, age: 0, much: 0.45 + 0.55 * values.sure, note: sound.note ?? 0 }); this.count('bike')
      }),
      rack.mount(BOARDS_PLAY, ({ values, sound }) => { now.mouth = values.mouth; now.awake = values.awake; if (sound.events.includes('section') || sound.events.includes('start')) this.change() }),
      rack.mount(FOG, ({ fired, sound }) => {
        if (!fired || this.soft) return
        const big = !sound.events.every(e => e === 'section'); CANNONS.forEach((_, i) => { if (big || i % 2 === this.turn % 2) this.blow(i) })
        if (big) this.burst([0, 5.2, 0.4], 0, 1)
      }),
    ]
  }
  leave() { for (const gone of this.away) gone(); this.away = []; Object.assign(this.now, { kick: 0, punch: 0, jump: 0, glint: 0, garden: 0, tune: 0, mouth: 0, awake: 0 }); this.sound = SILENCE; this.runs = 0; this.rain = 0; this.was.clear(); this.held.clear() }
  private change() { this.picture++; this.turned = 0 }
  /** A ring over the roof from the booth. */
  private shock(much: number) { Object.assign(this.rings.reduce((a, b) => b.age > a.age ? b : a), { age: 0, much }); this.count('ring') }
  burst(at: Vec3, kind: number, much: number, note = this.note()) { Object.assign(this.bursts.reduce((a, b) => b.age > a.age ? b : a), { at, age: 0, kind, tone: this.tone(note), much }); this.count(kind ? 'petals' : 'confetti') }
  private blow(i: number) { if (this.cannons[i]! < 0.8) return false; this.cannons[i] = 0; this.fired[i] = 1; this.count('fog'); return true }

  // --- pointed at, and touched ----------------------------------------------
  /** What a ray meets first of all this. */
  find(from: Readonly<Vec3>, way: Readonly<Vec3>): Aim | null {
    let best: Aim | null = null
    const take = (what: What, index: number, far: number, at: Vec3, reach = REACH) => { if (far > 0.05 && far < Math.min(reach, best?.far ?? Infinity)) best = { what, index, far, at } }
    const ball = (what: What, index: number, at: Vec3, r: number, reach?: number) => { const d: Vec3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]], along = dot(d, way); if (along > 0 && Math.sqrt(Math.max(0, dot(d, d) - along * along)) < r) take(what, index, along, at, reach) }
    { // The pads: where the ray goes through the machine's face, from before it.
      const f = unplaced(GRID.at, GRID.yaw, from as Vec3), t = unplaced([0, 0, 0], GRID.yaw, way as Vec3)
      if (t[2] < -0.01 && f[2] > GRID.face) { const far = (GRID.face - f[2]) / t[2], x = f[0] + t[0] * far, y = f[1] + t[1] * far, i = padUnder(x, y); if (i >= 0) take(i < PADS ? 'pad' : 'ear', i < PADS ? i : i - PADS, far, placed(GRID.at, GRID.yaw, padAt(i))) }
    }
    { // The drum: the same on its slope.
      const f = unplaced(PAW.at, PAW.yaw, from as Vec3), t = unplaced([0, 0, 0], PAW.yaw, way as Vec3), s = Math.sin(PAW.lean), c = Math.cos(PAW.lean), off = (f[1] - PAW.high) * c + f[2] * s, down = t[1] * c + t[2] * s
      if (down < -0.01 && off > 0) { const far = -off / down, i = beanUnder(f[0] + t[0] * far, (f[1] - PAW.high + t[1] * far) * s - (f[2] + t[2] * far) * c); if (i >= 0) take('bean', i, far, placed(PAW.at, PAW.yaw, onPaw(BEANS[i]!.u, BEANS[i]!.v))) }
    }
    CANNONS.forEach((at, i) => ball('cannon', i, [at[0], CANNON_HIGH - 0.12, at[2]], 0.27))
    SIGNS.forEach((s, i) => ball('sign', i, s.at, s.size * 1.1, 24)); LANTERNS.forEach((l, i) => ball('lantern', i, [l.at[0], l.at[1] - 0.3, l.at[2]], 0.33))
    TREES.forEach((t, i) => ball('tree', i, [t.at[0], t.crown, t.at[2]], 1.15 * t.size, 24)); for (let i = 0; i < DRONES; i++) ball('drone', i, this.drone(i).at, 0.42)
    ball('ship', 0, shipAt(this.ownTime).at, 4.6, 90)
    return best
  }
  press(aim: Aim, side: string | null = null) { this.touchDown(aim.what, aim.index, aim.at, 0.7, side) }
  /** A press at the glass: that tile sounds, and light runs out from it. The six columns are notes that fit the song, higher toward the booth. */
  tile(from: Readonly<Vec3>, way: Readonly<Vec3>, side: string | null = null): Vec3 | null {
    if (way[1] > -0.05) return null
    const t = from[1] / -way[1], x = from[0] + way[0] * t, z = from[2] + way[2] * t
    if (t > REACH || Math.abs(x) > TILES.half || z < TILES.from || z > TILES.to) return null
    const column = Math.floor((x + TILES.half) / TILES.size), row = Math.floor((z - TILES.from) / TILES.size), at: Vec3 = [x, 0, z]
    this.count('tile'); this.onAnswer({ kind: 'tile', note: this.note(column) + 12 * Math.floor(row / 3), at }, side); return at
  }
  private touchDown(what: What, index: number, at: Vec3, hard: number, side: string | null) {
    this.count(what)
    if (what === 'pad') {
      const on = !this.pads[index]; this.pads[index] = +on; this.padLit[index] = 1; this.runs = PLAYS_ON
      const row = ROWS[Math.floor(index / GRID.steps)]!; this.onAnswer({ kind: 'pad', index, row, on, note: this.pitch(row, index % GRID.steps), at }, side)
    } else if (what === 'ear') {
      this.padLit[PADS + index] = 1; this.runs = PLAYS_ON; this.onAnswer({ kind: 'ear', index, at }, side)
      if (index === 0) this.pads.fill(0); else { const beat = BEATS[this.beat++ % BEATS.length]!; this.pads.forEach((_, i) => { this.pads[i] = +(beat[Math.floor(i / GRID.steps)]![i % GRID.steps] === 'x') }) }
    } else if (what === 'bean') { this.beans[index] = Math.max(this.beans[index]!, 0.5 + 0.5 * hard); if (index === 0 && !this.soft) this.shock(0.4 + 0.5 * hard); this.onAnswer({ kind: 'bean', index, note: this.note(index), at, hard }, side) }
    else if (what === 'cannon') { if (this.blow(index)) this.onAnswer({ kind: 'cannon', index, at }, side) }
    else if (what === 'sign') {
      // The cloud is a switch for the rain; the others go out and come on again, with a chord of their own.
      if (index === RAIN_SIGN) this.rain = this.rain > 4 ? 4 : RAIN; else this.signOn[index] ^= 1
      this.flare[index] = 1; this.onAnswer({ kind: 'sign', index, note: this.note(SIGNS[index]!.note), at, on: index === RAIN_SIGN ? this.rain > 4 : !!this.signOn[index] }, side)
    } else if (what === 'tree') { const t = TREES[index]!; if (this.trees[index]! > 0.75) return; this.trees[index] = 1; this.burst([t.at[0], t.crown, t.at[2]], 1, 1, t.note); this.onAnswer({ kind: 'tree', index, note: this.note(index), at }, side) }
    else if (what === 'lantern') { this.lanterns[index] = 1; this.onAnswer({ kind: 'lantern', index, note: this.note(index), at }, side) }
    else if (what === 'drone') { if (this.loops[index]! > 0) return; this.loops[index] = LOOP; this.burst(at, 0, 0.8); this.onAnswer({ kind: 'drone', index, at }, side) }
    else if (what === 'ship') { if (this.hailed < 3) return; this.hailed = 0; this.onAnswer({ kind: 'ship', note: this.note(), at }, side) }
  }
  /** Hands, wherever they are this frame: a pad pushed in, a bean struck, a button, and blossom that is brushed. Answers the sides that did something. */
  touch(hands: readonly FloaterHand[], dt: number): string[] {
    const did: string[] = []
    for (const { side, at } of hands) {
      const was = this.was.get(side), real = !!was && Math.hypot(at[0] - was[0], at[1] - was[1], at[2] - was[2]) < 0.6, v: Vec3 = was && dt > 0 ? [(at[0] - was[0]) / dt, (at[1] - was[1]) / dt, (at[2] - was[2]) / dt] : [0, 0, 0]; this.was.set(side, [...at] as Vec3)
      let now = '', to: Aim | null = null, hard = clamp(Math.hypot(...v) / 3.5, 0.15, 1)
      const g = unplaced(GRID.at, GRID.yaw, at as Vec3), pad = g[2] > GRID.face - 0.14 && g[2] < GRID.face + 0.045 ? padUnder(g[0], g[1]) : -1
      const p = unplaced(PAW.at, PAW.yaw, at as Vec3), s = Math.sin(PAW.lean), c = Math.cos(PAW.lean), off = (p[1] - PAW.high) * c + p[2] * s, bean = off < 0.055 && off > -0.2 ? beanUnder(p[0], (p[1] - PAW.high) * s - p[2] * c) : -1
      if (pad >= 0) { now = 'pad' + pad; to = { what: pad < PADS ? 'pad' : 'ear', index: pad < PADS ? pad : pad - PADS, far: 0, at: [...at] as Vec3 } }
      // Struck from above, not lifted through from below.
      else if (bean >= 0) { now = 'bean'; if (v[1] < 0.1) to = { what: 'bean', index: bean, far: 0, at: [...at] as Vec3 } }
      else {
        CANNONS.forEach((q, i) => { if (Math.hypot(at[0] - q[0], at[1] - CANNON_HIGH, at[2] - q[2]) < 0.17) { now = 'cannon' + i; to = { what: 'cannon', index: i, far: 0, at: [...at] as Vec3 } } })
        TREES.forEach((t, i) => { if (Math.hypot(at[0] - t.at[0], at[1] - t.crown, at[2] - t.at[2]) < 1.12 * t.size) { now = 'tree' + i; to = { what: 'tree', index: i, far: 0, at: [...at] as Vec3 } } })
      }
      const before = this.held.get(side) ?? ''; this.held.set(side, now)
      // One touch is one press: the hand has to come out again, or go on to another pad.
      if (to && now !== before && real && !(now.startsWith('pad') && before.startsWith('pad') && Math.hypot(...v) < 0.05)) { const { what, index } = to as Aim; this.touchDown(what, index, [...at] as Vec3, hard, side); did.push(side) }
    }
    for (const side of [...this.was.keys()]) if (!hands.some(h => h.side === side)) { this.was.delete(side); this.held.delete(side) }
    return did
  }

  /** Where a drone is now, and how far round in a loop. */
  drone(i: number): { at: Vec3; yaw: number; roll: number } {
    const { at, yaw } = droneAt(i, this.ownTime), t = this.loops[i]! > 0 ? 1 - this.loops[i]! / LOOP : 0, k = t * t * (3 - 2 * t)
    return { at: [at[0], at[1] + 0.55 * (1 - Math.cos(k * Math.PI * 2)), at[2]], yaw, roll: k * Math.PI * 2 }
  }
  private pitch(row: Row, step: number) { return row === 'meow' ? this.note(step) : row === 'bass' ? this.note([0, 0, 1, 0, 2, 0, 1, 2][step]!) : 0 }

  /** Once a frame. `beats`: how many the song has gone, and whether there is a beat to go by. `pace` 0 for somebody who wants the world still. */
  step(deltaMs: number, beats: number | null, notes: ArrayLike<number>, pace = 1) {
    const dt = clamp(deltaMs, 0, 100) / 1000, { sound, now } = this
    this.time += dt; this.ownTime += dt * pace; this.travel += dt * pace * (0.55 + 0.9 * sound.energy + 1.1 * now.punch)
    // The machine: eighths of a bar, with the song's own beat where it has one.
    this.clock += dt * OWN_PACE / 60; const at = Math.floor((beats ?? this.clock) * 2), step = ((at % GRID.steps) + GRID.steps) % GRID.steps
    this.runs = Math.max(0, this.runs - dt)
    if (at !== this.counted) {
      const next = this.counted >= 0; this.counted = at; this.step_ = step
      if (this.runs > 0 && next) for (let row = 0; row < GRID.rows; row++) { const i = row * GRID.steps + step; if (this.pads[i]) { this.padLit[i] = Math.max(this.padLit[i]!, this.soft ? 0.4 : 0.8); this.onAnswer({ kind: 'step', row: ROWS[row]!, note: this.pitch(ROWS[row]!, step), at: placed(GRID.at, GRID.yaw, padAt(i)), loud: Math.min(1, this.runs / FADES) }, null) } }
    }
    for (let i = 0; i < this.padLit.length; i++) this.padLit[i] = ease(this.padLit[i]!, 0, dt, 0.16)
    for (let i = 0; i < this.beans.length; i++) this.beans[i] = ease(this.beans[i]!, 0, dt, 0.17)
    for (let i = 0; i < this.cannons.length; i++) { this.cannons[i] = Math.min(99, this.cannons[i]! + dt); this.fired[i] = ease(this.fired[i]!, 0, dt, 0.5) }
    for (let i = 0; i < SIGNS.length; i++) { this.flare[i] = ease(this.flare[i]!, 0, dt, 0.45); const lit = (i === RAIN_SIGN ? 0.5 + 0.5 * this.wet : 1) * (0.34 + 0.4 * (notes[SIGNS[i]!.note] ?? 0)) + this.flare[i]!; this.signs[i] = ease(this.signs[i]!, this.signOn[i] ? Math.min(1, lit) : 0.02, dt, this.soft ? 0.5 : 0.09) }
    for (let i = 0; i < TREES.length; i++) this.trees[i] = ease(this.trees[i]!, 0, dt, 0.9)
    for (let i = 0; i < LANTERNS.length; i++) this.lanterns[i] = ease(this.lanterns[i]!, 0, dt, 1.6)
    for (let i = 0; i < DRONES; i++) this.loops[i] = Math.max(0, this.loops[i]! - dt)
    for (const b of this.bursts) b.age = Math.min(99, b.age + dt)
    for (const r of this.rings) r.age = Math.min(99, r.age + dt)
    for (const b of this.bikes) b.age = Math.min(99, b.age + dt)
    this.rain = Math.max(0, this.rain - dt); this.wet = ease(this.wet, this.rain > 3 ? 1 : 0, dt, 1.4); this.hailed = Math.min(99, this.hailed + dt); this.turned = Math.min(1, this.turned + dt / 1.2)
  }
}
/** Which pad or ear a point of the machine's face is on, or -1. Its own metres. */
export function padUnder(x: number, y: number): number {
  const step = Math.round(GRID.steps / 2 - 0.5 - x / GRID.pitch), row = Math.round((y - GRID.low) / GRID.pitch)
  if (step >= 0 && step < GRID.steps && row >= 0 && row < GRID.rows) return row * GRID.steps + step
  for (const i of [PADS, PADS + 1]) { const [ex, ey] = padAt(i); if (Math.hypot(x - ex, y - ey) < 0.19) return i }
  return -1
}
export const beanUnder = (u: number, v: number) => BEANS.findIndex(b => Math.hypot((u - b.u) / b.ru, (v - b.v) / b.rv) < 1.04)
/** How far out a ring over the roof is, in metres, and how much of it is left. */
export const ringFar = (age: number) => 1.2 + 21 * (1 - (1 - Math.min(1, age / RING)) ** 1.7)
export const ringLit = (ring: { age: number; much: number }) => ring.age < RING ? ring.much * Math.min(1, ring.age / 0.1) * (1 - ring.age / RING) ** 1.2 : 0
/** Where a bike on the rail is, in metres along it, and how bright. */
export const bikeAt = (b: { from: number; way: number; age: number }) => (((b.from + b.way * b.age * 17) % RAIL) + RAIL) % RAIL
export const bikeLit = (b: { age: number; much: number }) => b.age < BIKE ? b.much * Math.min(1, b.age / 0.15) * Math.min(1, (BIKE - b.age) / 0.8) : 0
