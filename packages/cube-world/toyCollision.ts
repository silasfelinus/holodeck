// Shared renderer-neutral toy geometry. No player or room-object colliders.
export type ToyPoint = { x: number; y: number; z: number }
export const TOY_AXES = ['x', 'y', 'z'] as const
export const TOY_BOUNDS = { min: { x: -2.8, y: 0.25, z: 2 }, max: { x: 2.8, y: 3, z: 8 } } as const
export const TOY_RADIUS = 0.12
export const finitePoint = (p: ToyPoint) => TOY_AXES.every(axis => Number.isFinite(p[axis]))
export function toyPointInside(p: ToyPoint) {
  return finitePoint(p) && TOY_AXES.every(axis => p[axis] >= TOY_BOUNDS.min[axis] && p[axis] <= TOY_BOUNDS.max[axis])
}
export function toyLerp(a: ToyPoint, b: ToyPoint, t: number): ToyPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }
}
// Earliest intersection with a stationary sphere on a finite segment.
// Returns a fraction in [0,1], including starts inside and tangency.
export function toySphereHit(a: ToyPoint, b: ToyPoint, center: ToyPoint, radius: number): number | undefined {
  if (![a, b, center].every(finitePoint) || !Number.isFinite(radius) || radius <= 0) return undefined
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
  const o = { x: a.x - center.x, y: a.y - center.y, z: a.z - center.z }
  const aa = d.x * d.x + d.y * d.y + d.z * d.z
  const bb = o.x * d.x + o.y * d.y + o.z * d.z
  const cc = o.x * o.x + o.y * o.y + o.z * o.z - radius * radius
  if (cc <= 0) return 0
  if (aa === 0 || bb >= 0) return undefined
  const disc = bb * bb - aa * cc
  if (disc < 0) return undefined
  const t = (-bb - Math.sqrt(disc)) / aa
  return t >= 0 && t <= 1 ? t : undefined
}
