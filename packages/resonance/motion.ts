// What hands and bodies are doing (Conductor resonance-worlds t-006). Pure: it
// reads where eyes and hands are, frame by frame, and says when somebody
// sweeps an arm, brings their hands together, throws them apart, draws a
// circle, dances, points, walks, or stands still. A headset's hands and
// controllers, the page's pointer, another visitor's figure and a thing that is
// carried are all the same to it. The effect rack hands the answer to every
// effect beside what the engine hears, so a world never reads a hand by itself.
import { ease, smooth, unit } from './spectrum.ts'

export type V3 = [number, number, number]
export type HandSide = 'left' | 'right'
export type HandSample = {
  at: V3
  /** Which way it points. */
  way: V3
  /** The first finger is out and the others are shut. */
  points?: boolean
  /** It has something else to do: the tablet, an item, a stick. Nothing it does counts. */
  busy?: boolean
}
/** One frame of somebody, in the scene's own metres. */
export type BodySample = {
  eyes: V3
  /** The way they face, in radians, 0 along +z and growing towards +x. */
  yaw: number
  /** Height of the floor they stand on, or null while they fly or swim. */
  floor: number | null
  left: HandSample | null
  right: HandSample | null
}

export const MARKS = ['together', 'apart', 'circle', 'dance-step', 'step', 'point'] as const
export type MarkKind = typeof MARKS[number]
/** Something somebody did, on the frame they did it. */
export type MotionMark = {
  kind: MarkKind
  who: string
  /** The hand or foot that did it. */
  side: HandSide
  at: V3
  /** The axis of a circle, or up. */
  normal: V3
  /** Of a circle, in metres; how far apart the hands were, for the two that need both. */
  radius: number
  /** 0..1 */
  strength: number
  /** Which way a circle goes round its axis, or the way a foot points in radians. */
  turn: number
}

export const MOTION_SIGNALS = ['sweep', 'gather', 'spread', 'spin', 'dance', 'point', 'walk', 'still'] as const
export type MotionSignal = typeof MOTION_SIGNALS[number]

/** Quicker than any arm: tracking was lost, or they were put somewhere else. */
const JUMP = 9
/** Metres in one frame that no walking makes. */
const HEAD_JUMP = 0.5
export const TOGETHER_M = 0.24
export const APART_M = 0.6
/** No two fields of light begin nearer to each other than this, whoever makes them: at most two a second. */
export const APART_GAP_MS = 500
/** Nor two waves over the floor. */
export const DANCE_GAP_MS = 340
/** Quiet for this long is standing still, and this much longer gives the world back to itself. */
export const STILL_AFTER_MS = 2500
export const STILL_EASE_MS = 7000

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const size = (a: V3) => Math.hypot(a[0], a[1], a[2])
const finite = (a: V3) => Number.isFinite(a[0] + a[1] + a[2])

/** Metres a second a hand has to do before it counts, from a person's own motion sensitivity: 1.1 at the 60% everybody begins with. */
export const sweepSpeed = (sensitivity: number) => 2.12 - 1.7 * unit(sensitivity)

type Crumb = { at: V3; ms: number }
const CRUMB_M = 0.03
const MOST_CRUMBS = 96

