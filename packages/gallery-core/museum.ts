// Infinite Museum (t-032 Phase 2, owner roadmap 2026-12-21): a walkable
// gallery with no end. Tall halls stand on an open grid, each with several
// floors joined by a spiral ramp and flights of stairs, balconies round the
// middle and a doorway in every side of every floor. Between two halls runs a
// wing of rooms, a different one on each floor. Everything about a hall or a
// room follows from the museum's plan number and where it stands, so nothing
// is stored and a room met again is the same room.
//
// This file is the plan and the walking: where places are, which doors join
// them, how high the floor is at a point, and what stands in the way.
// museumHang.ts puts the screens on the walls, museumBuild.ts makes the
// geometry. Pure and deterministic; gallery-local metres, y up, the first
// hall's centre at the origin, its front wall at -z.
import type { MuseumSettings } from './screens.ts'

export type Vec3 = [number, number, number]
/** Floor to floor. */
export const STOREY = 5.2
export const SLAB = 0.3
export const WALL = 0.3
/** Centre of a hall to the middle of its walls. */
export const HALL_HALF = 12
/** The opening in the middle of the upper floors, half its side: balconies are what is left round it. */
export const VOID_HALF = 8.5
export const ROOM = { length: 12, half: 5 } as const
export const DOOR = { half: 1.5, height: 3 } as const
/** Flights of stairs run along the west side of the opening, then the east, turn about. */
export const STAIRS = { inner: 6.5, outer: VOID_HALF, slope: 4.4, landing: 2, steps: 26 } as const
/** The ramp winds round the column: one and a half turns to the first balcony, then a turn a floor. Always joined on the north side; `end` is the level bit at the top. */
export const RAMP = { inner: 3.4, outer: 5.2, first: 1.5, bridge: 1.1, thickness: 0.22, end: 0.04 } as const
export const COLUMN = 1
/** How near a doorway opens, and how far away it closes again. */
export const DOOR_OPENS = 4.5
export const DOOR_CLOSES = 5.4
/** Halls each way from the first. East stops at 1: the hub stands that way. */
export const LAST_HALL = 60
export const LAST_EAST = 1
/** Someone walking: room round the body, the step up they take, the drop they do not, and head height. */
export const BODY = { radius: 0.3, step: 0.45, drop: 0.6, head: 2, eye: 1.65 } as const
const STRIDE = 0.15

