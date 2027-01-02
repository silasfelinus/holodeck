// One body, many pieces. A fixed-step, repeatable simulation of whoever is
// riding an obstacle machine: Debbie in the clear ball, or Debbie on her own.
// It reads only the shared contract, so a piece works in any layout.
import { BALL_RADIUS, BORE, BORE_INSIDE, frameOf, machineOf, MAX_SPEED, STAGE_HALF, toLocal, tubeLines, toWorld, turnIn, turnOut } from './machine-piece.ts'
import type { Frame, Machine, MachineKind, PlacedMachine } from './machine-piece.ts'
import type { V3 } from './plumber-motion.ts'

export const MACHINE_STEP = 1 / 120
export const LOOSE_RADIUS = .15
const GRAVITY = 6
const WALKER = .1

export type MachineInput = { x: number; z: number; use?: boolean }
export type MachineCue = 'windup' | 'launch' | 'gate' | 'bump' | 'lift' | 'pop'
/** `amount` is the 0 to 1 travel of the moving part, for drawing and for contact. */
export type PieceState = { phase: 'rest' | 'windup' | 'active'; time: number; amount: number; /** Which way a fork is set: -1 left, 1 right. */ side?: -1 | 1 }
export type Body = {
  p: V3; v: V3; r: number
  /** Heading and how far the body has turned over, for drawing only. */
  yaw: number; roll: number
  grounded: boolean
  /** The piece that is holding the body still, if any. */
  held?: string
  /** The clear ball she is in. Without one she is rolling on her own. */
  ball?: string
  /** The tube piece around her. */
  inside?: string
  /** Which way this spot leads, for freeing a stalled body. */
  flow?: V3
}
/** A clear ball nobody is in. */
export type IdleBall = { id: string; at: V3 }
/** A piece as the run sees it: the contract resolved once, plus its state. */
export type Part = { id: string; kind: MachineKind; m: Machine; f: Frame; state: PieceState; touched: boolean; lines: V3[][] }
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

/** Closest point of a centre line to `p`: where, which way it leads, and how far along (0 to 1). */
export function along(line: readonly V3[], p: V3): { at: V3; way: V3; t: number; away: V3; far: number } {
  let best = { at: line[0]!, way: [0, 0, 1] as V3, t: 0, away: [0, 0, 0] as V3, far: Infinity }
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, c = line[i]!, way: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], long = size(way) || 1
    const u = clamp(((p[0] - a[0]) * way[0] + (p[1] - a[1]) * way[1] + (p[2] - a[2]) * way[2]) / (long * long), 0, 1)
    const at: V3 = [a[0] + way[0] * u, a[1] + way[1] * u, a[2] + way[2] * u]
    const away: V3 = [p[0] - at[0], p[1] - at[1], p[2] - at[2]], far = size(away)
    if (far < best.far - 1e-9) best = { at, way: [way[0] / long, way[1] / long, way[2] / long], t: (i - 1 + u) / (line.length - 1), away, far }
  }
  return best
}

type Ctx = { part: Part; b: Local; body: Body; dt: number; steer: V3; /** Inside this piece a moment ago. */ was: boolean; cue: (cue: MachineCue) => void }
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
  stroke?: (part: Part) => [out: number, back: number]
}

const inCup = ({ m: { size: [w, , d] } }: Part, { p, r }: Local) =>
  Math.abs(p[0]) < w / 2 - .06 && Math.abs(p[2]) < d / 2 - .06 && p[1] < r + .16 && p[1] > -.05
const gateDoor = ({ m: { size: [w, h, d] } }: Part): [V3, V3] => [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]]

const inCage = ({ m: { size: [w, , d] } }: Part, { p }: Local) => Math.abs(p[0]) < w / 2 - .04 && Math.abs(p[2]) < d / 2 - .04
/** Height of a lift's floor: just above the stage, up to its exit. */
export const liftFloor = (part: Pick<Part, 'm' | 'state'>) => .02 + (part.m.size[1] - BORE - BORE_INSIDE - .02) * part.state.amount

