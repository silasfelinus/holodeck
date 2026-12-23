// The Band Stage's own rig (owner direction 2026-12-23: "the instruments in
// game might as well be mapped to my actual panel. Plus if we can adjust the
// layout in game (change heights, widths, orientation), then I can adjust my
// irl instruments with my vr instruments"). The drums, the keyboard and the
// ukulele are laid out like the real ones: a mesh-pad electronic kit, an
// 88-key keyboard and a concert ukulele. Every part has a place, a tilt and a
// size that can be changed and saved, and touching the real thing with a
// controller or a fingertip lays the parts over it.
//
// Station space: metres from the spot on the floor where the player sits or
// stands, x to the right, y up, z ahead. Angles in degrees: `tilt` raises the
// far edge, so a pad leans toward the player; `lean` raises the right side;
// `turn` turns it clockwise seen from above. Pure, unit tested.

export type Vec3 = [number, number, number]
export type Pose = { x: number; y: number; z: number; tilt: number; turn: number; lean: number; size: number }
export type PoseField = keyof Pose

export const DRUM_PARTS = ['snare', 'tom-1', 'tom-2', 'tom-3', 'hat', 'crash', 'ride', 'kick', 'hat-pedal'] as const
export type DrumPart = typeof DRUM_PARTS[number]
export type RigStation = 'drums' | 'keys' | 'uke'
export type RigPart = DrumPart | 'keys' | 'uke'
export const RIG_LABELS: Record<RigPart, string> = {
  snare: 'Snare', 'tom-1': 'Tom 1', 'tom-2': 'Tom 2', 'tom-3': 'Floor tom', hat: 'Hi-hat', crash: 'Crash', ride: 'Ride', kick: 'Kick', 'hat-pedal': 'Hi-hat pedal',
  keys: 'Keyboard', uke: 'Ukulele',
}
export const partsOf = (station: RigStation): readonly RigPart[] => station === 'drums' ? DRUM_PARTS : [station]
export const stationOf = (part: RigPart): RigStation => part === 'keys' || part === 'uke' ? part : 'drums'
export const isCymbal = (part: RigPart) => part === 'hat' || part === 'crash' || part === 'ride'
export const isMeshPad = (part: RigPart) => part === 'snare' || part === 'tom-1' || part === 'tom-2' || part === 'tom-3'
/** Parts that stand on the floor: their height is their own, not the rack's. */
export const onFloor = (part: RigPart) => part === 'kick' || part === 'hat-pedal'

export type Rig = { version: 1; parts: Record<RigPart, Pose>; /** The fret the ukulele's capo is on; 0 is none. */ capo: number }

const pose = (x: number, y: number, z: number, size: number, tilt = 0, turn = 0, lean = 0): Pose => ({ x, y, z, tilt, turn, lean, size })
/**
 * How his kit is set up, read off a photo taken from the drummer's side: a
 * 12-inch snare in the middle, two 8-inch rack toms behind it, the floor tom
 * at the right, hi-hat and crash to the left, ride to the right, kick tower
 * between snare and floor tom. Pad sizes are the maker's; places are read by
 * eye, which is what tracing the real kit is for.
 */
export const DEFAULT_RIG: Rig = {
  version: 1, capo: 0,
  parts: {
    snare: pose(0, 0.64, 0.42, 0.305, 4),
    'tom-1': pose(-0.12, 0.8, 0.8, 0.203, 18, 4),
    'tom-2': pose(0.2, 0.79, 0.77, 0.203, 18, -6),
    'tom-3': pose(0.44, 0.66, 0.44, 0.203, 9, -14),
    hat: pose(-0.5, 0.86, 0.64, 0.255, 6),
    crash: pose(-0.42, 1.12, 0.95, 0.305, 14, 16),
    ride: pose(0.62, 1.1, 0.86, 0.305, 14, -20),
    // The kick pad stands upright: its face is a disc whose far edge is up.
    kick: pose(0.24, 0.24, 0.72, 0.2, 90),
    'hat-pedal': pose(-0.2, 0.06, 0.46, 0.3),
    // 88 keys: 52 white ones of 23.5 mm. The pose is the middle of their front edge, on top of the keys.
    keys: pose(0, 0.74, 0.36, 1.222),
    // A concert ukulele, 60 cm from end to end, stood up facing the player; the pose is the middle of the sound hole.
    uke: pose(0, 1.16, 0.62, 0.6, 90),
  },
}