const round = (n: number) => Math.round(n * 1000) / 1000
/** A number from 0 to 2^32 for this plan and these words, the same every time. */
export function museumHash(plan: number, ...parts: (string | number)[]) {
  let h = 0x811c9dc5 ^ plan
  for (const c of parts.join('/')) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0 }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0
  return (h ^ (h >>> 15)) >>> 0
}
/** A run of numbers from 0 up to 1. */
export function museumRandom(plan: number, ...parts: (string | number)[]) {
  let s = museumHash(plan, ...parts)
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export const PALETTES = [
  { name: 'Coral', accent: '#f2705d', second: '#f7b8a6', deep: '#7c2f3a' }, { name: 'Teal', accent: '#2fa39a', second: '#a9dcd2', deep: '#14504f' },
  { name: 'Marigold', accent: '#f0a22e', second: '#fbdc9a', deep: '#80480f' }, { name: 'Orchid', accent: '#c05fa8', second: '#eabfe0', deep: '#5c2152' },
  { name: 'Cobalt', accent: '#3b6fd4', second: '#b3cbf5', deep: '#1b2f6b' }, { name: 'Fern', accent: '#5f9e4a', second: '#c8e2b4', deep: '#294b1f' },
] as const
const FIRST = ['Quiet', 'Electric', 'Borrowed', 'Paper', 'Velvet', 'Wandering', 'Upside-Down', 'Golden', 'Secret', 'Tidal', 'Midnight', 'Patchwork', 'Invisible', 'Singing', 'Slow', 'Impossible']
const SECOND = ['Orchard', 'Carnival', 'Weather', 'Machines', 'Harbor', 'Portraits', 'Gardens', 'Letters', 'Lanterns', 'Animals', 'Maps', 'Kitchens', 'Moons', 'Rivers', 'Clockwork', 'Parade']
export const ROOM_KINDS = ['salon', 'bays', 'open'] as const
export type RoomKind = typeof ROOM_KINDS[number]

export type Hall = { kind: 'hall'; key: string; i: number; j: number; centre: Vec3; palette: number; title: string }
/** `axis` is the way the wing runs; u is measured along it from the room's centre, v to the right. */
export type Room = { kind: 'room'; key: string; i: number; j: number; axis: 'x' | 'z'; storey: number; index: number; centre: Vec3; palette: number; title: string; style: RoomKind }
export type Place = Hall | Room
/** `axis` is the way you walk through it; `near` is the place on its lower side, `far` the other. */
export type Door = { key: string; axis: 'x' | 'z'; storey: number; position: Vec3; near: string; far: string }

const hallKey = (i: number, j: number) => 'h' + i + ',' + j
const roomKey = (axis: string, i: number, j: number, storey: number, index: number) => axis + i + ',' + j + ',' + storey + ',' + index
const hallExists = (i: number, j: number) => i <= LAST_EAST && i >= -LAST_HALL && Math.abs(j) <= LAST_HALL

export class MuseumPlan {
  readonly storeys: number
  readonly rooms: number
  readonly plan: number
  /** Hall to hall. */
  readonly pitch: number
  /** Turns of the ramp from the ground to the top floor. */
  readonly turns: number
  constructor(settings: Pick<MuseumSettings, 'storeys' | 'rooms' | 'plan'>) {
    this.storeys = settings.storeys; this.rooms = settings.rooms; this.plan = settings.plan
    this.pitch = 2 * HALL_HALF + settings.rooms * ROOM.length
    this.turns = RAMP.first + settings.storeys - 2
  }
  get top() { return this.storeys * STOREY }

  // ----- places -----
  hall(i: number, j: number): Hall {
    const palette = i === 0 && j === 0 ? 0 : museumHash(this.plan, 'hall', i, j) % PALETTES.length
    return { kind: 'hall', key: hallKey(i, j), i, j, centre: [i * this.pitch, 0, j * this.pitch], palette, title: i === 0 && j === 0 ? 'Entrance hall' : PALETTES[palette]!.name + ' hall' }
  }
  room(axis: 'x' | 'z', i: number, j: number, storey: number, index: number): Room {
    const along = HALL_HALF + (index + 0.5) * ROOM.length, random = museumRandom(this.plan, 'room', axis, i, j, storey, index)
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
    const palette = Math.floor(random() * PALETTES.length), title = 'The ' + pick(FIRST) + ' ' + pick(SECOND)
    return {
      kind: 'room', key: roomKey(axis, i, j, storey, index), i, j, axis, storey, index, palette, title, style: pick(ROOM_KINDS),
      centre: [i * this.pitch + (axis === 'x' ? along : 0), storey * STOREY, j * this.pitch + (axis === 'z' ? along : 0)],
    }
  }
  place(key: string): Place | undefined {
    const n = key.slice(1).split(',').map(Number)
    if (n.some(v => !Number.isInteger(v))) return undefined
    if (key[0] === 'h' && n.length === 2 && hallExists(n[0]!, n[1]!)) return this.hall(n[0]!, n[1]!)
    if ((key[0] === 'x' || key[0] === 'z') && n.length === 4 && this.wing(key[0], n[0]!, n[1]!) && n[2]! >= 0 && n[2]! < this.storeys && n[3]! >= 0 && n[3]! < this.rooms)
      return this.room(key[0], n[0]!, n[1]!, n[2]!, n[3]!)
    return undefined
  }
  /** Whether a wing runs from this hall to the next one east ('x') or north ('z'). The first hall's south side is the museum's front. */
  wing(axis: 'x' | 'z', i: number, j: number) {
    if (!hallExists(i, j) || !hallExists(i + (axis === 'x' ? 1 : 0), j + (axis === 'z' ? 1 : 0))) return false
    return !(axis === 'z' && i === 0 && j === -1)
  }
  /** Which place a point is in; undefined outside the museum's walls. */
  placeAt(x: number, z: number, feet: number): Place | undefined {
    const i = Math.round(x / this.pitch), j = Math.round(z / this.pitch), X = x - i * this.pitch, Z = z - j * this.pitch
    if (Math.abs(X) <= HALL_HALF && Math.abs(Z) <= HALL_HALF) return hallExists(i, j) ? this.hall(i, j) : undefined
    const axis = Math.abs(X) > HALL_HALF ? 'x' : 'z', across = axis === 'x' ? Z : X
    if (Math.abs(across) > ROOM.half) return undefined
    const wi = axis === 'x' ? Math.floor(x / this.pitch) : i, wj = axis === 'z' ? Math.floor(z / this.pitch) : j
    if (!this.wing(axis, wi, wj)) return undefined
    const u = (axis === 'x' ? x - wi * this.pitch : z - wj * this.pitch) - HALL_HALF
    return this.room(axis, wi, wj, this.storeyAt(feet), Math.min(this.rooms - 1, Math.max(0, Math.floor(u / ROOM.length))))
  }
  storeyAt(feet: number) { return Math.min(this.storeys - 1, Math.max(0, Math.round(feet / STOREY))) }

  // ----- doors -----
  /** The door at wall `index` of a wing: 0 is the lower hall's own wall, `rooms` the other hall's. */
  door(axis: 'x' | 'z', i: number, j: number, storey: number, index: number): Door {
    const along = HALL_HALF + index * ROOM.length
    return {
      key: 'd' + roomKey(axis, i, j, storey, index), axis, storey,
      position: [i * this.pitch + (axis === 'x' ? along : 0), storey * STOREY, j * this.pitch + (axis === 'z' ? along : 0)],
      near: index === 0 ? hallKey(i, j) : roomKey(axis, i, j, storey, index - 1),
      far: index === this.rooms ? hallKey(i + (axis === 'x' ? 1 : 0), j + (axis === 'z' ? 1 : 0)) : roomKey(axis, i, j, storey, index),
    }
  }
  doors(place: Place): Door[] {
    const { i, j } = place
    if (place.kind === 'room') return [this.door(place.axis, i, j, place.storey, place.index), this.door(place.axis, i, j, place.storey, place.index + 1)]
    return Array.from({ length: this.storeys }, (_, s) => [
      ...(this.wing('z', i, j) ? [this.door('z', i, j, s, 0)] : []), ...(this.wing('x', i, j) ? [this.door('x', i, j, s, 0)] : []),
      ...(this.wing('x', i - 1, j) ? [this.door('x', i - 1, j, s, this.rooms)] : []), ...(this.wing('z', i, j - 1) ? [this.door('z', i, j - 1, s, this.rooms)] : []),
    ]).flat()
  }
  /** The place on the other side of a door. */
  beyond(door: Door, from: string): Place { return this.place(door.near === from ? door.far : door.near)! }

  // ----- the ground -----
  /** Height of the ramp after so many turns. */
  rampHeight(turn: number) { return Math.min(turn <= RAMP.first ? turn / RAMP.first * STOREY : (turn - RAMP.first + 1) * STOREY, (this.storeys - 1) * STOREY) }
  /** Every surface someone could stand on at a point, lowest first. */
  surfaces(place: Place, x: number, z: number): number[] {
    if (place.kind === 'room') return [place.storey * STOREY]
    const X = x - place.centre[0], Z = z - place.centre[2], out = [0]
    const edge = Math.max(Math.abs(X), Math.abs(Z)), balcony = edge >= VOID_HALF
    for (let s = 1; s < this.storeys; s++) if (balcony || (Math.abs(X) <= RAMP.bridge && Z >= RAMP.outer - 0.2)) out.push(s * STOREY)
    if (!balcony) for (let f = 0; f < this.storeys - 1; f++) {
      const side = f % 2 === 0 ? -X : X
      if (side < STAIRS.inner || Math.abs(Z) > STAIRS.slope + STAIRS.landing) continue
      const t = (Z + STAIRS.slope) / (2 * STAIRS.slope)
      if (t < 0) { if (f > 0) out.push(f * STOREY) } else out.push((f + Math.min(1, t)) * STOREY)
    }
    const r = Math.hypot(X, Z)
    if (r >= RAMP.inner && r <= RAMP.outer) {
      const turn = rampTurn(X, Z)
      for (let t = turn; t <= this.turns + RAMP.end; t++) out.push(this.rampHeight(t))
    }
    return out.sort((a, b) => a - b)
  }
  /** Walls, closed doors and what stands on the floor, with room for a body. Balcony edges need nothing: nobody takes that step. */
  solid(place: Place, open: ReadonlySet<string>, x: number, z: number, feet: number): boolean {
    const X = x - place.centre[0], Z = z - place.centre[2], pad = WALL / 2 + BODY.radius
    const through = (axis: 'x' | 'z', along: number, across: number, wall: number) =>
      Math.abs(across) < DOOR.half - BODY.radius && this.doors(place).some(d => d.axis === axis && d.storey === this.storeyAt(feet) &&
        Math.sign(d.position[axis === 'x' ? 0 : 2] - place.centre[axis === 'x' ? 0 : 2]) === Math.sign(along) && open.has(d.key) && Math.abs(feet - d.position[1]) < BODY.step && wall > 0)
    if (place.kind === 'hall') {
      if (Math.abs(X) > HALL_HALF - pad && !through('x', X, Z, 1)) return true
      if (Math.abs(Z) > HALL_HALF - pad && !through('z', Z, X, 1)) return true
      if (Math.hypot(X, Z) < COLUMN + BODY.radius) return true
      if (HALL_PIER.at.some(([x, z]) => Math.max(Math.abs(X - x), Math.abs(Z - z)) < HALL_PIER.half + BODY.radius)) return true
      return feet < 2 && [...HALL_STATUES, HALL_TREE].some(s => Math.hypot(X - s[0], Z - s[1]) < s[2] + BODY.radius)
    }
    const [u, v] = place.axis === 'x' ? [X, -Z] : [Z, X]
    if (Math.abs(v) > ROOM.half - pad) return true
    if (Math.abs(u) > ROOM.length / 2 - pad && !through(place.axis, u, v, 1)) return true
    return roomPartitions(place).some(p => Math.abs(u - p.u) < p.halfU + BODY.radius && Math.abs(v - p.v) < p.halfV + BODY.radius) ||
      roomBenches(place).some(b => Math.abs(u - b.u) < b.halfU + BODY.radius / 2 && Math.abs(v - b.v) < b.halfV + BODY.radius / 2)
  }
  /** Where the feet would be after a short step to a point, or undefined when it cannot be taken. */
  footing(open: ReadonlySet<string>, x: number, z: number, feet: number): number | undefined {
    const place = this.placeAt(x, z, feet)
    if (!place || this.solid(place, open, x, z, feet)) return undefined
    const surfaces = this.surfaces(place, x, z)
    const ground = surfaces.filter(h => h <= feet + BODY.step).at(-1)
    if (ground === undefined || feet - ground > BODY.drop) return undefined
    return surfaces.some(h => h > ground + 0.01 && h < ground + BODY.head) ? undefined : ground
  }
  /** Walk, sliding along whatever is in the way. Long steps are taken in short strides, so nothing is ever stepped through. */
  walk(open: ReadonlySet<string>, from: { x: number; z: number; feet: number }, dx: number, dz: number) {
    const strides = Math.min(80, Math.ceil(Math.hypot(dx, dz) / STRIDE)), at = { ...from }
    for (let n = 0; n < strides; n++) {
      const sx = dx / strides, sz = dz / strides
      const tries = Math.abs(sx) >= Math.abs(sz) ? [[sx, sz], [sx, 0], [0, sz]] : [[sx, sz], [0, sz], [sx, 0]]
      const step = tries.map(([a, b]) => a || b ? { x: at.x + a!, z: at.z + b!, feet: this.footing(open, at.x + a!, at.z + b!, at.feet) } : undefined).find(s => s?.feet !== undefined)
      if (!step) break
      at.x = step.x; at.z = step.z; at.feet = step.feet!
    }
    return at
  }
  /**
   * The same for a head that is really somewhere: a visitor in a headset can lean through a wall no controller would have
   * walked them into, and is then only let out, towards the nearest clear floor.
   */
  stroll(open: ReadonlySet<string>, from: { x: number; z: number; feet: number }, dx: number, dz: number) {
    if (this.footing(open, from.x, from.z, from.feet) !== undefined) return this.walk(open, from, dx, dz)
    for (const reach of [0.15, 0.3, 0.45, 0.6, 0.9]) for (let k = 0; k < 16; k++) {
      const x = Math.cos(k * Math.PI / 8) * reach, z = Math.sin(k * Math.PI / 8) * reach
      if (x * dx + z * dz > 0 && this.footing(open, from.x + x, from.z + z, from.feet) !== undefined) return { x: from.x + dx, z: from.z + dz, feet: from.feet }
    }
    return from
  }
  /** The surface nearest a height, for someone who was put down there rather than walked. */
  ground(x: number, z: number, near: number): number | undefined {
    const place = this.placeAt(x, z, near)
    return place && this.surfaces(place, x, z).reduce((best, h) => Math.abs(h - near) < Math.abs(best - near) ? h : best)
  }

  // ----- spots -----
  /** Where a visitor can be set down in a place, the way in first. */
  spots(place: Place): Spot[] {
    const [cx, cy, cz] = place.centre
    if (place.kind === 'room') return [-1, 1].map(end => {
      const u = end * (ROOM.length / 2 - 1.9), look = -end * 2
      return place.axis === 'x' ? { id: place.key + (end < 0 ? '-near' : '-far'), label: place.title, position: [round(cx + u), cy, cz], target: [round(cx + look), cy + BODY.eye, cz] }
        : { id: place.key + (end < 0 ? '-near' : '-far'), label: place.title, position: [cx, cy, round(cz + u)], target: [cx, cy + BODY.eye, round(cz + look)] }
    })
    return Array.from({ length: this.storeys }, (_, s) => {
      const y = round(s * STOREY)
      return [
        { id: place.key + '-south-' + s, label: s ? 'Floor ' + (s + 1) : 'Way in', position: [round(cx + (s ? 0 : WAY_IN)), y, round(cz - 10.2)] as Vec3, target: [round(cx + (s ? 0 : 2.4)), y + (s ? 1.3 : 4.6), cz + 8] as Vec3 },
        { id: place.key + '-north-' + s, label: 'Floor ' + (s + 1) + ', north side', position: [cx, y, round(cz + 10.2)] as Vec3, target: [cx, y + (s ? 1.3 : 3.6), cz - 8] as Vec3 },
      ]
    }).flat()
  }
  /** The spot in a room or hall just inside a door. */
  entry(place: Place, door: Door): Spot {
    if (place.kind === 'room') return this.spots(place)[door.near === place.key ? 1 : 0]!
    const inward = door.near === place.key ? -1 : 1, [x, y, z] = door.position
    const at = (d: number): Vec3 => door.axis === 'x' ? [round(x + inward * d), round(y), z] : [x, round(y), round(z + inward * d)]
    const target = at(20)
    return { id: place.key + '-' + door.key, label: place.title, position: at(1.8), target: [target[0], round(y + (door.storey ? 1.3 : 3)), target[2]] }
  }
  /** In words: the floor and the room. */
  whereabouts(place: Place, feet: number) { return 'Floor ' + (this.storeyAt(feet) + 1) + ' · ' + place.title }
}
export type Spot = { id: string; label: string; position: Vec3; target: Vec3 }

/** Turns round the column at a point, 0 at the south side and growing clockwise as seen from above. */
export function rampTurn(X: number, Z: number) {
  const t = Math.atan2(-X, -Z) / (2 * Math.PI)
  return t < 0 ? t + 1 : t + 0
}
/** Where visitors come in, east of the south door so the column is not in front of them: the lectern is ahead and the arch home behind. */
export const WAY_IN = 5.2
/** Two sculptures on every ground floor: x, z and radius of the plinth. */
export const HALL_STATUES: readonly [number, number, number][] = [[-6.6, -8, 1.2], [-6.4, 7.7, 1.1]]

/** Square piers at the corners of the opening, on every floor. */
export const HALL_PIER = { half: 0.2, at: [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x! * (VOID_HALF + 0.24), z! * (VOID_HALF + 0.24)] as [number, number]) } as const
/** The tree on the ground floor, and the seat round it: x, z and radius. */
export const HALL_TREE: readonly [number, number, number] = [6.9, 7, 1]

