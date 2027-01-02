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
/** Inside of a tube, and the one clear ball that fits every piece. */
export const BORE_INSIDE = .232
export const BALL_RADIUS = .2
/** How far a fork's two exits sit from its middle. */
const fork = ([w]: V3) => w / 2 - BORE
/** The four stages of a car wash share one shape and one belt; each does its own job. */
const washStage = (label: string, color: string) => ({
  label, color, contact: 'machine',
  size: [.56, .66, .34], min: [.54, .6, .24], max: [.9, 1, 1],
  triggers: ['touch', 'always', 'targets'], tuning: { speed: .42, hold: .7 },
  range: { speed: [.15, 1.5], hold: [.1, 6] }, ports: through,
}) as const satisfies MachineSpec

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
  ball: {
    label: 'Clear hamster ball', color: '#bfeaf7', contact: 'machine',
    size: [.4, .4, .4], min: [.4, .4, .4], max: [.4, .4, .4],
    triggers: ['use'], tuning: {}, range: {}, ports: () => [],
  },
  lift: {
    label: 'Ball lift', color: '#3cb7a5', contact: 'machine',
    size: [.52, 1.6, .52], min: [.52, .9, .52], max: [.6, 2.4, .6],
    triggers: ['touch', 'use'], tuning: { speed: 1.1, delay: .4, hold: .5 },
    range: { speed: [.3, 2.5], delay: [0, 4], hold: [.2, 4] },
    ports: size => [...cup(size).filter(p => p.role === 'in'),
      port('back', 'in', [0, BORE, -size[2] / 2], [0, 0, -1]),
      port('out', 'out', [0, size[1] - BORE, size[2] / 2], [0, 0, 1])],
  },
  tube: {
    label: 'Clear tube', color: '#bfeaf7', contact: 'machine',
    size: [.48, .48, .6], min: [.48, .48, .2], max: [.48, .48, 2.4],
    triggers: ['always'], tuning: {}, range: {}, ports: through,
  },
  slope: {
    label: 'Sloped tube', color: '#bfeaf7', contact: 'machine',
    size: [.48, .78, .8], min: [.48, .5, .3], max: [.48, 1.6, 2.4],
    triggers: ['always'], tuning: {}, range: {},
    ports: ([, h, d]) => [port('in', 'in', [0, h - BORE, -d / 2], [0, 0, -1]), port('out', 'out', [0, BORE, d / 2], [0, 0, 1])],
  },
  bend: {
    label: 'Curved tube', color: '#bfeaf7', contact: 'machine',
    size: [.5, .48, .5], min: [.49, .48, .49], max: [1.2, .48, 1.2],
    triggers: ['always'], tuning: {}, range: {}, reversible: true,
    ports: ([w, , d], dir) => [
      port('in', 'in', [-dir * (w / 2 - BORE), BORE, -d / 2], [0, 0, -1]),
      port('out', 'out', [dir * w / 2, BORE, d / 2 - BORE], [dir, 0, 0]),
    ],
  },
  fork: {
    label: 'Forked tube', color: '#bfeaf7', contact: 'machine',
    size: [1.2, .74, .6], min: [.98, .5, .45], max: [2, 1.4, 1.4],
    triggers: ['always'], tuning: {}, range: {}, reversible: true,
    ports: size => [
      port('in', 'in', [0, size[1] - BORE, -size[2] / 2], [0, 0, -1]),
      port('left', 'out', [-fork(size), BORE, size[2] / 2], [0, 0, 1]),
      port('right', 'out', [fork(size), BORE, size[2] / 2], [0, 0, 1]),
    ],
  },
  deck: {
    label: 'Pinball table', color: '#5b4bb0', contact: 'machine',
    size: [2.1, .2, 1.9], min: [1.5, .16, 1.3], max: [3, .3, 2.6],
    triggers: ['always'], tuning: {}, range: { pitch: [4, 32] }, ports: () => [],
  },
  bumper: {
    label: 'Bumper', color: '#e8554f', contact: 'machine',
    size: [.2, .24, .2], min: [.12, .16, .12], max: [.4, .4, .4],
    triggers: ['touch'], tuning: { speed: 1.7, hold: .16 },
    range: { speed: [.3, 4], pitch: [0, 32] }, coats: true, ports: () => [],
  },
  flipper: {
    label: 'Flipper', color: '#f2b53c', contact: 'machine',
    size: [.4, .16, .07], min: [.24, .12, .05], max: [.7, .3, .12],
    triggers: ['use', 'touch'], tuning: { speed: 3, angle: 56, hold: .12 },
    range: { speed: [.5, 4.5], angle: [20, 90], pitch: [0, 32] }, reversible: true, ports: () => [],
  },
  target: {
    label: 'Target', color: '#3cb7a5', contact: 'machine',
    size: [.28, .28, .06], min: [.16, .2, .04], max: [.6, .5, .12],
    triggers: ['touch'], tuning: { hold: 0 },
    range: { hold: [0, 20], pitch: [0, 32] }, coats: true, ports: () => [],
  },
  lane: {
    label: 'Soft return belt', color: '#9876de', contact: 'machine',
    size: [.5, .2, 1], min: [.48, .1, .4], max: [.8, .4, 2.8],
    // Until it is triggered it carries everything back the way it came.
    triggers: ['always', 'targets'], tuning: { speed: .9 },
    range: { speed: [.2, 2] }, ports: through,
  },
  brush: washStage('Scrubbing brushes', '#e8554f'),
  soaper: washStage('Soap arch', '#f4b6d2'),
  rinse: washStage('Rinse arch', '#58b7e8'),
  dryer: washStage('Blow dryer', '#f2b53c'),
} as const satisfies Record<string, MachineSpec>

