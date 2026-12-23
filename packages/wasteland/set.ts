// What Blender built of the wasteland (tools/wasteland-set/): one plain GLB, a mesh
// for each piece of ground, one for each who lives there, and the pieces of those who
// came up out of Boot Hill. The reader is the city's.
import type { WastePlan } from './plan.ts'

export { readSquares } from '../superfamous/set.ts'
export type { Square } from '../superfamous/set.ts'
/** What the ground's light picture covers, and what its numbers mean: light is (value times this) squared. */
export const GROUND_LIGHT = { x: 14, z: 0, metres: 160, scale: 1.6 }

/** A short mark of where everything stands: a set built from another plan is not used, since its walls would not be where the visitor bumps into them. */
export function planMark(plan: WastePlan): string {
  let mark = 0x811c9dc5
  const text = JSON.stringify([plan.parts, plan.folk.map(f => [f.id, f.at, f.yaw])], (_, v: unknown) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)
  for (let i = 0; i < text.length; i++) mark = Math.imul(mark ^ text.charCodeAt(i), 0x01000193)
  return (mark >>> 0).toString(16).padStart(8, '0')
}