/** Hold a body inside a tube, or keep it outside. Forks take one branch and stay with it. */
function meetTube({ part, b, body, dt, steer, was }: Ctx): V3 | void {
  const { state, lines } = part
  const pick = lines.length > 1 ? lines[state.side === -1 ? 0 : 1]! : lines[0]!
  const near = along(pick, b.p), first = pick[0]!, last = pick[pick.length - 1]!
  const before = dot([b.p[0] - first[0], b.p[1] - first[1], b.p[2] - first[2]], [0, 0, 1]) < 0
  const end = pick[pick.length - 2]!, lead: V3 = [last[0] - end[0], last[1] - end[1], last[2] - end[2]]
  const beyond = dot([b.p[0] - last[0], b.p[1] - last[1], b.p[2] - last[2]], lead) > 0
  if ((before && near.t < .5) || (beyond && near.t > .5)) return
  const mouth = near.t < .3 || near.t > .7
  if (near.far < BORE + .05 && (was || mouth || near.far < BORE - b.r)) {
    body.inside = part.id
    body.flow = turnOut(part.f, near.way)
    if (!body.ball) {
      // Without the ball she can crawl, even uphill.
      const pull = dot(steer, near.way), pace = dot(b.v, near.way)
      if (Math.abs(pull) > .2 && pace * Math.sign(pull) < .6) for (let i = 0; i < 3; i++) b.v[i]! += near.way[i]! * Math.sign(pull) * 5 * dt
    }
    // The bore is smooth: sideways motion dies out instead of corkscrewing.
    const calm = Math.exp(-3 * dt), pace = dot(b.v, near.way)
    for (let i = 0; i < 3; i++) b.v[i] = near.way[i]! * pace + (b.v[i]! - near.way[i]! * pace) * calm
    const room = Math.max(.01, BORE_INSIDE - b.r)
    if (near.far <= room) return
    const n = near.away.map(v => -v / near.far) as V3, fix = Math.min(near.far - room, .02)
    for (let i = 0; i < 3; i++) b.p[i]! += n[i]! * fix
    rebound(b, n, .05)
    return [0, 1, 0]
  }
  for (const line of lines) {
    const out = along(line, b.p)
    if (out.t <= 0 || out.t >= 1 || out.far >= BORE + b.r || out.far < 1e-6) continue
    const n = out.away.map(v => v / out.far) as V3
    for (let i = 0; i < 3; i++) b.p[i]! += n[i]! * (BORE + b.r - out.far)
    rebound(b, n, .2)
    return n
  }
}
const tube: Rules = { meet: meetTube }

