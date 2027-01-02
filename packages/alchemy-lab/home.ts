// The laboratory in somebody's own room. From what a headset says about the room (flat surfaces
// with a label, hidden-worlds/room-model.ts) this works out where the cauldron stands, which
// stretch of wall the shelves hang on and where everything else goes; with nothing known it all
// stands in the air within reach. Positions here are the scene's own; homeStage turns them into
// metres from the cauldron's foot, which is all the game ever sees. Nothing is kept: a room is
// read again on every visit, and no part of it goes near a save.
import type { Ground } from './globes.ts'
import { BOOK, LAB, PLAN, boardTop } from './plan.ts'
import type { Place, Vec3 } from './plan.ts'
import { ELEMENTS } from './rules/catalog/index.ts'
import { rackPoint } from './stage.ts'
import type { Page, Pot, Rack, Stage } from './stage.ts'
import type { Nook } from './wonders.ts'
import type { RoomModel, RoomSurface } from '../hidden-worlds/room-model.ts'

/** Small enough for a side table, wide enough to drop a globe into, low enough to look down into from a chair. */
export const HOME_POT: Pot = { rim: 0.235, inner: 0.185, body: 0.25, top: 0.25, brew: 0.19, rise: 0.38 }
/** The round board that carries everything where there is no table. */
export const TRAY = 0.5
/** The shelves with their crown and lights, at full size, and how small they may get to fit over a couch. */
export const UNIT = { wide: 1.78, high: 2.12, sizes: [1, 0.9, 0.8, 0.7, 0.6, 0.5] } as const
const FRAME = { wide: 0.42, high: 0.54 } as const, HANDY = 10, REACH = 0.72

/** Where the cauldron stands. `yaw` is the way somebody looks who stands at it. */
export type Spot = { at: Vec3; yaw: number; on: 'table' | 'air'; id: string | null }
/** Something on a wall, by the middle of its foot. */
export type Hung = { at: Vec3; yaw: number; size: number; on: 'wall' | 'air'; id: string | null }
export type Home = { floor: number; eyes: Vec3; pot: Spot; shelf: Hung; portrait: Hung | null; hand: Place[]; room: RoomModel | null }

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: Vec3, b: Vec3) => add(a, b, -1)
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const ahead = (yaw: number): Vec3 => [Math.sin(yaw), 0, Math.cos(yaw)]
const aside = (yaw: number): Vec3 => [Math.cos(yaw), 0, -Math.sin(yaw)]
const wayTo = (from: Vec3, to: Vec3) => Math.atan2(to[0] - from[0], to[2] - from[2])

// ---- What a surface is good for
const SOFT = new Set(['couch', 'chair', 'seat', 'bed']), TABLES = new Set(['table', 'desk']), TOPS = new Set(['shelf', 'cabinet', 'storage', 'other', 'unclassified', 'surface'])
const name = (s: RoomSurface) => s.label.toLowerCase()
type Top = { surface: RoomSurface; u: Vec3; v: Vec3; w: number; h: number }
/** Something flat to stand things on, with its two edges. */
function top(surface: RoomSurface): Top | null {
  if (surface.normal[1] < 0.96 || surface.vertices.length !== 4) return null
  const [a, b, , d] = surface.vertices as [Vec3, Vec3, Vec3, Vec3], u = sub(b, a), v = sub(d, a)
  return { surface, u: unit(u), v: unit(v), w: Math.hypot(...u), h: Math.hypot(...v) }
}
const tops = (room: RoomModel | null, wanted: (label: string) => boolean) => (room?.surfaces ?? []).filter(s => wanted(name(s))).map(top).filter(t => t !== null)
/** The point of a top nearest to another, `inset` metres in from its edges; its middle where it is too narrow for that. */
function onTop(t: Top, p: Vec3, inset: number): Vec3 {
  const o = sub(p, t.surface.center), x = Math.max(0, t.w / 2 - inset), y = Math.max(0, t.h / 2 - inset)
  return add(add(t.surface.center, t.u, clamp(dot(o, t.u), -x, x)), t.v, clamp(dot(o, t.v), -y, y))
}
const within = (t: Top, p: Vec3, inset = 0) => { const o = sub(p, t.surface.center); return Math.abs(dot(o, t.u)) <= t.w / 2 - inset && Math.abs(dot(o, t.v)) <= t.h / 2 - inset }

