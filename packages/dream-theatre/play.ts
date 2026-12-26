// What there is to play with in the Dream Theatre, beyond its seats and its hi-fi (Conductor
// resonance-worlds t-030, after the owner's first visit: "Every room need more interactibles and
// every room needs more vibrant and expressive audio responses"). Seven wind-up toys play along,
// each with one part of the music, and take a solo when somebody asks; the footlights, the
// horns, the worlds of the chandelier, the moon, the boxes, the balloons and a paper whale all
// answer in tune; five levers bring things down from the flies; and the sunburst in the floor is
// a piano for whoever walks on it. Pure, in the hall's own metres; dreamPlay.ts draws it.
import type { Resonance } from '../resonance/engine.ts'
import { inTune } from '../resonance/skyShow.ts'
import { clamp, smooth } from '../space-couch/sculpt.ts'
import type { DreamHearing } from './hearing.ts'
import { AIRSHIPS, BOXES, CANNONS, FOOTLIGHTS, HORNS, LEVERS, MOON, ORCHESTRA, ORRERY, PLANETS, POPCORN, TREES, leverAt } from './plan.ts'
import type { PlayerId, Vec3 } from './plan.ts'

const TAU = Math.PI * 2
export type Kind = 'player' | 'footlight' | 'horn' | 'planet' | 'lamp' | 'moon' | 'box' | 'airship' | 'whale' | 'cranes' | 'lever' | 'popcorn' | 'tree' | 'ray'
export type Found = { kind: Kind; id: number; far: number; at: Vec3 }
export type Hand = { side: string; at: Vec3 }

// ----- paper in the air -----
/** Handfuls in the air at once, how many pieces in each, and how long they last. */
export const HANDFULS = 10, PIECES = 40, HANDFUL_LIFE = 5.5
/** What a handful is of. */
export const PAPERS = ['confetti', 'petals', 'gold', 'popcorn'] as const
export type Paper = typeof PAPERS[number]
export type Handful = { at: Vec3; way: Vec3; wide: number; age: number; paper: Paper; note: number }
/** What comes down from the flies, as long as its lever is down. */
export const FALLS = ['snow', 'petals', 'gold'] as const
/** Seconds until a lever comes back by itself. */
export const LEVER_STAYS = 45

// ----- the Toy Orchestra -----
/** What of a toy moves by itself: two arms, a head, and what its sound comes out of. */
export const JOINTS = 4
const IDS = ORCHESTRA.map(p => p.id)
export const SOLO = 2.4
/** What each of them hears, 0 to 1, in the order they stand. */
export type Parts = Record<PlayerId, number>

/** Where the paper whale is: once round the hall in a minute and a half, high over the stage and lower behind. */
export const WHALE = { seconds: 96, long: 7.5 }
export function whaleAt(now: number): { at: Vec3; yaw: number; pitch: number } {
  const on = (t: number): Vec3 => { const a = t / WHALE.seconds * TAU; return [Math.sin(a) * 25, 12.5 + 5 * Math.cos(a) + 0.8 * Math.sin(t * 0.31), -2 + Math.cos(a) * 25] }
  const at = on(now), next = on(now + 0.4), way = next.map((v, i) => v - at[i]!)
  return { at, yaw: Math.atan2(way[0]!, way[2]!), pitch: -Math.atan2(way[1]!, Math.hypot(way[0]!, way[2]!)) }
}
export const airshipAt = (i: number, now: number, swell = 0, up = 0): Vec3 => { const { at } = AIRSHIPS[i]!, p = i * 2.4; return [at[0] + 1.6 * Math.sin(now * 0.07 + p), at[1] + 0.5 * Math.sin(now * 0.19 + p) + 1.5 * swell * Math.sin(now * 0.8 + p) + 2.6 * up, at[2] + 1.6 * Math.cos(now * 0.06 + p)] }
/** The middle of one of the three flights of cranes: the shader does the same sum. */
export function cranesAt(flight: number, now: number, high: number): Vec3 { const t = now * 0.052 + flight * 2.0944, r = 1.3 * Math.sin(now * 0.21 + flight * 2); return [Math.sin(t) * (14.4 + r), 4.2 + 5.6 * high + 1.1 * Math.sin(t * 4 + flight * 1.7), 1.9 + Math.cos(t) * (15 + r)] }
export const planetTurn = (i: number, orrery: number) => { const { pace, far } = PLANETS[i]!; return orrery * pace * 4 * TAU + far * 2.6 }
export const planetAt = (i: number, orrery: number): Vec3 => { const { far, high } = PLANETS[i]!, a = planetTurn(i, orrery); return [ORRERY[0] + far * Math.cos(a), ORRERY[1] + high, ORRERY[2] - far * Math.sin(a)] }
export const boxAt = (i: number, now = 0, swell = 0): Vec3 => { const { at, size } = BOXES[i]!; return [at[0], at[1] + 1.5 * size + 0.16 * Math.sin(now * 0.42 + i * 2.1) + 0.75 * swell * Math.sin(now * 1.15 + i * 1.7), at[2]] }
/** Which of the twelve rays of the sunburst lies under this spot; null beside them. */
export function rayUnder(x: number, z: number): number | null {
  const r = Math.hypot(x, z); if (r < 1.55 || r > 8.4) return null
  const turn = (Math.atan2(x, z) / TAU + 1) % 1 * 12, which = Math.round(turn) % 12, off = Math.abs(turn - Math.round(turn))
  return off < 0.4 * (1 - smooth(1.5, 8.4, r)) + 0.02 ? which : null
}