/** The last full round in a trail, or null. Any plane, either way about; it has to close and be round, so a wave of the hand is not one. */
export function roundIn(trail: readonly Crumb[], maxMs: number): { center: V3; normal: V3; radius: number; ms: number } | null {
  const last = trail.length - 1
  if (last < 9) return null
  // The plane first: the steps of a circle all turn about one axis.
  const axis: V3 = [0, 0, 0]
  let turned = 0, from = -1
  let next = sub(trail[last]!.at, trail[last - 1]!.at)
  for (let i = last - 1; i > 0; i--) {
    if (trail[last]!.ms - trail[i - 1]!.ms > maxMs) return null
    const step = sub(trail[i]!.at, trail[i - 1]!.at), c = cross(step, next), sine = size(c), angle = Math.atan2(sine, dot(step, next))
    const sign = dot(c, axis) < 0 ? -1 : 1
    turned += sign * angle
    for (let k = 0; k < 3; k++) axis[k]! += c[k]!
    next = step
    if (turned >= Math.PI * 1.9) { from = i - 1; break }
    // Going back the way it came is no round.
    if (turned < -0.6) return null
  }
  if (from < 0) return null
  const long = size(axis)
  if (!(long > 1e-9)) return null
  const normal: V3 = [axis[0] / long, axis[1] / long, axis[2] / long], n = last - from + 1, center: V3 = [0, 0, 0]
  for (let i = from; i <= last; i++) for (let k = 0; k < 3; k++) center[k]! += trail[i]!.at[k]! / n
  let mean = 0
  for (let i = from; i <= last; i++) mean += size(sub(trail[i]!.at, center)) / n
  if (mean < 0.06 || mean > 0.8) return null
  let uneven = 0, off = 0
  for (let i = from; i <= last; i++) { const d = sub(trail[i]!.at, center); uneven += (size(d) - mean) ** 2 / n; off += Math.abs(dot(d, normal)) / n }
  if (Math.sqrt(uneven) > mean * 0.32 || off > mean * 0.4 || size(sub(trail[last]!.at, trail[from]!.at)) > mean) return null
  return { center, normal, radius: mean, ms: trail[last]!.ms - trail[from]!.ms }
}

/** One hand, or one thing that is carried or thrown. */
export class PointMotion {
  /** Where it is, and where it points; stands still while it cannot be seen. */
  readonly at: V3 = [0, 0, 0]
  readonly way: V3 = [0, 0, 1]
  seen = false
  /** Metres a second, beside the body it belongs to. */
  speed = 0
  /** 0..1: it draws. */
  sweep = 0
  /** It was put somewhere else since the last frame. */
  jumped = false
  /** Counts the strokes, so that a ribbon knows where one ends. */
  stroke = 0
  private readonly was: V3 = [0, 0, 0]
  private fresh = true
  private length = 0
  private drawing = false
  private clock = 0
  private readonly trail: Crumb[] = []

  rest(deltaMs: number) {
    this.seen = false; this.fresh = true; this.length = 0; this.drawing = false; this.trail.length = 0
    this.speed = ease(this.speed, 0, deltaMs, 80); this.sweep = ease(this.sweep, 0, deltaMs, 260)
  }
  /** `beside` is what moves it without its own doing: the eyes of whoever it belongs to. The answer is a circle, on the frame it closes. */
  step(at: V3, way: V3, beside: V3, sensitivity: number, deltaMs: number): { center: V3; normal: V3; radius: number } | null {
    this.clock += deltaMs
    const now = sub(at, beside), seconds = deltaMs / 1000
    let v = this.fresh || seconds <= 0 ? 0 : size(sub(now, this.was)) / seconds
    this.jumped = v > JUMP
    if (this.jumped) { this.trail.length = 0; this.length = 0; this.drawing = false; v = 0 }
    this.fresh = false; this.seen = true
    for (let k = 0; k < 3; k++) { this.was[k] = now[k]!; this.at[k] = at[k]!; this.way[k] = way[k]! }
    this.speed = ease(this.speed, v, deltaMs, 55)
    const need = sweepSpeed(sensitivity)
    this.length = this.speed > need * 0.5 ? this.length + v * seconds : 0
    const wanted = this.length > 0.12 ? smooth((this.speed - need * 0.65) / (need * 0.7)) : 0
    this.sweep = ease(this.sweep, wanted, deltaMs, wanted > this.sweep ? 45 : 240)
    if (this.sweep > 0.08 !== this.drawing) { this.drawing = !this.drawing; if (this.drawing) this.stroke++ }
    const end = this.trail[this.trail.length - 1]
    if (end && size(sub(now, end.at)) < CRUMB_M) return null
    this.trail.push({ at: now, ms: this.clock })
    if (this.trail.length > MOST_CRUMBS) this.trail.shift()
    const round = roundIn(this.trail, 3000)
    if (!round || Math.PI * 2 * round.radius / (round.ms / 1000) < need * 0.5) return null
    // The next one begins here.
    this.trail.length = 0
    this.trail.push({ at: now, ms: this.clock })
    return { center: [round.center[0] + beside[0], round.center[1] + beside[1], round.center[2] + beside[2]], normal: round.normal, radius: round.radius }
  }
}

