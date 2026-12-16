// Pure cosmetic effect state. No collision, scoring or persistent scene mutations.
export type Point = { x: number; y: number; z: number }
export type Fragment = { position: Point; velocity: Point; age: number; color: number; size: number }
export const MAX_FRAGMENTS = 64
export const FRAGMENT_LIFETIME = 30
const finite = (p: Point) => [p.x, p.y, p.z].every(Number.isFinite)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Each hit can produce at most eight fragments. Seeded cosmetic motion is
// deliberately separate from the simulation's RNG and hit validation.
export function burst(fragments: readonly Fragment[], origin: Point, seed: number, reduced: boolean): Fragment[] {
  if (reduced) return []
  if (!finite(origin) || !Number.isSafeInteger(seed)) return fragments.slice(-MAX_FRAGMENTS)
  let state = seed >>> 0
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const count = 8
  const next = fragments.slice(-MAX_FRAGMENTS + count)
  for (let i = 0; i < count; i++) {
    next.push({
      position: { ...origin },
      velocity: { x: (random() - 0.5) * 0.09, y: random() * 0.07, z: (random() - 0.5) * 0.06 },
      age: 0, color: Math.floor(random() * 4), size: 0.05 + random() * 0.07,
    })
  }
  return next
}
export function stepFragments(fragments: readonly Fragment[], reduced: boolean): Fragment[] {
  if (reduced) return []
  return fragments.slice(-MAX_FRAGMENTS).filter(f => f.age + 1 < FRAGMENT_LIFETIME).map(f => ({
    ...f, age: f.age + 1,
    position: { x: f.position.x + f.velocity.x, y: f.position.y + f.velocity.y, z: f.position.z + f.velocity.z },
    velocity: { ...f.velocity, y: clamp(f.velocity.y - 0.004, -0.12, 0.12) },
  }))
}