/** How far the bellows are drawn out, against how they were made, when the frog's arms are so far apart (playShapes.ts has his hands). */
export const bellows = (apart: number) => (0.133 - 0.03 * Math.cos(apart) + 0.29 * Math.sin(apart)) / 0.10

export class DreamPlay {
  /** Four numbers for each joint of each toy: what it turns about, and how far; for what swells, how much. The first three are the shape's (playShapes.ts). */
  readonly angles = new Float32Array(ORCHESTRA.length * JOINTS)
  /** For each toy: how far it has hopped, how it leans, how it squashes, and how lit it is. */
  readonly poses = new Float32Array(ORCHESTRA.length * 4)
  readonly solos = new Array<number>(ORCHESTRA.length).fill(Infinity)
  /** The twelve notes as somebody has just struck them, dying away. */
  readonly struck = new Float32Array(12)
  readonly handfuls: Handful[] = Array.from({ length: HANDFULS }, () => ({ at: [0, -50, 0], way: [0, 1, 0], wide: 1, age: HANDFUL_LIFE, paper: 'confetti', note: 0 }))
  /** How much of each comes down, 0 to 1, in the order of FALLS. */
  readonly falling = [0, 0, 0]
  /** How far down each lever is, 0 to 1, and for how long it stays there. */
  readonly levers = LEVERS.map(() => ({ down: false, at: 0, left: 0 }))
  readonly airships = AIRSHIPS.map(() => ({ lit: 0, up: 0 }))
  /** How loudly each box applauds, and how high its guests stand. */
  readonly cheers = new Float32Array(BOXES.length)
  readonly planets = new Float32Array(PLANETS.length)
  /** How far the flights of cranes have been startled, 0 to 1. */
  readonly startled = new Float32Array(3)
  /** 1 when just asked, dying away. */
  whale = 0
  moon = 0
  lamp = 0
  horns = [0, 0]
  /** An encore: seconds since it was asked for. */
  encore = Infinity
  now = 0
  onPlay: (kind: Kind, id: number, at: Vec3, note: number, hard: number) => void = () => {}
  /** How often each has answered, for the tests and the page's own checks. */
  readonly went: Partial<Record<Kind, number>> = {}
  private turn = 0
  private next = 0
  private harmony: ArrayLike<number> | null = null
  private readonly inHand = new Map<string, string>()
  private readonly parts: Parts = { bass: 0, drums: 0, squeezebox: 0, conductor: 0, cymbals: 0, fiddle: 0, trumpet: 0 }
  private snare = 0
  private kick = 0
  private hat = 0
  private fanfare = 0
  private squeeze = 0
  private bow = { at: 0, to: 1, note: -1 }
  private bass = 0
  private ray: number | null | undefined = undefined
  private high = 0.5
  private orrery = 0
  private swell = 0
  private rise = 0
  private clock = { beats: 0, sure: 0 }

