// One body, many pieces. A fixed-step, repeatable simulation of whoever is
// riding an obstacle machine: Debbie in the clear ball, or Debbie on her own.
// It reads only the shared contract, so a piece works in any layout.
import { frameOf, machineOf, MAX_SPEED, STAGE_HALF, toLocal, toWorld, turnIn, turnOut } from './machine-piece.ts'
import type { Frame, Machine, MachineKind, PlacedMachine } from './machine-piece.ts'
import type { V3 } from './plumber-motion.ts'

export const MACHINE_STEP = 1 / 120
export const LOOSE_RADIUS = .15
const GRAVITY = 6
const WALKER = .1

export type MachineInput = { x: number; z: number; use?: boolean }
export type MachineCue = 'windup' | 'launch' | 'gate' | 'bump'
/** `amount` is the 0 to 1 travel of the moving part, for drawing and for contact. */
export type PieceState = { phase: 'rest' | 'windup' | 'active'; time: number; amount: number }
export type Body = {
  p: V3; v: V3; r: number
  /** Heading and how far the body has turned over, for drawing only. */
  yaw: number; roll: number
  grounded: boolean
  /** The piece that is holding the body still, if any. */
  held?: string
}
/** A piece as the run sees it: the contract resolved once, plus its state. */
export type Part = { id: string; kind: MachineKind; m: Machine; f: Frame; state: PieceState; touched: boolean }
type Local = { p: V3; v: V3; r: number }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const size = (v: V3) => Math.hypot(v[0], v[1], v[2])
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const axis = (n: number) => Number.isFinite(n) ? clamp(n, -1, 1) : 0

/** Separate a sphere from a box and take the closing speed out of it. */
export function pushBox(b: Local, low: V3, high: V3, bounce = .2): V3 | undefined {
  const near = b.p.map((n, i) => clamp(n, low[i]!, high[i]!)) as V3
  let n: V3 = [b.p[0] - near[0], b.p[1] - near[1], b.p[2] - near[2]], far = size(n)
  if (far >= b.r) return
  if (far < 1e-9) {
    // The centre is inside: leave by the nearest face.
    let depth = Infinity
    for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
      const d = side < 0 ? b.p[i]! - low[i]! : high[i]! - b.p[i]!
      if (d < depth) { depth = d; n = [0, 0, 0]; n[i] = side }
    }
    far = -depth
  } else n = [n[0] / far, n[1] / far, n[2] / far]
  for (let i = 0; i < 3; i++) b.p[i]! += n[i]! * (b.r - far)
  rebound(b, n, bounce)
  return n
}
/** Reflect only real impacts, so a resting body settles. */
export function rebound(b: { v: V3 }, n: V3, bounce: number) {
  const into = dot(b.v, n)
  if (into >= 0) return
  const give = into < -.3 ? 1 + bounce : 1
  for (let i = 0; i < 3; i++) b.v[i]! -= n[i]! * into * give
}

type Ctx = { part: Part; b: Local; body: Body; dt: number; cue: (cue: MachineCue) => void }
type Rules = {
  /** Is the body where this piece's touch trigger listens? */
  touch?: (part: Part, b: Local) => boolean
  /** Once, when the wind-up ends. */
  act?: (ctx: Ctx) => void
  /** Every step while a body is nearby. Positions and speeds are the piece's own. */
  meet?: (ctx: Ctx) => V3 | void
  /** Solid to somebody on foot, as a box in the piece's own space. */
  block?: (part: Part) => [low: V3, high: V3] | undefined
  /** Travel of the moving part, in full strokes per second: out, then back. */
  stroke?: [out: number, back: number]
}

const inCup = ({ m: { size: [w, , d] } }: Part, { p, r }: Local) =>
  Math.abs(p[0]) < w / 2 - .06 && Math.abs(p[2]) < d / 2 - .06 && p[1] < r + .16 && p[1] > -.05
const gateDoor = ({ m: { size: [w, h, d] } }: Part): [V3, V3] => [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]]

