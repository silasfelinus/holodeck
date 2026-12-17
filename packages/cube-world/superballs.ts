import { practiceTarget } from './practice.ts'
import type { Stance } from './practice.ts'
import { TOY_AXES, TOY_BOUNDS, TOY_RADIUS, finitePoint, toyLerp, toySphereHit } from './toyCollision.ts'
import type { ToyPoint } from './toyCollision.ts'

export const SUPERBALL_VERSION = 1
export const SUPERBALL_STEP_MS = 20
export const SUPERBALL_LIMIT_CHOICES = [8, 16, 24, 32, 48] as const
export type SuperballLimit = typeof SUPERBALL_LIMIT_CHOICES[number]
export const SUPERBALL_DEFAULT_LIMIT: SuperballLimit = 24
export const SUPERBALL_MAX_ACTIVE = 48
export function isSuperballLimit(value: unknown): value is SuperballLimit {
  return typeof value === 'number' && SUPERBALL_LIMIT_CHOICES.some(limit => limit === value)
}
export const SUPERBALL_MAX_BOUNCES = 8
export const SUPERBALL_LIFETIME = 300
export const SUPERBALL_SESSION_TICKS = 9000
export const SUPERBALL_COOLDOWN = 4
const MAX_SEGMENTS = 4
const TARGET_COUNT = 5
const COLORS = ['coral', 'lemon', 'mint', 'sky', 'violet', 'pink'] as const
export type ToyColor = typeof COLORS[number]
export type Superball = { id: number; born: number; bounces: number; color: ToyColor; position: ToyPoint; velocity: ToyPoint }
export type SuperballTarget = { id: number; position: ToyPoint; radius: number; hit: boolean }
type Phase = 'ready' | 'running' | 'paused' | 'finished'
export type SuperballState = {
  seed: number; stance: Stance; phase: Phase; tick: number; nextId: number; lastShot: number
  ballLimit: SuperballLimit; balls: Superball[]; targets: SuperballTarget[]; shots: number; hits: number; score: number
}
function targets(seed: number, stance: Stance): SuperballTarget[] {
  return Array.from({ length: TARGET_COUNT }, (_, i) => {
    const t = practiceTarget(seed, i + 1, stance)
    // Split lanes, use the existing seeded depth/height variation.
    return { id: t.id, position: { x: (i - 2) * 0.85, y: t.y, z: t.z }, radius: t.size / 2, hit: false }
  })
}
export function newSuperballs(seed: number, stance: Stance, ballLimit = SUPERBALL_DEFAULT_LIMIT): SuperballState {
  if (!Number.isSafeInteger(seed) || !['seated', 'standing'].includes(stance) || !isSuperballLimit(ballLimit)) throw Error('Invalid superball practice')
  return { seed, stance, phase: 'ready', tick: 0, nextId: 1, lastShot: -SUPERBALL_COOLDOWN,
    ballLimit, balls: [], targets: targets(seed, stance), shots: 0, hits: 0, score: 0 }
}
export function toggleSuperballs(s: SuperballState): SuperballState {
  return s.phase === 'finished' ? s : { ...s, phase: s.phase === 'running' ? 'paused' : 'running' }
}
export function resetSuperballs(s: SuperballState): SuperballState {
  return s.phase === 'running' ? s : newSuperballs(s.seed, s.stance, s.ballLimit)
}
// The tablet can change this local setting even during a paused or active run.
// Keep newest IDs; reducing the limit immediately retires oldest balls.
export function setSuperballLimit(s: SuperballState, limit: unknown): SuperballState {
  if (!isSuperballLimit(limit) || limit === s.ballLimit) return s
  return { ...s, ballLimit: limit, balls: s.balls.slice(-limit) }
}
// A local controller adapter supplies a direction only; origin and speed are
// fixed by the toy arena. No player position or external target is accepted.
export function launchSuperball(s: SuperballState, direction: ToyPoint): SuperballState {
  if (s.phase !== 'running' || s.tick - s.lastShot < SUPERBALL_COOLDOWN ||
      !finitePoint(direction) ||
      direction.z <= 0 || Math.max(...TOY_AXES.map(a => Math.abs(direction[a]))) > 1) return s
  const length = Math.hypot(direction.x, direction.y, direction.z)
  if (length < 0.1 || direction.z / length < 0.15) return s
  const velocity = { x: direction.x * 8 / length, y: direction.y * 8 / length, z: direction.z * 8 / length }
  const ball: Superball = { id: s.nextId, born: s.tick, bounces: 0, color: COLORS[(s.nextId - 1) % COLORS.length]!,
    position: { x: 0, y: s.stance === 'seated' ? 1.25 : 1.65, z: 2.25 }, velocity }
  return { ...s, nextId: s.nextId + 1, lastShot: s.tick, shots: s.shots + 1, balls: [...s.balls, ball].slice(-s.ballLimit) }
}
// Find wall event, then test only the actual path to it. Reflect remaining
// time rather than testing a chord through a corner. Each tick has a hard
// segment budget; corner contacts reflect all tied axes simultaneously.
function move(ball: Superball, remainingTargets: SuperballTarget[]) {
  let position = { ...ball.position }, velocity = { ...ball.velocity }, bounces = ball.bounces
  velocity.y = Math.max(-8, velocity.y - 3 * SUPERBALL_STEP_MS / 1000)
  let time = SUPERBALL_STEP_MS / 1000
  for (let segment = 0; segment < MAX_SEGMENTS && time > 1e-9; segment++) {
    const times = TOY_AXES.map(axis => {
      const v = velocity[axis]
      if (Math.abs(v) < 1e-9) return Infinity
      const wall = v > 0 ? TOY_BOUNDS.max[axis] - TOY_RADIUS : TOY_BOUNDS.min[axis] + TOY_RADIUS
      return Math.max(0, (wall - position[axis]) / v)
    })
    const wallAt = Math.min(...times), travel = Math.min(time, wallAt)
    const end = { x: position.x + velocity.x * travel, y: position.y + velocity.y * travel, z: position.z + velocity.z * travel }
    let hit: SuperballTarget | undefined, first = Infinity
    for (const t of remainingTargets) {
      if (t.hit) continue
      const fraction = toySphereHit(position, end, t.position, t.radius + TOY_RADIUS)
      if (fraction !== undefined && fraction < first) { first = fraction; hit = t }
    }
    if (hit) return { hit: hit.id, bounces, ball: undefined }
    position = toyLerp(position, end, 1)
    time -= travel
    if (wallAt > travel) break
    for (let i = 0; i < TOY_AXES.length; i++) {
      if (Math.abs(times[i]! - wallAt) > 1e-8) continue
      const a = TOY_AXES[i]!
      position[a] = velocity[a] > 0 ? TOY_BOUNDS.max[a] - TOY_RADIUS : TOY_BOUNDS.min[a] + TOY_RADIUS
      velocity[a] *= -0.92
    }
    if (++bounces >= SUPERBALL_MAX_BOUNCES) return { ball: undefined }
  }
  // Budget exhaustion discards unused time, never allows an escape.
  return { ball: { ...ball, position, velocity, bounces } }
}
export function stepSuperballs(s: SuperballState): SuperballState {
  if (s.phase !== 'running') return s
  const tick = s.tick + 1
  if (tick >= SUPERBALL_SESSION_TICKS) return { ...s, tick, phase: 'finished', balls: [] }
  let nextTargets = s.targets, hits = s.hits, score = s.score
  const balls: Superball[] = []
  for (const b of s.balls) {
    if (tick - b.born >= SUPERBALL_LIFETIME) continue
    const result = move(b, nextTargets)
    if (result.hit !== undefined) {
      nextTargets = nextTargets.map(t => t.id === result.hit ? { ...t, hit: true } : t)
      hits++; score += 100 + 25 * (result.bounces ?? b.bounces)
    } else if (result.ball) balls.push(result.ball)
  }
  return { ...s, tick, targets: nextTargets, balls, hits, score }
}