/** Tells when something goes down and comes up again, by more than a tremble. */
class Bounce {
  private low = Infinity
  private high = -Infinity
  private falling = false
  reset() { this.low = Infinity; this.high = -Infinity; this.falling = false }
  /** True on the frame it turns upwards at the bottom. */
  step(y: number, least: number): boolean {
    if (this.falling) {
      if (y < this.low) this.low = y
      else if (y > this.low + least * 0.5) { this.falling = false; this.high = y; return true }
    } else {
      if (y > this.high) this.high = y
      else if (y < this.high - least) { this.falling = true; this.low = y }
    }
    return false
  }
}
/** How steady the last few of these moments were, 0..1: four or more at an even pace of 55 to 230 a minute. */
export function groove(times: readonly number[], now: number): number {
  const recent = times.slice(-5)
  if (recent.length < 4) return 0
  const gaps = recent.slice(1).map((t, i) => t - recent[i]!), middle = [...gaps].sort((a, b) => a - b)[gaps.length >> 1]!
  if (middle < 260 || middle > 1100 || now - recent[recent.length - 1]! > middle * 2.1) return 0
  const worst = Math.max(...gaps.map(gap => Math.abs(gap - middle) / middle))
  return smooth((0.42 - worst) / 0.2)
}

export type Levels = Record<MotionSignal, number>
const REST: Readonly<Levels> = { sweep: 0, gather: 0, spread: 0, spin: 0, dance: 0, point: 0, walk: 0, still: 1 }

/** Somebody: two hands, eyes, and what they do with all of it. */
export class BodyMotion {
  readonly who: string
  readonly hands: Readonly<Record<HandSide, PointMotion>> = { left: new PointMotion(), right: new PointMotion() }
  readonly levels: Levels = { ...REST }
  /** Between both hands, and how far apart they are; stands still while one is away. */
  readonly middle: V3 = [0, 0, 0]
  apart = 1
  /** How long the light between the hands has been gathering, 0..1. */
  charge = 0
  /** Where they stand, and the floor there. */
  readonly eyes: V3 = [0, 0, 0]
  yaw = 0
  floor: number | null = null
  /** The hand that points, or null. */
  pointing: HandSide | null = null
  private clock = 0
  private started = false
  private near = false
  private wideAt = -Infinity
  private leftNearAt = -Infinity
  private lastApart = -Infinity
  private closing = 0
  private opening = 0
  private released = 0
  private walked = 0
  /** Where the last step was, for the way the next one goes. */
  private readonly stride: V3 = [0, 0, 0]
  private foot: HandSide = 'left'
  private pace = 0
  private quiet = 0
  private readonly pointed = { left: 0, right: 0 }
  private readonly bounces = { eyes: new Bounce(), left: new Bounce(), right: new Bounce() }
  private readonly steps: number[] = []
  constructor(who = 'me') { this.who = who }

