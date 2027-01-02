// One body, many pieces. A fixed-step, repeatable simulation of whoever is
// riding an obstacle machine: Debbie in the clear ball, or Debbie on her own.
// It reads only the shared contract, so a piece works in any layout.
import { BALL_RADIUS, BORE, BORE_INSIDE, DECK_MOUTH, DECK_TOP, frameOf, isWash, machineOf, MAX_SPEED, STAGE_HALF, toLocal, tubeLines, WASH, toWorld, turnIn, turnOut } from './machine-piece.ts'
import type { Coat, Frame, Machine, MachineKind, PlacedMachine } from './machine-piece.ts'
import type { StuntMove } from './stunt-events.ts'
import type { V3 } from './plumber-motion.ts'

export const MACHINE_STEP = 1 / 120
export const LOOSE_RADIUS = .15
const GRAVITY = 6
const WALKER = .1

/** `use` is the one button; `left` and `right` are for a pair of flippers. */
export type MachineInput = { x: number; z: number; use?: boolean; left?: boolean; right?: boolean }
export type MachineMove = Extract<StuntMove, 'machine-launch' | 'bumper-bounce' | 'flipper-shot' | 'target-hit'>
export type MachineCue = 'windup' | 'launch' | 'gate' | 'bump' | 'lift' | 'pop' | 'bumper' | 'flipper' | 'target' | 'cleared' | 'wash'
/** `amount` is the 0 to 1 travel of the moving part, for drawing and for contact. */
export type PieceState = { phase: 'rest' | 'windup' | 'active'; time: number; amount: number; /** Which way a fork is set: -1 left, 1 right. */ side?: -1 | 1; /** Recent knocks, so a tired bumper lets go. */ heat?: number; /** Knocks since reset: each kick leans a little differently, so no two passes are alike. */ knocks?: number; /** Seconds left of a brush's extra pass; spent once it has run out. */ again?: number }
/** Something for her costume. The run reports it and never reads it back. */
export type Splash = { what: Coat | 'scrub' | 'dry'; amount: number }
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
  /** Seconds left of squeezing past bumpers after being stuck among them. */
  slip?: number
  /** On a pinball table, where steering is only a nudge. */
  tabled?: boolean
}
/** A clear ball nobody is in. */
export type IdleBall = { id: string; at: V3 }
/** A landing mat the ball pops open on: its middle on the floor plan, half-size each way, and its top. */
export type Pad = { x: number; z: number; w: number; d: number; top: number }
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

type Ctx = { part: Part; b: Local; body: Body; dt: number; steer: V3; /** Inside this piece a moment ago. */ was: boolean; cue: (cue: MachineCue) => void; move: (move: MachineMove) => void; coat: (coat: Splash['what'] | undefined, amount: number) => void }
type Rules = {
  /** Is the body where this piece's touch trigger listens? */
  touch?: (part: Part, b: Local) => boolean
  /** Once, when the wind-up ends. */
  act?: (ctx: Ctx) => void
  /** Every step while a body is nearby. Positions and speeds are the piece's own. */
  meet?: (ctx: Ctx) => V3 | void
  /** Solid to somebody on foot, as a box in the piece's own space. */
  block?: (part: Part) => [low: V3, high: V3] | undefined
  /** Runs only while this is held down, instead of being set off once. */
  held?: (part: Part, input: MachineInput) => boolean
  /** Travel of the moving part, in full strokes per second: out, then back. */
  stroke?: (part: Part) => [out: number, back: number]
}

const inCup = ({ m: { size: [w, , d] } }: Part, { p, r }: Local) =>
  Math.abs(p[0]) < w / 2 - .06 && Math.abs(p[2]) < d / 2 - .06 && p[1] < r + .16 && p[1] > -.05
const gateDoor = ({ m: { size: [w, h, d] } }: Part): [V3, V3] => [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]]