export const POSE_LIMITS: Record<PoseField, readonly [number, number]> = {
  x: [-2.5, 2.5], y: [0.02, 2.2], z: [-1.5, 2.5], tilt: [-45, 100], turn: [-180, 180], lean: [-45, 45], size: [0.1, 0.6],
}
export const sizeLimits = (part: RigPart): readonly [number, number] => part === 'keys' ? [1.0, 1.4] : part === 'uke' ? [0.4, 0.9] : [0.15, 0.6]
/** What one press of a − or + changes. */
export const STEP: Record<PoseField, number> = { x: 0.01, y: 0.01, z: 0.01, tilt: 2, turn: 2, lean: 1, size: 0.01 }

const clamp = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, v))
const tidy = (v: number) => Math.round(v * 10000) / 10000
const wrap = (deg: number) => { const d = ((deg + 180) % 360 + 360) % 360 - 180; return d === -180 ? 180 : d }
export function limitPose(part: RigPart, p: Pose): Pose {
  return {
    x: tidy(clamp(p.x, POSE_LIMITS.x)), y: tidy(clamp(p.y, POSE_LIMITS.y)), z: tidy(clamp(p.z, POSE_LIMITS.z)),
    tilt: tidy(clamp(p.tilt, POSE_LIMITS.tilt)), turn: tidy(wrap(p.turn)), lean: tidy(clamp(p.lean, POSE_LIMITS.lean)), size: tidy(clamp(p.size, sizeLimits(part))),
  }
}
export const withPart = (rig: Rig, part: RigPart, next: Pose): Rig => ({ ...rig, parts: { ...rig.parts, [part]: limitPose(part, next) } })
/** The rig with one station put back the way it came. */
export function resetStation(rig: Rig, station: RigStation): Rig {
  const parts = { ...rig.parts }
  for (const part of partsOf(station)) parts[part] = { ...DEFAULT_RIG.parts[part] }
  return { ...rig, parts }
}

/** The middle of the kit: what the whole of it turns and spreads around. */
function middle(rig: Rig, parts: readonly RigPart[]): { x: number; z: number } {
  const n = parts.length
  return { x: parts.reduce((s, p) => s + rig.parts[p].x, 0) / n, z: parts.reduce((s, p) => s + rig.parts[p].z, 0) / n }
}

/**
 * One press on a − or +. `part` is a part, or 'all' for the whole kit: then
 * height leaves the pedals on the floor, turn swings the kit around its
 * middle, and size spreads the parts apart without changing them.
 */
export function nudge(rig: Rig, station: RigStation, part: RigPart | 'all', field: PoseField, steps: number): Rig {
  const by = STEP[field] * steps
  if (part !== 'all') return withPart(rig, part, { ...rig.parts[part], [field]: rig.parts[part][field] + by })
  const list = partsOf(station)
  if (list.length === 1) return nudge(rig, station, list[0]!, field, steps)
  const { x: cx, z: cz } = middle(rig, list)
  let next = rig
  for (const id of list) {
    const p = rig.parts[id]
    if (field === 'turn') {
      const a = by * Math.PI / 180, dx = p.x - cx, dz = p.z - cz
      next = withPart(next, id, { ...p, x: cx + dx * Math.cos(a) + dz * Math.sin(a), z: cz - dx * Math.sin(a) + dz * Math.cos(a), turn: p.turn + by })
    } else if (field === 'size') {
      const k = 1 + by * 2
      next = withPart(next, id, { ...p, x: cx + (p.x - cx) * k, z: cz + (p.z - cz) * k })
    } else if ((field === 'y' || field === 'tilt' || field === 'lean') && onFloor(id)) continue
    else next = withPart(next, id, { ...p, [field]: p[field] + by })
  }
  return next
}

// ---- Where a point is on a part ----