  /** Once a frame. Without a sample, or with sensitivity at nothing, everything comes to rest. */
  update(sample: BodySample | null, sensitivity: number, deltaMs: number, marks: MotionMark[]) {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0)), { levels, hands } = this
    this.clock += delta
    const fine = sample && sensitivity > 0 && finite(sample.eyes) ? sample : null
    if (!fine) {
      hands.left.rest(delta); hands.right.rest(delta)
      this.started = false; this.near = false; this.charge = 0; this.pointing = null; this.pace = 0; this.steps.length = 0
      this.pointed.left = this.pointed.right = 0
      for (const key of ['sweep', 'gather', 'spread', 'spin', 'dance', 'point', 'walk'] as const) levels[key] = ease(levels[key], 0, delta, 500)
      this.quiet += delta
      levels.still = Math.max(levels.still, unit((this.quiet - STILL_AFTER_MS) / STILL_EASE_MS))
      return
    }
    const moved: V3 = this.started ? sub(fine.eyes, this.eyes) : [0, 0, 0], jumped = Math.hypot(moved[0], moved[2]) > HEAD_JUMP || Math.abs(moved[1]) > HEAD_JUMP
    this.started = true
    for (let k = 0; k < 3; k++) this.eyes[k] = fine.eyes[k]!
    this.yaw = fine.yaw; this.floor = fine.floor
    if (jumped) { this.pace = 0; this.walked = 0; this.stride.splice(0, 3, ...this.eyes); for (const b of Object.values(this.bounces)) b.reset() }
    this.move(fine, sensitivity, delta, marks)
    this.both(fine, sensitivity, delta, marks)
    this.feet(jumped ? [0, 0, 0] : moved, delta, marks)
    this.rhythm(fine, sensitivity, delta, marks)
    this.aim(fine, delta, marks)
    const busiest = Math.max(hands.left.seen ? hands.left.speed : 0, hands.right.seen ? hands.right.speed : 0)
    this.quiet = busiest > 0.35 || this.pace > 0.2 || levels.dance > 0.2 || levels.gather > 0.3 || this.pointing ? 0 : this.quiet + delta
    levels.still = this.quiet > STILL_AFTER_MS ? Math.max(levels.still, unit((this.quiet - STILL_AFTER_MS) / STILL_EASE_MS)) : ease(levels.still, 0, delta, 600)
  }
  private mark(marks: MotionMark[], kind: MarkKind, at: V3, more: Partial<MotionMark> = {}) {
    marks.push({ kind, who: this.who, side: 'right', at: [...at], normal: [0, 1, 0], radius: 0, strength: 1, turn: this.yaw, ...more })
  }
  private move(sample: BodySample, sensitivity: number, delta: number, marks: MotionMark[]) {
    const { levels, hands } = this
    let rounds = 0
    for (const side of ['left', 'right'] as const) {
      const hand = sample[side]
      if (!hand || hand.busy || !finite(hand.at) || !finite(hand.way)) { hands[side].rest(delta); continue }
      const round = hands[side].step(hand.at, hand.way, sample.eyes, sensitivity, delta)
      if (!round) continue
      rounds++
      this.mark(marks, 'circle', round.center, { side, normal: round.normal, radius: round.radius, strength: smooth(0.4 + hands[side].speed / 3), turn: 1 })
    }
    levels.sweep = Math.max(hands.left.sweep, hands.right.sweep)
    levels.spin = rounds ? 1 : ease(levels.spin, 0, delta, 1400)
  }
  private both(sample: BodySample, sensitivity: number, delta: number, marks: MotionMark[]) {
    const { levels, hands: { left, right } } = this, need = sweepSpeed(sensitivity)
    const spreading = () => { levels.spread = ease(levels.spread, 0, delta, 700) }
    if (!left.seen || !right.seen) { this.near = false; this.charge = 0; this.wideAt = -Infinity; this.leftNearAt = -Infinity; this.apart = 1; levels.gather = ease(levels.gather, 0, delta, 250); spreading(); return }
    const apart = size(sub(left.at, right.at)), rate = delta > 0 && this.wideAt > -Infinity ? (apart - this.apart) / delta * 1000 : 0
    for (let k = 0; k < 3; k++) this.middle[k] = (left.at[k]! + right.at[k]!) / 2
    this.apart = apart
    if (this.wideAt === -Infinity) this.wideAt = this.clock - 1e6
    if (Math.abs(rate) < JUMP * 2) { this.closing = Math.max(-rate, ease(this.closing, 0, delta, 350)); this.opening = Math.max(rate, ease(this.opening, 0, delta, 350)) }
    if (apart > 0.42) this.wideAt = this.clock
    // Before the chest or the face, not in the lap.
    const drop = sample.eyes[1] - this.middle[1], held = drop < 0.72 && drop > -0.6
    if (!this.near && apart < TOGETHER_M && held && this.clock - this.wideAt < 1600 && this.closing > need * 0.4) {
      this.near = true; this.charge = 0
      this.mark(marks, 'together', this.middle, { radius: apart, strength: smooth(this.closing / 3) })
    }
    if (this.near) {
      this.charge = unit(this.charge + delta / 2200)
      if (apart > 0.34) { this.near = false; this.released = 0.35 + 0.65 * this.charge; this.leftNearAt = this.clock }
    } else this.charge = ease(this.charge, 0, delta, 300)
    levels.gather = ease(levels.gather, this.near ? 1 : 0, delta, this.near ? 160 : 220)
    if (this.released > 0) {
      if (this.clock - this.leftNearAt > 900) this.released = 0
      else if (apart > APART_M && this.opening > need * 0.45 && this.clock - this.lastApart >= APART_GAP_MS) {
        this.lastApart = this.clock
        this.mark(marks, 'apart', this.middle, { radius: apart / 2, strength: this.released })
        levels.spread = Math.max(levels.spread, this.released); this.released = 0
        return
      }
    }
    spreading()
  }
  private feet(moved: V3, delta: number, marks: MotionMark[]) {
    const { levels } = this, far = Math.hypot(moved[0], moved[2])
    this.pace = ease(this.pace, delta > 0 ? far / delta * 1000 : 0, delta, 160)
    levels.walk = this.floor === null ? ease(levels.walk, 0, delta, 300) : ease(levels.walk, smooth((this.pace - 0.25) / 0.7), delta, 200)
    // Swaying on the spot is no walk.
    if (this.floor === null || this.pace < 0.35) { this.walked = Math.min(this.walked, 0.3); if (this.walked < 0.3) this.stride.splice(0, 3, ...this.eyes); return }
    this.walked += far
    if (this.walked < Math.max(0.6, this.pace * 0.28)) return
    this.walked = 0
    const gone = sub(this.eyes, this.stride)
    this.stride.splice(0, 3, ...this.eyes)
    // Round and round on one spot.
    if (Math.hypot(gone[0], gone[2]) < 0.15) return
    this.foot = this.foot === 'left' ? 'right' : 'left'
    const turn = Math.atan2(gone[0], gone[2]), beside = this.foot === 'right' ? 0.11 : -0.11
    this.mark(marks, 'step', [this.eyes[0] + Math.cos(turn) * beside, this.floor, this.eyes[2] - Math.sin(turn) * beside], { side: this.foot, turn, strength: levels.walk })
  }
  private rhythm(sample: BodySample, sensitivity: number, delta: number, marks: MotionMark[]) {
    const { levels, steps, hands, bounces } = this, least = 1.9 - 1.5 * unit(sensitivity)
    let down = false
    if (this.pace < 0.7) {
      if (bounces.eyes.step(sample.eyes[1], 0.028 * least)) down = true
      for (const side of ['left', 'right'] as const) {
        const hand = hands[side]
        if (!hand.seen || hand.jumped) { bounces[side].reset(); continue }
        if (bounces[side].step(hand.at[1] - sample.eyes[1], 0.12 * least)) down = true
      }
    }
    // Head and hands that come down together are one step.
    if (down && this.clock - (steps[steps.length - 1] ?? -Infinity) > 200) { steps.push(this.clock); if (steps.length > 6) steps.shift() } else down = false
    const now = groove(steps, this.clock)
    levels.dance = ease(levels.dance, now, delta, now > levels.dance ? 250 : 900)
    if (down && now > 0.25) this.mark(marks, 'dance-step', [this.eyes[0], this.floor ?? this.eyes[1] - 1.6, this.eyes[2]], { strength: now })
  }
  private aim(sample: BodySample, delta: number, marks: MotionMark[]) {
    const { levels, pointed, hands } = this
    for (const side of ['left', 'right'] as const) {
      const on = !!sample[side]?.points && hands[side].seen && hands[side].speed < 0.9
      pointed[side] = on ? Math.min(400, pointed[side] + delta) : Math.max(0, pointed[side] - delta * 1.3)
    }
    const kept = this.pointing && pointed[this.pointing] > 0 ? this.pointing : null
    const next = kept ?? (pointed.right >= 220 ? 'right' : pointed.left >= 220 ? 'left' : null)
    if (next && !this.pointing) this.mark(marks, 'point', hands[next].at, { side: next, normal: [...hands[next].way] })
    this.pointing = next
    levels.point = ease(levels.point, next ? 1 : 0, delta, next ? 180 : 500)
  }
}