/** Separate a body from an upright wall or post, seen from above. `n` points at the body. */
function pushPost(b: Local, from: V3, to: V3, radius: number, tall: number): V3 | undefined {
  if (b.p[1] > tall + b.r || b.p[1] < -b.r) return
  const way: V3 = [to[0] - from[0], 0, to[2] - from[2]], long = way[0] ** 2 + way[2] ** 2
  const u = long ? clamp(((b.p[0] - from[0]) * way[0] + (b.p[2] - from[2]) * way[2]) / long, 0, 1) : 0
  const dx = b.p[0] - from[0] - way[0] * u, dz = b.p[2] - from[2] - way[2] * u, far = Math.hypot(dx, dz), gap = b.r + radius
  if (far >= gap || far < 1e-9) return
  const n: V3 = [dx / far, 0, dz / far]
  b.p[0] += n[0] * (gap - far); b.p[2] += n[2] * (gap - far)
  return n
}
/** A flipper's pivot and tip, in its own space. Rests drooping, swings up the table. */
export function flipperArm({ m: { size: [w], dir, angle }, state }: Pick<Part, 'm' | 'state'>): { pivot: V3; tip: V3; lean: number } {
  const lean = (state.amount - .5) * angle * Math.PI / 180, long = w - .06
  const pivot: V3 = [-dir * long / 2, 0, 0]
  return { pivot, tip: [pivot[0] + dir * Math.cos(lean) * long, 0, Math.sin(lean) * long], lean }
}
/** The two walls that funnel a ball down to the flippers. */
export function deckFunnel({ m: { size: [w, , d] } }: Pick<Part, 'm'>): [from: V3, to: V3][] {
  const end = -d / 2 + DECK_MOUTH.up, half = Math.min(DECK_MOUTH.half, w / 2)
  return [-1, 1].map(s => [[s * w / 2, 0, end + (w / 2 - half) * .62], [s * half, 0, end]])
}
const KNOCK_COOL = 1.4
/** The most a bumper's kick varies, in radians from side to side. */
const LEAN = .5
/** 1 carries forward to the belt's exit, -1 back to its entry. */
export const beltWay = ({ state }: Pick<Part, 'state'>): 1 | -1 => state.phase === 'active' ? 1 : -1

const inCage = ({ m: { size: [w, , d] } }: Part, { p }: Local) => Math.abs(p[0]) < w / 2 - .04 && Math.abs(p[2]) < d / 2 - .04
/** Height of a lift's floor: just above the stage, up to its exit. */
export const liftFloor = (part: Pick<Part, 'm' | 'state'>) => .02 + (part.m.size[1] - BORE - BORE_INSIDE - .02) * part.state.amount

