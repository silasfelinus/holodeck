// Where everything in the laboratory stands: a round tower room with twelve sides, one with the
// window, one with the door and ten with shelves for thirty globes each. Metres from the middle
// of the floor; x to the right of somebody who faces the window, y up, z toward it. No drawing
// library here, and nothing about whose room it is: the globes and the cauldron only ever ask
// for places, so another room can hand them others.
import plan from './plan.json' with { type: 'json' }
import { ELEMENTS } from './rules/catalog/index.ts'

export type Vec3 = [number, number, number]
export const PLAN = plan
export const LAB = {
  /** Middle to the inner face of a wall. */
  apothem: plan.side / 2 / Math.tan(Math.PI / plan.sides),
  /** Middle to a corner. */
  corner: plan.side / 2 / Math.sin(Math.PI / plan.sides),
} as const
const TURN = 2 * Math.PI / plan.sides
/** How far round, clockwise from the window. */
export const sideYaw = (side: number) => side * TURN
/** Out along a side, `right` metres to the right of somebody who faces it. */
export function along(side: number, out: number, right: number, y: number): Vec3 {
  const s = Math.sin(sideYaw(side)), c = Math.cos(sideYaw(side))
  return [s * out + c * right, y, c * out - s * right]
}
/** The first collection is right of the window and they go round clockwise, so the last one ends at the window again. */
export const alcoveSide = (alcove: number) => alcove + (alcove < plan.door - 1 ? 1 : 2)
export const alcoveAt = (side: number): number | null => side === plan.window || side === plan.door ? null : side < plan.door ? side - 1 : side - 2

/** `yaw` is the way a globe's plaque faces: into the room. */
export type Place = { at: Vec3; yaw: number }
/** The top of a board. The first shelf is the highest. */
export const boardTop = (row: number) => plan.shelf.first + (4 - row) * plan.shelf.pitch
/** Where the element with this permanent slot stands, by the foot of its globe. */
export function shelfPlace(slot: number): Place {
  const alcove = Math.floor(slot / 30), row = Math.floor(slot % 30 / 6), column = slot % 6, side = alcoveSide(alcove)
  return { at: along(side, LAB.apothem - plan.shelf.back, (column - 2.5) * plan.shelf.across, boardTop(row)), yaw: sideYaw(side) + Math.PI }
}
export const SHELVES: readonly Place[] = ELEMENTS.map(element => shelfPlace(element.slot))

/** The workbench curves round the right of whoever stands at the cauldron: two rows of globes, in reach of a chair. */
export const BENCH: readonly Place[] = [0, 1].flatMap(row => Array.from({ length: plan.bench.places }, (_, i): Place => {
  const { from, to, places, front, behind, top, riser } = plan.bench, inset = 0.14, a = from + inset + (to - from - 2 * inset) * i / (places - 1), out = row ? behind : front
  return { at: [plan.station[0]! + Math.sin(a) * out, top + row * riser, plan.station[2]! + Math.cos(a) * out], yaw: a + Math.PI }
}))

/** Where they arrive, and where a seat is best. `yaw` is the way they look. */
export type Stand = { at: Vec3; yaw: number }
export const STATION: Stand = { at: plan.station as Vec3, yaw: 0 }
/** Somebody at a screen reaches as far as they can point, so they stand back where the book, the pot and the workbench are all in sight. */
export const SEAT: Stand & { down: number } = { at: plan.seat as Vec3, yaw: 0.25, down: 0.42 }
export const DOOR: Vec3 = along(plan.door, LAB.apothem, 0, 0)
/** In front of a collection's shelves, near enough to read them. */
export function alcoveStand(alcove: number): Stand {
  const side = alcoveSide(alcove)
  return { at: along(side, LAB.apothem - 0.95, 0, 0), yaw: sideYaw(side) }
}
export const CAULDRON = { at: [0, 0, 0] as Vec3, ...plan.cauldron } as const
export const BOOK = plan.book as { at: Vec3; yaw: number; lean: number; width: number; height: number; foot: number }
export const CANDLES = plan.candles as [number, number, number, number][]

/** What feet stop at: upright cylinders, and the walls by way of `inside`. */
export const SOLID: readonly { x: number; z: number; radius: number; top: number }[] = [
  { x: 0, z: 0, radius: plan.cauldron.body + 0.04, top: plan.cauldron.top },
  { x: BOOK.at[0], z: BOOK.at[2], radius: BOOK.foot, top: BOOK.at[1] },
  ...[0.85, 1.41, 1.97].map(a => ({ x: plan.station[0]! + Math.sin(a) * 0.78, z: plan.station[2]! + Math.cos(a) * 0.78, radius: 0.2, top: plan.bench.top })),
]
/** Nearest side to a point, and how far it is to that wall. */
export function nearestSide(x: number, z: number): { side: number; left: number } {
  const side = ((Math.round(Math.atan2(x, z) / TURN) % plan.sides) + plan.sides) % plan.sides, yaw = sideYaw(side)
  return { side, left: LAB.apothem - (x * Math.sin(yaw) + z * Math.cos(yaw)) }
}
/** Whether somebody's middle may be here: clear of the shelves, the cauldron and the furniture. */
export function walkable(x: number, z: number, body = 0.22): boolean {
  const { side, left } = nearestSide(x, z)
  return left > body + (alcoveAt(side) === null ? 0.05 : plan.shelf.depth) && SOLID.every(s => Math.hypot(x - s.x, z - s.z) > s.radius + body)
}

/** How far to each side of straight ahead a collection still counts as in sight. A headset sees about 50 degrees; the rest is for a quick turn of the head. */
export const SEEN = 82 * Math.PI / 180
/** Which collections somebody at `at` who looks `ahead` could have in view, one bit for each. The others are not drawn at all. */
export function inView(at: Vec3, ahead: Vec3): number {
  const flat = Math.hypot(ahead[0], ahead[2])
  if (flat < 0.5) return 1023
  let mask = 0
  for (let a = 0; a < 10; a++) for (const right of [-0.8, 0, 0.8]) {
    const p = along(alcoveSide(a), LAB.apothem - 0.15, right, 0), x = p[0] - at[0], z = p[2] - at[2], l = Math.hypot(x, z)
    if (l < 0.9 || (x * ahead[0] + z * ahead[2]) / l / flat > Math.cos(SEEN)) mask |= 1 << a
  }
  return mask
}
