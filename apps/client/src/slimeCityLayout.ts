// The Slime City room (t-052): where things stand, what is solid and what
// falls. Pure data over slimeCityPlan.json, which the room's Blender script
// reads too, so both agree. Coordinates are the room's own metres: x right of
// someone who walks in, y up, z from the doorway to the sewer.
import plan from './slimeCityPlan.json' with { type: 'json' }

type Vec3 = [number, number, number]
export const SLIME = plan
const vec = (p: readonly number[]) => p as Vec3

export type SlimeBox = { size: Vec3; position: Vec3; yaw?: number }
/** What a visitor cannot walk through. */
export function slimeSolids(): SlimeBox[] {
  const { half, depth, door, tanks, tank, bar, toilet, barrels, table } = plan, high = 4.4, thick = 0.4
  const side = half - door.half
  return [
    ...[-1, 1].map(s => ({ size: [thick, high, depth + 1] as Vec3, position: [s * (half + thick / 2 - 0.05), high / 2, depth / 2] as Vec3 })),
    // The wall to the hall, either side of the doorway, and the low wall and rail over the sewer.
    ...[-1, 1].map(s => ({ size: [side, high, 0.2] as Vec3, position: [s * (door.half + side / 2), high / 2, 0] as Vec3 })),
    { size: [2 * half, high, thick], position: [0, high / 2, depth + thick / 2 - 0.08] },
    ...tanks.map(([x, z]) => ({ size: [2 * tank.radius + 0.3, 2.8, 2 * tank.radius + 0.3] as Vec3, position: [x!, 1.4, z!] as Vec3 })),
    { size: [bar.deep + 1, bar.top, bar.to - bar.from + 0.2], position: [bar.x + 0.45, bar.top / 2, (bar.from + bar.to) / 2] },
    { size: [1, 1, 0.55], position: [toilet[0]!, 0.5, toilet[1]!] },
    ...barrels.map(([x, z]) => ({ size: [0.6, 0.9, 0.6] as Vec3, position: [x!, 0.45, z!] as Vec3 })),
    { size: [table.width + 0.3, 1.2, 1.0], position: [table.at[0]!, 0.6, table.at[2]! + 0.05] },
    // What grew in the corner.
    { size: [1.3, 3, 2.2], position: [-half + 0.55, 1.5, depth - 1.0] },
    { size: [1.7, 3, 0.9], position: [-half + 1.7, 1.5, depth - 0.45] },
  ]
}

/** The game's picture on the slab: leaning up toward someone who stands with their back to the door. */
export const SLIME_TABLE = { position: vec(plan.table.at), width: plan.table.width, tilt: Math.PI / 2 - plan.table.tilt }
/** Where to stand to play, facing the table and the sewer behind it. */
export const SLIME_SEAT: Vec3 = [0, 0, plan.table.at[2]! - 1.05]

/** How far the curtain of slime has pulled up, from how far away a visitor is: 0 hangs, 1 open. It waits for nobody inside the doorway. */
export function curtainOpen(local: Vec3, before: number, seconds: number): number {
  const distance = Math.hypot(Math.max(0, Math.abs(local[0]) - plan.door.half), local[2] + 0.15)
  const goal = distance < 3.4 ? 1 : distance > 4.4 ? 0 : before > 0.5 ? 1 : 0
  const step = seconds * 1.8
  return goal > before ? Math.min(goal, before + step) : Math.max(goal, before - step)
}
/** Whether a visitor is inside the room's walls or out over its sewer. */
export const inSlimeCity = ([x, , z]: Vec3) => Math.abs(x) < plan.half && z > -0.05 && z < plan.sewer.end

const GRAVITY = 9.8
/** How far a drip has crept down when it lets go. */
const LET_GO = 0.06
export type Drip = { at: Vec3; floor: number; hang: number; fall: number; rest: number; offset: number; size: number; puddle: number }
/** Every drip hangs, stretches, falls and lands, each on its own clock. */
export const SLIME_DRIPS: readonly Drip[] = plan.drips.map((at, i) => {
  const [x, y, z] = vec(at), spread = (n: number) => { const s = Math.sin((i + 1) * n) * 43758.5453; return s - Math.floor(s) }
  const puddle = plan.puddles.findIndex(([px, pz, r]) => Math.hypot(x - px!, z - pz!) < r!)
  return { at: [x, y, z], floor: 0.02, hang: 1.3 + 1.6 * spread(12.9), fall: Math.sqrt(2 * (y - LET_GO - 0.02) / GRAVITY), rest: 0.5 + 3.5 * spread(78.2), offset: 9 * spread(37.7), size: 0.8 + 0.5 * spread(51.3), puddle }
})
export type DripNow = { y: number; swell: number; stretch: number; falling: boolean; landed: number }
/** Where a drip is: `landed` is the seconds since it hit the floor, large while it never has. */
export function dripAt(drip: Drip, time: number): DripNow {
  const cycle = drip.hang + drip.fall + drip.rest
  const t = ((time + drip.offset) % cycle + cycle) % cycle
  if (t < drip.hang) {
    const grown = t / drip.hang
    return { y: drip.at[1] - LET_GO * grown * grown, swell: grown, stretch: 1 + 1.4 * grown ** 4, falling: false, landed: t + drip.rest }
  }
  const fallen = t - drip.hang
  if (fallen < drip.fall) return { y: drip.at[1] - LET_GO - GRAVITY / 2 * fallen * fallen, swell: 1, stretch: 1.5 + 0.8 * fallen, falling: true, landed: fallen + drip.hang + drip.rest }
  return { y: drip.floor, swell: 0, stretch: 1, falling: false, landed: fallen - drip.fall }
}

/** Parts of slime-pictures.webp, in pixels from its top left. */
export const SLIME_PICTURES = { width: 2048, height: 1408, poster: (i: number) => [i * 512, 0, 512, 748] as const, sign: [0, 760, 1024, 372] as const, city: [1024, 758, 1024, 640] as const }
