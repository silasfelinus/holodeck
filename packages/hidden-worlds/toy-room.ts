// What of somebody's own room counts for toys: every wall, table, couch and the ceiling that
// the headset's room setup knows, named so that single ones can be switched off. Doors and
// windows are cut out of the walls they are in, so what is thrown at one goes through. All of
// it lasts as long as the reading it came from, and nothing is kept or sent. Pure.
import { dot, long, sub, unit } from '../toys/world.ts'
import type { Vec3 } from '../toys/world.ts'
import { createRoomModel } from './room-model.ts'
import type { RoomPlane, RoomSurface } from './room-model.ts'
import { QuestRoomPlaneReader } from './quest-room-planes.ts'
import type { QuestPlaneFrame } from './quest-room-planes.ts'
import type { ScanFrame } from './room-scan-preview.ts'
import { roomMeshContacts, sameRoomMesh, type RoomMeshContacts } from './room-mesh-contacts.ts'

export type RoomPart = { id: string; /** What to call it on a button: "Wall 2". */ name: string; kind: string; /** All of it, for its outline. */ whole: RoomPlane; /** What is solid of it. */ solid: RoomPlane[]; on: boolean }

const KIND: Readonly<Record<string, string>> = { table: 'Table', desk: 'Desk', couch: 'Couch', chair: 'Chair', seat: 'Seat', bed: 'Bed', shelf: 'Shelf', cabinet: 'Cabinet', storage: 'Cabinet', other: 'Surface', unclassified: 'Surface' }
const EDGE = 0.02, SLIVER = 0.08, SET_IN = 0.15
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const upright = (p: RoomPlane) => Math.abs(p.normal[1]) < 0.05, level = (p: RoomPlane) => Math.abs(p.normal[1]) > 0.96
const opening = (p: RoomPlane) => p.label === 'door' || p.label === 'window'
const axes = (p: RoomPlane): [Vec3, Vec3] => { const u = p.u ?? unit(cross(Math.abs(p.normal[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], p.normal)); return [u, unit(cross(p.normal, u))] }
const corners = (p: RoomPlane): Vec3[] => { const [u, v] = axes(p); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => p.center.map((c, i) => c + u[i]! * x! * p.width / 2 + v[i]! * y! * p.height / 2) as Vec3) }

