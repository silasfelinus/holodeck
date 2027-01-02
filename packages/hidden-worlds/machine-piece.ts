// The shared contract for every obstacle-machine piece. A course is only data
// that places these; nothing here knows which course it is in.
import type { V3 } from './plumber-motion.ts'

export const COATS = ['mud', 'slime', 'soap', 'water'] as const
export type Coat = typeof COATS[number]
// 'targets' waits until every target in the layout is lit. Wiring one piece to
// another is the chain system's job, not this contract's.
export const TRIGGERS = ['always', 'touch', 'use', 'targets'] as const
export type Trigger = typeof TRIGGERS[number]

/** A connection point in the piece's own space. `out` points away from the piece. */
export type Port = { id: string; role: 'in' | 'out'; at: V3; out: V3 }
type Range = readonly [low: number, high: number]
type Tuning = {
  /** Metres per second the piece gives to whoever rides it. */
  speed: number
  /** 1 or -1: which way it runs, swings or sends by default. */
  dir: 1 | -1
  /** Seconds of visible wind-up between the trigger and the act. */
  delay: number
  /** Seconds it stays active before it returns to rest. 0 stays until reset. */
  hold: number
  /** Degrees of swing. */
  angle: number
}
export type MachineSettings = Partial<Tuning> & {
  size?: V3
  /** Degrees. Raises the far (+z) end. */
  pitch?: number
  trigger?: Trigger
  coat?: Coat
}
export type Machine = Tuning & { size: V3; pitch: number; trigger: Trigger; coat?: Coat }
export type MachineSpec = {
  label: string
  color: string
  contact: 'machine'
  size: V3
  /** Each dimension may be resized within these limits. */
  min: V3
  max: V3
  triggers: readonly [Trigger, ...Trigger[]]
  tuning: Partial<Tuning>
  /** Only settings with a range here can be changed on this piece. */
  range: Partial<Record<'speed' | 'delay' | 'hold' | 'angle' | 'pitch', Range>>
  /** Whether `dir` may be flipped. */
  reversible?: boolean
  coats?: boolean
  ports: (size: V3, dir: 1 | -1) => Port[]
}

/** Centre height and outer radius of every connection, so any two pieces can meet. */
export const BORE = .24
/** Nothing in a machine may throw a body faster than this. */
export const MAX_SPEED = 5
export const STAGE_HALF = 1.5
export const STAGE_TOP = 2.4

const port = (id: string, role: Port['role'], at: V3, out: V3): Port => ({ id, role, at, out })
const through = ([, , d]: V3): Port[] => [
  port('in', 'in', [0, BORE, -d / 2], [0, 0, -1]), port('out', 'out', [0, BORE, d / 2], [0, 0, 1]),
]
const cup = ([w, , d]: V3): Port[] => [
  port('left', 'in', [-w / 2, BORE, 0], [-1, 0, 0]),
  port('right', 'in', [w / 2, BORE, 0], [1, 0, 0]),
  port('out', 'out', [0, BORE, d / 2], [0, 0, 1]),
]

export const MACHINES = {
  launcher: {
    label: 'Spring launcher', color: '#e8554f', contact: 'machine',
    size: [.48, .26, .46], min: [.48, .2, .44], max: [.7, .5, .8],
    triggers: ['touch', 'use'], tuning: { speed: 2.6, delay: .6, hold: .35 },
    range: { speed: [.5, 4.5], delay: [0, 4], hold: [.1, 2], pitch: [0, 45] },
    ports: cup,
  },
  gate: {
    label: 'Circus gate', color: '#f2b53c', contact: 'machine',
    size: [.56, .62, .1], min: [.52, .52, .06], max: [1, 1.2, .2],
    triggers: ['touch', 'use', 'targets', 'always'], tuning: { delay: .2, hold: 0 },
    range: { delay: [0, 4], hold: [0, 10] },
    ports: through,
  },
} as const satisfies Record<string, MachineSpec>

export type MachineKind = keyof typeof MACHINES
export type PlacedMachine = { id: string; kind: MachineKind; x: number; y: number; z: number; turn: number; set?: MachineSettings }
export const isMachine = (kind: string): kind is MachineKind => Object.hasOwn(MACHINES, kind)
const specOf = (kind: MachineKind): MachineSpec => MACHINES[kind]