/** What each wash stage does to her costume, per second under it. */
export const WASH = {
  brush: { what: 'scrub', rate: 1.5 }, soaper: { what: 'soap', rate: 1.2 },
  rinse: { what: 'water', rate: 1.7 }, dryer: { what: 'dry', rate: 1.9 },
} as const satisfies Partial<Record<MachineKind, { what: Coat | 'scrub' | 'dry'; rate: number }>>
export const isWash = (kind: MachineKind): kind is keyof typeof WASH => Object.hasOwn(WASH, kind)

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

/** Centre lines of a tube piece, entry first. A fork has two: left, then right. */
export function tubeLines(kind: MachineKind, { size: [w, h, d], dir }: Pick<Machine, 'size' | 'dir'>): V3[][] {
  const steps = 20, ease = (t: number) => t * t * (3 - 2 * t)
  const line = (at: (t: number) => V3) => [Array.from({ length: steps + 1 }, (_, i) => at(i / steps))]
  const down = (t: number) => h - BORE - (h - 2 * BORE) * ease(t)
  if (kind === 'tube') return line(t => [0, BORE, (t - .5) * d])
  if (kind === 'slope') return line(t => [0, down(t), (t - .5) * d])
  if (kind === 'bend') {
    // A quarter ellipse: in facing forward, out facing sideways.
    const across = w - BORE, along = d - BORE
    return line(t => [dir * (BORE - w / 2 + across * (1 - Math.cos(t * Math.PI / 2))), BORE, -d / 2 + along * Math.sin(t * Math.PI / 2)])
  }
  if (kind === 'fork') return [-1, 1].flatMap(side => line(t => [side * (w / 2 - BORE) * ease(t), down(t), (t - .5) * d]))
  return []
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

/** Top of a pinball table's playing surface, in its own space. */
export const DECK_TOP = .04
/**
 * The drain: half its width, and how far it reaches up from the low edge. A
 * ball that gets past the flippers meets the padded front board and drops
 * straight down, never off into the room. `up` is where the side walls end.
 */
export const DECK_MOUTH = { half: .6, hole: .46, up: .52 } as const
/** Stand a piece on whichever table is under it, tilted to match. */
export function standOnDeck(piece: PlacedMachine, others: readonly PlacedMachine[]): PlacedMachine {
  if (!specOf(piece.kind).range.pitch || piece.kind === 'deck' || piece.kind === 'launcher') return piece
  for (const deck of others) {
    if (deck.kind !== 'deck' || deck.id === piece.id) continue
    const m = machineOf(deck), f = frameOf(deck, m.pitch), flat = frameOf(deck)
    const [u, , along] = toLocal({ ...flat, origin: toWorld(f, [0, DECK_TOP, 0]) }, [piece.x, 0, piece.z])
    const v = along / Math.cos(m.pitch * Math.PI / 180)
    if (Math.abs(u) > m.size[0] / 2 || Math.abs(v) > m.size[2] / 2) continue
    const [x, y, z] = toWorld(f, [u, DECK_TOP, v])
    return { ...piece, x: tidy(x), y: tidy(y), z: tidy(z), turn: deck.turn, set: { ...piece.set, pitch: m.pitch } }
  }
  return piece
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
