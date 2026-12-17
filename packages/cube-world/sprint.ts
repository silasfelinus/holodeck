import { practiceTarget } from './practice.ts'
import type { Stance, Target } from './practice.ts'
export const SPRINT_VERSION = 1
export const SPRINT_TICK_MS = 20
export const SPRINT_COOLDOWN = 5
export type SprintDuration = 30 | 60 | 90
export type SprintDifficulty = 'relaxed' | 'endurance' | 'competitive'
export type SprintConfig = { seed: number; seconds: SprintDuration; difficulty: SprintDifficulty; stance: Stance }
export type Sprint = { config: SprintConfig; tick: number; phase: 'ready' | 'running' | 'paused' | 'finished';
  target: Target; shots: number; hits: number; combo: number; bestCombo: number; score: number; lastShot: number }
export function sprintTarget(config: SprintConfig, id: number): Target {
  const target = practiceTarget(config.seed, id, config.stance)
  return { ...target, size: target.size * (config.difficulty === 'competitive' ? 0.7 : config.difficulty === 'endurance' ? 0.85 : 1) }
}
export function newSprint(config: SprintConfig): Sprint {
  if (!Number.isSafeInteger(config.seed) || ![30,60,90].includes(config.seconds) ||
      !['relaxed','endurance','competitive'].includes(config.difficulty) ||
      !['seated','standing'].includes(config.stance)) throw Error('Invalid sprint configuration')
  const copy = { ...config }
  return { config: copy, tick: 0, phase: 'ready', target: sprintTarget(copy, 1),
    shots: 0, hits: 0, combo: 0, bestCombo: 0, score: 0, lastShot: -SPRINT_COOLDOWN }
}
export function sprintTicks(s: Sprint) { return s.config.seconds * 1000 / SPRINT_TICK_MS }
export function toggleSprint(s: Sprint): Sprint {
  return s.phase === 'finished' ? s : { ...s, phase: s.phase === 'running' ? 'paused' : 'running' }
}
export function stepSprint(s: Sprint, ticks = 1): Sprint {
  if (s.phase !== 'running' || !Number.isSafeInteger(ticks) || ticks < 1) return s
  const tick = Math.min(sprintTicks(s), s.tick + ticks)
  return { ...s, tick, phase: tick === sprintTicks(s) ? 'finished' : 'running' }
}
// A local hit result, not an authenticated receipt or proof of tracking.
export function shootSprint(s: Sprint, targetId: number | null): Sprint {
  if (s.phase !== 'running' || s.tick - s.lastShot < SPRINT_COOLDOWN) return s
  const hit = targetId === s.target.id
  const combo = hit ? s.combo + 1 : 0
  return { ...s, lastShot: s.tick, shots: s.shots + 1, hits: s.hits + Number(hit), combo,
    bestCombo: Math.max(s.bestCombo, combo), score: s.score + (hit ? 100 * Math.min(5, 1 + Math.floor(combo / 5)) : 0),
    target: hit ? sprintTarget(s.config, s.target.id + 1) : s.target }
}
