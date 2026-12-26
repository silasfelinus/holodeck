// What there is to play with in the sanctuary, beyond its six pieces (Conductor resonance-worlds
// t-030). Nearly everything that somebody can point at answers: the pillars and the organ pipes
// are an instrument, five corals are drums, jellyfish light up and hum, a manta loops the loop,
// squid change colour and are gone, seahorses like to be stroked, and beds of fan worms close
// one after another before a hand, each on a note that fits the song. Pure, in the
// sanctuary's own metres; abyssPlay.ts in the client draws it and gives it its sounds.
import { inTune } from '../resonance/skyShow.ts'
import type { Resonance } from '../resonance/engine.ts'
import { clamp, seeded, smooth } from '../space-couch/sculpt.ts'
import { GIANTS, LOOPS, MANTAS, SMALL, TURTLES, drift, poseAt, roundAt } from './life.ts'
import type { Pose, Round } from './life.ts'
import { ARCH, LINTELS, PIECES, PILLARS, SEATS, TEMPLE, bedTones, ground, noise, slope, taken } from './plan.ts'
import type { Vec3 } from './plan.ts'
import { organPipes } from './shapes.ts'

const TAU = Math.PI * 2
/** Five corals with a skin across them, round a place to stand, the deepest on the left. `turn` is their step in the chord. */
export const DRUMMER = { at: [-4.3, 0.4] as const, yaw: 0.5 }
export type Drum = { at: Vec3; radius: number; turn: number; tone: Vec3 }
export const DRUMS: readonly Drum[] = [[-1.16, 0.74, 0.225], [-0.58, 0.82, 0.205], [0, 0.86, 0.19], [0.58, 0.9, 0.175], [1.16, 0.94, 0.16]].map(([a, high, radius], i) => ({
  at: [DRUMMER.at[0] + Math.sin(DRUMMER.yaw + a!) * 0.78, high!, DRUMMER.at[1] + Math.cos(DRUMMER.yaw + a!) * 0.78] as Vec3, radius: radius!, turn: i, tone: ([[0.52, 0.34, 0.9], [0.24, 0.62, 0.96], [0.2, 0.86, 0.74], [1, 0.74, 0.4], [0.98, 0.42, 0.62]] as const)[i] as unknown as Vec3,
}))