const TUBE_PACE = 1.5
/** Hold a body inside a tube, or keep it outside. Forks take one branch and stay with it. */
function meetTube({ part, b, body, dt, steer, was }: Ctx): V3 | void {
  const { state, lines } = part
  const pick = lines.length > 1 ? lines[state.side === -1 ? 0 : 1]! : lines[0]!
  const near = along(pick, b.p), first = pick[0]!, last = pick[pick.length - 1]!
  const before = dot([b.p[0] - first[0], b.p[1] - first[1], b.p[2] - first[2]], [0, 0, 1]) < 0
  const end = pick[pick.length - 2]!, lead: V3 = [last[0] - end[0], last[1] - end[1], last[2] - end[2]]
  const beyond = dot([b.p[0] - last[0], b.p[1] - last[1], b.p[2] - last[2]], lead) > 0
  if (beyond && body.ball) {
    // A soft flap on every exit: the ball comes out, and bounces off on the way back.
    for (const line of lines) {
      const a = line[line.length - 2]!, z = line[line.length - 1]!, way: V3 = [z[0] - a[0], z[1] - a[1], z[2] - a[2]], long = size(way)
      const out: V3 = [way[0] / long, way[1] / long, way[2] / long], off: V3 = [b.p[0] - z[0], b.p[1] - z[1], b.p[2] - z[2]], deep = dot(off, out)
      if (deep > 0 && deep < b.r && size([off[0] - out[0] * deep, off[1] - out[1] * deep, off[2] - out[2] * deep]) < BORE + .1 && dot(b.v, out) < 0) { rebound(b, out, .35); return }
    }
  }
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
    // Padding keeps long drops to a readable speed.
    const calm = Math.exp(-3 * dt), pace = dot(b.v, near.way), brisk = Math.abs(pace) - TUBE_PACE
    const kept = brisk > 0 ? Math.sign(pace) * (TUBE_PACE + brisk * Math.exp(-4 * dt)) : pace
    for (let i = 0; i < 3; i++) b.v[i] = near.way[i]! * kept + (b.v[i]! - near.way[i]! * pace) * calm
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

const underArch = ({ m: { size: [w, h, d] } }: Part, { p, r }: Local, slack = 0) =>
  Math.abs(p[0]) < w / 2 + r * .5 && Math.abs(p[2]) < d / 2 + slack && p[1] < h && p[1] > 0
/** A wash stage's belt: always on through, except when the brushes want another go, and never back out. */
const washPace = ({ m, state }: Part, z: number) => (state.again ?? 0) > 0 && z > -m.size[2] * .3 ? -m.speed : m.speed
const wash: Rules = {
  touch: (part, b) => underArch(part, b, .06),
  act: ({ cue }) => cue('wash'),
  meet({ part, b, body, dt, steer, coat }) {
    const { m: { size: [w, h, d] }, state, kind } = part
    if (!underArch(part, b, b.r)) return
    for (const s of [-1, 1]) pushBox(b, [s > 0 ? w / 2 - .02 : -w / 2, 0, -d / 2], [s > 0 ? w / 2 : -w / 2 + .02, h, d / 2], 0)
    if (!underArch(part, b)) return
    // Fighting the brushes earns exactly one more pass.
    if (kind === 'brush' && state.again === undefined && steer[2] < -.5 && b.p[2] > d * .1) state.again = .8
    const grip = Math.min(1, 6 * dt)
    b.v[0] += (-b.p[0] * 2.5 - b.v[0]) * grip
    b.v[2] += (washPace(part, b.p[2]) - b.v[2]) * grip
    body.flow = turnOut(part.f, [0, 0, 1])
    if (isWash(kind)) coat(WASH[kind].what, WASH[kind].rate * dt)
  },
}

const RULES: Record<MachineKind, Rules> = {
  brush: wash, soaper: wash, rinse: wash, dryer: wash,
  deck: {
    meet({ part, b, body }) {
      const { size: [w, rail, d] } = part.m, out = b.r + .05
      if (Math.abs(b.p[0]) > w / 2 + out || Math.abs(b.p[2]) > d / 2 + out || b.p[1] < -out || b.p[1] > rail + b.r + .3) return
      const lip = -d / 2 + DECK_MOUTH.hole, half = Math.min(DECK_MOUTH.half, w / 2)
      let floor = pushBox(b, [-w / 2, 0, lip], [w / 2, DECK_TOP, d / 2], .1)
      for (const s of [-1, 1]) floor = pushBox(b, [s > 0 ? half : -w / 2, 0, -d / 2], [s > 0 ? w / 2 : -half, DECK_TOP, lip], .1) ?? floor
      pushBox(b, [-w / 2, 0, -d / 2 - .04], [w / 2, rail + .2, -d / 2], 0)
      for (const s of [-1, 1]) pushBox(b, [s > 0 ? w / 2 : -w / 2 - .04, 0, -d / 2], [s > 0 ? w / 2 + .04 : -w / 2, rail + .2, d / 2], .45)
      pushBox(b, [-w / 2, 0, d / 2], [w / 2, rail + .2, d / 2 + .04], .45)
      for (const [from, to] of deckFunnel(part)) {
        const n = pushPost(b, from, to, .02, rail)
        if (n) rebound(b, n, .35)
      }
      if (floor) { body.flow = turnOut(part.f, [0, 0, -1]); body.tabled = true }
      return floor
    },
  },
  bumper: {
    stroke: () => [30, 7],
    touch: (part, b) => Math.hypot(b.p[0], b.p[2]) < part.m.size[0] / 2 + b.r + .012 && b.p[1] < part.m.size[1] + b.r && b.p[1] > -b.r,
    meet({ part, b, body, cue, move, coat }) {
      if (body.slip) return
      const n = pushPost(b, [0, 0, 0], [0, 0, 0], part.m.size[0] / 2, part.m.size[1])
      if (!n || dot(b.v, n) > .05) return
      // Every quick repeat is weaker, so two bumpers can never juggle her for good.
      const heat = part.state.heat ?? 0, kick = part.m.speed * Math.max(.15, 1 - heat * .17)
      rebound(b, n, 0)
      const knocks = part.state.knocks = (part.state.knocks ?? 0) + 1, lean = (knocks * .618 % 1 - .5) * LEAN
      b.v[0] += (n[0] * Math.cos(lean) + n[2] * Math.sin(lean)) * kick
      b.v[2] += (n[2] * Math.cos(lean) - n[0] * Math.sin(lean)) * kick
      part.state.heat = heat + 1
      cue('bumper')
      if (heat < 5) { move('bumper-bounce'); coat(part.m.coat, .24) }
    },
    block: ({ m: { size: [w, h] } }) => [[-w / 2, 0, -w / 2], [w / 2, h, w / 2]],
  },
  flipper: {
    stroke: () => [13, 7],
    held: ({ m }, input) => !!(input.use || (m.dir === 1 ? input.left : input.right)),
    touch: (part, b) => Math.hypot(b.p[0], b.p[2]) < part.m.size[0] && b.p[1] < part.m.size[1] + b.r + .05 && b.p[2] < .22,
    act: ({ cue }) => cue('flipper'),
    meet({ part, b, move }) {
      const { pivot, tip } = flipperArm(part), { m, state } = part
      const n = pushPost(b, pivot, tip, m.size[2] / 2, m.size[1] + .1)
      if (!n) return
      // The arm adds its own speed where it touches: most at the tip.
      const reach = Math.hypot(b.p[0] - pivot[0], b.p[2] - pivot[2]) / (m.size[0] - .06)
      const swing = state.phase === 'active' && state.amount < 1 ? m.speed * clamp(reach, .25, 1) : 0
      const into = dot(b.v, n) - Math.max(0, n[2]) * swing
      if (into >= 0) return
      for (let i = 0; i < 3; i++) b.v[i]! -= n[i]! * into * (swing || into < -.5 ? 1.2 : 1)
      if (swing) move('flipper-shot')
    },
  },
  target: {
    stroke: () => [9, 3],
    touch: (part, b) => Math.abs(b.p[0]) < part.m.size[0] / 2 + b.r * .7 && Math.abs(b.p[2]) < part.m.size[2] / 2 + b.r + .012 && b.p[1] < part.m.size[1] + b.r && b.p[1] > -b.r,
    act({ part, cue, move, coat }) { cue('target'); move('target-hit'); coat(part.m.coat, .3) },
    meet({ part: { m: { size: [w, h, d] } }, b }) { pushBox(b, [-w / 2, -.02, -d / 2], [w / 2, h, d / 2], .55) },
    block: ({ m: { size: [w, h, d] } }) => [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]],
  },
  lane: {
    stroke: () => [3, 3],
    meet({ part, b, body, dt }) {
      const { size: [w, h, d], speed } = part.m
      if (Math.abs(b.p[0]) > w / 2 + b.r || Math.abs(b.p[2]) > d / 2 || b.p[1] < 0 || b.p[1] > h + b.r + .1) return
      for (const s of [-1, 1]) pushBox(b, [s > 0 ? w / 2 - .02 : -w / 2, 0, -d / 2], [s > 0 ? w / 2 : -w / 2 + .02, h, d / 2], 0)
      if (b.p[1] > b.r + .04 || Math.abs(b.p[0]) > w / 2) return
      // Thick felt: no bounce, and the belt takes over within a moment.
      const way = beltWay(part), grip = Math.min(1, 7 * dt)
      b.p[1] = Math.max(b.p[1], b.r + .02)
      b.v = [b.v[0] * (1 - grip) - b.p[0] * 2 * grip, Math.max(0, b.v[1]), b.v[2] + (way * speed - b.v[2]) * grip]
      body.flow = turnOut(part.f, [0, 0, way])
      return [0, 1, 0]
    },
  },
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
    act({ part, b, cue, move }) {
      if (!inCup(part, b)) return
      b.v = [0, 0, part.m.speed]
      cue('launch'); move('machine-launch')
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
  private readonly order: readonly Part[]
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
  /** Popped balls, and the seconds until a fresh one waits at home. */
  private gone: { id: string; time: number }[] = []
  /** The last ride ended the proper way: out of the ball and onto a mat. */
  finished = false
  private readonly pads: readonly Pad[]
  private heard: MachineCue[] = []
  private moves: MachineMove[] = []
  private coats: Splash[] = []
  private anchor: V3 = [0, 0, 0]
  private around = 0
  private wasCleared = false
  private pressed = false
  private used = false

  constructor(pieces: readonly PlacedMachine[], pads: readonly Pad[] = []) {
    this.pads = pads
    this.parts = pieces.map(piece => {
      const m = machineOf(piece)
      const lines = tubeLines(piece.kind, m)
      return { id: piece.id, kind: piece.kind, m, f: frameOf(piece, m.pitch), state: this.fresh(m, lines), touched: false, lines }
    })
    this.order = [...this.parts].sort((a, b) => Number(!a.lines.length) - Number(!b.lines.length))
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
    this.finished = false
    this.steps = this.spare = this.still = this.stuck = this.tries = 0
    this.heard = []; this.moves = []; this.coats = []
    this.around = 0
    this.pressed = this.used = this.wasCleared = this.freed = false
    this.justLeft = undefined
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
    this.finished = false
    return true
  }
  /** She may climb out of a ball that has nearly stopped on the floor. */
  get canClimbOut() {
    const b = this.body
    return !!b?.ball && !b.held && !b.inside && b.p[1] < b.r + .15 && size(b.v) < .3
  }
  climbOut(): boolean {
    const b = this.body
    if (!b || !this.canClimbOut) return false
    this.idle = [...this.idle, { id: b.ball!, at: [b.p[0], b.p[1], b.p[2]] }]
    this.freed = true
    this.justLeft = b.ball
    return true
  }
  private freed = false
  private justLeft?: string

  /** Cues since the last call, in order. */
  hear(): MachineCue[] {
    const heard = this.heard
    this.heard = []
    return heard
  }

  /** Tricks earned since the last call, and what got on her costume. Neither changes the run. */
  earned(): MachineMove[] { const moves = this.moves; this.moves = []; return moves }
  splashed(): Splash[] { const coats = this.coats; this.coats = []; return coats }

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
  walk(position: V3, yaw: number, dt = 0): V3 {
    const at: V3 = [...position]
    if (this.body) return at
    // Walking right into a clear ball gets her in, unless she has only just climbed out of it.
    const beside = this.ballNear(at)
    if (!beside) this.justLeft = undefined
    else if (beside.id !== this.justLeft && Math.hypot(beside.at[0] - at[0], beside.at[2] - at[2]) < BALL_RADIUS) { this.climbIn(at, yaw); return at }
    for (const part of this.parts) {
      const b: Local = { p: toLocal(part.f, [at[0], at[1] + WALKER, at[2]]), v: [0, 0, 0], r: WALKER }
      if (part.kind === 'launcher' && Math.hypot(b.p[0], b.p[2]) < .13 && b.p[1] < .3) {
        this.tumble([at[0], at[1] + LOOSE_RADIUS, at[2]], [0, 0, 0], yaw)
        return at
      }
      if (part.kind === 'lane' && dt > 0 && Math.abs(b.p[0]) < part.m.size[0] / 2 && Math.abs(b.p[2]) < part.m.size[2] / 2 && b.p[1] < .3) {
        const [x, , z] = turnOut(part.f, [0, 0, beltWay(part) * part.m.speed * dt])
        at[0] += x; at[2] += z
      }
      if (isWash(part.kind) && dt > 0 && underArch(part, b)) {
        part.touched = true
        const [x, , z] = turnOut(part.f, [0, 0, part.m.speed * .6 * dt])
        at[0] += x; at[2] += z
        this.tell.coat(WASH[part.kind].what, WASH[part.kind].rate * dt)
      }
      const solid = RULES[part.kind].block?.(part)
      if (!solid) continue
      if (part.kind === 'bumper' && b.p[1] < part.m.size[1]) {
        // On foot a bumper sends her flying, same as in the ball.
        const far = Math.hypot(b.p[0], b.p[2])
        if (far < part.m.size[0] / 2 + WALKER) {
          const [x, , z] = turnOut(part.f, far > 1e-6 ? [b.p[0] / far, 0, b.p[2] / far] : [0, 0, -1]), kick = part.m.speed
          part.touched = true
          this.cue('bumper'); this.tell.move('bumper-bounce'); this.tell.coat(part.m.coat, .24)
          this.tumble([at[0] + x * .08, at[1] + LOOSE_RADIUS, at[2] + z * .08], [x * kick, .9, z * kick], yaw)
          return at
        }
        continue
      }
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
    return { position: [b.p[0], this.ground(b), b.p[2]], yaw: b.yaw }
  }

  /** The rider steps away from the machine. Call once she has been handed back. */
  release() { this.body = undefined; this.freed = false; this.still = 0 }

  /** The floor under a body: the stage, or a mat she has tumbled onto. */
  private ground({ p, ball }: Body): number {
    let top = 0
    if (!ball) for (const pad of this.pads) if (p[1] > pad.top && Math.abs(p[0] - pad.x) < pad.w && Math.abs(p[2] - pad.z) < pad.d) top = Math.max(top, pad.top)
    return top
  }
  /** Rolling into a mat bursts the ball, and drops her on it. */
  private burst(body: Body) {
    if (!body.ball || body.inside || body.p[1] > body.r + .05) return
    // It has to roll onto the mat, not just brush past the edge of one.
    const pad = this.pads.find(({ x, z, w, d }) => {
      const dx = clamp(body.p[0], x - w, x + w) - body.p[0], dz = clamp(body.p[2], z - d, z + d) - body.p[2], far = Math.hypot(dx, dz)
      return far < body.r / 2 && (far === 0 || dx * body.v[0] + dz * body.v[2] > .1 * far)
    })
    if (!pad) return
    this.gone.push({ id: body.ball, time: 1.5 })
    const way: V3 = [pad.x - body.p[0], 0, pad.z - body.p[2]], far = Math.hypot(way[0], way[2]), up = 1.5
    // Thrown just far enough to come down in the middle.
    const air = 2 * up / GRAVITY
    body.v = [way[0] / air, up, way[2] / air]
    body.p[1] = Math.max(body.p[1], pad.top + LOOSE_RADIUS)
    if (far > .05) body.yaw = Math.atan2(way[0], way[2])
    body.r = LOOSE_RADIUS
    body.ball = undefined
    this.finished = true
    this.cue('pop')
  }

  private advance(input: MachineInput, dt: number) {
    this.steps++
    for (const ball of this.gone) ball.time -= dt
    for (const { id } of this.gone.filter(b => b.time <= 0)) this.idle = [...this.idle, ...this.homes().filter(b => b.id === id)]
    this.gone = this.gone.filter(b => b.time > 0)
    const body = this.body
    if (body) { this.move(body, input, dt); this.burst(body) }
    for (const part of this.parts) this.runPart(part, input, dt)
    if (this.cleared !== this.wasCleared) { this.wasCleared = this.cleared; if (this.cleared) this.cue('cleared') }
    if (!body) return
    this.unstick(body, dt)
    const speed = size(body.v)
    const resting = !body.held && body.grounded && speed < .3 && body.p[1] < this.ground(body) + body.r + .03
    this.still = resting ? this.still + dt : 0
  }

  /** Nothing can trap her: a wriggle, then a harder one, then the stagehands carry her to a ball's home. */
  private unstick(body: Body, dt: number) {
    const caught = !body.held && (!!body.inside || body.p[1] > this.ground(body) + body.r + .05), loose = caught && size(body.v) < .07
    this.stuck = loose ? this.stuck + dt : Math.max(0, this.stuck - dt * 2)
    if (size(body.v) > .6) this.tries = Math.max(0, this.tries - dt * .25)
    // Busy but going nowhere, like a ball juggled between two bumpers, counts as stuck too.
    if (!caught || size([body.p[0] - this.anchor[0], body.p[1] - this.anchor[1], body.p[2] - this.anchor[2]]) > .42) {
      this.anchor = [...body.p]; this.around = 0
    } else this.around += dt
    if (this.stuck < 1.6 && this.around < 4) return
    this.stuck = this.around = 0
    if (++this.tries <= 3) {
      const way = body.flow ?? [0, 0, -1], kick = .7 + .5 * this.tries
      for (let i = 0; i < 3; i++) body.v[i]! += way[i]! * kick
      body.v[1] += .5
      body.slip = .7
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
    const push = !body.grounded ? .5 : body.tabled ? .9 : !body.ball ? 2.2 : body.inside ? .45 : 1.7, steer: V3 = [axis(input.x), 0, axis(input.z)]
    let [sx, , sz] = steer
    if (body.ball && body.inside && body.flow) {
      const back = sx * body.flow[0] + sz * body.flow[2]
      if (back < 0) { sx -= back * body.flow[0]; sz -= back * body.flow[2] }
    }
    body.v[0] += sx * push * dt
    body.v[2] += sz * push * dt
    body.v[1] -= GRAVITY * dt
    const speed = size(body.v)
    if (speed > MAX_SPEED) body.v = body.v.map(n => n * MAX_SPEED / speed) as V3
    for (let i = 0; i < 3; i++) body.p[i]! += body.v[i]! * dt
    if (body.slip) body.slip = Math.max(0, body.slip - dt)
    body.grounded = false
    body.held = undefined
    body.tabled = false
    const inside = body.inside
    body.inside = undefined
    // A tube keeps the rest of the machine out, so tubes are met first.
    for (const part of this.order) {
      if (body.inside && !part.lines.length) break
      // A fork can be set any time before she is committed to a branch.
      if (part.kind === 'fork') {
        const lean = dot(steer, part.f.x), at = inside === part.id ? along(part.lines[1]!, toLocal(part.f, body.p)).t : 0
        if (Math.abs(lean) > .3 && at < .3) part.state.side = lean > 0 ? 1 : -1
      }
      const meet = RULES[part.kind].meet
      if (!meet) continue
      const b = this.local(part, body)
      const n = meet({ part, b, body, dt, steer: turnIn(part.f, steer), was: inside === part.id, ...this.tell })
      this.world(part, b, body)
      if (n && turnOut(part.f, n)[1] > .5) body.grounded = true
    }
    const low = this.ground(body) + body.r
    if (body.p[1] < low) {
      body.p[1] = low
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
  private readonly tell = {
    cue: this.cue,
    move: (move: MachineMove) => { if (this.moves.length < 24) this.moves.push(move) },
    coat: (what: Splash['what'] | undefined, amount: number) => {
      const last = this.coats[this.coats.length - 1]
      if (last && last.what === what) last.amount += amount
      else if (what && this.coats.length < 24) this.coats.push({ what, amount })
    },
  }

  /** Rest, wind up, act, hold, return. The same life for every piece. */
  private runPart(part: Part, input: MachineInput, dt: number) {
    const { state, m } = part, rules = RULES[part.kind], body = this.body
    if (state.again) state.again = Math.max(0, state.again - dt)
    if (state.phase === 'rest') state.again = undefined
    if (state.heat) state.heat = Math.max(0, state.heat - KNOCK_COOL * dt)
    if (rules.held && m.trigger === 'use') {
      // A held part follows the button exactly: no wind-up, no timer.
      const down = rules.held(part, input)
      if (down && state.phase !== 'active') this.cue('flipper')
      state.phase = down ? 'active' : 'rest'
      const [out, back] = rules.stroke!(part)
      state.amount = clamp(state.amount + (down ? out : -back) * dt, 0, 1)
      return
    }
    const near = body && rules.touch?.(part, this.local(part, body))
    const asked = m.trigger === 'always' || (m.trigger === 'touch' && (near || part.touched)) ||
      (m.trigger === 'use' && this.used) || (m.trigger === 'targets' && this.cleared)
    part.touched = false
    // `hold` counts from the end of the stroke, however slow the stroke is.
    if (state.phase !== 'active' || state.amount === 1) state.time += dt
    // A wash stage stays on for as long as she is under it, and `hold` counts once she has left.
    if (isWash(part.kind) && near && state.phase === 'active') state.time = 0
    if (state.phase === 'rest' && asked) {
      state.phase = 'windup'; state.time = 0
      if (m.delay > .15) this.cue('windup')
    }
    if (state.phase === 'windup' && state.time >= m.delay) {
      state.phase = 'active'; state.time = 0
      const b: Local = body ? this.local(part, body) : { p: [9, 9, 9], v: [0, 0, 0], r: 0 }
      rules.act?.({ part, b, body: body!, dt, steer: [0, 0, 0], was: false, ...this.tell })
      if (body) this.world(part, b, body)
    } else if (state.phase === 'active' && m.hold > 0 && state.time >= m.hold) { state.phase = 'rest'; state.time = 0 }
    const [out, back] = rules.stroke?.(part) ?? [4, 4]
    state.amount = clamp(state.amount + (state.phase === 'active' ? out : -back) * dt, 0, 1)
  }

  /** At least one target, and all of them lit. */
  get cleared() {
    const targets = this.parts.filter(p => p.kind === 'target')
    return targets.length > 0 && targets.every(p => p.state.phase === 'active')
  }
}