type Rect = { x0: number; x1: number; y0: number; y1: number }
/** A wall without its doors and windows. */
export function carve(wall: RoomPlane, openings: readonly RoomPlane[]): RoomPlane[] {
  const [u, v] = axes(wall), w = wall.width / 2, h = wall.height / 2
  let left: Rect[] = [{ x0: -w, x1: w, y0: -h, y1: h }]
  for (const gap of openings) {
    if (Math.abs(dot(gap.normal, wall.normal)) < 0.98 || Math.abs(dot(sub(gap.center, wall.center), wall.normal)) > SET_IN) continue
    const at = corners(gap).map(p => sub(p, wall.center)), xs = at.map(p => dot(p, u)), ys = at.map(p => dot(p, v))
    const hole: Rect = { x0: Math.min(...xs) - EDGE, x1: Math.max(...xs) + EDGE, y0: Math.min(...ys) - EDGE, y1: Math.max(...ys) + EDGE }
    left = left.flatMap(r => {
      if (hole.x0 >= r.x1 || hole.x1 <= r.x0 || hole.y0 >= r.y1 || hole.y1 <= r.y0) return [r]
      const x0 = Math.max(r.x0, hole.x0), x1 = Math.min(r.x1, hole.x1)
      return [{ ...r, x1: x0 }, { ...r, x0: x1 }, { x0, x1, y0: r.y0, y1: hole.y0 }, { x0, x1, y0: hole.y1, y1: r.y1 }].filter(one => one.x1 - one.x0 > SLIVER && one.y1 - one.y0 > SLIVER)
    })
  }
  return left.map((r, i) => { const x = (r.x0 + r.x1) / 2, y = (r.y0 + r.y1) / 2; return { ...wall, id: i ? wall.id + '/' + i : wall.id, u, width: r.x1 - r.x0, height: r.y1 - r.y0, center: wall.center.map((c, k) => c + u[k]! * x + v[k]! * y) as Vec3 } })
}
/** Everything solid in a reading, walls first. `floor` is the floor's height there: what lies on it is the floor's own business. */
export function roomParts(seen: readonly RoomPlane[], floor: number): RoomPart[] {
  const openings = seen.filter(opening), found: Omit<RoomPart, 'name' | 'on'>[] = []
  for (const plane of seen) {
    const loose = plane.label === 'unclassified'
    if (upright(plane) && (plane.label === 'wall' || loose) && plane.width >= 0.3 && plane.height >= 0.3) found.push({ id: plane.id, kind: 'Wall', whole: plane, solid: carve(plane, openings) })
    else if (plane.label === 'ceiling' || (loose && level(plane) && plane.center[1] - floor > 1.9)) found.push({ id: plane.id, kind: 'Ceiling', whole: plane, solid: [{ ...plane, label: 'ceiling' }] })
    else if (KIND[plane.label] && level(plane) && plane.center[1] - floor > 0.06) found.push({ id: plane.id, kind: KIND[plane.label]!, whole: plane, solid: [plane] })
  }
  const order = (kind: string) => kind === 'Wall' ? 0 : kind === 'Ceiling' ? 1 : kind === 'Surface' ? 3 : 2, many = new Map<string, number>(), so = new Map<string, number>()
  found.sort((a, b) => order(a.kind) - order(b.kind))
  for (const { kind } of found) many.set(kind, (many.get(kind) ?? 0) + 1)
  return found.map(one => { const n = (so.get(one.kind) ?? 0) + 1; so.set(one.kind, n); return { ...one, name: many.get(one.kind)! > 1 ? one.kind + ' ' + n : one.kind, on: true } })
}
/** "4 walls, 1 table, ceiling", for a line of the tablet. */
export function roomSaid(parts: readonly RoomPart[]): string {
  const many = new Map<string, number>()
  for (const { kind } of parts) many.set(kind, (many.get(kind) ?? 0) + 1)
  return [...many].map(([kind, n]) => kind === 'Ceiling' ? 'ceiling' : n + ' ' + kind.toLowerCase().replace(/f$/, n > 1 ? 've' : 'f').replace(/ch$/, n > 1 ? 'che' : 'ch') + (n > 1 ? 's' : '')).join(', ')
}

const alike = (a: readonly RoomPlane[], b: readonly RoomPlane[]) => a.length === b.length && a.every((p, i) => { const q = b[i]!; return p.id === q.id && p.label === q.label && long(sub(p.center, q.center)) < 0.015 && dot(p.normal, q.normal) > 0.9999 && dot(axes(p)[0], axes(q)[0]) > 0.9999 && Math.abs(p.width - q.width) < 0.015 && Math.abs(p.height - q.height) < 0.015 })
/** Of the same kind and as large: the same one, after the headset has lost the room and found it. */
const again = (a: RoomPart, b: { kind: string; width: number; height: number }) => a.kind === b.kind && Math.abs(a.whole.width - b.width) < 0.06 && Math.abs(a.whole.height - b.height) < 0.06

export type ToyRoomPhase = 'off' | 'looking' | 'found' | 'on'
const NONE: readonly RoomSurface[] = []
/** How often the room is read, in seconds. That it is lost is known at once. */
const EVERY = 0.25

/** Use permitted surfaces while the headset knows where they are. */
export class ToyRoom<S, R> {
  private readonly reader = new QuestRoomPlaneReader<S, R>()
  private wanted = false
  private searching = false
  private seen: readonly RoomPlane[] = []
  private until = -Infinity
  private off: { kind: string; width: number; height: number }[] = []
  parts: readonly RoomPart[] = []
  /** What toys meet. The same array for as long as nothing about it changes; empty until somebody has said yes. */
  solid: readonly RoomSurface[] = NONE
  /** The headset gives no room at all: none set up, or not allowed. */
  nothing = false
  mesh?: RoomMeshContacts
  private gymCache?: { seen: readonly RoomPlane[]; parts: readonly RoomPart[]; wanted: boolean; value: {floor: RoomPlane; obstacles: RoomPlane[]} | null }
  /** The finite floor offered for gym confirmation, and only obstacles already explicitly confirmed. */
  gymInventory() {
    if (!this.seen.length) { this.gymCache=undefined; return null }
    if (this.gymCache?.seen === this.seen && this.gymCache.parts === this.parts && this.gymCache.wanted === this.wanted) return this.gymCache.value
    const floor = this.seen.filter(p=>p.label==='floor' && p.normal[1]>.999999)
      .sort((a,b)=>b.width*b.height-a.width*a.height)[0]
    const value = floor ? { floor, obstacles:this.wanted ? this.parts.filter(part=>part.on).flatMap(part=>part.solid) : [] } : null
    this.gymCache = {seen:this.seen,parts:this.parts,wanted:this.wanted,value}
    return value
  }
  get phase(): ToyRoomPhase { return this.wanted && (this.parts.length || this.mesh) ? 'on' : this.parts.length ? 'found' : this.searching || this.wanted ? 'looking' : 'off' }