/** Where the board that shows the way stands (resonance-worlds t-029): nothing grows through it or before it. */
const BOARD = [-2.8, -25.1] as const, byBoard = (x: number, z: number) => Math.hypot(x - BOARD[0], z - BOARD[1]) < 1.9
/** Fan worms: a crown of feathers on a stalk, open while nobody is near. */
export type Worm = { at: Vec3; size: number; yaw: number; lean: Vec3; tone: Vec3; note: number }
export const WORMS = 440
/** The nearest to the middle first. They stand in beds of one mood each, thick round the hall and along the way in. */
export function fanWorms(seed = 311): Worm[] {
  const random = seeded(seed), all: Worm[] = [], beds: { x: number; z: number; r: number }[] = []
  // Where people come by: round the edge of the floor, beside the lane, and by the seats and the pieces.
  for (let i = 0; i < 22; i++) { const a = (i + random() * 0.6) / 22 * TAU, r = 15.1 + random() * 3.2; beds.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, r: 0.55 + random() * 0.6 }) }
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) beds.push({ x: side * (2.9 + random() * 1.2), z: -16 - i * 1.9, r: 0.45 + random() * 0.45 })
  for (const { at } of [...SEATS.filter(s => s.id === 'edge'), ...PIECES.filter(p => ['clam', 'chimes', 'bell', 'lantern'].includes(p.id))]) for (const side of [-1, 1]) beds.push({ x: at[0] + side * 2.7, z: at[2] + (random() - 0.5) * 2, r: 0.7 })
  for (let tries = 0; all.length < WORMS && tries < 20_000; tries++) {
    const bed = beds[Math.floor(random() * beds.length)]!, a = random() * TAU, d = bed.r * Math.sqrt(random()) * 1.1, x = bed.x + Math.sin(a) * d, z = bed.z + Math.cos(a) * d
    if (Math.hypot(x, z) < 14.4 || z > 30 || byBoard(x, z) || taken(x, z, 0.1) || all.some(w => Math.hypot(w.at[0] - x, w.at[2] - z) < 0.17)) continue
    const up = slope(x, z), tones = bedTones(bed.x, bed.z), tone = tones[Math.floor(random() * tones.length)]!, lean: Vec3 = [up[0] * 0.5 + (random() - 0.5) * 0.34, 1, up[2] * 0.5 + (random() - 0.5) * 0.34], long = Math.hypot(...lean)
    all.push({ at: [x, ground(x, z) - 0.02, z], size: 0.24 + 0.3 * random() ** 1.6, yaw: random() * TAU, lean: lean.map(v => v / long) as Vec3, tone, note: Math.floor(random() * 12) })
  }
  return all.sort((p, q) => Math.hypot(p.at[0], p.at[2]) - Math.hypot(q.at[0], q.at[2]))
}
/** Tufts that glow at their tips, in meadows up the slopes: all of one meadow has one note, so that a chord lights whole hillsides. The nearest first. */
export function meadows(many = 800, seed = 733): Garland[] {
  const random = seeded(seed), all: Garland[] = []
  for (let tries = 0; all.length < many && tries < many * 40; tries++) {
    const r = 15.6 + 33 * random() ** 1.25, a = random() * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, lies = noise(x * 0.13 + 60, z * 0.13 + 8)
    if (lies < 0.5 + 0.1 * random() || z > 31 || byBoard(x, z) || taken(x, z, 0.3) || slope(x, z)[1] < 0.62) continue
    const tones = bedTones(x, z), k = 0.85 + 0.3 * random()
    all.push({ at: [x, ground(x, z) - 0.03, z], long: 0.35 + 0.65 * random() ** 1.4, tone: tones[0]!.map(v => v * k) as Vec3, note: Math.floor(noise(x * 0.09 + 5, z * 0.09 + 30) * 24) % 12 })
  }
  return all.sort((p, q) => Math.hypot(p.at[0], p.at[2]) - Math.hypot(q.at[0], q.at[2]))
}
/** Strings of small lamps that hang from the stones: where each begins, how long it is, and its note. */
export type Garland = { at: Vec3; long: number; tone: Vec3; note: number }
export function garlands(): Garland[] {
  const random = seeded(97), all: Garland[] = [], hang = (x: number, y: number, z: number, long: number) => { const tones = bedTones(x * 2.3 + 9, z * 2.3); all.push({ at: [x, y, z], long: long * (0.7 + 0.6 * random()), tone: tones[Math.floor(random() * tones.length)]!, note: Math.floor(random() * 12) }) }
  for (const [a, b] of LINTELS) { const p = PILLARS[a]!.at, q = PILLARS[b]!.at; for (let i = 0; i < 6; i++) { const t = 0.2 + 0.6 * (i + random() * 0.5) / 5.5, side = i % 2 ? 1.004 : 0.945; hang((p[0] + (q[0] - p[0]) * t) * side, 7.53, (p[2] + (q[2] - p[2]) * t) * side, 2.1) } }
  for (const { at, tall, whole, yaw } of PILLARS) if (whole) for (const s of [-1, 1]) hang(at[0] * 0.93 + Math.cos(yaw) * s * 0.8, tall - 0.1, at[2] * 0.93 - Math.sin(yaw) * s * 0.8, 1.6)
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; hang(TEMPLE.at[0] + Math.sin(a) * 4.55, TEMPLE.at[1] + 4.3, TEMPLE.at[2] + Math.cos(a) * 4.55, 1.1) }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) hang(s * (ARCH.half - 0.7 + i * 0.35), 7.6 + 0.5 * i, ARCH.z + (i % 2 ? 1 : -1), 2.4)
  return all
}