  private tuned(step = this.turn++) { return inTune(this.harmony, step) }
  /** This note if it belongs to what is playing, and the nearest thing to it that does if not. */
  private fitting(note: number) { const h = this.harmony; return !h || h[note]! > 0.25 * Math.max(...Array.from(h)) ? note : inTune(h, note) }
  private does(kind: Kind, id: number, at: Vec3, note: number, hard: number) { this.went[kind] = (this.went[kind] ?? 0) + 1; this.struck[note] = Math.max(this.struck[note]!, 0.5 + 0.5 * hard); this.onPlay(kind, id, at, note, hard) }

  /** Paper into the air: from there, that way, metres a second. */
  toss(at: Vec3, way: Vec3, paper: Paper, wide = 1, note = this.tuned()) { Object.assign(this.handfuls[this.next++ % HANDFULS]!, { at, way, wide, age: 0, paper, note }) }
  /** A cannon at one end of the stage, 0 or 1. */
  cannon(side: number, strength: number, paper: Paper = 'confetti') { const at = CANNONS[side]!, way = side ? -1 : 1; this.toss([...at], [way * (2.6 + 1.6 * strength), 8 + 4 * strength, -4.2 - 1.4 * strength], paper, 1) }

  // --- what somebody does ------------------------------------------------
  /** The nearest thing a ray meets that would answer. */
  find(from: readonly number[], way: readonly number[]): Found | null {
    let best: Found | null = null
    const { now } = this, ball = (kind: Kind, id: number, at: Vec3, radius: number, reach: number) => {
      const x = at[0] - from[0]!, y = at[1] - from[1]!, z = at[2] - from[2]!, far = x * way[0]! + y * way[1]! + z * way[2]!
      if (far > 0.05 && far < Math.min(reach, best?.far ?? reach) && Math.hypot(x - way[0]! * far, y - way[1]! * far, z - way[2]! * far) < Math.max(radius, far * 0.012)) best = { kind, id, far, at }
    }
    ORCHESTRA.forEach((p, i) => { for (const k of [0.35, 0.75]) ball('player', i, [p.at[0], p.at[1] + p.tall * k, p.at[2]], 0.34, 22) })
    FOOTLIGHTS.forEach((f, i) => ball('footlight', i, f.at, 0.24, 24)); HORNS.forEach((h, i) => ball('horn', i, h.mouth, 0.78, 26))
    for (let i = 0; i < LEVERS.length; i++) { const at = leverAt(i); ball('lever', i, [at[0], at[1] + 0.2, at[2]], 0.13, 12) }
    ball('popcorn', 0, POPCORN, 0.17, 9); TREES.forEach((t, i) => ball('tree', i, [t.at[0], 1.35 * t.size, t.at[2]], 0.5 * t.size, 16))
    ball('lamp', 0, ORRERY, 0.6, 30); PLANETS.forEach((p, i) => ball('planet', i, planetAt(i, this.orrery), p.size + 0.14, 30))
    BOXES.forEach((b, i) => ball('box', i, boxAt(i, now, this.swell), 1.45 * b.size, 45)); ball('moon', 0, [MOON.at[0], MOON.at[1] + this.rise, MOON.at[2]], 3.1, 60)
    for (let f = 0; f < 3; f++) ball('cranes', f, cranesAt(f, now, this.high), 1.5, 50)
    const w = whaleAt(now); for (const k of [-0.3, 0, 0.28]) ball('whale', 0, [w.at[0] + Math.sin(w.yaw) * WHALE.long * k, w.at[1], w.at[2] + Math.cos(w.yaw) * WHALE.long * k], 1.6, 70)
    AIRSHIPS.forEach((a, i) => { const at = airshipAt(i, now, this.swell, this.airships[i]!.up); ball('airship', i, [at[0], at[1] + 1.2 * a.size, at[2]], 2.5 * a.size, 90) })
    return best
  }
  /** Where some of them are, for the page's own checks. */
  places(): Partial<Record<Kind, Vec3[]>> {
    const { now } = this, whale = whaleAt(now).at
    return { player: ORCHESTRA.map(p => [p.at[0], p.at[1] + p.tall * 0.6, p.at[2]]), footlight: FOOTLIGHTS.map(f => f.at), horn: HORNS.map(h => h.mouth), lever: LEVERS.map((_, i) => { const [x, y, z] = leverAt(i); return [x, y + 0.24, z] }), box: BOXES.map((_, i) => boxAt(i, now, this.swell)), whale: [whale], airship: AIRSHIPS.map((a, i) => { const at = airshipAt(i, now, this.swell, this.airships[i]!.up); return [at[0], at[1] + 3 * a.size, at[2]] }), tree: TREES.map(t => [t.at[0], 1.35 * t.size, t.at[2]]) }
  }
  /** Something is pressed, struck or stroked. */
  strike({ kind, id, at }: Pick<Found, 'kind' | 'id' | 'at'>, hard = 0.7) {
    if (kind === 'player') { this.solos[id] = 0; this.does(kind, id, at, this.tuned(id), hard) }
    else if (kind === 'footlight') this.does(kind, id, at, this.fitting(FOOTLIGHTS[id]!.note), hard)
    else if (kind === 'horn') { this.horns[id] = 1; this.does(kind, id, at, this.tuned(id), hard) }
    else if (kind === 'planet') { this.planets[id] = 1; this.does(kind, id, at, this.tuned(id), hard) }
    else if (kind === 'lamp') { this.lamp = 1; this.planets.fill(1); this.does(kind, id, at, this.tuned(0), hard) }
    else if (kind === 'moon') { this.moon = 1; this.does(kind, id, at, this.tuned(0), hard) }
    else if (kind === 'box') { this.cheers[id] = 1; const { yaw, size } = BOXES[id]!; this.toss([at[0], at[1] + 0.2 * size, at[2]], [Math.sin(yaw) * 5, 3.6, Math.cos(yaw) * 5], 'petals', 0.8); this.does(kind, id, at, this.tuned(id), hard) }
    else if (kind === 'airship') { this.airships[id]!.lit = 1; this.does(kind, id, at, this.fitting(AIRSHIPS[id]!.note), hard) }
    else if (kind === 'whale') { this.whale = 1; this.does(kind, id, at, this.tuned(0), hard) }
    else if (kind === 'cranes') { this.startled[id] = 1; this.does(kind, id, at, this.tuned(), hard) }
    else if (kind === 'popcorn') { this.toss([...POPCORN], [0, 5.4, 0], 'popcorn', 0.7); this.does(kind, id, at, this.tuned(), hard) }
    else if (kind === 'tree') { this.toss([TREES[id]!.at[0], 1.4 * TREES[id]!.size, TREES[id]!.at[2]], [0, 2.4, 0], 'petals', 0.8); this.does(kind, id, at, this.tuned(), hard) }
    else if (kind === 'lever') { this.pull(id); this.does(kind, id, at, this.tuned(id), hard) }
    else this.does(kind, id, at, this.fitting(id), hard)
  }
  /** A lever goes down, and up again when it is pulled again or its time is over. The last is one that springs back. */
  private pull(id: number) {
    const l = this.levers[id]!, does = LEVERS[id]!
    if (does === 'encore') { l.down = true; l.left = 0.6; this.encore = 0; for (const side of [0, 1]) this.cannon(side, 1, 'gold'); this.solos.fill(0); this.cheers.fill(1) }
    else { l.down = !l.down; l.left = does === 'lamps' ? Infinity : LEVER_STAYS }
  }
  /** Whether somebody has turned the house lights down. */
  get lampsDown() { return this.levers[LEVERS.indexOf('lamps')]!.at }
  /** Hands, wherever they are this frame. The sides that struck something: once for each time they come to it. */
  touch(hands: readonly Hand[]): string[] {
    const did: string[] = []
    for (const side of [...this.inHand.keys()]) if (!hands.some(h => h.side === side)) this.inHand.delete(side)
    for (const { side, at: [x, y, z] } of hands) {
      let on: Found | null = null; const near = (at: readonly number[], r: number) => Math.hypot(x - at[0]!, y - at[1]!, z - at[2]!) < r, is = (kind: Kind, id: number) => { on ??= { kind, id, far: 0, at: [x, y, z] } }
      for (let i = 0; i < LEVERS.length; i++) { const at = leverAt(i); if (Math.hypot(x - at[0], z - at[2]) < 0.145 && y > at[1] - 0.03 && y < at[1] + 0.45) is('lever', i) }
      FOOTLIGHTS.forEach((f, i) => { if (near(f.at, 0.22)) is('footlight', i) }); ORCHESTRA.forEach((p, i) => { if (Math.hypot(x - p.at[0], z - p.at[2]) < 0.33 && y < p.at[1] + p.tall + 0.05) is('player', i) })
      HORNS.forEach((h, i) => { if (near(h.mouth, 0.7)) is('horn', i) }); if (near(POPCORN, 0.16)) is('popcorn', 0); TREES.forEach((t, i) => { if (near([t.at[0], 1.35 * t.size, t.at[2]], 0.46 * t.size)) is('tree', i) })
      const found = on as Found | null, key = found ? found.kind + found.id : ''
      if (found && this.inHand.get(side) !== key) { this.strike(found, 0.8); did.push(side) }
      this.inHand.set(side, key)
    }
    return did
  }