  /** Use room planes as soon as the already-authorized XR session provides them. */
  enable() { this.wanted = true; this.until = -Infinity; this.settle() }

  /** Legacy preview-first flow; live AR enables surfaces as part of session entry. */
  press() {
    if (this.phase === 'off') { this.searching = true; this.until = -Infinity } else if (this.phase === 'found') this.enable(); else this.clear()
  }
  /** One part on or off. */
  flip(id: string) {
    const part = this.parts.find(one => one.id === id)
    if (!part) return
    const { kind, whole: { width, height } } = part
    if (part.on) this.off.push({ kind, width, height }); else this.off = this.off.filter(one => !again(part, one))
    this.parts = this.parts.map(one => one.id === id ? { ...one, on: !part.on } : one); this.settle()
  }
  clear() { this.wanted = this.searching = this.nothing = false; this.off = []; this.lost() }
  /** Tracking, or the room's place, is gone: none of it is there until it has been read again. */
  lost() { this.gymCache=undefined; this.mesh=undefined; this.reader.reset(); this.seen = []; this.parts = []; this.solid = NONE; this.until = -Infinity }
  frame(frame: QuestPlaneFrame<S, R> & Pick<ScanFrame<S,R>, 'detectedMeshes'>, reference: R, floor: number, now: number) {
    if (!this.searching && !this.wanted) return
    if (now < this.until && now > this.until - 2 * EVERY) return
    this.until = now + EVERY
    const { status } = this.reader.read(frame, reference)
    if (status === 'tracking-lost') { this.lost(); return }
    // Prefer the plane model when walls exist, even if the user switches one
    // off. Otherwise a scan could fill a plane's doorway or undo a toggle.
    const supplied = this.wanted && !this.reader.seen.some(p => opening(p) || upright(p) && (p.label==='wall'||p.label==='unclassified'))
      ? roomMeshContacts(frame, reference, floor) : undefined
    if (!sameRoomMesh(this.mesh,supplied)) this.mesh=supplied
    this.nothing = !this.mesh && (status === 'unavailable' || status === 'no-planes')
    if (alike(this.seen, this.reader.seen)) return
    this.seen = this.reader.seen
    this.parts = roomParts(this.seen, floor).map(part => ({ ...part, on: !this.off.some(one => again(part, one)) }))
    this.settle()
  }
  private settle() {
    const planes = this.wanted ? this.parts.filter(part => part.on).flatMap(part => part.solid) : []
    this.solid = planes.length ? createRoomModel({ planes }).surfaces : NONE
  }
}
/** The part somebody looks at, if any: the nearest whose face the look goes through. */
export function lookedAt(parts: readonly RoomPart[], eye: Vec3, way: Vec3): RoomPart | null {
  let best: RoomPart | null = null, least = 12
  for (const part of parts) {
    const { whole: p } = part, into = dot(way, p.normal); if (Math.abs(into) < 1e-4) continue
    const far = dot(sub(p.center, eye), p.normal) / into; if (far < 0.05 || far > least) continue
    const d = sub(eye.map((e, i) => e + way[i]! * far) as Vec3, p.center), [u, v] = axes(p)
    if (Math.abs(dot(d, u)) <= p.width / 2 && Math.abs(dot(d, v)) <= p.height / 2) { best = part; least = far }
  }
  return best
}
export const outlineOf = (part: RoomPart): Vec3[][] => part.solid.map(p => { const at = corners(p); return [...at, at[0]!] })
