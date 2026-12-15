// Renderer-neutral, deterministic unranked target practice.
export type Stance = 'seated' | 'standing'
export type Target = { id: number; x: number; y: number; z: number; size: number }
export type PracticeState = {
  seed: number; stance: Stance; elapsedMs: number; durationMs: number
  hits: number; shots: number; target: Target; phase: 'ready' | 'running' | 'paused' | 'finished'
}
export const PRACTICE_DURATION_MS = 60_000
export function practiceTarget(seed: number, id: number, stance: Stance): Target {
  if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(id) || id < 1 ||
      (stance !== 'seated' && stance !== 'standing')) throw new Error('Invalid practice target')
  let x = (seed ^ Math.imul(id, 0x9e3779b9)) >>> 0
  const next = () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 0x100000000
  }
  // Front-facing, limited angular spread; no compulsory stepping or reaching.
  return { id, x: (next() - 0.5) * 3.4,
    y: (stance === 'seated' ? 1.25 : 1.65) + (next() - 0.5) * 1.1,
    z: 4.5 + next() * 1.4, size: 0.55 + next() * 0.35 }
}
export function newPractice(seed: number, stance: Stance): PracticeState {
  return { seed, stance, elapsedMs: 0, durationMs: PRACTICE_DURATION_MS,
    hits: 0, shots: 0, target: practiceTarget(seed, 1, stance), phase: 'ready' }
}
export function togglePractice(state: PracticeState): PracticeState {
  if (state.phase === 'finished') return state
  return { ...state, phase: state.phase === 'running' ? 'paused' : 'running' }
}
export function tickPractice(state: PracticeState, deltaMs: number): PracticeState {
  if (state.phase !== 'running' || !Number.isFinite(deltaMs) || deltaMs < 0) return state
  const elapsedMs = Math.min(state.durationMs, state.elapsedMs + Math.min(deltaMs, 250))
  return { ...state, elapsedMs, phase: elapsedMs >= state.durationMs ? 'finished' : 'running' }
}
export function practiceShot(state: PracticeState, targetId: number | null): PracticeState {
  if (state.phase !== 'running' || state.shots >= 20_000) return state
  const hit = targetId === state.target.id
  return { ...state, shots: state.shots + 1, hits: state.hits + Number(hit),
    target: hit ? practiceTarget(state.seed, state.target.id + 1, state.stance) : state.target }
}