const rad = (deg: number) => deg * Math.PI / 180
/** The part's own axes in station space: `right` across it, `up` out of its face, `far` toward its far edge. */
export function axes(p: Pose): { right: Vec3; up: Vec3; far: Vec3 } {
  // Lean about its far axis, then tilt about its right axis, then turn about the vertical.
  const cl = Math.cos(rad(p.lean)), sl = Math.sin(rad(p.lean)), ct = Math.cos(rad(p.tilt)), st = Math.sin(rad(p.tilt)), cy = Math.cos(rad(p.turn)), sy = Math.sin(rad(p.turn))
  const place = (x: number, y: number, z: number): Vec3 => {
    const x1 = x * cl - y * sl, y1 = x * sl + y * cl
    const y2 = y1 * ct + z * st, z2 = -y1 * st + z * ct
    return [x1 * cy + z2 * sy, y2, -x1 * sy + z2 * cy]
  }
  return { right: place(1, 0, 0), up: place(0, 1, 0), far: place(0, 0, 1) }
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** A station point in a part's own metres: across, out of its face, toward its far edge. */
export function toPart(p: Pose, point: Vec3): Vec3 {
  const d: Vec3 = [point[0] - p.x, point[1] - p.y, point[2] - p.z], a = axes(p)
  return [dot(d, a.right), dot(d, a.up), dot(d, a.far)]
}
export function fromPart(p: Pose, local: Vec3): Vec3 {
  const a = axes(p)
  return [0, 1, 2].map(i => [p.x, p.y, p.z][i]! + a.right[i]! * local[0] + a.up[i]! * local[1] + a.far[i]! * local[2]) as Vec3
}

/** The rubber hoop around a mesh head: an 8-inch pad is 266 mm across. */
export const RIM = 0.031
export const outerRadius = (part: RigPart, p: Pose) => p.size / 2 + (isMeshPad(part) ? RIM : 0)

export type PadHit = { part: DrumPart; zone: 'head' | 'rim' | 'edge' }
/** The pad a tip is in: over its face and just above or into it. The nearest face wins. */
export function padUnder(rig: Rig, point: Vec3, slack = 0.02): PadHit | undefined {
  let best: PadHit | undefined, nearest = Infinity
  for (const part of DRUM_PARTS) {
    if (part === 'hat-pedal') continue
    const p = rig.parts[part], [across, out, far] = toPart(p, point), r = Math.hypot(across, far)
    if (r > outerRadius(part, p) + slack || out < -0.1 || out > 0.045 || Math.abs(out) >= nearest) continue
    nearest = Math.abs(out)
    best = { part, zone: zoneAt(part, p, r) }
  }
  return best
}
/** Where on a pad a hit `r` metres from its middle lands: the hoop of a mesh pad, the outer third of a cymbal. */
export function zoneAt(part: DrumPart, p: Pose, r: number): PadHit['zone'] {
  if (isMeshPad(part)) return r > p.size / 2 ? 'rim' : 'head'
  return isCymbal(part) && r > p.size / 2 * 0.72 ? 'edge' : 'head'
}

// ---- The 88 keys ----

export const LOW_KEY = 21, HIGH_KEY = 108, KEY_COUNT = 88, WHITE_KEYS = 52
export const KEY_DEPTH = 0.145, BLACK_DEPTH = 0.093
/** How far in from the front edge a finger or a controller touches a key while lining up. */
export const KEY_TOUCH = 0.05
export const blackKey = (midi: number) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12)
/** Every key, low to high: the middle of it in metres from the keyboard's middle, for keys `width` metres across. */
export function keyMiddles(width: number): { midi: number; x: number; black: boolean }[] {
  const pitch = width / WHITE_KEYS
  const out: { midi: number; x: number; black: boolean }[] = []
  let white = 0
  for (let midi = LOW_KEY; midi <= HIGH_KEY; midi++) {
    if (blackKey(midi)) out.push({ midi, x: white * pitch - width / 2, black: true })
    else { out.push({ midi, x: (white + 0.5) * pitch - width / 2, black: false }); white++ }
  }
  return out
}
export const BLACK_WIDTH = 0.58
/** The key under a point of the keyboard: `across` from its middle, `far` from its front edge. Black keys lie on top. */
export function keyOn(width: number, across: number, far: number): number | undefined {
  if (Math.abs(across) > width / 2 || far < 0 || far > KEY_DEPTH) return undefined
  const pitch = width / WHITE_KEYS, keys = keyMiddles(width)
  if (far > KEY_DEPTH - BLACK_DEPTH) {
    const black = keys.find(k => k.black && Math.abs(across - k.x) <= pitch * BLACK_WIDTH / 2)
    if (black) return black.midi
  }
  return keys.find(k => !k.black && Math.abs(across - k.x) <= pitch / 2 + 1e-9)?.midi
}
export function keyUnder(rig: Rig, point: Vec3): number | undefined {
  const [across, out, far] = toPart(rig.parts.keys, point)
  return out < -0.03 || out > 0.03 ? undefined : keyOn(rig.parts.keys.size, across, far)
}

