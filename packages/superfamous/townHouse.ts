// The house at the end of Splice Avenue (owner direction 2026-12-22: "why can't
// the house with space couch?"). Its living room is the Space Couch's own room,
// which stands somewhere else entirely; what is here is the outside of it, and
// how one lies over the other. Walking in and lifting off through the roof, the
// city stays round it: the city is moved to wherever the room is. Pure data.
import { ROOM } from '../space-couch/room.ts'
import { Builder } from './plan.ts'
import type { Lamp, Part, Solid, Vec3 } from './plan.ts'
import { placeOf } from './town.ts'
import type { TownPanel } from './townFronts.ts'

const PLACE = placeOf('space-couch')!
/** The doorway's middle in the city, and the way somebody faces who walks in through it. */
export const HOUSE = {
  door: [PLACE.at[0], 0, PLACE.at[1]] as Vec3, yaw: PLACE.yaw + Math.PI,
  /** The room's floor is this far above the street. */
  floor: 0.06,
  /** Somebody this far in, room metres, is in the room; the room lets them out again nearer the door than that. */
  enter: 0.8,
  /** From here the open door shows the room itself. */
  near: 17,
} as const

/** A place in the city, in the room's own metres: x to the right of somebody walking in, z into the room. */
export function houseLocal([x, y, z]: Vec3): Vec3 {
  const dx = x - HOUSE.door[0], dz = z - HOUSE.door[2], s = Math.sin(HOUSE.yaw), c = Math.cos(HOUSE.yaw)
  return [c * dx - s * dz, y - HOUSE.door[1], s * dx + c * dz]
}
export function housePoint([x, y, z]: Vec3): Vec3 {
  const s = Math.sin(HOUSE.yaw), c = Math.cos(HOUSE.yaw)
  return [HOUSE.door[0] + c * x + s * z, HOUSE.door[1] + y, HOUSE.door[2] - s * x + c * z]
}
/** Whether somebody in the city has just walked in: feet, city metres. */
export function comesIn(feet: Vec3): boolean {
  const [x, y, z] = houseLocal(feet)
  return y < 1.2 && Math.abs(x) < ROOM.halfWidth && z > HOUSE.enter && z < ROOM.depth
}
/** Whether somebody in the room is outside its walls, by the door or any other way: room metres. */
export const goesOut = ([x, , z]: Vec3, line: number) => z < line || z > ROOM.depth + 0.15 || Math.abs(x) > ROOM.halfWidth + 0.15
/**
 * Where the city stands, and how it is turned, so that its house is round a room
 * whose doorway is at `door` and which is walked into facing `yaw`.
 */
export function cityRound(door: Vec3, yaw: number): { at: Vec3; turn: number } {
  const turn = yaw - HOUSE.yaw, s = Math.sin(turn), c = Math.cos(turn), [x, , z] = HOUSE.door
  return { at: [door[0] - (c * x + s * z), door[1] - HOUSE.floor, door[2] - (c * z - s * x)], turn }
}