/** The piece as it will run: its own settings over its kind's defaults. */
export function machineOf(piece: Pick<PlacedMachine, 'kind' | 'set'>): Machine {
  const spec = specOf(piece.kind)
  return {
    speed: 0, dir: 1, delay: 0, hold: 0, angle: 0, pitch: 0, trigger: spec.triggers[0],
    ...spec.tuning, ...piece.set, size: [...(piece.set?.size ?? spec.size)],
  }
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const within = (v: unknown, [low, high]: Range): v is number => finite(v) && v >= low - 1e-9 && v <= high + 1e-9
const LIMITED = ['speed', 'delay', 'hold', 'angle', 'pitch'] as const

/** Keep only known settings, each inside its kind's limits. Anything else is refused. */
export function parseSettings(kind: MachineKind, value: unknown): MachineSettings | undefined {
  if (value === undefined) return
  const spec = specOf(kind), refuse = (what: string) => new Error(spec.label + ': ' + what)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw refuse('these settings cannot be read.')
  const given = value as Record<string, unknown>, out: MachineSettings = {}
  for (const key of Object.keys(given)) {
    const v = given[key]
    if (key === 'size') {
      if (!Array.isArray(v) || v.length !== 3 || !v.every((n, i) => within(n, [spec.min[i]!, spec.max[i]!])))
        throw refuse('keep its size between ' + spec.min.join(' × ') + ' and ' + spec.max.join(' × ') + ' metres.')
      out.size = [v[0], v[1], v[2]]
    } else if (key === 'dir') {
      if (!spec.reversible || (v !== 1 && v !== -1)) throw refuse('its direction cannot be set to that.')
      out.dir = v
    } else if (key === 'trigger') {
      const trigger = spec.triggers.find(t => t === v)
      if (!trigger) throw refuse('pick one of its own triggers.')
      out.trigger = trigger
    } else if (key === 'coat') {
      const coat = COATS.find(c => c === v)
      if (!spec.coats || !coat) throw refuse('pick a coating it can carry.')
      out.coat = coat
    } else {
      const limited = LIMITED.find(name => name === key), range = limited && spec.range[limited]
      if (!limited || !range) throw refuse('it has no ' + key.slice(0, 20) + ' setting.')
      if (!within(v, range)) throw refuse('keep ' + key + ' between ' + range[0] + ' and ' + range[1] + '.')
      out[limited] = v
    }
  }
  return Object.keys(out).length ? out : undefined
}

// --- Placement. Local +z is forward; a quarter turn sends it to +x. ---
type Placed = Pick<PlacedMachine, 'x' | 'y' | 'z' | 'turn'>
export type Frame = { origin: V3; x: V3; y: V3; z: V3 }
export function frameOf(piece: Placed, pitch = 0): Frame {
  const a = piece.turn * Math.PI / 2, p = pitch * Math.PI / 180
  const clean = (n: number) => Math.abs(n) < 1e-12 ? 0 : n
  const cos = clean(Math.cos(a)), sin = clean(Math.sin(a)), up = Math.cos(p), lift = Math.sin(p)
  return {
    origin: [piece.x, piece.y, piece.z], x: [cos, 0, -sin],
    y: [-sin * lift, up, -cos * lift], z: [sin * up, lift, cos * up],
  }
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const turnOut = (f: Frame, v: V3): V3 => [
  f.x[0] * v[0] + f.y[0] * v[1] + f.z[0] * v[2],
  f.x[1] * v[0] + f.y[1] * v[1] + f.z[1] * v[2],
  f.x[2] * v[0] + f.y[2] * v[1] + f.z[2] * v[2],
]
export const turnIn = (f: Frame, v: V3): V3 => [dot(f.x, v), dot(f.y, v), dot(f.z, v)]
export const toWorld = (f: Frame, v: V3): V3 => {
  const w = turnOut(f, v)
  return [w[0] + f.origin[0], w[1] + f.origin[1], w[2] + f.origin[2]]
}
export const toLocal = (f: Frame, v: V3): V3 => turnIn(f, [v[0] - f.origin[0], v[1] - f.origin[1], v[2] - f.origin[2]])

/** True when every corner of the turned, tilted piece stays on the stage. */
export function fitsStage(piece: PlacedMachine): boolean {
  const { size: [w, h, d], pitch } = machineOf(piece), f = frameOf(piece, pitch)
  for (const u of [-w / 2, w / 2]) for (const y of [0, h]) for (const v of [-d / 2, d / 2]) {
    const [x, top, z] = toWorld(f, [u, y, v])
    if (Math.abs(x) > STAGE_HALF + 1e-6 || Math.abs(z) > STAGE_HALF + 1e-6 || top < -1e-6 || top > STAGE_TOP + 1e-6) return false
  }
  return true
}

export type PlacedPort = Port & { piece: string }
export function portsOf(piece: PlacedMachine): PlacedPort[] {
  const m = machineOf(piece), f = frameOf(piece, m.pitch)
  return specOf(piece.kind).ports(m.size, m.dir).map(p => ({ ...p, piece: piece.id, at: toWorld(f, p.at), out: turnOut(f, p.out) }))
}
const apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const meets = (a: PlacedPort, b: PlacedPort, reach: number) =>
  a.piece !== b.piece && a.role !== b.role && dot(a.out, b.out) < -.995 && apart(a.at, b.at) <= reach

/** Every joined pair, entry to exit. Layout data never has to spell these out. */
export function connections(pieces: readonly PlacedMachine[], reach = .015): { from: PlacedPort; to: PlacedPort }[] {
  const ports = pieces.flatMap(portsOf)
  return ports.filter(p => p.role === 'out').flatMap(from =>
    ports.filter(to => meets(from, to, reach)).map(to => ({ from, to })))
}

const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0
/** Move, and if needed quarter-turn, a piece so its nearest free end meets another's. */
export function snapPiece(piece: PlacedMachine, others: readonly PlacedMachine[], reach = .35): PlacedMachine {
  const rest = others.filter(p => p.id !== piece.id)
  const taken = new Set(connections(rest).flatMap(({ from, to }) => [from, to].map(p => p.piece + ' ' + p.id)))
  const open = rest.flatMap(portsOf).filter(p => !taken.has(p.piece + ' ' + p.id))
  let best: { piece: PlacedMachine; cost: number } | undefined
  for (let extra = 0; extra < 4; extra++) {
    const turned = { ...piece, turn: (piece.turn + extra) % 4 }
    for (const mine of portsOf(turned)) for (const theirs of open) {
      if (mine.role === theirs.role || dot(mine.out, theirs.out) > -.995) continue
      const gap = apart(mine.at, theirs.at), cost = gap + (extra ? .05 : 0)
      if (gap > reach || (best && cost >= best.cost)) continue
      const next = {
        ...turned, x: tidy(turned.x + theirs.at[0] - mine.at[0]),
        y: tidy(turned.y + theirs.at[1] - mine.at[1]), z: tidy(turned.z + theirs.at[2] - mine.at[2]),
      }
      if (fitsStage(next)) best = { piece: next, cost }
    }
  }
  return best?.piece ?? piece
}