/** A wall as somebody in the room sees it: `right` is their right when they face it, `into` the way out of it. */
export type Wall = { id: string; center: Vec3; into: Vec3; right: Vec3; yaw: number; half: number; low: number; high: number; blocked: Block[] }
type Block = { x0: number; x1: number; y0: number; y1: number }
const upright = (s: RoomSurface) => Math.abs(s.normal[1]) < 0.05 && s.vertices.length === 4
export function wallsOf(room: RoomModel | null, eyes: Vec3, floor: number): Wall[] {
  const all = room?.surfaces ?? []
  return all.filter(s => name(s) === 'wall' && upright(s)).map(s => {
    const side = dot(sub(eyes, s.center), s.normal) < 0 ? -1 : 1, into = unit([s.normal[0] * side, 0, s.normal[2] * side]), yaw = Math.atan2(-into[0], -into[2]), right = aside(yaw)
    const x = (p: Vec3) => dot(sub(p, s.center), right), xs = s.vertices.map(x), ys = s.vertices.map(v => v[1]), blocked: Block[] = []
    for (const o of all) {
      const what = name(o); if (o === s || what === 'wall' || what === 'floor' || what === 'ceiling') continue
      // Whatever stands against this wall, or is set into it.
      const out = o.vertices.map(v => dot(sub(v, s.center), into)); if (Math.min(...out) > 0.42 || Math.max(...out) < -0.25) continue
      const ox = o.vertices.map(x), oy = o.vertices.map(v => v[1]), hangs = upright(o) && what !== 'door'
      blocked.push({ x0: Math.min(...ox) - 0.04, x1: Math.max(...ox) + 0.04, y0: hangs ? Math.min(...oy) - 0.04 : floor - 1, y1: Math.max(...oy) + 0.04 })
    }
    return { id: s.id, center: s.center, into, right, yaw, half: (Math.max(...xs) - Math.min(...xs)) / 2, low: Math.max(floor, Math.min(...ys)), high: Math.max(...ys), blocked }
  })
}
type Piece = { wide: number; high: number; sizes: readonly number[]; /** Its foot has to be this high, or as low as it can go. */ foot?: number }
/** Every free stretch of a wall that a piece fits on, lowest first at each place along it. */
function* stretches(wall: Wall, piece: Piece): Generator<{ x: number; y: number; size: number }> {
  for (const size of piece.sizes) {
    const w = piece.wide * size / 2, h = piece.high * size, far = wall.half - w - 0.02; if (far < 0) continue
    const n = Math.max(1, Math.ceil(far * 2 / 0.1))
    for (let i = 0; i <= n; i++) {
      const x = -far + 2 * far * i / n, near = wall.blocked.filter(b => b.x1 > x - w && b.x0 < x + w), feet = (piece.foot === undefined ? [wall.low, ...near.map(b => b.y1)].sort((a, b) => a - b) : [piece.foot]).filter(y0 => y0 >= wall.low - 1e-6 && y0 + h <= wall.high - 0.01 && near.every(b => b.y1 <= y0 + 1e-6 || b.y0 >= y0 + h)), y = feet[0]
      if (y === undefined) continue
      yield { x, y, size }; const high = wall.high - 0.02 - h; if (piece.foot === undefined && high > y + 0.1 && near.every(b => b.y1 <= high || b.y0 >= high + h)) yield { x, y: high, size }
    }
  }
}
const onWall = (wall: Wall, { x, y, size }: { x: number; y: number; size: number }): Hung => { const at = add(wall.center, wall.right, x); return { at: [at[0], y, at[2]], yaw: wall.yaw, size, on: 'wall', id: wall.id } }
/** The book to the left of the cauldron and the box to the right, in metres from its foot, both turned to whoever reads them. */
function beside({ at, yaw }: Spot, eyes: Vec3) {
  const place = (r: number, y: number) => { const p = add(add([0, y, 0], aside(yaw), r), ahead(yaw + Math.PI), 0.14); return { at: p, yaw: wayTo(sub(eyes, at), p) } }
  return { leaf: place(-0.66, 0.4), box: place(0.64, 0.4) }
}
/** How much of the shelves somebody at the cauldron could not see for the cauldron, the book and the box, 0 to 1. */
function hidden(hung: Hung, pot: Spot, eyes: Vec3): number {
  const { leaf, box } = beside(pot, eyes), boards = ([[leaf, 0.3, 0.24], [box, 0.33, 0.36]] as const).map(([b, w, h]) => ({ at: add(b.at, pot.at), right: aside(b.yaw), into: ahead(b.yaw), w, h })), heart = add(pot.at, [0, HOME_POT.top * 0.6, 0]), right = aside(hung.yaw); let n = 0
  for (const y of [0.45, 0.8, 1.15, 1.5, 1.9]) for (const x of [-0.65, 0, 0.65]) {
    const way = sub(add(add(hung.at, [0, y * hung.size, 0]), right, x * hung.size), eyes), far = Math.hypot(...way), to = unit(way), o = sub(heart, eyes), along = dot(o, to)
    if (along > 0 && along < far && Math.hypot(...sub(o, add([0, 0, 0], to, along))) < HOME_POT.body + 0.03 || boards.some(b => { const d = dot(to, b.into); if (Math.abs(d) < 1e-3) return false; const t = dot(sub(b.at, eyes), b.into) / d; if (t <= 0 || t >= far) return false; const hit = sub(add(eyes, to, t), b.at); return Math.abs(dot(hit, b.right)) < b.w && Math.abs(hit[1]) < b.h })) n++
  }
  return n / 15
}
/** The best free stretch: large, in front of them, in plain sight and not across the house. */
function hang(walls: readonly Wall[], piece: Piece, eyes: Vec3, look: number, behind: (hung: Hung) => number = () => 0): Hung | null {
  let best: { hung: Hung; worth: number } | null = null
  for (const wall of walls) for (const s of stretches(wall, piece)) {
    const hung = onWall(wall, s), far = Math.hypot(hung.at[0] - eyes[0], hung.at[2] - eyes[2]), worth = s.size * 3 - Math.abs(far - 1.8) * 0.45 - (far < 0.8 ? 2 : 0) - (1 - Math.cos(wayTo(eyes, hung.at) - look)) * 0.9 - (1 - Math.cos(wayTo(eyes, hung.at) - hung.yaw)) * 0.5 - s.y * 0.05
    if (!best || worth > best.worth + 1e-9 && worth - behind(hung) * 2 > best.worth + 1e-9) best = { hung, worth: worth - behind(hung) * 2 }
  }
  return best?.hung ?? null
}