/** Where a seahorse holds on, more or less. */
export const SEAHORSES: readonly { at: Vec3; tone: Vec3; note: number }[] = ([
  [1.75, 1.3, -1.9], [-1.5, 1.15, -1.5], [2.7, 1.55, -5.3], [-2.4, 1.45, -5.9], [1.9, 1.35, -25.4], [-1.8, 1.2, -22.6], [-14.2, 1.7, -5.2], [14.6, 1.6, 2.9], [-28.2, TEMPLE.at[1] + 1.5, 7.6], [1, 1.2, 26.6],
] as const).map(([x, y, z], i) => ({ at: [x, (Math.hypot(x, z) > 13 && i !== 8 ? ground(x, z) : 0) + y, z] as Vec3, tone: ([[1, 0.72, 0.3], [1, 0.46, 0.56], [0.52, 0.9, 0.66], [0.72, 0.56, 1]] as const)[i % 4] as unknown as Vec3, note: i * 5 % 12 }))
/** Eight squid in a wedge, high over the hall. */
export const SQUAD: Round = { at: [0, 10.6, 5], wide: [16, 15], rise: 1.1, seconds: 66, phase: 0.55, size: 0.95 }
export const SQUID = 8
/** Behind the first, and to the side of it. */
const WEDGE = Array.from({ length: SQUID }, (_, i) => ({ lag: Math.ceil(i / 2) * 0.95, aside: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.95, high: (i * 0.618 % 1 - 0.5) * 0.7 }))

export type Kind = 'drum' | 'pillar' | 'pipe' | 'jelly' | 'manta' | 'turtle' | 'squid' | 'seahorse' | 'worms'
export type Found = { kind: Kind; id: number; far: number; at: Vec3 }
export type Hand = { side: string; at: Vec3 }
const PIPES = organPipes()
/** How long a ring of somebody's own runs, how fast, and how long a seahorse turns for joy. */
export const MY_RING = { life: 1.5, speed: 11 }
const PIROUETTE = 1.7, SCATTER = 5.5, CLOSES = 0.34

export class SeaPlay {
  readonly worms: readonly Worm[]
  /** 0 to 1, dying away: what was struck or stroked. */
  readonly drums = new Float32Array(DRUMS.length)
  readonly jellies = new Float32Array(GIANTS.length + SMALL.length)
  readonly horses = Array.from(SEAHORSES, () => ({ lit: 0, turn: Infinity }))
  /** Seconds since a manta was asked for a loop. */
  readonly loops = new Array<number>(MANTAS.length).fill(Infinity)
  readonly squad = { /** How far closed their mantles are, just jetted at 1. */ jet: 0, /** Seconds since they were startled. */ away: Infinity, /** What colour runs along them. */ flush: 0 }
  /** The ring that runs out from what somebody struck. */
  readonly ring = { at: [0, 0] as [number, number], age: Infinity, strength: 0 }
  /** What closes the worms: hands, whoever stands there, and where somebody pointed. Metres; radius 0 for nothing. */
  readonly shy: { at: Vec3; radius: number }[] = Array.from({ length: 4 }, () => ({ at: [0, -99, 0], radius: 0 }))
  /** Something answered: how high up in the chord it sounds is `high`, an octave more or less. */
  onPlay: (kind: Kind, id: number, at: Vec3, note: number, hard: number, high: number) => void = () => {}
  /** How often each kind has, for the tests and the page's own checks. */
  readonly went: Partial<Record<Kind, number>> = {}
  /** How many of the worms are there, from the middle outward. */
  many = WORMS
  private readonly shut: Uint8Array
  private turn = 0
  private quiet = 0
  private run = 0
  private pointed = { at: [0, -99, 0] as Vec3, age: Infinity }
  private harmony: ArrayLike<number> | null = null
  private readonly inHand = new Map<string, string>()
  private time = 0
  constructor(worms: readonly Worm[] = fanWorms()) { this.worms = worms; this.shut = new Uint8Array(worms.length) }

  private tuned(step = this.turn++) { return inTune(this.harmony, step) }
  private does(kind: Kind, id: number, at: Vec3, note: number, hard: number, high = 0) { this.went[kind] = (this.went[kind] ?? 0) + 1; this.onPlay(kind, id, at, note, hard, high) }
  private rings(at: Vec3, strength: number) { this.ring.at = [at[0], at[2]]; this.ring.age = 0; this.ring.strength = strength }