// ---- The ukulele ----

/** Along a ukulele `size` metres long, from the middle of the sound hole: how far the strum zone reaches. */
export const STRUM = { across: 0.3, along: 0.42, out: 0.12 }
export function overStrings(rig: Rig, point: Vec3): boolean {
  const p = rig.parts.uke, [across, out, far] = toPart(p, point)
  return Math.abs(across) <= p.size * STRUM.across && Math.abs(far) <= p.size * STRUM.along / 2 && Math.abs(out) <= STRUM.out
}

// ---- Lining up with the real thing ----

/** A turn about the vertical and a step across the floor: where the player has to go so the rig lies over the real one. */
export type FloorMove = { /** Radians, clockwise from above. */ turn: number; dx: number; dz: number }
export function movePoint(move: FloorMove, p: Vec3): Vec3 {
  const c = Math.cos(move.turn), s = Math.sin(move.turn)
  return [p[0] * c + p[2] * s + move.dx, p[1], -p[0] * s + p[2] * c + move.dz]
}
/** The move that best brings `from` onto `to` over the floor, and how far off (metres, worst point) it leaves them. */
export function fitFloor(from: readonly Vec3[], to: readonly Vec3[]): { move: FloorMove; off: number } | undefined {
  const n = Math.min(from.length, to.length)
  if (n < 2) return undefined
  const mean = (list: readonly Vec3[], i: 0 | 2) => list.slice(0, n).reduce((s, p) => s + p[i], 0) / n
  const fx = mean(from, 0), fz = mean(from, 2), tx = mean(to, 0), tz = mean(to, 2)
  let same = 0, cross = 0, spread = 0
  for (let i = 0; i < n; i++) {
    const ax = from[i]![0] - fx, az = from[i]![2] - fz, bx = to[i]![0] - tx, bz = to[i]![2] - tz
    same += ax * bx + az * bz
    cross += az * bx - ax * bz
    spread += ax * ax + az * az
  }
  // Points on top of each other say nothing about which way the kit faces.
  if (spread < 0.01) return undefined
  const turn = Math.atan2(cross, same), c = Math.cos(turn), s = Math.sin(turn)
  const move = { turn, dx: tx - (fx * c + fz * s), dz: tz - (-fx * s + fz * c) }
  let off = 0
  for (let i = 0; i < n; i++) { const p = movePoint(move, from[i]!); off = Math.max(off, Math.hypot(p[0] - to[i]![0], p[2] - to[i]![2])) }
  return { move, off }
}

/** Tracing touches every pad once; lining up again touches three that stay put. */
export const TRACE_ORDER = ['snare', 'tom-1', 'tom-2', 'tom-3', 'hat', 'crash', 'ride'] as const satisfies readonly DrumPart[]
export const LINE_UP_ORDER = ['snare', 'tom-1', 'tom-3'] as const satisfies readonly DrumPart[]
export type Touches = Partial<Record<DrumPart, Vec3>>
export type LinedUp = { rig: Rig; move: FloorMove; /** Metres the worst part was away from the saved layout. */ off: number }

/**
 * The real kit's pads, touched one by one. The player is moved so the saved
 * kit lies over the real one as well as it can, and then each pad takes the
 * exact place it was touched at, so it is right even where the two differ.
 */