// ---- Setting it out
function potOn(t: Top, eyes: Vec3, want: Vec3): Spot { const at = onTop(t, want, 0.27); return { at, yaw: wayTo(eyes, at), on: 'table', id: t.surface.id } }
const roomFor = (t: Top, floor: number) => { const high = t.surface.center[1] - floor; return Math.min(t.w, t.h) >= 0.44 && high > 0.25 && high < 1.2 }
/** The cauldron: on the table in front of them, or any other top of a sensible height, or in the air within reach. */
export function potSpot(room: RoomModel | null, eyes: Vec3, look: number, floor: number): Spot {
  const want = add(eyes, ahead(look), REACH); let best: { spot: Spot; worth: number } | null = null
  for (const t of tops(room, l => TABLES.has(l) || TOPS.has(l))) {
    if (!roomFor(t, floor)) continue
    const spot = potOn(t, eyes, want), far = Math.hypot(spot.at[0] - eyes[0], spot.at[2] - eyes[2]), worth = (TABLES.has(name(t.surface)) ? 1 : 0) - far - (far > 0.1 ? (1 - Math.cos(wayTo(eyes, spot.at) - look)) * 0.8 : 1)
    if (far < 3.2 && (!best || worth > best.worth)) best = { spot, worth }
  }
  if (best) return best.spot
  // Nothing of theirs is to be stood in the middle of.
  const level: Vec3 = [eyes[0], eyes[1] - 0.6, eyes[2]], to = add(level, ahead(look), 0.8), hit = room?.trace(level, to, 0.3), at = hit && hit.at > 0.35 ? hit.point : to
  return { at: [at[0], Math.max(floor + 0.35, at[1]), at[2]], yaw: look, on: 'air', id: null }
}
/** The shelves: on the clearest wall, or on the floor a few steps away where no wall is known. */
export function shelfSpot(walls: readonly Wall[], eyes: Vec3, look: number, floor: number, pot: Spot): Hung {
  const behind = (h: Hung) => hidden(h, pot, eyes), hung = hang(walls, UNIT, eyes, look, behind); if (hung) return hung
  return [0, 0.5, -0.5, 0.9, -0.9, 1.3, -1.3].map((turn): { h: Hung; worth: number } => { const h: Hung = { at: add([eyes[0], floor, eyes[2]], ahead(look + turn), 2), yaw: look + turn, size: 1, on: 'air', id: null }; return { h, worth: -behind(h) * 2 - Math.abs(turn) * 0.5 } }).reduce((a, b) => b.worth > a.worth + 1e-9 ? b : a).h
}
/** What lies at hand: round the near side of the cauldron, then along whatever other tops there are. */
function handy(home: Omit<Home, 'hand' | 'portrait'>): Place[] {
  const { pot, room, eyes, floor } = home, table = room?.surfaces.find(s => s.id === pot.id), t = table ? top(table) : null, back = pot.yaw + Math.PI, out: Place[] = []
  const put = (at: Vec3) => { if (out.length < HANDY && out.every(p => Math.hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]) > 0.165)) out.push({ at, yaw: wayTo(at, eyes) }) }
  for (const [out_, angles] of [[0.34, [0.62, 1.1, 1.58]], [0.37, [2.1]]] as const) for (const a of angles) for (const side of [-1, 1]) { const at = add(pot.at, ahead(back + a * side), out_); if (t ? within(t, at, 0.085) : out_ < TRAY - 0.08) put(at) }
  const others = tops(room, l => TABLES.has(l) || TOPS.has(l)).filter(o => o.surface.id !== pot.id && o.surface.center[1] - floor < 1.9 && Math.min(o.w, o.h) > 0.17).sort((a, b) => Number(name(b.surface) === 'shelf') - Number(name(a.surface) === 'shelf') || Math.hypot(...sub(a.surface.center, eyes)) - Math.hypot(...sub(b.surface.center, eyes)))
  for (const o of others) { if (Math.hypot(...sub(o.surface.center, eyes)) > 4.5) continue; const [u, long, deep] = o.w >= o.h ? [o.u, o.w, o.h] : [o.v, o.h, o.w], n = Math.min(5, Math.floor((long - 0.17) / 0.2) + 1); for (let i = 0; i < n; i++) { const middle = add(o.surface.center, u, (i - (n - 1) / 2) * 0.2), at = onTop(o, add(middle, unit(sub(eyes, middle)), Math.min(deep / 2, 0.3)), 0.085); put([at[0], o.surface.center[1], at[2]]) } }
  return out
}
/** The whole of it for somebody at `eyes` who looks along `look`. What they have chosen themselves is left where they put it. */
export function settle(room: RoomModel | null, eyes: Vec3, look: number, floor: number, chosen: { pot?: Spot | null; shelf?: Hung | null } = {}): Home {
  const walls = wallsOf(room, eyes, floor), pot = chosen.pot ?? potSpot(room, eyes, look, floor), shelf = chosen.shelf ?? shelfSpot(walls, eyes, look, floor, pot)
  const free = walls.map(w => { if (w.id !== shelf.id) return w; const x = dot(sub(shelf.at, w.center), w.right), half = UNIT.wide * shelf.size / 2; return { ...w, blocked: [...w.blocked, { x0: x - half, x1: x + half, y0: shelf.at[1], y1: shelf.at[1] + UNIT.high * shelf.size }] } })
  const portrait = hang(free, { ...FRAME, wide: FRAME.wide + 0.1, sizes: [1], foot: clamp(eyes[1] - 0.05, floor + 1, floor + 1.5) }, eyes, look)
  const home = { floor, eyes, pot, shelf, room }; return { ...home, portrait, hand: handy(home) }
}