  // --- where they are ----------------------------------------------------
  seahorse(i: number, now: number, beats = 0, sure = 0): { at: Vec3; tip: number } {
    const { at } = SEAHORSES[i]!, p = i * 2.4, bob = Math.sin(now * 0.7 + p) * 0.07 * (1 - sure) + (Math.abs(Math.sin(beats * Math.PI * 0.5 + p)) - 0.5) * 0.16 * sure
    return { at: [at[0] + Math.sin(now * 0.23 + p) * 0.2, at[1] + bob, at[2] + Math.cos(now * 0.19 + p) * 0.2], tip: Math.sin(now * 0.5 + p) * 0.12 * (1 - sure) + Math.sin(beats * Math.PI + p) * 0.2 * sure }
  }
  squid(i: number, now: number): Pose {
    const { lag, aside, high } = WEDGE[i]!, pose = poseAt(SQUAD, now - lag), t = this.squad.away, off = t < SCATTER ? smooth(0, 0.5, t) * (1 - smooth(SCATTER * 0.45, SCATTER, t)) : 0, a = i / SQUID * TAU
    // Each its own way when they are startled, and back into the wedge.
    return { ...pose, at: [pose.at[0] + Math.cos(pose.yaw) * aside + Math.sin(a) * off * 4.5, pose.at[1] + high + off * (1 + 2 * (i * 0.37 % 1)), pose.at[2] - Math.sin(pose.yaw) * aside + Math.cos(a) * off * 4.5], yaw: pose.yaw + off * Math.sin(a) * 1.2 }
  }
  jelly(i: number, now: number): { at: Vec3; size: number; note: number } { const d = i < GIANTS.length ? GIANTS[i]! : SMALL[i - GIANTS.length]!; return { at: drift(d, now, 0.5), size: d.size, note: d.note } }
  looping(i: number) { const t = this.loops[i]! / LOOPS; return t < 1 ? smooth(0, 1, t) : 0 }
  ringLit() { const { age, strength } = this.ring; return age < MY_RING.life ? strength * smooth(0, 0.06, age) * (1 - age / MY_RING.life) ** 0.8 : 0 }
  spin(i: number) { const t = this.horses[i]!.turn / PIROUETTE; return t < 1 ? TAU * smooth(0, 1, t) : 0 }
  /** How far open a worm is, 0 to 1: the shader does the same sum. */
  open(w: Worm): number { let open = 1; for (const { at, radius } of this.shy) if (radius > 0) open = Math.min(open, smooth(0.55, 1, Math.hypot(w.at[0] - at[0], w.at[1] + w.size * 0.7 - at[1], w.at[2] - at[2]) / radius)); return open }

