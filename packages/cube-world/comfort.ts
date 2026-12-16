import type { Stance, Target } from './practice.ts'
export type Reach = 'compact' | 'standard' | 'wide'
export type TargetHeight = 'low' | 'center' | 'high'
export type Aim = { x: number; y: number }

export function targetPlacement(target: Target, stance: Stance, reach: Reach, height: TargetHeight) {
  const scale = reach === 'compact' ? 0.55 : reach === 'wide' ? 1.15 : 1
  const center = stance === 'seated' ? 1.25 : 1.65
  const offset = height === 'low' ? -0.2 : height === 'high' ? 0.2 : 0
  return { x: target.x * scale, y: center + (target.y - center) * scale + offset, z: target.z }
}

const clamp = (n: number, bound: number) => Math.max(-bound, Math.min(bound, n))
export function aimStep(aim: Aim, dx: number, dy: number): Aim {
  if (![aim.x, aim.y, dx, dy].every(Number.isFinite)) return { x: 0, y: 0 }
  return { x: clamp(aim.x + clamp(dx, 1) * 0.18, 2.5), y: clamp(aim.y + clamp(dy, 1) * 0.12, 1.1) }
}