const RULES: Record<MachineKind, Rules> = {
  launcher: {
    stroke: [14, 3.2],
    touch: inCup,
    act({ part, b, cue }) {
      if (!inCup(part, b)) return
      b.v = [0, 0, part.m.speed]
      cue('launch')
    },
    meet({ part, b, body, dt }) {
      if (part.state.phase === 'active' || !inCup(part, b)) return
      // A padded cup: catch, centre and hold until the spring lets go.
      const settle = Math.min(1, 9 * dt)
      b.v = [b.v[0] * (1 - settle), b.v[1], b.v[2] * (1 - settle)]
      b.p[0] -= b.p[0] * settle; b.p[2] -= b.p[2] * settle
      body.held = part.id
    },
  },
  gate: {
    stroke: [3, 3],
    touch: (part, b) => Math.abs(b.p[2]) < part.m.size[2] / 2 + b.r + .01 && Math.abs(b.p[0]) < part.m.size[0] / 2 + b.r && b.p[1] < part.m.size[1] + b.r,
    act: ({ cue }) => cue('gate'),
    meet({ part, b }) {
      const [low, high] = gateDoor(part)
      if (part.state.amount < .7) return pushBox(b, low, high, .35)
      const post = .03
      return pushBox(b, low, [low[0] + post, high[1], high[2]]) ?? pushBox(b, [high[0] - post, 0, low[2]], high)
    },
    block: part => part.state.amount < .7 ? gateDoor(part) : undefined,
  },
}

/** Everything a layout's machine pieces do, independent of drawing and input devices. */
export class MachineRun {
  readonly parts: readonly Part[]
  body?: Body
  /** Whole 60ths of a second since reset. The score engine counts in these. */
  get tick() { return Math.floor(this.steps / 2) }
  private steps = 0
  private spare = 0
  private still = 0
  private heard: MachineCue[] = []
  private pressed = false
  private used = false

  constructor(pieces: readonly PlacedMachine[]) {
    this.parts = pieces.map(piece => {
      const m = machineOf(piece)
      return { id: piece.id, kind: piece.kind, m, f: frameOf(piece, m.pitch), state: { phase: 'rest', time: 0, amount: 0 }, touched: false }
    })
  }

  /** Every piece, and the rider, back to how the layout was authored. */
  reset() {
    for (const part of this.parts) { part.state = { phase: 'rest', time: 0, amount: 0 }; part.touched = false }
    this.body = undefined
    this.steps = this.spare = this.still = 0
    this.heard = []
    this.pressed = this.used = false
  }

  /** Debbie leaves her feet: thrown, caught, or diving in on purpose. */
  tumble(at: V3, v: V3 = [0, 0, 0], yaw = 0): Body {
    this.still = 0
    return this.body = { p: [at[0], Math.max(at[1], LOOSE_RADIUS), at[2]], v: [...v], r: LOOSE_RADIUS, yaw, roll: 0, grounded: false }
  }

  /** Cues since the last call, in order. */
  hear(): MachineCue[] {
    const heard = this.heard
    this.heard = []
    return heard
  }

  /** Advance in fixed steps, so a replay of the same inputs is the same run. */
  step(input: MachineInput, seconds: number) {
    if (input.use && !this.pressed) this.used = true
    this.pressed = !!input.use
    this.spare += Number.isFinite(seconds) ? clamp(seconds, 0, .1) : 0
    while (this.spare >= MACHINE_STEP - 1e-9) {
      this.spare -= MACHINE_STEP
      this.advance(input, MACHINE_STEP)
      this.used = false
    }
  }

  /** On foot: keep her out of solid parts, and let a cup or a kick take her. */
  walk(position: V3, yaw: number): V3 {
    const at: V3 = [...position]
    if (this.body) return at
    for (const part of this.parts) {
      const b: Local = { p: toLocal(part.f, [at[0], at[1] + WALKER, at[2]]), v: [0, 0, 0], r: WALKER }
      if (part.kind === 'launcher' && Math.hypot(b.p[0], b.p[2]) < .13 && b.p[1] < .3) {
        this.tumble([at[0], at[1] + LOOSE_RADIUS, at[2]], [0, 0, 0], yaw)
        return at
      }
      const solid = RULES[part.kind].block?.(part)
      if (!solid) continue
      if (RULES[part.kind].touch?.(part, b)) part.touched = true
      const before = b.p[1]
      if (!pushBox(b, solid[0], solid[1])) continue
      b.p[1] = before
      const out = toWorld(part.f, b.p)
      at[0] = out[0]; at[2] = out[2]
    }
    return at
  }

  /** Where she can stand up again, once a loose tumble has run out of speed on the floor. */
  get standing(): { position: V3; yaw: number } | undefined {
    const b = this.body
    if (!b || this.still < .18) return
    return { position: [b.p[0], 0, b.p[2]], yaw: b.yaw }
  }