/** Free-standing walls from the room's centre: u along the wing, v to the right of someone walking that way. Pictures hang on both faces. */
export type Block = { u: number; v: number; halfU: number; halfV: number }
export function roomPartitions(room: Pick<Room, 'style'>): Block[] {
  if (room.style === 'salon') return [{ u: 0, v: 0, halfU: WALL / 2, halfV: 2.2 }]
  if (room.style === 'bays') return [-2.1, 2.1].map(u => ({ u, v: -ROOM.half + 1.45, halfU: WALL / 2, halfV: 1.45 }))
  return []
}
/** Benches, and in an open room a small figure on a stand between them. */
export function roomBenches(room: Pick<Room, 'style'>): (Block & { height: number })[] {
  if (room.style === 'open') return [{ u: -2.4, v: 0, halfU: 1.1, halfV: 0.3, height: 0.45 }, { u: 2.4, v: 0, halfU: 1.1, halfV: 0.3, height: 0.45 }, { u: 0, v: 0, halfU: 0.35, halfV: 0.35, height: 0.95 }]
  if (room.style === 'salon') return [{ u: -2.9, v: 0, halfU: 0.3, halfV: 1, height: 0.45 }, { u: 2.9, v: 0, halfU: 0.3, halfV: 1, height: 0.45 }]
  return []
}

export type DoorState = { key: string; door: Door; distance: number }
/** The doors of a place on the visitor's own floor, nearest first. */
export function doorsNear(plan: MuseumPlan, place: Place, x: number, z: number, feet: number): DoorState[] {
  return plan.doors(place).filter(d => Math.abs(d.position[1] - feet) < STOREY / 2)
    .map(door => ({ key: door.key, door, distance: Math.hypot(door.position[0] - x, door.position[2] - z) })).sort((a, b) => a.distance - b.distance)
}