const RULES: Record<MachineKind, Rules> = {
  ball: {}, tube, slope: tube, bend: tube, fork: tube,
  lift: {
    stroke: ({ m }) => { const rise = Math.max(.1, m.size[1] - .5); return [m.speed / rise, 1.6 / rise] },
    touch: (part, b) => part.state.amount < .01 && inCage(part, b) && b.p[1] < b.r + .2,
    act: ({ cue }) => cue('lift'),
    meet({ part, b, body, dt }) {
      const { state } = part, floor = liftFloor(part)
      if (!inCage(part, b) || b.p[1] - b.r > floor + .12 || b.p[1] + b.r < floor) return
      const up = state.phase === 'active' && state.amount >= 1
      const settle = Math.min(1, 9 * dt)
      b.p[1] = floor + b.r
      if (up) { b.v = [0, 0, Math.max(b.v[2], 1.15)]; return [0, 1, 0] }
      b.v = [b.v[0] * (1 - settle), 0, b.v[2] * (1 - settle)]
      b.p[0] -= b.p[0] * settle; b.p[2] -= b.p[2] * settle
      body.held = part.id
      return [0, 1, 0]
    },
  },
  launcher: {
    stroke: () => [14, 3.2],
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
    stroke: () => [3, 3],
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
  /** Balls nobody is in, where they were left. */
  idle: IdleBall[] = []
  /** Whole 60ths of a second since reset. The score engine counts in these. */
  get tick() { return Math.floor(this.steps / 2) }
  private steps = 0
  private spare = 0
  private still = 0
  private stuck = 0
  private tries = 0
  private gone: { id: string; time: number }[] = []
  private heard: MachineCue[] = []
  private pressed = false
  private used = false

  constructor(pieces: readonly PlacedMachine[]) {
    this.parts = pieces.map(piece => {
      const m = machineOf(piece)
      const lines = tubeLines(piece.kind, m)
      return { id: piece.id, kind: piece.kind, m, f: frameOf(piece, m.pitch), state: this.fresh(m, lines), touched: false, lines }
    })
    this.idle = this.homes()
  }

  private fresh = (m: Machine, lines: readonly V3[][]): PieceState => ({ phase: 'rest', time: 0, amount: 0, ...(lines.length > 1 ? { side: m.dir } : {}) })
  private homes = (): IdleBall[] => this.parts.filter(p => p.kind === 'ball').map(p => ({ id: p.id, at: toWorld(p.f, [0, BALL_RADIUS, 0]) }))

  /** Every piece, and the rider, back to how the layout was authored. */
  reset() {
    for (const part of this.parts) { part.state = this.fresh(part.m, part.lines); part.touched = false }
    this.body = undefined
    this.idle = this.homes()
    this.gone = []
    this.steps = this.spare = this.still = this.stuck = this.tries = 0
    this.heard = []
    this.pressed = this.used = false
  }

  /** Debbie leaves her feet: thrown, caught, or diving in on purpose. */
  tumble(at: V3, v: V3 = [0, 0, 0], yaw = 0): Body {
    this.still = this.stuck = this.tries = 0
    return this.body = { p: [at[0], Math.max(at[1], LOOSE_RADIUS), at[2]], v: [...v], r: LOOSE_RADIUS, yaw, roll: 0, grounded: false }
  }

  /** The ball close enough to climb into from here. */
  ballNear(at: V3): IdleBall | undefined {
    return this.body ? undefined : this.idle.find(b => Math.hypot(b.at[0] - at[0], b.at[2] - at[2]) < .46 && Math.abs(b.at[1] - BALL_RADIUS - at[1]) < .25)
  }
  /** Debbie climbs into the clear ball beside her. */
  climbIn(at: V3, yaw = 0): boolean {
    const ball = this.ballNear(at)
    if (!ball) return false
    this.idle = this.idle.filter(b => b !== ball)
    const body = this.tumble(ball.at, [0, 0, 0], yaw)
    body.p = [...ball.at]; body.r = BALL_RADIUS; body.ball = ball.id
    return true
  }
  /** She may climb out of a ball that has nearly stopped on the floor. */
  get canClimbOut() {
    const b = this.body
    return !!b?.ball && !b.held && !b.inside && b.p[1] < b.r + .15 && size(b.v) < .45
  }
  climbOut(): boolean {
    const b = this.body
    if (!b || !this.canClimbOut) return false
    this.idle = [...this.idle, { id: b.ball!, at: [b.p[0], b.p[1], b.p[2]] }]
    this.freed = true
    return true
  }
  private freed = false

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
    if (!b || (!this.freed && (b.ball || this.still < .18))) return
    return { position: [b.p[0], 0, b.p[2]], yaw: b.yaw }
  }

  /** The rider steps away from the machine. Call once she has been handed back. */
  release() { this.body = undefined; this.freed = false; this.still = 0 }

  private advance(input: MachineInput, dt: number) {
    this.steps++
    const body = this.body
    if (body) this.move(body, input, dt)
    for (const part of this.parts) this.runPart(part, dt)
    if (!body) return
    this.unstick(body, dt)
    const speed = size(body.v)
    const resting = !body.held && body.grounded && speed < .3 && body.p[1] < body.r + .03
    this.still = resting ? this.still + dt : 0
  }

  /** Nothing can trap her: a wriggle, then a harder one, then the stagehands carry her to a ball's home. */
  private unstick(body: Body, dt: number) {
    const loose = !body.held && size(body.v) < .07 && (body.inside || body.p[1] > body.r + .05)
    this.stuck = loose ? this.stuck + dt : Math.max(0, this.stuck - dt * 2)
    if (size(body.v) > .6) this.tries = Math.max(0, this.tries - dt)
    if (this.stuck < 1.6) return
    this.stuck = 0
    if (++this.tries <= 3) {
      const way = body.flow ?? [0, 0, -1], kick = .7 + .5 * this.tries
      for (let i = 0; i < 3; i++) body.v[i]! += way[i]! * kick
      body.v[1] += .5
      this.cue('bump')
      return
    }
    this.tries = 0
    const home = this.parts.find(p => p.id === body.ball) ?? this.parts.find(p => p.kind === 'ball')
    body.p = home ? toWorld(home.f, [0, body.r, 0]) : [0, body.r, 0]
    body.v = [0, 0, 0]
    body.inside = body.flow = undefined
  }

  private move(body: Body, input: MachineInput, dt: number) {
    // In a tube the ball mostly follows the slope, so leaning for a fork never rolls it back out.
    const push = !body.grounded ? .5 : !body.ball ? 2.2 : body.inside ? .45 : 1.7, steer: V3 = [axis(input.x), 0, axis(input.z)]
    body.v[0] += steer[0] * push * dt
    body.v[2] += steer[2] * push * dt
    body.v[1] -= GRAVITY * dt
    const speed = size(body.v)
    if (speed > MAX_SPEED) body.v = body.v.map(n => n * MAX_SPEED / speed) as V3
    for (let i = 0; i < 3; i++) body.p[i]! += body.v[i]! * dt
    body.grounded = false
    body.held = undefined
    const inside = body.inside
    body.inside = undefined
    for (const part of this.parts) {
      // A fork can be set any time before she is committed to a branch.
      if (part.kind === 'fork') {
        const lean = dot(steer, part.f.x), at = inside === part.id ? along(part.lines[1]!, toLocal(part.f, body.p)).t : 0
        if (Math.abs(lean) > .3 && at < .3) part.state.side = lean > 0 ? 1 : -1
      }
      const meet = RULES[part.kind].meet
      if (!meet) continue
      const b = this.local(part, body)
      const n = meet({ part, b, body, dt, steer: turnIn(part.f, steer), was: inside === part.id, cue: this.cue })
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
      // The ball rolls on and on; Debbie on her own does not.
      const drag = Math.exp(-(body.ball ? .35 : body.inside ? .7 : 1.5) * dt)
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
    // `hold` counts from the end of the stroke, however slow the stroke is.
    if (state.phase !== 'active' || state.amount === 1) state.time += dt
    if (state.phase === 'rest' && asked) {
      state.phase = 'windup'; state.time = 0
      if (m.delay > .15) this.cue('windup')
    }
    if (state.phase === 'windup' && state.time >= m.delay) {
      state.phase = 'active'; state.time = 0
      const b: Local = body ? this.local(part, body) : { p: [9, 9, 9], v: [0, 0, 0], r: 0 }
      rules.act?.({ part, b, body: body!, dt, steer: [0, 0, 0], was: false, cue: this.cue })
      if (body) this.world(part, b, body)
    } else if (state.phase === 'active' && m.hold > 0 && state.time >= m.hold) { state.phase = 'rest'; state.time = 0 }
    const [out, back] = rules.stroke?.(part) ?? [4, 4]
    state.amount = clamp(state.amount + (state.phase === 'active' ? out : -back) * dt, 0, 1)
  }

  /** At least one target, and all of them lit. */
  get cleared() { return false }
}
