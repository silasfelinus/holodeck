// The Velvet Crypt (Conductor holodeck t-184): the glam club of 1974 under Brine Bottoms, from the
// Monstrique story, and the stage where its women perform. Where everything stands is plan.json,
// which tools/velvet-crypt-set models the room from too, so a wall is where it looks to be.
// Metres; x to the right of whoever comes in, z ahead of them, y up. Pure, unit tested.
import plan from './plan.json' with { type: 'json' }
import type { Member } from '../choreography/band.ts'

export type Vec3 = [number, number, number]
const { room, stage, arch, spots, ball, door, bar, benches, tables, stools, jukebox, arrival } = plan
export const ROOM = room, STAGE = stage, ARCH = arch, BALL = { at: ball.at as Vec3, radius: ball.radius }, DOOR = { ...door, at: door.at as Vec3 }
export const JUKEBOX_SPOT = { at: jukebox.at as Vec3, yaw: jukebox.yaw }
export const ARRIVAL = { at: arrival.at as Vec3, look: arrival.look as Vec3 }
/** Her own model: its file in the band's set, and what was measured on it: her lips from the joint at the base of her skull,
 *  how far her front stands out from her spine, and how much light she needs of her own. */
export type Look = { file: string; lips: Vec3; front: number; lift: number }
/** Whose place on the stage it is, and where she stands. Until she has a model, the sister in `by` keeps it for her and dances her moves. */
export type Spot = { who: Member; by: 'serendipity' | 'sabrina'; look?: Look; at: Vec3; /** Which way she looks, in radians: 0 is straight at the house, and more is toward its left. */ yaw: number }
export const SPOTS = spots as unknown as readonly Spot[]

/** How far up the room the stage begins at this distance from its middle; past its ends, the wall with the arch. */
export function stageEdge(x: number): number {
  const across = Math.abs(x) / stage.half
  return across >= 1 ? arch.z : stage.middle - stage.deep * Math.sqrt(1 - across * across)
}

export type Solid = { at: Vec3; size: Vec3; yaw?: number }
/** What nobody walks through, as upright blocks. The stage is as many as its round front asks for. */
export function solids(): Solid[] {
  const { half, south, north } = room, tall = 4, deep = north - south, list: Solid[] = []
  const block = (x0: number, x1: number, z0: number, z1: number, high = tall) => list.push({ at: [(x0 + x1) / 2, high / 2, (z0 + z1) / 2], size: [x1 - x0, high, z1 - z0] })
  for (const side of [-1, 1]) list.push({ at: [side * (half + 0.25), tall / 2, 0], size: [0.5, tall, deep + 1] })
  list.push({ at: [0, tall / 2, south - 0.25], size: [2 * half + 1, tall, 0.5] }, { at: [0, tall / 2, arch.z + 0.25], size: [2 * half + 1, tall, 0.5] })
  const steps = 12
  for (let i = 0; i < steps; i++) {
    const a = stage.half * (i / steps * 2 - 1), b = stage.half * ((i + 1) / steps * 2 - 1)
    block(a, b, Math.min(stageEdge(a), stageEdge(b)), arch.z)
  }
  block(bar.x - bar.deep / 2 - 0.1, half, bar.from, bar.to)
  for (const [from, to] of benches) block(-half, -half + 0.74, from!, to!, 1.2)
  for (const [x, z] of tables) block(x! - 0.38, x! + 0.38, z! - 0.38, z! + 0.38, 1.2)
  for (const [x, z] of stools) block(x! - 0.2, x! + 0.2, z! - 0.2, z! + 0.2, 1.2)
  list.push({ at: [jukebox.at[0]!, 1, jukebox.at[2]!], size: [1.4, 2, 0.7], yaw: jukebox.yaw })
  return list
}

/** Whether somebody here has walked up to the door with the star. */
export const atDoor = ([x, , z]: Vec3, reach = 0.75) => Math.abs(x - door.at[0]!) < door.wide / 2 + 0.1 && z < door.at[2]! + reach

/** The floor to walk on, as a strip of quads from wall to wall that stops at the stage: two corners for each place across. */
export function floorStrip(steps = 26): { x: number; from: number; to: number }[] {
  return Array.from({ length: steps + 1 }, (_, i) => { const x = room.half * (i / steps * 2 - 1); return { x, from: room.south, to: stageEdge(x) } })
}

/** Where a spark of the ball lands that leaves it in this direction, and which way the wall it lands on looks; null where the vault or the curtain takes it. */
export function sparkAt(way: readonly [number, number, number]): { at: Vec3; face: Vec3 } | null {
  const [x, y, z] = BALL.at, [a, b, c] = way, { half, south, spring } = room
  if (Math.abs(a) + Math.abs(b) + Math.abs(c) < 1e-6) return null
  let far = Infinity, face: Vec3 = [0, 1, 0]
  const wall = (t: number, n: Vec3) => { if (t > 0 && t < far) { far = t; face = n } }
  if (a) wall(((a > 0 ? half : -half) - x) / a, [a > 0 ? -1 : 1, 0, 0])
  if (c) wall(((c > 0 ? arch.z : south) - z) / c, [0, 0, c > 0 ? -1 : 1])
  if (b < 0) {
    const t = (stage.high - y) / b, px = x + a * t, pz = z + c * t
    if (Math.abs(px) < stage.half && pz > stageEdge(px)) wall(t, [0, 1, 0])
    wall(-y / b, [0, 1, 0])
  }
  const at: Vec3 = [x + a * far, y + b * far, z + c * far]
  if (!Number.isFinite(far) || (face[1] === 0 && at[1] > spring - 0.15)) return null
  // Through the arch: the curtain and the drapes have sparkle of their own.
  if (face[2] === -1 && Math.abs(at[0]) < arch.half + 0.6) return null
  return { at: [at[0] + face[0] * 0.03, at[1] + face[1] * 0.02, at[2] + face[2] * 0.03], face }
}
