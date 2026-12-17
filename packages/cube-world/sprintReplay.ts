import { newSprint, toggleSprint, stepSprint, shootSprint, sprintTicks, SPRINT_COOLDOWN } from './sprint.ts'
import type { SprintConfig } from './sprint.ts'
import { targetPlacement } from './comfort.ts'
import type { Reach, TargetHeight } from './comfort.ts'
type Vec = [number, number, number]
export type SprintPartition = { device: 'desktop' | 'xr'; reach: Reach; height: TargetHeight; hand: 'both' | 'left' | 'right' }
export type SprintShot = { tick: number; origin: Vec; direction: Vec }
export type SprintResult = { score: number; hits: number; shots: number; bestCombo: number; accuracy: number }
export const MAX_SPRINT_SHOTS = 900
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))
function vector(value: unknown): Vec {
  if (!Array.isArray(value) || value.length !== 3 ||
      !value.every(n => typeof n === 'number' && Number.isFinite(n))) throw Error('Invalid ray vector')
  return [value[0], value[1], value[2]]
}
export function parsePartition(raw: unknown): SprintPartition {
  if (!exact(raw, ['device','reach','height','hand']) ||
      !['desktop','xr'].includes(String(raw.device)) ||
      !['compact','standard','wide'].includes(String(raw.reach)) ||
      !['low','center','high'].includes(String(raw.height)) ||
      !['both','left','right'].includes(String(raw.hand)) ||
      Object.values(raw).some(v => typeof v !== 'string')) throw Error('Invalid partition')
  return raw as SprintPartition
}
export function parseSprintShots(raw: unknown, config: SprintConfig, partition: SprintPartition): SprintShot[] {
  const maxTick = config.seconds * 50
  if (!Array.isArray(raw) || raw.length > Math.min(MAX_SPRINT_SHOTS, Math.ceil(maxTick / SPRINT_COOLDOWN))) throw Error('Too many shots')
  let last = -SPRINT_COOLDOWN
  return raw.map(item => {
    if (!exact(item, ['tick','origin','direction']) || typeof item.tick !== 'number' ||
        !Number.isSafeInteger(item.tick) || item.tick < 0 || item.tick >= maxTick ||
        item.tick - last < SPRINT_COOLDOWN) throw Error('Invalid shot timing')
    const origin = vector(item.origin)
    const direction = vector(item.direction)
    const center = config.stance === 'seated' ? 1.25 : 1.65
    if (partition.device === 'desktop') {
      if (Math.abs(origin[0]) > 0.001 || Math.abs(origin[1] - center) > 0.001 || Math.abs(origin[2]) > 0.001)
        throw Error('Invalid desktop origin')
    } else if (Math.abs(origin[0]) > 1.25 || Math.abs(origin[1] - center) > 1.25 || Math.abs(origin[2]) > 1.25)
      throw Error('Invalid tracked origin')
    const length = Math.hypot(...direction)
    if (Math.abs(length - 1) > 0.001 || direction[2] <= 0) throw Error('Invalid ray direction')
    last = item.tick
    return { tick: item.tick, origin, direction }
  })
}
// Ray vs axis-aligned cube in calibrated arena coordinates. The local target
// is never rotated; use exactly the same reach/height placement as the client.
export function rayHitsCube(ray: SprintShot, center: Vec, size: number) {
  let near = 0, far = 20
  for (let axis = 0; axis < 3; axis++) {
    const min = center[axis]! - size / 2, max = center[axis]! + size / 2
    const o = ray.origin[axis]!, d = ray.direction[axis]!
    if (Math.abs(d) < 1e-9) { if (o < min || o > max) return false; continue }
    const a = (min - o) / d, b = (max - o) / d
    near = Math.max(near, Math.min(a,b)); far = Math.min(far, Math.max(a,b))
    if (near > far) return false
  }
  return true
}
export function replaySprint(config: SprintConfig, partition: SprintPartition, raw: unknown): SprintResult {
  let state = toggleSprint(newSprint(config))
  for (const shot of parseSprintShots(raw, config, partition)) {
    state = stepSprint(state, shot.tick - state.tick)
    const target = targetPlacement(state.target, config.stance, partition.reach, partition.height)
    state = shootSprint(state, rayHitsCube(shot, [target.x,target.y,target.z], state.target.size) ? state.target.id : null)
  }
  state = stepSprint(state, sprintTicks(state) - state.tick)
  return { score: state.score, hits: state.hits, shots: state.shots, bestCombo: state.bestCombo,
    accuracy: state.shots ? Math.round(10000 * state.hits / state.shots) / 100 : 0 }
}
