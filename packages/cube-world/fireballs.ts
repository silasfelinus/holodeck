import { practiceTarget } from './practice.ts'
import type { Stance } from './practice.ts'
import { CAST_COOLDOWN_MS } from './fireballGesture.ts'
import type { CastIntent } from './fireballGesture.ts'
import { TOY_AXES, TOY_BOUNDS, TOY_RADIUS, finitePoint, toyLerp, toySphereHit } from './toyCollision.ts'
import type { ToyPoint } from './toyCollision.ts'

export const FIREBALL_VERSION = 1
export const FIREBALL_STEP_MS = 20
export const FIREBALL_COOLDOWN = Math.ceil(CAST_COOLDOWN_MS / FIREBALL_STEP_MS)
export const FIREBALL_LIFETIME = 75
export const FIREBALL_MAX_ACTIVE = 8
export const FIREBALL_SESSION_TICKS = 3000
const SPEED = 6
const TARGET_COUNT = 5
export type Fireball = { id: number; born: number; position: ToyPoint; velocity: ToyPoint; source: CastIntent['source'] }
export type MagicTarget = { id: number; position: ToyPoint; radius: number; hit: boolean }
export type FireballState = {
  seed: number; stance: Stance; phase: 'ready' | 'running' | 'paused' | 'finished'
  tick: number; nextId: number; lastCast: number; balls: Fireball[]; targets: MagicTarget[]
  casts: number; hits: number; score: number
}
// Only generated arena targets ever enter the collision set.
export function newFireballs(seed: number, stance: Stance): FireballState {
  if (!Number.isSafeInteger(seed) || !['seated', 'standing'].includes(stance)) throw Error('Invalid magic practice')
  const targets = Array.from({ length: TARGET_COUNT }, (_, i) => {
    const target = practiceTarget(seed, i + 1, stance)
    return { id: target.id, position: { x: (i - 2) * 0.85, y: target.y, z: target.z },
      radius: target.size / 2, hit: false }
  })
  return { seed, stance, phase: 'ready', tick: 0, nextId: 1, lastCast: -FIREBALL_COOLDOWN,
    balls: [], targets, casts: 0, hits: 0, score: 0 }
}
export function toggleFireballs(s: FireballState): FireballState {
  return s.phase === 'finished' ? s : { ...s, phase: s.phase === 'running' ? 'paused' : 'running' }
}
export function resetFireballs(s: FireballState): FireballState {
  return s.phase === 'running' ? s : newFireballs(s.seed, s.stance)
}
// Both gesture and button use the same fixed local origin, speed and cooldown.
// No controller/world position or target ID can be supplied by the adapter.
export function castFireball(s: FireballState, intent: CastIntent): FireballState {
  const d = intent.direction
  if (s.phase !== 'running' || s.tick - s.lastCast < FIREBALL_COOLDOWN ||
      (intent.source !== 'gesture' && intent.source !== 'button') || !finitePoint(d) ||
      Math.max(...TOY_AXES.map(a => Math.abs(d[a]))) > 1) return s
  const length = Math.hypot(d.x, d.y, d.z)
  if (length < 0.1 || d.z / length < 0.25) return s
  const ball: Fireball = { id: s.nextId, born: s.tick, source: intent.source,
    position: { x: 0, y: s.stance === 'seated' ? 1.25 : 1.65, z: 2.25 },
    velocity: { x: d.x * SPEED / length, y: d.y * SPEED / length, z: d.z * SPEED / length } }
  return { ...s, nextId: s.nextId + 1, lastCast: s.tick, casts: s.casts + 1,
    balls: [...s.balls, ball].slice(-FIREBALL_MAX_ACTIVE) }
}
// Magic projectiles dissolve at arena boundaries instead of ricocheting.
// Sweep only the path inside the arena and hit the earliest target once.
function move(ball: Fireball, targets: MagicTarget[]) {
  const a = ball.position
  const dt = FIREBALL_STEP_MS / 1000
  const end = { x: a.x + ball.velocity.x * dt, y: a.y + ball.velocity.y * dt, z: a.z + ball.velocity.z * dt }
  let fraction = 1, wall = false
  for (const axis of TOY_AXES) {
    const v = end[axis] - a[axis]
    const bound = v > 0 ? TOY_BOUNDS.max[axis] - TOY_RADIUS : TOY_BOUNDS.min[axis] + TOY_RADIUS
    if (v && (v > 0 ? end[axis] >= bound : end[axis] <= bound)) {
      fraction = Math.min(fraction, Math.max(0, (bound - a[axis]) / v))
      wall = true
    }
  }
  const position = toyLerp(a, end, fraction)
  let first = Infinity, hit: number | undefined
  for (const target of targets) {
    if (target.hit) continue
    const t = toySphereHit(a, position, target.position, target.radius + TOY_RADIUS)
    if (t !== undefined && t < first) { first = t; hit = target.id }
  }
  if (hit !== undefined) return { hit }
  return wall ? {} : { ball: { ...ball, position } }
}
export function stepFireballs(s: FireballState): FireballState {
  if (s.phase !== 'running') return s
  const tick = s.tick + 1
  if (tick >= FIREBALL_SESSION_TICKS) return { ...s, tick, phase: 'finished', balls: [] }
  let targets = s.targets, hits = s.hits, score = s.score
  const balls: Fireball[] = []
  for (const b of s.balls) {
    if (tick - b.born >= FIREBALL_LIFETIME) continue
    const result = move(b, targets)
    if (result.hit !== undefined) {
      targets = targets.map(t => t.id === result.hit ? { ...t, hit: true } : t)
      hits++; score += 100
    } else if (result.ball) balls.push(result.ball)
  }
  return { ...s, tick, targets, hits, score, balls }
}