/** What every effect is handed beside the sound. The same object every frame. */
export type Motion = Levels & {
  marks: readonly MotionMark[]
  /** The visitor. */
  me: BodyMotion
  /** Other visitors near by. */
  others: readonly BodyMotion[]
  /** Things that are carried or thrown, and leave a trail as a hand does. */
  things: ReadonlyMap<string, PointMotion>
}
export const NO_MOTION: Motion = { ...REST, marks: [], me: new BodyMotion('nobody'), others: [], things: new Map() }

export type MotionSamples = {
  me: BodySample | null
  others?: readonly { who: string; sample: BodySample }[]
  /** `beside` is the eyes of whoever carries it, so that walking with it is no swing. */
  things?: readonly { id: string; at: V3; beside?: V3 }[]
}
/** At most this many others, and things, are followed. */
export const MOST_OTHERS = 3
export const MOST_THINGS = 3

/** Everybody and everything that carries an emitter here. */
export class MotionField {
  readonly now: Motion
  private readonly marks: MotionMark[] = []
  private readonly others: BodyMotion[] = []
  private readonly things = new Map<string, PointMotion>()
  private clock = 0
  private lastApart = -Infinity
  private lastDance = -Infinity
  constructor() { this.now = { ...REST, marks: this.marks, me: new BodyMotion('me'), others: this.others, things: this.things } }