export function traceKit(rig: Rig, touches: Touches): LinedUp | undefined {
  const parts = TRACE_ORDER.filter(p => touches[p])
  const fit = fitFloor(parts.map(p => touches[p]!), parts.map(p => { const q = rig.parts[p]; return [q.x, q.y, q.z] }))
  if (!fit) return undefined
  let next = rig
  const shift = { x: 0, z: 0 }
  for (const part of parts) {
    const at = movePoint(fit.move, touches[part]!), was = rig.parts[part]
    if (part === 'snare') { shift.x = at[0] - was.x; shift.z = at[2] - was.z }
    next = withPart(next, part, { ...was, x: at[0], y: at[1], z: at[2] })
  }
  // The pedals go with the snare: nobody has to touch the floor.
  for (const part of ['kick', 'hat-pedal'] as const) next = withPart(next, part, { ...rig.parts[part], x: rig.parts[part].x + shift.x, z: rig.parts[part].z + shift.z })
  return { rig: next, move: fit.move, off: fit.off }
}
/** The same kit on another day: three touches move the player, and the layout stays as saved. */
export function lineUpKit(rig: Rig, touches: Touches): LinedUp | undefined {
  const parts = LINE_UP_ORDER.filter(p => touches[p])
  if (parts.length < 2) return undefined
  const fit = fitFloor(parts.map(p => touches[p]!), parts.map(p => { const q = rig.parts[p]; return [q.x, q.y, q.z] }))
  return fit && { rig, move: fit.move, off: fit.off }
}

/**
 * The keyboard from two touches, on the lowest and the highest white key: the
 * player is moved so it stands where the saved one does, and it takes the
 * real one's height, width and slope. Undefined when they are not 88 keys apart.
 */
export function lineUpKeys(rig: Rig, low: Vec3, high: Vec3): LinedUp | undefined {
  const was = rig.parts.keys
  const between = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2])
  const width = between * WHITE_KEYS / (WHITE_KEYS - 1)
  const [min, max] = sizeLimits('keys')
  if (width < min || width > max) return undefined
  const lean = Math.asin(Math.max(-1, Math.min(1, (high[1] - low[1]) / between))) * 180 / Math.PI
  if (Math.abs(lean) > 15) return undefined
  const next: Pose = limitPose('keys', { ...was, size: width, lean, y: (low[1] + high[1]) / 2 })
  const half = width / 2 - width / WHITE_KEYS / 2
  const fit = fitFloor([low, high], [fromPart(next, [-half, 0, KEY_TOUCH]), fromPart(next, [half, 0, KEY_TOUCH])])
  if (!fit) return undefined
  return { rig: { ...rig, parts: { ...rig.parts, keys: next } }, move: fit.move, off: Math.abs(width - was.size) }
}

// ---- Words and storage ----

/** "64 cm high · 12 in across · tilt 4°": the numbers to set the real one by. */
export function measure(part: RigPart, p: Pose): string {
  const cm = (m: number) => Math.round(m * 100) + ' cm'
  const across = part === 'keys' ? cm(p.size) + ' wide' : part === 'uke' ? cm(p.size) + ' long' : cm(p.size) + ' across'
  const tilt = part === 'keys' || part === 'uke' || part === 'kick' || part === 'hat-pedal' ? '' : ' · tilt ' + Math.round(p.tilt) + '°'
  return cm(p.y) + ' high · ' + across + tilt
}

function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid rig')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row, k))) throw Error('Invalid rig')
  return row
}
const FIELDS: readonly PoseField[] = ['x', 'y', 'z', 'tilt', 'turn', 'lean', 'size']
const RIG_PARTS: readonly RigPart[] = [...DRUM_PARTS, 'keys', 'uke']
/** A rig from storage or the network, or an error: every number finite and within its limits. */
export function parseRig(value: unknown): Rig {
  const row = exact(value, ['version', 'parts', 'capo'])
  if (row.version !== 1) throw Error('Invalid rig')
  if (typeof row.capo !== 'number' || !Number.isInteger(row.capo) || row.capo < 0 || row.capo > MAX_CAPO) throw Error('Invalid rig')
  const rows = exact(row.parts, RIG_PARTS)
  const parts = {} as Record<RigPart, Pose>
  for (const part of RIG_PARTS) {
    const p = exact(rows[part], FIELDS)
    for (const f of FIELDS) {
      const v = p[f], [min, max] = f === 'size' ? sizeLimits(part) : POSE_LIMITS[f]
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw Error('Invalid rig')
    }
    parts[part] = limitPose(part, p as unknown as Pose)
  }
  return { version: 1, parts, capo: row.capo }
}
export const MAX_CAPO = 7