  private advance(input: MachineInput, dt: number) {
    this.steps++
    const body = this.body
    if (body) this.move(body, input, dt)
    for (const part of this.parts) this.runPart(part, dt)
    if (!body) return
    const speed = size(body.v)
    const resting = !body.held && body.grounded && speed < .3 && body.p[1] < body.r + .03
    this.still = resting ? this.still + dt : 0
  }

  private move(body: Body, input: MachineInput, dt: number) {
    const push = body.grounded ? 2.2 : .5
    body.v[0] += axis(input.x) * push * dt
    body.v[2] += axis(input.z) * push * dt
    body.v[1] -= GRAVITY * dt
    const speed = size(body.v)
    if (speed > MAX_SPEED) body.v = body.v.map(n => n * MAX_SPEED / speed) as V3
    for (let i = 0; i < 3; i++) body.p[i]! += body.v[i]! * dt
    body.grounded = false
    body.held = undefined
    for (const part of this.parts) {
      const meet = RULES[part.kind].meet
      if (!meet) continue
      const b = this.local(part, body)
      const n = meet({ part, b, body, dt, cue: this.cue })
      this.world(part, b, body)
      if (n && turnOut(part.f, n)[1] > .5) body.grounded = true
    }
    if (body.p[1] < body.r) {
      body.p[1] = body.r
      rebound(body, [0, 1, 0], .25)
      body.grounded = true
    }
    for (const i of [0, 2] as const) {
      const limit = STAGE_HALF - body.r
      if (Math.abs(body.p[i]) <= limit) continue
      const side = Math.sign(body.p[i])
      body.p[i] = side * limit
      if (body.v[i] * side > 0) body.v[i] *= -.45
    }
    if (body.grounded) {
      const drag = Math.exp(-1.5 * dt)
      body.v[0] *= drag; body.v[2] *= drag
    }
    const across = Math.hypot(body.v[0], body.v[2])
    if (across > .15) {
      const want = Math.atan2(body.v[0], body.v[2]), turn = Math.atan2(Math.sin(want - body.yaw), Math.cos(want - body.yaw))
      body.yaw += turn * Math.min(1, 9 * dt)
    }
    // Rolling turns her over; running out of speed brings her back upright.
    const pace = size(body.v)
    if (pace > .35) body.roll += pace / body.r * dt
    else body.roll += (Math.round(body.roll / (2 * Math.PI)) * 2 * Math.PI - body.roll) * Math.min(1, 6 * dt)
  }

  private local = (part: Part, body: Body): Local => ({ p: toLocal(part.f, body.p), v: turnIn(part.f, body.v), r: body.r })
  private world(part: Part, b: Local, body: Body) {
    body.p = toWorld(part.f, b.p); body.v = turnOut(part.f, b.v)
  }
  private cue = (cue: MachineCue) => { if (this.heard.length < 12) this.heard.push(cue) }

  /** Rest, wind up, act, hold, return. The same life for every piece. */
  private runPart(part: Part, dt: number) {
    const { state, m } = part, rules = RULES[part.kind], body = this.body
    const near = body && rules.touch?.(part, this.local(part, body))
    const asked = m.trigger === 'always' || (m.trigger === 'touch' && (near || part.touched)) ||
      (m.trigger === 'use' && this.used) || (m.trigger === 'targets' && this.cleared)
    part.touched = false
    state.time += dt
    if (state.phase === 'rest' && asked) {
      state.phase = 'windup'; state.time = 0
      if (m.delay > .15) this.cue('windup')
    }
    if (state.phase === 'windup' && state.time >= m.delay) {
      state.phase = 'active'; state.time = 0
      const b: Local = body ? this.local(part, body) : { p: [9, 9, 9], v: [0, 0, 0], r: 0 }
      rules.act?.({ part, b, body: body!, dt, cue: this.cue })
      if (body) this.world(part, b, body)
    } else if (state.phase === 'active' && m.hold > 0 && state.time >= m.hold) { state.phase = 'rest'; state.time = 0 }
    const [out, back] = rules.stroke ?? [4, 4]
    state.amount = clamp(state.amount + (state.phase === 'active' ? out : -back) * dt, 0, 1)
  }

  /** At least one target, and all of them lit. */
  get cleared() { return false }
}