  update({ me, others = [], things = [] }: MotionSamples, sensitivity: number, deltaMs: number): Motion {
    const { now, marks } = this, delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0)), awake = unit(sensitivity)
    this.clock += delta
    marks.length = 0
    now.me.update(me, awake, delta, marks)
    for (const key of MOTION_SIGNALS) now[key] = now.me.levels[key]
    const near = awake > 0 ? others.slice(0, MOST_OTHERS) : []
    for (let i = this.others.length - 1; i >= 0; i--) if (!near.some(o => o.who === this.others[i]!.who)) this.others.splice(i, 1)
    for (const { who, sample } of near) {
      let body = this.others.find(o => o.who === who)
      if (!body) this.others.push(body = new BodyMotion(who))
      body.update(sample, awake, delta, marks)
    }
    const carried = awake > 0 ? things.slice(0, MOST_THINGS) : []
    for (const id of this.things.keys()) if (!carried.some(t => t.id === id)) this.things.delete(id)
    for (const { id, at, beside } of carried) {
      if (!finite(at)) continue
      let thing = this.things.get(id)
      if (!thing) this.things.set(id, thing = new PointMotion())
      const round = thing.step(at, [0, 0, 1], beside ?? [0, 0, 0], awake, delta)
      if (round) marks.push({ kind: 'circle', who: id, side: 'right', at: round.center, normal: round.normal, radius: round.radius, strength: 0.7, turn: 1 })
    }
    // However many people clap at once, light does not begin more often than this.
    for (let i = 0; i < marks.length; i++) {
      const { kind } = marks[i]!
      if (kind === 'apart') { if (this.clock - this.lastApart >= APART_GAP_MS) { this.lastApart = this.clock; continue } }
      else if (kind === 'dance-step') { if (this.clock - this.lastDance >= DANCE_GAP_MS) { this.lastDance = this.clock; continue } }
      else continue
      marks.splice(i--, 1)
    }
    return now
  }
}
