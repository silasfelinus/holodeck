// The sisters' dance moves (Conductor resonance-worlds t-013), written as
// poses that land on the count. A lower half (feet, hips) and an upper half
// (ribs, arms, head) are separate moves that go together freely, which is how
// people dance too, and why an album does not run out of them.
//
// A move is a function of counts, never of seconds, so it fits any tempo. Every
// move is eight counts, is home on its first count, and never travels more than
// a small step, so any move can follow any other.
import { LEFT, RIGHT, arm, body, foot } from './pose.ts'
import type { Pose, Side, Triple } from './pose.ts'

export type Slug = 'serendipity' | 'sabrina'
/** How a sister moves between two held poses. */
export type Touch = {
  /** Part of a count that a pose is held before she goes to the next: high is snappy, low is flowing. */
  hold: number
  /** How far she swings past a pose before settling into it. */
  spring: number
  /** Depth of her bounce, against Serendipity's. */
  bounce: number
  /** How much her hips do, and how wide her feet go. */
  hips: number
  step: number
}

/** The count, and the ways a move turns it into motion. */
export class Counts {
  t = 0
  touch: Touch
  constructor(touch: Touch) { this.touch = touch }
  /** `values[i]` is reached on count i (of `rate` counts each) and held a moment; the list goes round. */
  hit(values: readonly number[], rate = 1): number {
    const at = this.t / rate, i = Math.floor(at), n = values.length
    const { from, to, last, go, ring } = this.travel(at - i, i, n)
    return values[from]! + (values[to]! - values[from]!) * go + (values[from]! - values[last]!) * ring
  }
  /** The same for a place, such as where a hand is. */
  go(values: readonly Triple[], rate = 1): Triple {
    const at = this.t / rate, i = Math.floor(at), n = values.length
    const { from, to, last, go, ring } = this.travel(at - i, i, n)
    const a = values[from]!, b = values[to]!, c = values[last]!, arc = Math.sin(Math.PI * go) * 0.12
    const x = a[0] + (b[0] - a[0]) * go + (a[0] - c[0]) * ring
    // Hands travel on a curve that bows outward, not through her.
    const far = Math.min(1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    return [x + arc * far, a[1] + (b[1] - a[1]) * go + (a[1] - c[1]) * ring, a[2] + (b[2] - a[2]) * go + (a[2] - c[2]) * ring + arc * far]
  }
  private travel(part: number, i: number, n: number) {
    const { hold, spring } = this.touch
    const t = Math.max(0, (part - hold) / (1 - hold)), go = t * t * (3 - 2 * t)
    const ring = spring * Math.sin(Math.PI * Math.min(1, part * 2.2)) * Math.exp(-part * 4)
    return { from: ((i % n) + n) % n, to: (((i + 1) % n) + n) % n, last: (((i - 1) % n) + n) % n, go, ring }
  }
  /** Smooth back and forth, -1 to 1: at its middle on count 0, rising. */
  wave(period: number, from = 0): number { return Math.sin(2 * Math.PI * (this.t / period + from)) }
  /** 1 on every count and 0 between, for a bounce that goes down on the beat. */
  down(rate = 1): number { return 0.5 + 0.5 * Math.cos(2 * Math.PI * this.t / rate) }
}
export type Move = {
  id: string
  /** The least and most energy it suits, 0 to 1. */
  from: number
  to: number
  /** How fond each sister is of it; 0 is never. */
  likes: Record<Slug, number>
  /** Past this many counts a minute she takes it at half speed. */
  fast?: number
  /** Both hands have their part in it, so neither can rest on her hip instead. */
  pair?: true
  draw: (pose: Pose, c: Counts) => void
}

const both = (pose: Pose, hand: Triple, elbow?: Triple, wrist?: number, twist?: number, shrug?: number) => { arm(pose, LEFT, hand, elbow, wrist, twist, shrug); arm(pose, RIGHT, hand, elbow, wrist, twist, shrug) }
/** Weight on one hip: `side` 1 is all on her left, -1 all on her right. */
function weight(pose: Pose, c: Counts, side: number, bounce = 1) {
  const { hips, bounce: deep } = c.touch
  body(pose, { px: 0.062 * hips * side, pRoll: -0.13 * hips * side, py: -0.02 - 0.034 * deep * bounce * c.down(), pYaw: 0.1 * hips * side })
}
/** Which heel is up while the other foot carries her. */
function heels(pose: Pose, side: number, much = 0.5) {
  foot(pose, LEFT, 0, 0, 0, 0, Math.max(0, -side) * much)
  foot(pose, RIGHT, 0, 0, 0, 0, Math.max(0, side) * much)
}

// ---- Feet and hips ----
export const LOWERS: readonly Move[] = [
  { id: 'knee-bounce', from: 0.15, to: 0.8, likes: { serendipity: 1, sabrina: 0.4 }, draw(p, c) {
    weight(p, c, 0.35 * c.hit([1, 1, -1, -1]), 1.5)
  } },
  { id: 'hip-sway', from: 0, to: 0.65, likes: { serendipity: 0.7, sabrina: 1.3 }, draw(p, c) {
    const side = c.hit([1, -1], 2); weight(p, c, side, 0.6); heels(p, side, 0.45)
  } },
  { id: 'slow-circle', from: 0, to: 0.5, likes: { serendipity: 0.3, sabrina: 1.3 }, draw(p, c) {
    const x = c.wave(4, 0.25), z = c.wave(4), h = c.touch.hips
    body(p, { px: 0.06 * h * x, pz: 0.045 * h * z, pRoll: -0.12 * h * x, pPitch: 0.1 * h * z, py: -0.035 - 0.012 * c.down(2), pYaw: 0.07 * x })
    heels(p, x, 0.35)
  } },
  { id: 'hip-hits', from: 0.35, to: 1, likes: { serendipity: 0.8, sabrina: 1.2 }, fast: 125, draw(p, c) {
    const side = c.hit([1, 0.45, 1, -1, -1, -0.45, -1, 1]); weight(p, c, side * 1.25, 0.7); heels(p, side, 0.55)
  } },
  { id: 'step-touch', from: 0.2, to: 0.85, likes: { serendipity: 1.2, sabrina: 0.8 }, draw(p, c) {
    const s = c.touch.step
    weight(p, c, 0.9 * c.hit([0.4, 1, -0.4, -1]), 0.9)
    body(p, { px: 0.115 * s * c.hit([0.4, 1, -0.4, -1]) })
    foot(p, LEFT, s * c.hit([0.11, 0.11, 0.09, -0.12]), 0, 0, 0, c.hit([0, 0, 0, 0.55]))
    foot(p, RIGHT, s * c.hit([0.09, -0.12, 0.11, 0.11]), 0, 0, 0, c.hit([0, 0.55, 0, 0]))
  } },
  { id: 'the-twist', from: 0.4, to: 1, likes: { serendipity: 1.3, sabrina: 0.6 }, fast: 132, draw(p, c) {
    const turn = c.hit([1, -1]), sink = c.hit([0, 0.3, 0.7, 1, 1, 0.7, 0.3, 0])
    body(p, { pYaw: 0.42 * turn, px: 0.03 * turn, py: -0.05 - 0.075 * sink - 0.015 * c.down(), pPitch: 0.06 })
    foot(p, LEFT, 0.02, 0, 0, 0.34 * turn - 0.1, 0.3); foot(p, RIGHT, 0.02, 0, 0, -0.34 * turn - 0.1, 0.3)
  } },
  { id: 'pony', from: 0.55, to: 1, likes: { serendipity: 1.3, sabrina: 0.3 }, fast: 128, draw(p, c) {
    // One and-two: side to side with the free knee lifting.
    const side = c.hit([1, -1], 2), up = c.wave(2, -0.25) * 0.5 + 0.5
    weight(p, c, 0.8 * side, 1.4)
    foot(p, LEFT, 0.03, 0.07 * Math.max(0, -side), 0.13 * Math.max(0, -side) * up, 0, 0.35 * Math.max(0, -side))
    foot(p, RIGHT, 0.03, 0.07 * Math.max(0, side), 0.13 * Math.max(0, side) * up, 0, 0.35 * Math.max(0, side))
  } },
  { id: 'high-knees', from: 0.65, to: 1, likes: { serendipity: 1.1, sabrina: 0.35 }, fast: 120, draw(p, c) {
    const left = Math.max(0, c.hit([0, 1, 0, 0])), right = Math.max(0, c.hit([0, 0, 0, 1]))
    weight(p, c, right - left, 1)
    foot(p, LEFT, -0.02 * left, 0.16 * left, 0.27 * left, 0, 0.45 * left); foot(p, RIGHT, -0.02 * right, 0.16 * right, 0.27 * right, 0, 0.45 * right)
  } },
  { id: 'heel-digs', from: 0.25, to: 0.85, likes: { serendipity: 1.1, sabrina: 0.6 }, draw(p, c) {
    const left = Math.max(0, c.hit([0, 1, 0, 0])), right = Math.max(0, c.hit([0, 0, 0, 1]))
    weight(p, c, 0.7 * (right - left), 1.3); body(p, { pPitch: -0.05 * (left + right) })
    foot(p, LEFT, 0.04 * left, 0.21 * left, 0, 0.1 * left, -0.42 * left); foot(p, RIGHT, 0.04 * right, 0.21 * right, 0, 0.1 * right, -0.42 * right)
  } },
  { id: 'rock-step', from: 0.3, to: 0.9, likes: { serendipity: 0.9, sabrina: 0.9 }, draw(p, c) {
    // Back, replace, and a triple in place; then the other foot.
    const l = c.hit([0, -1, 0, 0, 0, 0, 0, 0]), r = c.hit([0, 0, 0, 0, 0, -1, 0, 0])
    weight(p, c, c.hit([0.6, -0.5, 0.8, -0.8, -0.6, 0.5, -0.8, 0.8]), 1)
    body(p, { pz: 0.09 * (l + r), pYaw: 0.28 * (r - l) })
    foot(p, LEFT, 0, 0.22 * l, 0, -0.2 * l, -0.5 * l); foot(p, RIGHT, 0, 0.22 * r, 0, -0.2 * r, -0.5 * r)
  } },
  { id: 'jazz-box', from: 0.3, to: 0.85, likes: { serendipity: 0.6, sabrina: 1.3 }, draw(p, c) {
    // Cross over, step back, open, close.
    const s = c.touch.step
    body(p, { px: 0.05 * s * c.hit([0, 0.9, -0.2, -0.9, 0, -0.9, 0.2, 0.9]), pz: 0.05 * c.hit([0, 1, -1, -0.4, 0, 1, -1, -0.4]), py: -0.035 - 0.02 * c.down(),
      pRoll: -0.12 * c.touch.hips * c.hit([0, 1, -0.6, -1, 0, -1, 0.6, 1]), pYaw: 0.22 * c.hit([0, 1, 0.2, -0.3, 0, -1, -0.2, 0.3]) })
    foot(p, RIGHT, s * c.hit([0, -0.22, -0.2, 0.05, 0, 0.02, -0.06, 0]), s * c.hit([0, 0.17, 0.12, 0, 0, 0, -0.12, 0]), 0, 0, 0)
    foot(p, LEFT, s * c.hit([0, 0.02, -0.06, 0, 0, -0.22, -0.2, 0.05]), s * c.hit([0, 0, -0.12, 0, 0, 0.17, 0.12, 0]), 0, 0, 0)
  } },
  { id: 'strut', from: 0.2, to: 0.8, likes: { serendipity: 0.5, sabrina: 1.4 }, draw(p, c) {
    // Two steps toward you with the hips, and two away.
    const s = c.touch.step, l = c.hit([0, 0.24, 0.24, 0.06, 0.06, -0.08, -0.08, 0]), r = c.hit([0, 0, 0.3, 0.3, 0.06, 0.06, -0.06, 0])
    const side = c.hit([-0.3, 1, -1, 1, -1, 1, -1, 0.4]); weight(p, c, side * 1.05, 0.5)
    body(p, { pz: s * (l + r) / 2 })
    foot(p, LEFT, -0.035, s * l, 0, 0, 0.3 * Math.max(0, -side)); foot(p, RIGHT, -0.035, s * r, 0, 0, 0.3 * Math.max(0, side))
  } },
  { id: 'side-lunge', from: 0.3, to: 1, likes: { serendipity: 0.5, sabrina: 1.2 }, draw(p, c) {
    // Out and held: a pose more than a step.
    const s = c.touch.step, l = Math.max(0, c.hit([0, 1, 1, 0, 0, 0, 0, 0])), r = Math.max(0, c.hit([0, 0, 0, 0, 0, 1, 1, 0]))
    body(p, { px: 0.13 * s * (l - r), py: -0.03 - 0.085 * (l + r) - 0.012 * c.down(), pRoll: 0.06 * (l - r), pYaw: 0.18 * (l - r) })
    foot(p, LEFT, 0.23 * s * l, 0, 0, 0.3 * l); foot(p, RIGHT, 0.23 * s * r, 0, 0, 0.3 * r)
  } },
  { id: 'deep-dip', from: 0.1, to: 0.75, likes: { serendipity: 0.5, sabrina: 1.2 }, draw(p, c) {
    const low = c.hit([0, 0.25, 0.7, 1, 0.9, 0.5, 0.15, 0]), side = c.wave(4)
    body(p, { py: -0.02 - 0.2 * low, px: 0.05 * c.touch.hips * side, pRoll: -0.12 * side, pPitch: 0.14 * low - 0.1 * c.hit([0, 0, 0, 0, 0, 1, 0.5, 0]), pz: -0.05 * low })
    foot(p, LEFT, 0.05, 0, 0, 0.15 * low); foot(p, RIGHT, 0.05, 0, 0, 0.15 * low)
  } },
  { id: 'spring', from: 0.75, to: 1, likes: { serendipity: 1.3, sabrina: 0.15 }, fast: 135, draw(p, c) {
    // Both feet off the floor between the counts.
    const up = Math.max(0, 1 - c.down() * 1.7), wide = c.hit([0, 0.1, 0, 0.1])
    body(p, { air: 0.075 * up, py: -0.02 - 0.085 * c.down() })
    foot(p, LEFT, wide, 0, 0, 0, 0.75 * up); foot(p, RIGHT, wide, 0, 0, 0, 0.75 * up)
  } },
  { id: 'cross-kick', from: 0.6, to: 1, likes: { serendipity: 1, sabrina: 0.8 }, fast: 122, draw(p, c) {
    const l = Math.max(0, c.hit([0, 1, 0, 0])), r = Math.max(0, c.hit([0, 0, 0, 1]))
    weight(p, c, r - l, 1); body(p, { pPitch: -0.08 * (l + r), pYaw: 0.18 * (r - l) })
    foot(p, LEFT, -0.16 * l, 0.36 * l, 0.17 * l, 0, -0.15 * l); foot(p, RIGHT, -0.16 * r, 0.36 * r, 0.17 * r, 0, -0.15 * r)
  } },
]

// ---- Ribs, arms and head ----
const EASY: Triple = [0.24, -0.72, 0.34], EASY_ELBOW: Triple = [0.7, -0.35, -0.8]
export const HIP: Triple = [0.05, -0.62, 0.1], HIP_ELBOW: Triple = [1, -0.1, -0.45]
const FIST: Triple = [0.02, -0.42, 0.5], SKY: Triple = [0.2, 0.95, 0.12], OPEN: Triple = [0.55, 0.78, 0.12]

export const UPPERS: readonly Move[] = [
  { id: 'easy-swing', from: 0, to: 0.7, likes: { serendipity: 1, sabrina: 0.6 }, draw(p, c) {
    const s = c.hit([1, 1, -1, -1])
    body(p, { cYaw: 0.16 * s, cRoll: 0.04 * s, cPitch: 0.03 + 0.03 * c.down(), hYaw: -0.05 * s, hRoll: 0.08 * s, hPitch: 0.05 * c.down() })
    arm(p, LEFT, [0.24, -0.66, 0.36 - 0.22 * s], EASY_ELBOW, 0.1); arm(p, RIGHT, [0.24, -0.66, 0.36 + 0.22 * s], EASY_ELBOW, 0.1)
  } },
  { id: 'the-monkey', from: 0.45, to: 1, likes: { serendipity: 1.3, sabrina: 0.2 }, fast: 126, draw(p, c) {
    // One fist up while the other goes down.
    const s = c.hit([1, -1])
    body(p, { cPitch: 0.1 + 0.05 * c.down(), cRoll: -0.09 * s, cYaw: 0.08 * s, hPitch: 0.12 * c.down() - 0.03, hRoll: -0.06 * s })
    for (const side of [LEFT, RIGHT] as const) { const up = side === LEFT ? s : -s; arm(p, side, [0.16, -0.14 + 0.42 * up, 0.56 - 0.1 * up], [0.9, -0.5, -0.1], 0, 0.2) }
  } },
  { id: 'the-swim', from: 0.35, to: 1, pair: true, likes: { serendipity: 1.2, sabrina: 0.25 }, draw(p, c) {
    // Front crawl, one arm after the other.
    const s = c.wave(4)
    body(p, { cYaw: 0.24 * s, cPitch: 0.12, cRoll: 0.06 * s, hYaw: 0.18 * s, hPitch: 0.02, smile: 0.7 })
    for (const side of [LEFT, RIGHT] as const) {
      const turn = 2 * Math.PI * (c.t / 4 + (side === LEFT ? 0 : 0.5))
      arm(p, side, [0.24, 0.12 + 0.48 * Math.sin(turn), 0.42 - 0.42 * Math.cos(turn)], [0.95, 0.25, -0.2], -0.15)
    }
  } },
  { id: 'hitch-hike', from: 0.35, to: 0.9, pair: true, likes: { serendipity: 1.2, sabrina: 0.35 }, draw(p, c) {
    // Thumb over the shoulder three times and change; the other hand waits on her hip.
    const l = Math.max(0, c.hit([0, 1, 0.55, 1, 0, 0, 0, 0])), r = Math.max(0, c.hit([0, 0, 0, 0, 0, 1, 0.55, 1])), s = l - r
    body(p, { cYaw: 0.18 * s, cRoll: 0.12 * s, hYaw: 0.42 * s, hRoll: 0.12 * s, hPitch: 0.03, brow: 0.5 * Math.abs(s) })
    arm(p, LEFT, mix(HIP, [0.62, 0.42, 0.1], l), mixed(HIP_ELBOW, [0.8, -0.7, 0], l), 0, 0.4 * l); arm(p, RIGHT, mix(HIP, [0.62, 0.42, 0.1], r), mixed(HIP_ELBOW, [0.8, -0.7, 0], r), 0, 0.4 * r)
  } },
  { id: 'overhead-sway', from: 0.3, to: 1, likes: { serendipity: 1.1, sabrina: 0.7 }, draw(p, c) {
    const s = c.hit([1, -1], 2)
    body(p, { cRoll: 0.13 * s, cPitch: -0.05, hRoll: 0.14 * s, hPitch: -0.1, smile: 0.8 })
    arm(p, LEFT, [0.22 + 0.3 * s, 0.9, 0.12], [0.8, 0, 0.3], 0.1); arm(p, RIGHT, [0.22 - 0.3 * s, 0.9, 0.12], [0.8, 0, 0.3], 0.1)
  } },
  { id: 'raise-the-roof', from: 0.6, to: 1, likes: { serendipity: 1.3, sabrina: 0.2 }, fast: 130, draw(p, c) {
    const up = c.hit([0, 1])
    body(p, { cPitch: -0.07 * up + 0.04, hPitch: -0.12 * up + 0.04, smile: 0.9, brow: 0.6 * up })
    both(p, [0.36 - 0.06 * up, 0.55 + 0.36 * up, 0.16], [1, -0.2, 0.1], 0.9, 0, 0.12 * up)
  } },
  { id: 'point-it-out', from: 0.45, to: 1, pair: true, likes: { serendipity: 1, sabrina: 0.8 }, draw(p, c) {
    // Up and across, down and across.
    const l = c.go([[0.12, -0.45, 0.35], [0.62, 0.76, 0.12], [-0.18, -0.62, 0.42], [0.62, 0.76, 0.12]]), s = c.hit([-0.4, 1, -1, 1])
    body(p, { cRoll: 0.1 * s, cYaw: 0.2 * s, hYaw: 0.25 * s, hPitch: -0.12 * s, brow: Math.max(0, s) * 0.6, smile: 0.7 })
    arm(p, LEFT, l, [0.7, -0.6, 0.1], 0, 0.5); arm(p, RIGHT, HIP, HIP_ELBOW)
  } },
  { id: 'roll-the-hands', from: 0.3, to: 0.9, pair: true, likes: { serendipity: 1.1, sabrina: 0.2 }, fast: 120, draw(p, c) {
    const side = c.hit([1, 1, 1, -1, -1, -1, -1, 1])
    body(p, { cYaw: 0.2 * side, cPitch: 0.08, hYaw: 0.1 * side, hRoll: 0.1 * side, smile: 0.75 })
    for (const s of [LEFT, RIGHT] as const) { const turn = 2 * Math.PI * (c.t + (s === LEFT ? 0 : 0.5)); arm(p, s, [-0.12, -0.2 + 0.14 * Math.sin(turn), 0.6 + 0.12 * Math.cos(turn)], [0.9, -0.35, 0.1]) }
  } },
  { id: 'shimmy', from: 0.4, to: 1, likes: { serendipity: 0.9, sabrina: 1 }, fast: 112, draw(p, c) {
    const s = c.wave(1), lean = c.hit([0, 0, 1, 1, 0, 0, -0.6, -0.6])
    body(p, { cYaw: 0.17 * s, cPitch: 0.12 * lean, hPitch: 0.05 * lean - 0.03, hRoll: 0.08 * c.wave(4), smile: 0.8, brow: 0.35 })
    both(p, [0.52, -0.42, 0.32], [0.5, -0.6, -0.6], 0.5)
  } },
  { id: 'clap-along', from: 0.35, to: 1, pair: true, likes: { serendipity: 1.2, sabrina: 0.4 }, draw(p, c) {
    // On the two and the four.
    const together = c.hit([0, 1])
    body(p, { cRoll: 0.07 * c.hit([1, 0, -1, 0]), hRoll: 0.12 * c.hit([1, 0, -1, 0]), hPitch: 0.06 * together, cPitch: 0.04, smile: 0.85 })
    both(p, [0.3 - 0.47 * together, -0.08 + 0.1 * together, 0.64], [0.9, -0.5, -0.1], 0.1 + 0.8 * together)
  } },
  { id: 'fly-away', from: 0.3, to: 0.9, pair: true, likes: { serendipity: 1, sabrina: 0.4 }, draw(p, c) {
    // Wide arms that ripple from one hand to the other.
    body(p, { cRoll: 0.12 * c.wave(4), hRoll: 0.16 * c.wave(4, -0.06), hPitch: -0.05, smile: 0.7 })
    arm(p, LEFT, [0.9, 0.08 + 0.34 * c.wave(4), 0.18], [0, -1, -0.2], -0.45 * c.wave(4, -0.12)); arm(p, RIGHT, [0.9, 0.08 - 0.34 * c.wave(4), 0.18], [0, -1, -0.2], 0.45 * c.wave(4, -0.12))
  } },
  { id: 'robot', from: 0.35, to: 0.9, pair: true, likes: { serendipity: 1, sabrina: 0.15 }, draw(p, c) {
    // Space-age square corners, one arm up and one down.
    const s = c.hit([1, 1, -1, -1]), nod = c.hit([1, -1, -1, 1])
    body(p, { cYaw: 0.22 * nod, hYaw: -0.3 * nod, hRoll: 0, cPitch: 0, smile: 0.3, brow: 0.8 })
    for (const side of [LEFT, RIGHT] as const) { const up = side === LEFT ? s : -s; arm(p, side, [0.5, 0.42 * up - 0.05, 0.34], [1, 0.05, -0.15], 0) }
  } },
  { id: 'hands-on-hips', from: 0.05, to: 0.75, pair: true, likes: { serendipity: 0.5, sabrina: 1.2 }, draw(p, c) {
    const s = c.hit([1, -1], 2), pop = c.hit([0, 1])
    body(p, { cYaw: -0.12 * s, cRoll: -0.07 * s, cPitch: -0.06 * pop, hYaw: 0.28 * s, hRoll: 0.1 * s, hPitch: -0.07 - 0.04 * pop, brow: 0.3 * pop })
    arm(p, LEFT, HIP, HIP_ELBOW, 0, 0, 0.18 * Math.max(0, s) * pop); arm(p, RIGHT, HIP, HIP_ELBOW, 0, 0, 0.18 * Math.max(0, -s) * pop)
  } },
  { id: 'velvet-arms', from: 0, to: 0.6, likes: { serendipity: 0.3, sabrina: 1.3 }, draw(p, c) {
    // Slow snakes: the elbow leads, the hand follows.
    const w = c.wave(8)
    body(p, { cRoll: 0.1 * c.wave(8, 0.1), cPitch: -0.03, hRoll: 0.14 * c.wave(8, 0.05), hYaw: 0.2 * w, hPitch: -0.08, smile: 0.4 })
    arm(p, LEFT, [0.62, -0.02 + 0.42 * w, 0.28], [0.3, 0.6 * w - 0.4, -0.5], -0.7 * c.wave(8, 0.25)); arm(p, RIGHT, [0.62, -0.02 - 0.42 * w, 0.28], [0.3, -0.6 * w - 0.4, -0.5], 0.7 * c.wave(8, 0.25))
  } },
  { id: 'through-her-hair', from: 0.05, to: 0.7, pair: true, likes: { serendipity: 0.4, sabrina: 1.4 }, draw(p, c) {
    // One hand up past her hair, out and slowly down.
    const hand = c.go([EASY, [0.22, -0.2, 0.42], [0.36, 0.5, 0.2], [0.52, 0.72, 0.02], [0.78, 0.5, 0.08], [0.88, 0.02, 0.16], [0.6, -0.5, 0.22], EASY])
    const up = c.hit([0, 0.4, 1, 1, 0.5, 0, 0, 0])
    body(p, { cRoll: -0.13 * up, cYaw: 0.12 * up, cPitch: -0.05 * up, hRoll: 0.2 * up, hYaw: 0.26 * up, hPitch: -0.12 * up, smile: 0.45 })
    arm(p, LEFT, hand, [0.95, 0.1, -0.1], 0.35 * c.hit([0, -0.6, 0.4, 0.8, 1, 0.6, 0, 0])); arm(p, RIGHT, HIP, HIP_ELBOW)
  } },
  { id: 'shoulder-roll', from: 0, to: 0.65, pair: true, likes: { serendipity: 0.6, sabrina: 1.2 }, draw(p, c) {
    const l = c.wave(4), r = c.wave(4, 0.5), look = c.hit([1, 1, 1, 1, -1, -1, -1, -1])
    body(p, { cYaw: 0.14 * c.wave(4, 0.25), cRoll: 0.06 * c.wave(4), hYaw: 0.36 * look, hPitch: 0.05, hRoll: 0.12 * look, brow: 0.35 })
    arm(p, LEFT, [0.2, -0.86 + 0.05 * l, 0.12 + 0.1 * c.wave(4, 0.25)], undefined, 0.1, 0, 0.26 * l); arm(p, RIGHT, [0.2, -0.86 + 0.05 * r, 0.12 - 0.1 * c.wave(4, 0.25)], undefined, 0.1, 0, 0.26 * r)
  } },
  { id: 'come-closer', from: 0.1, to: 0.75, pair: true, likes: { serendipity: 0.4, sabrina: 1.3 }, draw(p, c) {
    // An arm offered to you, and drawn back in.
    const out = c.hit([0, 0.7, 1, 1, 0.15, 0.7, 0, 0]), curl = c.hit([0, 0, 1, 0, 1, 0, 0, 0])
    body(p, { cYaw: -0.24 * out, cPitch: 0.09 * out, hYaw: 0.08 * out, hPitch: 0.1 * out, hRoll: 0.16 * out, smile: 0.5 + 0.3 * out, brow: 0.6 * curl })
    arm(p, LEFT, mix([0.16, -0.5, 0.42], [0.1, -0.06, 0.92], out), [0.8, -0.6, -0.2], 0.2 - 1.1 * curl, -0.5 * out); arm(p, RIGHT, HIP, HIP_ELBOW)
  } },
  { id: 'grand-reveal', from: 0.3, to: 1, pair: true, likes: { serendipity: 0.4, sabrina: 1.3 }, draw(p, c) {
    // Crossed in close, then thrown open and held.
    const open = c.hit([0, 0, 1, 1, 1, 0.9, 0.35, 0])
    body(p, { cPitch: 0.1 - 0.24 * open, hPitch: 0.2 - 0.36 * open, cYaw: 0.1 * open, hYaw: 0.2 * open, smile: 0.3 + 0.6 * open, brow: 0.6 * open })
    both(p, mix([-0.2, -0.2, 0.5], [0.86, 0.36, 0.12], open), mixed([0.9, -0.5, 0], [0.1, -1, -0.3], open), 0.4 * open)
  } },
  { id: 'frame-the-face', from: 0.35, to: 1, pair: true, likes: { serendipity: 0.3, sabrina: 1.3 }, fast: 126, draw(p, c) {
    // Square frames round her face that change on every count.
    const l = c.go([[0.28, 0.3, 0.42], [0.18, 0.82, 0.2], [0.18, 0.82, 0.2], [0.02, -0.02, 0.55]]), r = c.go([[0.02, -0.02, 0.55], [0.02, -0.02, 0.55], [0.18, 0.82, 0.2], [0.28, 0.3, 0.42]])
    const s = c.hit([1, 1, 0, -1])
    body(p, { cYaw: 0.14 * s, cRoll: 0.06 * s, hYaw: -0.24 * s, hPitch: -0.05, hRoll: 0.05 * s, brow: 0.5, smile: 0.25 })
    arm(p, LEFT, l, [1, 0, 0.1], 0.1); arm(p, RIGHT, r, [1, 0, 0.1], 0.1)
  } },
  { id: 'one-arm-high', from: 0.45, to: 1, pair: true, likes: { serendipity: 1, sabrina: 1.1 }, draw(p, c) {
    const beat = c.down()
    body(p, { cRoll: -0.1, cYaw: 0.08 * c.wave(4), cPitch: -0.04, hPitch: -0.14 + 0.05 * beat, hYaw: 0.16 * c.wave(8), hRoll: -0.06, smile: 0.7 })
    arm(p, LEFT, [0.2 + 0.1 * c.wave(4), 0.95 - 0.13 * beat, 0.1], [0.8, 0, 0.2], 0.2); arm(p, RIGHT, [0.3, -0.62, 0.36], EASY_ELBOW)
  } },
  { id: 'drift', from: 0, to: 0.4, likes: { serendipity: 0.8, sabrina: 0.9 }, draw(p, c) {
    // Eyes half closed, arms floating: for the quiet passages.
    const s = c.wave(8), n = c.wave(4)
    body(p, { cRoll: 0.09 * s, cYaw: 0.08 * n, hRoll: 0.18 * c.wave(8, -0.05), hPitch: 0.06 + 0.04 * n, smile: 0.4 })
    arm(p, LEFT, [0.44, -0.46 + 0.16 * s, 0.4 + 0.08 * n], [0.6, -0.4, -0.7], 0.35 * n); arm(p, RIGHT, [0.44, -0.46 - 0.16 * s, 0.4 - 0.08 * n], [0.6, -0.4, -0.7], -0.35 * n)
  } },
]

function mix(a: Triple, b: Triple, t: number): Triple { const bow = Math.sin(Math.PI * Math.max(0, Math.min(1, t))) * 0.1; return [a[0] + (b[0] - a[0]) * t + bow, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + bow] }
function mixed(a: Triple, b: Triple, t: number): Triple { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }

// ---- What happens once ----
/** A few counts that mark a moment. `at` runs 0 to 1 over its `counts`; the answer is how much of her it takes. */
export type Moment = { id: string; counts: number; likes: Record<Slug, number>; draw: (pose: Pose, at: number, c: Counts) => number
  /** Hands it needs for itself, whatever they were playing or holding. */
  frees?: readonly Side[]
  /** Never danced in a mirror: one of her hands has something to hold. */
  handed?: true }
const rise = (at: number, from: number, to: number) => { const t = Math.max(0, Math.min(1, (at - from) / (to - from))); return t * t * (3 - 2 * t) }
const held = (at: number, up: number, off: number) => rise(at, 0, up) * (1 - rise(at, off, 1))
const leapt = (at: number, from: number, to: number) => at <= from || at >= to ? 0 : Math.sin(Math.PI * (at - from) / (to - from))

/** When the music moves on: a turn, or a look that says so. */
export const FLOURISHES: readonly Moment[] = [
  { id: 'spin', counts: 4, likes: { serendipity: 1.2, sabrina: 1 }, draw(p, at) {
    const go = rise(at, 0.06, 0.8), mid = Math.sin(Math.PI * go), step = Math.sin(4 * Math.PI * go)
    // All the way round is where she began, so there is nothing to unwind.
    body(p, { turn: go < 1 ? 2 * Math.PI * go : 0, py: -0.03 - 0.02 * mid, hYaw: 0.35 * mid, smile: 0.9, cPitch: 0, px: 0 })
    foot(p, LEFT, -0.03 * mid, 0, 0.055 * Math.max(0, step), 0, 0.35 * mid); foot(p, RIGHT, -0.03 * mid, 0, 0.055 * Math.max(0, -step), 0, 0.35 * mid)
    both(p, mix([0.3, -0.5, 0.4], [0.02, -0.3, 0.52], mid), [0.9, -0.5, 0])
    return held(at, 0.12, 0.86)
  } },
  { id: 'hair-toss', counts: 4, likes: { serendipity: 0.8, sabrina: 1.3 }, draw(p, at) {
    const down = rise(at, 0, 0.3) * (1 - rise(at, 0.34, 0.55)), back = rise(at, 0.36, 0.58)
    body(p, { cPitch: 0.42 * down - 0.14 * back, hPitch: 0.6 * down - 0.32 * back, hRoll: 0.2 * back, hYaw: -0.3 * down + 0.3 * back, py: -0.04 - 0.09 * down, pz: -0.05 * down, smile: 0.4 + 0.5 * back })
    both(p, mix([0.2, -0.6, 0.35], [0.7, 0.1, 0.1], back), [0.8, -0.5, -0.3], 0.3 * back)
    return held(at, 0.16, 0.8)
  } },
  { id: 'to-you', counts: 4, likes: { serendipity: 1.2, sabrina: 0.8 }, draw(p, at) {
    // A wide arm round, to a finger pointed straight at you.
    const go = rise(at, 0.05, 0.42)
    body(p, { cYaw: 0.4 - 0.75 * go, cPitch: 0.1 * go, hYaw: 0.1 * (1 - go), hPitch: 0.06 * go, hRoll: 0.14 * go, py: -0.04, px: 0.05 * go, smile: 0.9, brow: go })
    arm(p, LEFT, mix([0.9, 0.3, -0.05], [0.04, 0.02, 0.97], go), [0.6, -0.6, -0.2], 0, 0.8 * go); arm(p, RIGHT, HIP, HIP_ELBOW)
    return held(at, 0.14, 0.78)
  } },
  { id: 'sink-and-rise', counts: 4, likes: { serendipity: 0.6, sabrina: 1.1 }, draw(p, at) {
    const low = rise(at, 0, 0.35) * (1 - rise(at, 0.4, 0.85)), up = rise(at, 0.45, 0.85)
    body(p, { py: -0.02 - 0.22 * low, pz: -0.05 * low, pPitch: 0.12 * low, cPitch: 0.18 * low - 0.08 * up, hPitch: 0.12 * low - 0.12 * up, px: 0, pYaw: 0, pRoll: 0, smile: 0.5 + 0.4 * up })
    foot(p, LEFT, 0.05, 0, 0, 0.15 * low); foot(p, RIGHT, 0.05, 0, 0, 0.15 * low)
    both(p, mix([0.2, -0.75, 0.3], OPEN, up), [0.9, -0.3, 0])
    return held(at, 0.15, 0.86)
  } },
]
/** On a drop, each in her own way. */
export const DROPS: Record<Slug, readonly Moment[]> = {
  serendipity: [
    { id: 'leap', counts: 4, likes: { serendipity: 1, sabrina: 0 }, draw(p, at, c) {
      // Gather, up with both hands, down into a wide landing, and hold it.
      const jump = leapt(at, 0.07, 0.36), land = rise(at, 0.3, 0.44), gather = 1 - rise(at, 0.06, 0.13)
      body(p, { air: 0.15 * jump, py: -0.03 - 0.07 * gather - 0.12 * land * (1 - 0.5 * rise(at, 0.4, 0.8)), cPitch: -0.1 + 0.16 * land, hPitch: -0.2 + 0.18 * land, px: 0, pYaw: 0, pRoll: 0, smile: 1, brow: 1 })
      const wide = 0.14 * c.touch.step * land; foot(p, LEFT, wide, 0, 0, 0.1, 0.8 * jump); foot(p, RIGHT, wide, 0, 0, 0.1, 0.8 * jump)
      both(p, mix(mix(FIST, SKY, rise(at, 0.04, 0.24)), OPEN, land), [0.9, 0, 0.1])
      return held(at, 0.13, 0.82)
    } },
    { id: 'pump-it', counts: 4, likes: { serendipity: 1, sabrina: 0 }, draw(p, at, c) {
      const pump = c.down() * rise(at, 0.2, 0.3), jump = leapt(at, 0.07, 0.34)
      body(p, { air: 0.11 * jump, cPitch: 0.05, hPitch: 0.1 * pump - 0.1, cRoll: -0.1, smile: 1, brow: 0.9, py: -0.03 - 0.07 * pump, px: 0, pYaw: 0, pRoll: 0 })
      foot(p, LEFT, 0.06, 0, 0, 0, 0.7 * jump); foot(p, RIGHT, 0.06, 0, 0, 0, 0.7 * jump)
      arm(p, LEFT, mix(FIST, [0.2, 0.95 - 0.45 * pump, 0.14], rise(at, 0.04, 0.24)), [0.9, -0.3, 0.1]); arm(p, RIGHT, FIST, [0.8, -0.5, -0.2])
      return held(at, 0.13, 0.8)
    } },
  ],
  sabrina: [
    { id: 'thrown-open', counts: 4, likes: { serendipity: 0, sabrina: 1 }, draw(p, at, c) {
      // One arm to the sky, head back, held while everything else goes off.
      const s = c.touch.step
      body(p, { px: 0.1 * s, py: -0.09, pRoll: 0.04, pYaw: 0.2, cPitch: -0.16, cRoll: -0.12, cYaw: 0.1, hPitch: -0.36, hYaw: 0.25, hRoll: 0.08, smile: 0.9, brow: 0.9 })
      foot(p, LEFT, 0.2 * s, 0, 0, 0.3); foot(p, RIGHT, 0, 0, 0, 0, 0.3)
      arm(p, LEFT, SKY, [0.9, 0, 0.2], 0.3); arm(p, RIGHT, [0.82, -0.36, -0.1], [0.2, -0.8, -0.5], 0.5)
      return held(at, 0.13, 0.8)
    } },
    { id: 'snap-to-profile', counts: 4, likes: { serendipity: 0, sabrina: 1 }, draw(p, at) {
      body(p, { px: -0.07, py: -0.05, pRoll: 0.16, pYaw: 0.5, cYaw: 0.42, cPitch: -0.12, hYaw: -0.1, hPitch: -0.12, hRoll: -0.14, smile: 0.5, brow: 1 })
      foot(p, LEFT, 0, 0.1, 0, 0.1, 0.55); foot(p, RIGHT, 0, 0, 0, -0.1)
      arm(p, LEFT, HIP, HIP_ELBOW); arm(p, RIGHT, [0.34, 0.82, 0.16], [1, 0.1, 0], 0.4)
      return held(at, 0.13, 0.8)
    } },
  ],
}
/** Climbing with a long rise in the music: arms gather and go up as it does. */
export function climb(pose: Pose, build: number, c: Counts) {
  const quick = c.wave(0.5) * build
  body(pose, { py: -0.05 - 0.05 * build + 0.012 * quick, px: 0, pYaw: 0.03 * quick, pRoll: 0, cPitch: 0.12 - 0.2 * build, hPitch: 0.1 - 0.3 * build, cYaw: 0.05 * quick, brow: build, smile: 0.4 + 0.5 * build })
  both(pose, mix([0.12, -0.5, 0.45], [0.42, 0.86, 0.14], build), [0.9, -0.4, 0], 0.25 + 0.25 * quick)
  foot(pose, LEFT, 0, 0, 0, 0, 0.35 * build); foot(pose, RIGHT, 0, 0, 0, 0, 0.35 * build)
}