  // --- what somebody does ------------------------------------------------
  /** The nearest thing that a ray meets and that would answer. `there` tells which jellyfish are shown. */
  find(from: readonly number[], way: readonly number[], small = SMALL.length): Found | null {
    let best: Found | null = null
    const ball = (kind: Kind, id: number, at: Vec3, radius: number, reach: number) => {
      const o = at.map((v, i) => v - from[i]!), far = o[0]! * way[0]! + o[1]! * way[1]! + o[2]! * way[2]!
      if (far > 0.05 && far < Math.min(reach, best?.far ?? reach) && Math.hypot(...o.map((v, i) => v - way[i]! * far)) < Math.max(radius, far * 0.012)) best = { kind, id, far, at }
    }
    const post = (kind: Kind, id: number, [x, y, z]: Vec3, radius: number, tall: number, reach: number) => {
      const a = way[0]! ** 2 + way[2]! ** 2, ox = from[0]! - x, oz = from[2]! - z, b = ox * way[0]! + oz * way[2]!, c = ox * ox + oz * oz - radius * radius, d = b * b - a * c
      if (a < 1e-6 || d < 0 || c < 0) return
      const far = (-b - Math.sqrt(d)) / a, high = from[1]! + way[1]! * far - y
      if (far > 0.05 && far < Math.min(reach, best?.far ?? reach) && high > 0 && high < tall) best = { kind, id, far, at: [x, y + high, z] }
    }
    DRUMS.forEach((d, i) => ball('drum', i, d.at, d.radius * 1.15, 16))
    PILLARS.forEach((p, i) => post('pillar', i, p.at, 0.74, p.tall, 40)); PIPES.forEach((p, i) => post('pipe', i, p.at, p.radius * 1.15, p.tall + 1, 60))
    SEAHORSES.forEach((_, i) => ball('seahorse', i, this.seahorse(i, this.time).at, 0.2, 14))
    for (let i = 0; i < GIANTS.length + small; i++) { const j = this.jelly(i, this.time); ball('jelly', i, j.at, j.size * (i < GIANTS.length ? 0.85 : 1.05), 80) }
    MANTAS.forEach((m, i) => ball('manta', i, roundAt(m, this.time), m.size * 1.5, 70)); TURTLES.forEach((m, i) => ball('turtle', i, roundAt(m, this.time), m.size * 0.7, 50))
    for (let i = 0; i < SQUID; i++) ball('squid', i, this.squid(i, this.time).at, SQUAD.size * 0.6, 50)
    // Not for beds that are far off: a press there is meant for the ground or for the fish.
    // This runs every frame, so nothing is made for those out of reach.
    for (let i = 0; i < Math.min(this.many, this.worms.length); i++) { const w = this.worms[i]!; if (Math.abs(w.at[0] - from[0]!) < 7 && Math.abs(w.at[2] - from[2]!) < 7) ball('worms', i, [w.at[0], w.at[1] + w.size * 0.7, w.at[2]], w.size * 0.6, 7) }
    return best
  }
  /** Something is struck, stroked or pointed at. */
  strike({ kind, id, at }: Pick<Found, 'kind' | 'id' | 'at'>, hard = 0.7) {
    if (kind === 'drum') { this.drums[id] = 1; this.rings(at, 0.55 + 0.45 * hard); this.does(kind, id, at, this.tuned(id), hard, id > 2 ? 1 : 0) }
    else if (kind === 'pillar') { this.rings(at, 0.8); this.does(kind, id, at, PILLARS[id]!.note, hard) }
    else if (kind === 'pipe') this.does(kind, id, [at[0], PIPES[id]!.at[1] + PIPES[id]!.tall, at[2]], PIPES[id]!.note, hard)
    else if (kind === 'jelly') { this.jellies[id] = 1; this.does(kind, id, at, this.jelly(id, this.time).note, hard, id < GIANTS.length ? -1 : 1) }
    else if (kind === 'manta') { if (this.loops[id]! > LOOPS) this.loops[id] = 0; this.does(kind, id, at, this.tuned(), hard) }
    else if (kind === 'squid') { if (this.squad.away > SCATTER) this.squad.away = 0; this.squad.flush = 1; this.does(kind, id, at, this.tuned(), hard) }
    else if (kind === 'seahorse') { const h = this.horses[id]!; h.lit = 1; if (h.turn > PIROUETTE) h.turn = 0; this.does(kind, id, at, this.tuned(), hard, 1) }
    else if (kind === 'worms') this.pointed = { at: [...at], age: 0 }
    else this.does(kind, id, at, this.tuned(), hard)
  }
  /** Hands, wherever they are this frame. The sides that struck something: once for each time they come to it. */
  touch(hands: readonly Hand[], small = SMALL.length): string[] {
    const did: string[] = []
    for (const side of [...this.inHand.keys()]) if (!hands.some(h => h.side === side)) this.inHand.delete(side)
    for (const { side, at } of hands) {
      let on: Found | null = null; const by = (x: number, z: number) => Math.hypot(at[0] - x, at[2] - z)
      DRUMS.forEach((d, i) => { if (by(d.at[0], d.at[2]) < d.radius + 0.03 && Math.abs(at[1] - d.at[1]) < 0.09) on = { kind: 'drum', id: i, far: 0, at: d.at } })
      if (!on) PILLARS.forEach((p, i) => { if (by(p.at[0], p.at[2]) < 0.78 && at[1] < p.tall) on = { kind: 'pillar', id: i, far: 0, at: [p.at[0], at[1], p.at[2]] } })
      if (!on) SEAHORSES.forEach((_, i) => { const h = this.seahorse(i, this.time).at; if (Math.hypot(at[0] - h[0], at[1] - h[1], at[2] - h[2]) < 0.2) on = { kind: 'seahorse', id: i, far: 0, at: h } })
      if (!on) for (let i = GIANTS.length; i < GIANTS.length + small; i++) { const j = this.jelly(i, this.time); if (Math.hypot(at[0] - j.at[0], at[1] - j.at[1], at[2] - j.at[2]) < j.size * 1.05) on = { kind: 'jelly', id: i, far: 0, at: j.at } }
      const found = on as Found | null, key = found ? found.kind + found.id : ''
      if (found && this.inHand.get(side) !== key) { this.strike(found, 0.8); did.push(side) }
      this.inHand.set(side, key)
    }
    return did
  }
  /** Once a frame. `hands` close the worms they come to, as `eyes` do. True when one has closed by a hand. */
  step(deltaMs: number, now: number, eyes: Vec3, hands: readonly Hand[], sound: Pick<Resonance, 'harmony' | 'active'>, snare: number): string[] {
    const dt = clamp(deltaMs / 1000, 0, 0.1), fade = (v: number, seconds: number) => v * Math.exp(-dt / seconds), { shy, pointed } = this
    this.time = now; this.harmony = sound.active > 0.2 ? sound.harmony : null
    this.drums.forEach((v, i) => { this.drums[i] = fade(v, 0.35) }); this.jellies.forEach((v, i) => { this.jellies[i] = fade(v, 0.9) })
    for (const h of this.horses) { h.lit = fade(h.lit, 1.1); h.turn += dt }
    for (let i = 0; i < this.loops.length; i++) this.loops[i]! += dt
    this.ring.age += dt; this.squad.away += dt; this.squad.jet = Math.max(fade(this.squad.jet, 0.3), snare); this.squad.flush = fade(this.squad.flush, 1.6); pointed.age += dt
    const put = (i: number, at: Vec3 | undefined, radius: number) => { const s = shy[i]!; if (at) s.at = at; s.radius = at ? radius : 0 }
    put(0, hands.find(h => h.side === 'left')?.at, CLOSES); put(1, hands.find(h => h.side === 'right')?.at, CLOSES)
    // Whoever walks among them closes those at their feet.
    put(2, [eyes[0], eyes[1] - 1.3, eyes[2]], 0.75)
    // From where somebody pointed it runs out through the bed, and they open again behind it.
    put(3, pointed.at, pointed.age < 2.4 ? 1.7 * smooth(0, 0.5, pointed.age) * (1 - smooth(1.3, 2.4, pointed.age)) : 0)
    this.quiet -= dt; const felt: string[] = []
    for (let i = 0; i < Math.min(this.many, this.worms.length); i++) {
      const w = this.worms[i]!; let by = -1
      for (let k = 0; k < 4; k++) { const s = shy[k]!; if (s.radius > 0 && Math.abs(w.at[0] - s.at[0]) < s.radius && Math.hypot(w.at[0] - s.at[0], w.at[1] + w.size * 0.7 - s.at[1], w.at[2] - s.at[2]) < s.radius * 0.8) by = k }
      if (by < 0) { if (this.shut[i] && this.open(w) > 0.7) this.shut[i] = 0; continue }
      if (this.shut[i]) continue
      this.shut[i] = 1
      if (this.quiet > 0) continue
      // A run up the chord for as long as they go on closing.
      this.run = this.quiet < -0.8 ? 0 : this.run + 1; this.quiet = 0.07
      if (by < 2) felt.push(by ? 'right' : 'left')
      this.does('worms', i, w.at, this.tuned(this.run), 0.5, Math.floor(this.run / 4) % 2)
    }
    return felt
  }
}