// ---- Putting things somewhere else, by pointing
/** Where a ray meets a flat thing, if it does. */
function meets(from: Vec3, way: Vec3, center: Vec3, normal: Vec3): { at: Vec3; far: number } | null { const d = dot(way, normal); if (Math.abs(d) < 1e-4) return null; const far = dot(sub(center, from), normal) / d; return far > 0.05 && far < 8 ? { at: add(from, way, far), far } : null }
/** The cauldron, where a hand points: any top that carries it, the floor, or the air where nothing is known. Null where it cannot stand. */
export function pointPot(room: RoomModel | null, eyes: Vec3, floor: number, from: Vec3, way: Vec3): Spot | null {
  let best: { spot: Spot; far: number } | null = null
  for (const t of tops(room, l => l !== 'floor' && l !== 'ceiling')) { const hit = meets(from, way, t.surface.center, [0, 1, 0]); if (hit && way[1] < 0 && within(t, hit.at) && Math.min(t.w, t.h) >= 0.44 && (!best || hit.far < best.far)) best = { spot: potOn(t, eyes, hit.at), far: hit.far } }
  if (best) return best.spot
  const ground = way[1] < 0 ? meets(from, way, [0, floor, 0], [0, 1, 0]) : null
  if (ground && ground.far < 3.5 && (!room || !room.trace(from, add(ground.at, [0, 0.05, 0]), 0))) return { at: ground.at, yaw: wayTo(eyes, ground.at), on: 'table', id: null }
  if (room?.surfaces.some(s => name(s) !== 'floor')) return null
  const at = add(from, way, 1); return { at: [at[0], Math.max(floor + 0.1, at[1]), at[2]], yaw: wayTo(eyes, at), on: 'air', id: null }
}
/** The shelves, where a hand points: the free stretch nearest to there on that wall, however small; or on the floor where no wall is known. */
export function pointShelf(room: RoomModel | null, eyes: Vec3, floor: number, from: Vec3, way: Vec3): Hung | null {
  const walls = wallsOf(room, eyes, floor); let wall: Wall | null = null, x = 0, y = 0, far = Infinity
  for (const w of walls) { const hit = meets(from, way, w.center, w.into); if (!hit || hit.far > far || dot(way, w.into) >= 0) continue; const along = dot(sub(hit.at, w.center), w.right); if (Math.abs(along) <= w.half && hit.at[1] >= w.low - 0.1 && hit.at[1] <= w.high + 0.1) { wall = w; x = along; y = hit.at[1]; far = hit.far } }
  if (wall) {
    let best: { s: { x: number; y: number; size: number }; off: number } | null = null
    for (const s of stretches(wall, UNIT)) { const off = Math.max(0, Math.abs(s.x - x) - 0.06) * 2.2 - s.size + Math.abs(s.y + UNIT.high * s.size / 2 - y) * 0.15; if (!best || off < best.off) best = { s, off } }
    if (best && Math.abs(best.s.x - x) < 1.2) return onWall(wall, best.s)
    // It is their wall: where they point is where it goes, if it has to hang in front of something.
    const size = clamp(Math.min(0.6, wall.half * 2 / UNIT.wide, (wall.high - wall.low) / UNIT.high), 0.3, 1); return onWall(wall, { x: clamp(x, -Math.max(0, wall.half - UNIT.wide * size / 2), Math.max(0, wall.half - UNIT.wide * size / 2)), y: clamp(y - UNIT.high * size / 2, wall.low, Math.max(wall.low, wall.high - UNIT.high * size)), size })
  }
  if (walls.length) return null
  const ground = way[1] < 0 ? meets(from, way, [0, floor, 0], [0, 1, 0]) : null, at = ground && ground.far < 4 ? ground.at : add([from[0], floor, from[2]], unit([way[0], 0, way[2]]), 2)
  return { at, yaw: wayTo(eyes, at), size: 1, on: 'air', id: null }
}