  // --- once a frame ------------------------------------------------------
  /** `eyes` walk over the piano in the floor. `rise`: how high the moon hangs over where she sleeps. */
  step(deltaMs: number, now: number, eyes: Vec3, sound: Resonance, dream: DreamHearing, rise = 0) {
    const dt = clamp(deltaMs / 1000, 0, 0.1), fade = (v: number, seconds: number) => v * Math.exp(-dt / seconds), near = (v: number, to: number, seconds: number) => v + (to - v) * (1 - Math.exp(-dt / seconds)), { now: d } = dream
    this.now = now; this.harmony = sound.active > 0.2 ? sound.harmony : null; this.high = d.high; this.orrery = d.orrery; this.swell = d.swell; this.rise = rise
    for (let n = 0; n < 12; n++) this.struck[n] = fade(this.struck[n]!, 1.1)
    for (const h of this.handfuls) h.age = Math.min(HANDFUL_LIFE, h.age + dt)
    for (let i = 0; i < this.solos.length; i++) this.solos[i]! += dt
    this.airships.forEach(a => { a.lit = fade(a.lit, 1.6); a.up = near(a.up, a.lit > 0.25 ? 1 : 0, 1.4) })
    for (const list of [this.cheers, this.planets, this.startled]) for (let i = 0; i < list.length; i++) list[i] = fade(list[i]!, 1.5)
    this.whale = fade(this.whale, 2.4); this.moon = fade(this.moon, 2.6); this.lamp = fade(this.lamp, 1.3); this.horns = this.horns.map(h => fade(h, 0.4)); this.encore += dt
    this.levers.forEach((l, i) => { l.left -= dt; if (l.down && l.left <= 0) l.down = false; l.at = near(l.at, l.down ? 1 : 0, 0.12); if (i < 3) this.falling[i] = near(this.falling[i]!, l.down ? 1 : 0, 1.6) })
    // The piano in the floor. Whoever is put down on it, or only stands there, has not played it.
    const under = eyes[1] < 3 ? rayUnder(eyes[0], eyes[2]) : null
    if (this.ray !== undefined && under !== null && under !== this.ray) this.strike({ kind: 'ray', id: under, at: [eyes[0], 0.05, eyes[2]] }, 0.4)
    if (under !== null || this.ray === undefined) this.ray = under
    this.play(dt, near, fade, sound, dream)
  }
  /** Nobody is there, or they have only just come: where they stand now is no note yet. */
  arrive() { this.ray = undefined; this.inHand.clear() }

