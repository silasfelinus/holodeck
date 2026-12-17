// Renderer-neutral unranked arcade rules. Fixed integer ticks; no wall clock or random globals.
export const CARNAGE_RULES_VERSION = 2
export const STEP_MS = 20
export const MAX_ENEMIES = 16
export const MAX_WAVES = 5
export const MAX_TICKS = 9000
export type Pattern = 'swarm' | 'zigzag' | 'orbit' | 'armored' | 'splitter' | 'rush' | 'ranged' | 'boss'
export type Difficulty = 'relaxed' | 'endurance' | 'competitive'
export type Enemy = { id: number; pattern: Pattern; lane: number; altitude: number; born: number; hp: number; maxHp: number }
export type Carnage = {
  seed: number; difficulty: Difficulty; phase: 'ready' | 'running' | 'paused' | 'finished'
  tick: number; wave: number; nextId: number; spawned: number; nextSpawn: number
  enemies: Enemy[]; shots: number; hits: number; kills: number; score: number; combo: number; bestCombo: number
  escaped: number; lastShot: number; completed: boolean
}
const patterns: Pattern[] = ['swarm', 'zigzag', 'orbit', 'armored', 'splitter', 'rush', 'ranged']
function random(seed: number, id: number, salt: number) {
  let x = (seed ^ Math.imul(id, 0x9e3779b9) ^ Math.imul(salt, 0x85ebca6b)) >>> 0
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b); x ^= x >>> 16
  return (x >>> 0) / 4294967296
}
export function newCarnage(seed: number, difficulty: Difficulty): Carnage {
  if (!Number.isSafeInteger(seed) || !['relaxed', 'endurance', 'competitive'].includes(difficulty)) throw Error('Invalid Carnage rules')
  return { seed, difficulty, phase: 'ready', tick: 0, wave: 1, nextId: 1, spawned: 0,
    nextSpawn: 1, enemies: [], shots: 0, hits: 0, kills: 0, score: 0, combo: 0,
    bestCombo: 0, escaped: 0, lastShot: -100, completed: false }
}
export function toggleCarnage(s: Carnage): Carnage {
  return s.phase === 'finished' ? s : { ...s, phase: s.phase === 'running' ? 'paused' : 'running' }
}
function waveSize(wave: number) { return 3 + wave * 2 }
function createEnemy(s: Carnage, id: number, pattern: Pattern): Enemy {
  const hp = pattern === 'boss' ? 12 : pattern === 'armored' ? 3 : 1
  return { id, pattern, lane: Math.floor(random(s.seed, id, 1) * 5) - 2,
    altitude: Math.floor(random(s.seed, id, 2) * 3) - 1, born: s.tick, hp, maxHp: hp }
}
// Integer triangle motion avoids platform-dependent random or integration drift.
function triangle(t: number, period: number) {
  const p = ((t % period) + period) % period
  return 1 - 4 * Math.abs(p / period - 0.5)
}
function lifetime(e: Enemy, difficulty: Difficulty) {
  return (e.pattern === 'rush' ? 240 : e.pattern === 'boss' ? 1000 : 500) + (difficulty === 'relaxed' ? 150 : difficulty === 'competitive' ? -60 : 0)
}
export function enemyPose(e: Enemy, s: Pick<Carnage, 'tick' | 'difficulty'>) {
  const age = Math.max(0, s.tick - e.born)
  const progress = Math.min(1, age / lifetime(e, s.difficulty))
  const sway = e.pattern === 'zigzag' || e.pattern === 'orbit' ? triangle(age + e.id * 17, 100) * 0.35 : 0
  const bob = e.pattern === 'orbit' ? triangle(age + e.id * 11, 140) * 0.18 : 0
  return { x: e.lane * 0.65 + sway, y: e.altitude * 0.35 + bob,
    z: 8 - progress * 3.5, size: e.pattern === 'boss' ? 1.3 : e.pattern === 'armored' ? 0.75 : 0.48,
    telegraph: e.pattern === 'ranged' && age % 150 >= 110 }
}
export function stepCarnage(s: Carnage): Carnage {
  if (s.phase !== 'running') return s
  let n: Carnage = { ...s, tick: s.tick + 1 }
  const enemies = n.enemies.filter(e => n.tick - e.born < lifetime(e, n.difficulty))
  const expired = n.enemies.length - enemies.length
  n = { ...n, enemies, escaped: n.escaped + expired, combo: expired ? 0 : n.combo }
  if (n.tick >= MAX_TICKS) return { ...n, phase: 'finished', enemies: [], completed: false }
  const count = waveSize(n.wave)
  if (n.spawned < count && n.tick >= n.nextSpawn && n.enemies.length < MAX_ENEMIES) {
    const id = n.nextId
    const pattern = n.wave === MAX_WAVES && n.spawned === count - 1 ? 'boss' :
      patterns[(n.spawned + n.wave - 1 + Math.floor(random(n.seed, id, 3) * 3)) % patterns.length]!
    n = { ...n, nextId: id + 1, spawned: n.spawned + 1,
      nextSpawn: n.tick + (n.difficulty === 'relaxed' ? 38 : n.difficulty === 'competitive' ? 18 : 24),
      enemies: [...n.enemies, createEnemy(n, id, pattern)] }
  }
  if (n.spawned === count && !n.enemies.length) {
    if (n.wave === MAX_WAVES) return { ...n, phase: 'finished', completed: n.escaped === 0 }
    return { ...n, wave: n.wave + 1, spawned: 0, nextSpawn: n.tick + 75 }
  }
  return n
}
// Receives a locally resolved hit ID; future ranked play must independently
// validate rays/input receipts. Never treat this client score as authoritative.
export function shootCarnage(s: Carnage, targetId: number | null): Carnage {
  if (s.phase !== 'running' || s.tick - s.lastShot < 5) return s
  const target = s.enemies.find(e => e.id === targetId)
  const n = { ...s, shots: s.shots + 1, lastShot: s.tick }
  if (!target) return { ...n, combo: 0 }
  const combo = s.combo + 1
  const killed = target.hp === 1
  let enemies = killed ? s.enemies.filter(e => e.id !== target.id) :
    s.enemies.map(e => e.id === target.id ? { ...e, hp: e.hp - 1 } : e)
  let nextId = s.nextId
  if (killed && target.pattern === 'splitter') {
    for (const side of [-1, 1]) {
      if (enemies.length >= MAX_ENEMIES) break
      const child = createEnemy(s, nextId++, 'swarm')
      enemies = [...enemies, { ...child, lane: Math.max(-2, Math.min(2, target.lane + side)), altitude: target.altitude }]
    }
  }
  return { ...n, enemies, nextId, hits: s.hits + 1, kills: s.kills + Number(killed),
    score: s.score + (killed ? 100 : 20) * Math.min(5, 1 + Math.floor(combo / 5)),
    combo, bestCombo: Math.max(combo, s.bestCombo) }
}