// ---- As the game sees it
export type HomeStage = { origin: Vec3; stage: Stage; nook: Nook; /** Middle of the ingredient box, and the way to look at it. */ box: { at: Vec3; yaw: number }; tray: boolean }
/** Everything in metres from the cauldron's foot, with one collection's shelves up. */
export function homeStage(home: Home, alcove: number): HomeStage {
  const { pot, room, floor } = home, origin: Vec3 = [...pot.at], here = (p: Vec3) => sub(p, origin), eyes = here(home.eyes), right = aside(pot.yaw), near = ahead(pot.yaw + Math.PI), { shelf } = PLAN
  const rack: Rack = { alcove, at: here(home.shelf.at), yaw: home.shelf.yaw, size: home.shelf.size }, low = floor - origin[1]
  const places: Place[] = ELEMENTS.map(({ slot }) => ({ at: rackPoint(rack, shelf.back, (slot % 6 - 2.5) * shelf.across, boardTop(Math.floor(slot % 30 / 6))), yaw: rack.yaw + Math.PI, size: rack.size }))
  for (let i = 0; i < HANDY; i++) { const p = home.hand[i]; places.push(p ? { ...p, at: here(p.at) } : { at: [0, -40, 0], yaw: 0 }) }
  const { leaf: { at: leaf, yaw: leafYaw }, box } = beside(pot, home.eyes), lean = 1.15, size = 0.8, sy = Math.sin(leafYaw), cy = Math.cos(leafYaw)
  const page: Page = { at: leaf, right: [cy, 0, -sy], up: [sy * Math.cos(lean), Math.sin(lean), cy * Math.cos(lean)], yaw: leafYaw, lean, size }
  const stage: Stage = { places, bench: home.hand.length, pot: HOME_POT, racks: [rack], page, ground: homeGround(home), door: false }

  // Who sits where.
  const around = tops(room, () => true), couch = tops(room, l => SOFT.has(l)).filter(t => t.w > 0.35 && t.h > 0.35).sort((a, b) => Math.hypot(...sub(a.surface.center, home.eyes)) - Math.hypot(...sub(b.surface.center, home.eyes))).find(t => { const d = Math.hypot(t.surface.center[0] - home.eyes[0], t.surface.center[2] - home.eyes[2]); return d > 0.7 && d < 4 })
  const face = (at: Vec3) => wayTo(at, eyes), sit = (at: Vec3, reach: number) => ({ at, yaw: face(at), reach })
  const besideTable = add(add([0, low, 0], right, 1.05), near, -0.15), cat = couch ? here(couch.surface.center) : besideTable
  const table = around.find(t => t.surface.id === pot.id), behind = [2.75, -2.75, 2.5, -2.5, 2.1, -2.1].map(a => add([0, 0, 0], ahead(pot.yaw + Math.PI + a), 0.43)).find(p => (pot.on === 'air' || !table || within(table, add(p, origin), 0.1)) && home.hand.every(h => Math.hypot(...sub(here(h.at), p)) > 0.19)), frog = behind ?? rackPoint(rack, 0.14, 0.45, 2.02)
  const ceiling = room?.surfaces.find(s => name(s) === 'ceiling'), lid = (ceiling ? ceiling.center[1] : Math.max(floor + 2.45, home.eyes[1] + 1)) - origin[1], bat = add([0, Math.min(lid - 0.03, low + 2.35), 0], ahead(pot.yaw - 0.9), 0.75), bird = add(leaf, page.up, BOOK.height * size / 2 + 0.01)
  const hung = home.portrait, span = Math.min(1.5, ...wallsOf(room, home.eyes, floor).map(w => Math.max(0.5, dot(sub(origin, w.center), w.into) - 0.25)))
  const flat = ceiling ? { ...ceiling, normal: [0, 1, 0] as Vec3 } : null, over = flat && top(flat)
  const nook: Nook = {
    portrait: hung ? { at: here(add(add(hung.at, [0, FRAME.high / 2, 0]), ahead(hung.yaw), -0.03)), yaw: hung.yaw, ...FRAME } : null,
    perches: { cat: sit(cat, 0.2), frog: sit(frog, 0.13), bat: sit(bat, 0.15), bird: sit(bird, 0.1) },
    light: { out: span, floor: low },
    sky(i, x, y) {
      // Twelve in a ring over the cauldron and two within it, each with its foot to whoever looks out from under it.
      const a = pot.yaw + (i < 12 ? i / 12 * Math.PI * 2 : i === 12 ? 0 : Math.PI), out = i < 12 ? 1.45 : 0.5, k = i < 12 ? 0.33 : 0.22; let m: Vec3 = add([0, 0, 0], ahead(a), out); if (over) m = here(onTop(over, add(m, origin), 0.4))
      return add(add([m[0], lid - 0.05, m[2]], aside(a), x * k), ahead(a + Math.PI), y * k)
    },
    snow: { out: 2.7, top: lid, floor: low },
    mirror(i, time) {
      // A spot of light from a ball of mirrors that turns over the cauldron, where it meets the room.
      const up = Math.sin(i * 2.399) * 0.75 + 0.15, a = i * 2.39996 + time * 0.35, c = Math.sqrt(1 - Math.min(0.98, up * up)), from: Vec3 = [origin[0], origin[1] + 1.1, origin[2]], to = add(from, [Math.sin(a) * c, up, Math.cos(a) * c], 6), hit = room?.trace(from, to, 0)
      return hit ? add(here(hit.point), hit.normal, 0.012) : null
    },
  }
  return { origin, stage, nook, box, tray: pot.on === 'air' }
}
/** What a globe meets here: tables, floor and cushions under it, walls around it, and the cauldron's own iron. */
function homeGround({ room, pot, floor, eyes }: Home): Ground {
  const [ox, oy, oz] = pot.at, walls = wallsOf(room, eyes, floor), cushions = tops(room, l => SOFT.has(l)), { rim, inner, top: high } = HOME_POT
  return {
    stays: true,
    floor([x, y, z]) { const board = pot.on === 'air' && Math.hypot(x, z) < TRAY && y > -0.12 ? 0 : -Infinity; return Math.max(board, (room ? room.under(x + ox, z + oz, y + oy + 0.12) : floor) - oy) },
    wall(at, radius) {
      const p: Vec3 = [at[0] + ox, at[1] + oy, at[2] + oz]
      for (const w of walls) { const o = sub(p, w.center), off = dot(o, w.into); if (off < radius && off > -0.25 && Math.abs(dot(o, w.right)) < w.half + radius && p[1] < w.high + radius) return w.into }
      const out = Math.hypot(at[0], at[2]); if (at[1] > 0 && at[1] < high + radius * 0.5 && out < rim + 0.02 + radius && out > inner * 0.8) return [at[0] / out, 0, at[2] / out]
      return null
    },
    soft: at => cushions.some(t => Math.abs(at[1] + oy - t.surface.center[1]) < 0.05 && within(t, [at[0] + ox, t.surface.center[1], at[2] + oz])),
    out: at => at[1] + oy < floor - 0.4 || Math.hypot(at[0], at[2]) > LAB.corner + 4,
  }
}