export type House = {
  /** The house and its garden; the roof, which is out of the way while the couch goes through it; and what fills the door and window from far off. */
  parts: Part[]; roof: Part[]; shut: Part[]
  /** The front door folded back, for when the room is there to be seen. */
  ajar: Part[]
  solids: Solid[]; lamps: Lamp[]; names: TownPanel[]
}
export function house(): House {
  const b = new Builder(), { halfWidth: w, depth: d, height: h, wall: t, doorWidth: dw, doorHeight: dh } = ROOM, high = h + 0.16
  const PLASTER = '#f2e2bf', TRIM = '#ffffff', RED = '#d8283f', TEAL = '#2f7f86', GRASS = '#4f9a62', WOOD = '#7a4a2b'
  // Everything is given in the room's metres and turned into the city's here; the house stands square to the avenue.
  const at = ([x, y, z]: Vec3): Vec3 => housePoint([x, y, z])
  const box = (p: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}) => b.part('box', at(p), size, color, look, more)
  const wall = (p: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain') => { box(p, size, color, look); b.solid(at(p), size) }
  const out = w + t + 0.03
  // Four walls of boards, with the window over the avenue and the way in.
  wall([-(w + 0.18), 0, d / 2], [0.3, high, d + 0.72], PLASTER, 'shutter')
  wall([0, 0, d + 0.2], [2 * out, high, 0.32], PLASTER, 'shutter')
  for (const s of [-1, 1]) wall([s * (dw / 2 + out) / 2, 0, -0.2], [out - dw / 2, high, 0.34], PLASTER, 'shutter')
  wall([0, dh, -0.2], [dw, high - dh, 0.34], PLASTER)
  const [z0, z1, y0, y1] = [3.75, 6.05, 0.925, 2.275]
  for (const [from, to] of [[-0.36, z0], [z1, d + 0.36]] as const) wall([w + 0.18, 0, (from + to) / 2], [0.3, high, to - from], PLASTER, 'shutter')
  wall([w + 0.18, 0, (z0 + z1) / 2], [0.3, y0, z1 - z0], PLASTER); wall([w + 0.18, y1, (z0 + z1) / 2], [0.3, high - y1, z1 - z0], PLASTER)
  b.solid(at([w + 0.18, 0, (z0 + z1) / 2]), [0.3, high, z1 - z0])
  // Frames, a step and a porch.
  for (const s of [-1, 1]) { box([s * (dw / 2 + 0.09), 0, -0.42], [0.18, dh + 0.18, 0.12], TRIM); box([w + 0.38, y0 - 0.08, (z0 + z1) / 2 + s * 1.22], [0.12, y1 - y0 + 0.16, 0.14], TRIM); b.part('tube', at([s * 1.9, 0, -2]), [0.2, 2.95, 0.2], TRIM) }
  box([0, dh, -0.42], [dw + 0.36, 0.18, 0.12], TRIM); box([w + 0.42, y0 - 0.14, (z0 + z1) / 2], [0.3, 0.1, 2.7], TRIM); box([w + 0.38, y1, (z0 + z1) / 2], [0.12, 0.12, 2.6], TRIM)
  box([0, 0, -1.2], [4.2, HOUSE.floor, 1.75], '#a596ad'); box([0, 2.95, -1.25], [4.5, 0.18, 2], RED); box([0, 0.03, -0.75], [1.5, 0.05, 0.8], TEAL)
  b.part('ball', at([1.35, 2.1, -0.52]), [0.3, 0.36, 0.3], '#ffd9a0', 'glow'); b.lamp(at([0, 2.3, -1.6]), '#ffd9a0', 9); b.lamp(at([w + 1.4, 1.7, 4.9]), '#ffc890', 5)
  for (const [x, z] of [[-7, -5], [8, -4], [-8, 9], [6.4, 12]] as const) b.lamp(at([x, 2.6, z]), '#ffe0b8', 26)
  // Lawn, path round to the avenue, fence, hedge, post box, and a dish that is not for television.
  box([-1, 0, 3], [23, 0.03, 26], GRASS)
  box([0, 0, -3.875], [1.7, 0.045, 3.75], '#d8cbb2'); box([5.4, 0, -6.6], [12.4, 0.045, 1.7], '#d8cbb2')
  for (let i = 0; i < 14; i++) if (Math.abs(-9 + i * 1.8 + 6.6) > 1.1) { box([9.9, 0, -9 + i * 1.8], [0.08, 0.85, 1.5], TRIM, 'shutter') }
  for (let i = 0; i < 12; i++) box([-10.6 + i * 1.8, 0, 15.4], [1.5, 0.85, 0.08], TRIM, 'shutter')
  for (let i = 0; i < 5; i++) b.part('ball', at([w + 1.25, -0.1, 0.4 + i * 0.75]), [0.95, 0.95, 0.95], '#3d8a52')
  for (let i = 0; i < 9; i++) b.part('ball', at([w + 1 + (i % 3) * 0.4, 0, 6.6 + i * 0.28]), [0.24, 0.34, 0.24], ['#ff8fb0', '#ffd23f', '#ffffff'][i % 3]!)
  box([9.2, 0, -5.2], [0.12, 1, 0.12], WOOD); box([9.2, 1, -5.2], [0.34, 0.36, 0.62], RED); box([9.2, 1.36, -5.42], [0.05, 0.3, 0.05], GOLD)
  // A sign at the kerb that can be read coming up the avenue, with an arrow to the door.
  const names: TownPanel[] = []
  for (const s of [-1, 1]) box([7.2 + s * 1.7, 0, 16.6], [0.14, 2.2, 0.14], WOOD)
  box([7.2, 1.5, 16.6], [4.6, 1.15, 0.16], NIGHT); box([7.2, 2.65, 16.6], [4.6, 0.08, 0.24], PLACE.color, 'glow'); box([7.2, 1.44, 16.6], [4.6, 0.08, 0.24], PLACE.color, 'glow')
  names.push({ at: at([7.2, 2.07, 16.7]), yaw: HOUSE.yaw, width: 4.3, height: 0.95, place: PLACE.id }, { at: at([7.2, 2.07, 16.5]), yaw: PLACE.yaw, width: 4.3, height: 0.95, place: PLACE.id })
  b.lamp(at([7.2, 2.2, 18]), PLACE.color, 8)
  const parts = b.plan.parts, lamps = [...b.plan.lamps], solids = [...b.plan.solids]

  const r = new Builder(), roof = (shape: Part['shape'], p: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}) => r.part(shape, at(p), size, color, look, more)
  roof('box', [0, high - 0.02, d / 2], [2 * out + 0.9, 0.14, d + 1.7], TRIM); roof('wedge', [0, high + 0.12, d / 2], [2 * out + 0.9, 1.75, d + 1.7], '#a8432b')
  roof('box', [-2.6, high + 0.7, 6.4], [0.8, 1.6, 0.8], '#b0603f', 'brick'); roof('tube', [2.3, high + 0.9, 2.4], [0.1, 1.1, 0.1], '#8d8aa8'); roof('ball', [2.3, high + 1.9, 2.4], [1.1, 1.1, 0.3], '#d8d4e8', 'plain', { tip: 0.6 }); roof('ball', [2.3, high + 2.3, 2.05], [0.2, 0.2, 0.2], PLACE.color, 'glow')
  const top = [high + 0.12, high + 1.87]
  // Two flights of steps' worth of roof to land on.
  for (const [wide, y] of [[2 * out + 0.9, top[0]! + 0.5], [out, top[1]! - 0.35]] as const) r.solid(at([0, high, d / 2]), [wide, y - high, d + 1.7])

  const c = new Builder()
  c.part('box', at([0, 0.06, -0.1]), [dw, dh - 0.06, 0.06], RED); c.part('ball', at([0.8, 1.25, -0.16]), [0.14, 0.14, 0.14], GOLD); c.part('box', at([0, 1.95, -0.14]), [0.9, 0.5, 0.03], '#ffd9a0', 'glow')
  c.part('box', at([w + 0.1, y0, (z0 + z1) / 2]), [0.05, y1 - y0, z1 - z0], '#ffc890', 'glow')
  // Red like the couch.
  const a = new Builder()
  a.part('box', at([dw / 2 + 0.12, 0.06, -1.42]), [0.07, dh - 0.08, 1.9], RED); a.part('ball', at([dw / 2 + 0.05, 1.25, -2.1]), [0.14, 0.14, 0.14], GOLD)
  return { ajar: a.plan.parts, parts, roof: r.plan.parts, shut: c.plan.parts, solids: [...solids, ...r.plan.solids], lamps, names }
}
const GOLD = '#ffd23f', NIGHT = '#241442'
/** The front door while it is shut. */
export const HOUSE_SHUT: Solid = { min: [HOUSE.door[0] - ROOM.doorWidth / 2, 0, HOUSE.door[2]], max: [HOUSE.door[0] + ROOM.doorWidth / 2, ROOM.doorHeight, HOUSE.door[2] + 0.2] }
