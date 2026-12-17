import { enemyPose } from './carnage.ts'
import type { Carnage } from './carnage.ts'

// Incoming arcade cubes stop well short of the player. A missed intercept is
// a game statistic, never a reason to move, duck, or leave the play area.
export const MAX_BOLTS = 12
export const BOLT_TICKS = 90
export const BOLT_STOP_Z = 3
export type Bolt = { id: number; born: number; x: number; y: number; z: number }
export type RangedState = { tick: number; nextId: number; bolts: Bolt[]; intercepted: number; missed: number }
export function newRanged(): RangedState {
  return { tick: 0, nextId: 1, bolts: [], intercepted: 0, missed: 0 }
}
export function boltPose(bolt: Bolt, tick: number) {
  const fraction = Math.max(0, Math.min(1, (tick - bolt.born) / BOLT_TICKS))
  return { x: bolt.x, y: bolt.y, z: bolt.z + (BOLT_STOP_Z - bolt.z) * fraction, size: 0.28 }
}
// Call exactly once per completed simulation tick; repeated/stale ticks are
// ignored. Telegraph and firing share the enemy's original 150-tick cycle.
export function stepRanged(state: RangedState, game: Carnage): RangedState {
  if (game.tick !== state.tick + 1) return state
  if (game.phase === 'finished') return { ...state, tick: game.tick, bolts: [] }
  if (game.phase !== 'running') return state
  const bolts = state.bolts.filter(b => game.tick - b.born < BOLT_TICKS)
  const missed = state.missed + state.bolts.length - bolts.length
  let nextId = state.nextId
  for (const enemy of game.enemies) {
    if (bolts.length >= MAX_BOLTS) break
    const age = game.tick - enemy.born
    if (enemy.pattern !== 'ranged' || age <= 0 || age % 150 !== 0) continue
    const pose = enemyPose(enemy, game)
    bolts.push({ id: nextId++, born: game.tick, x: pose.x, y: pose.y, z: pose.z })
  }
  return { ...state, tick: game.tick, nextId, bolts, missed }
}
export function interceptBolt(state: RangedState, id: number): RangedState {
  if (!state.bolts.some(b => b.id === id)) return state
  return { ...state, bolts: state.bolts.filter(b => b.id !== id), intercepted: state.intercepted + 1 }
}

// An intercept consumes the same cooldown as an enemy shot and counts as an
// accurate hit. It cannot advance a wave, kill an enemy or duplicate a reward.
export function shootBolt(game: Carnage, state: RangedState, id: number) {
  if (game.phase !== 'running' || game.tick !== state.tick || game.tick - game.lastShot < 5) return { game, state }
  const next = interceptBolt(state, id)
  if (next === state) return { game, state }
  const combo = game.combo + 1
  return { state: next, game: { ...game, lastShot: game.tick, shots: game.shots + 1,
    hits: game.hits + 1, combo, bestCombo: Math.max(combo, game.bestCombo),
    score: game.score + 25 * Math.min(5, 1 + Math.floor(combo / 5)) } }
}