  private play(dt: number, near: (v: number, to: number, seconds: number) => number, fade: (v: number, seconds: number) => number, sound: Resonance, dream: DreamHearing) {
    const { band } = dream.now, { parts, angles, poses, solos, clock } = this, t = this.now
    // Ears of their own, which rest when the music does.
    parts.bass = band.bass; parts.drums = Math.max(band.kick, band.snare); parts.squeezebox = band.chord; parts.cymbals = band.hat; parts.fiddle = band.tune; parts.trumpet = band.fanfare; parts.conductor = band.beat
    const solo = (id: PlayerId) => { const s = solos[IDS.indexOf(id)]!; return s < SOLO ? smooth(0, 0.12, s) * (1 - smooth(SOLO - 0.5, SOLO, s)) : 0 }, tap = (id: PlayerId, rate: number) => { const s = solos[IDS.indexOf(id)]!; return s < SOLO ? Math.exp(-((s * rate) % 1) * 5) * solo(id) : 0 }
    this.kick = Math.max(fade(this.kick, 0.11), band.kickNow, tap('drums', 2)); this.snare = Math.max(fade(this.snare, 0.11), band.snareNow, tap('drums', 4) * 0.9); this.hat = Math.max(fade(this.hat, 0.12), band.hatNow, tap('cymbals', 3)); this.fanfare = Math.max(near(this.fanfare, band.fanfare, 0.2), solo('trumpet'))
    clock.sure = near(clock.sure, sound.beatSure, 0.6); clock.beats = sound.beatCount + sound.beatPhase
    // A new note, a new stroke of the bow.
    const { bow } = this, note = sound.noteSure > 0.35 ? sound.note : null
    if (note !== null && note !== bow.note) { bow.note = note; bow.to = -bow.to }
    const sawing = solo('fiddle'); bow.at = near(bow.at, sawing > 0.1 ? Math.sin(t * 11) : bow.to * Math.min(1, 0.15 + band.tune * 1.4), 0.09)
    this.bass += dt * (0.5 + 4.2 * Math.max(band.bass, solo('bass'))); this.squeeze += dt * (0.6 + 2.6 * Math.max(band.chord, solo('squeezebox')))
    const awake = band.awake, beat = clock.sure * Math.exp(-((clock.beats % 1) + 1) % 1 * 3) * awake
    const set = (id: PlayerId, right: number, left: number, head: number, mouth: number, lean = 0, hop = 0, extra = 0) => {
      const i = IDS.indexOf(id), s = solo(id), idle = Math.sin(t * 1.1 + i * 1.9), k = solos[i]!
      angles.set([right, left, head + 0.05 * idle, mouth], i * JOINTS)
      // Hops with the beat; whoever has the solo jumps up for it, and bows at the end.
      const bows = k < SOLO + 0.9 ? smooth(SOLO - 0.3, SOLO + 0.2, k) * (1 - smooth(SOLO + 0.4, SOLO + 0.9, k)) : 0
      poses.set([hop + 0.05 * beat + (s > 0 ? 0.16 * s * Math.abs(Math.sin(k * 7)) : 0), lean + 0.03 * idle, 0.5 * bows + extra, clamp(0.10 + 0.55 * parts[id] * awake + 0.9 * s, 0, 1.2)], i * 4)
    }
    const swing = Math.sin(clock.beats * Math.PI) * clock.sure * awake
    set('bass', 0.5 * Math.sin(this.bass * 2.2) * Math.max(0.15, band.bass, solo('bass')), 0.10 * Math.sin(this.bass), -0.12 * band.bass, 0.5 * band.bass + solo('bass') * 0.5, 0.07 * swing + 0.05 * Math.sin(this.bass))
    set('drums', 0.15 - 0.95 * (1 - this.kick), 0.15 - 0.95 * (1 - this.snare), 0.25 * this.kick, this.kick, 0.05 * swing, 0.04 * this.snare)
    const breath = Math.sin(this.squeeze * 2) * Math.max(0.12, band.chord, solo('squeezebox')); const apart = 0.35 + 0.62 * breath; set('squeezebox', apart, -apart, 0.10 * breath, bellows(apart), 0.09 * breath)
    set('cymbals', 0.75 * (1 - this.hat), -0.75 * (1 - this.hat), -0.15 * this.hat, this.hat, 0, 0.05 * this.hat)
    set('fiddle', 0.45 * bow.at, 0.06 * Math.sin(t * 5) * band.tune, 0.10 * (dream.now.high - 0.5), band.tune, -0.12 + 0.26 * (dream.now.high - 0.5))
    set('trumpet', -0.75 * this.fanfare + 0.05 * swing, -0.75 * this.fanfare, -0.25 * this.fanfare, this.fanfare, 0, 0.10 * this.fanfare)
    // Four to a bar: down, in, out, up; larger for larger music, and by himself when there is no beat to be had.
    const bar = clock.sure > 0.3 ? clock.beats / 4 : t / 5, u = bar * TAU, wide = (0.18 + 0.75 * Math.max(dream.now.rise, solo('conductor'))) * Math.max(0.25, awake, solo('conductor'))
    set('conductor', -0.35 - wide * (0.6 * Math.cos(u * 4) + 0.5 * Math.cos(u)), -0.2 - wide * (0.5 + 0.5 * Math.sin(u * 2)), 0.12 * Math.cos(u * 4) * wide, 0, 0.10 * Math.sin(u) * wide)
  }
}
/** What the desk's levers say, and to whom they belong. */
export const LEVER_NAMES = ['Snow', 'Petals', 'Gold', 'Lamps', 'Encore'] as const
