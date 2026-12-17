import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newCarnage, toggleCarnage } from '../packages/cube-world/carnage.ts'
import { newRanged, stepRanged, boltPose, interceptBolt, shootBolt, BOLT_TICKS, MAX_BOLTS, BOLT_STOP_Z } from '../packages/cube-world/ranged.ts'

test('telegraphed attacks spawn once, stay in front, and expire without forcing movement', () => {
  let game = toggleCarnage(newCarnage(4, 'relaxed'))
  game = { ...game, enemies: [{ id: 1, pattern: 'ranged', born: 0, hp: 1, maxHp: 1, lane: 1, altitude: 0 }] }
  let state = newRanged()
  for (let tick = 1; tick <= 150; tick++) {
    game = { ...game, tick }
    state = stepRanged(state, game)
  }
  assert.equal(state.bolts.length, 1)
  assert.equal(stepRanged(state, game), state)
  const bolt = state.bolts[0]!
  assert.equal(boltPose(bolt, bolt.born + BOLT_TICKS).z, BOLT_STOP_Z)
  assert.ok(boltPose(bolt, bolt.born).z > BOLT_STOP_Z)
  const hit = interceptBolt(state, bolt.id)
  assert.equal(hit.intercepted, 1)
  assert.equal(interceptBolt(hit, bolt.id), hit)
  for (let tick = 151; tick <= 150 + BOLT_TICKS; tick++) {
    game = { ...game, tick }
    state = stepRanged(state, game)
  }
  assert.equal(state.missed, 1)
  assert.equal(state.bolts.length, 0)
})

test('simultaneous ranged spawns respect fixed capacity and pause', () => {
  let game = toggleCarnage(newCarnage(4, 'endurance'))
  game = { ...game, enemies: Array.from({ length: 16 }, (_, i) => ({
    id: i + 1, pattern: 'ranged' as const, born: 0, hp: 1, maxHp: 1, lane: 0, altitude: 0,
  })) }
  let state = newRanged()
  for (let tick = 1; tick <= 150; tick++) state = stepRanged(state, { ...game, tick })
  assert.equal(state.bolts.length, MAX_BOLTS)
  assert.equal(stepRanged(state, { ...game, tick: 151, phase: 'paused' }), state)
  const finished = stepRanged(state, { ...game, tick: 151, phase: 'finished' })
  assert.equal(finished.bolts.length, 0)
})

test('intercepts share the shot cooldown and cannot duplicate points', () => {
  const game = { ...toggleCarnage(newCarnage(4, 'relaxed')), tick: 150 }
  const state = { ...newRanged(), tick: 150, bolts: [{ id: 1, born: 150, x: 0, y: 0, z: 7 }] }
  const result = shootBolt(game, state, 1)
  assert.equal(result.game.shots, 1)
  assert.equal(result.game.hits, 1)
  assert.equal(result.game.score, 25)
  assert.equal(result.game.kills, 0)
  assert.equal(result.state.intercepted, 1)
  assert.deepEqual(shootBolt(result.game, result.state, 1), result)
  assert.deepEqual(shootBolt({ ...game, lastShot: 149 }, state, 1), { game: { ...game, lastShot: 149 }, state })
})
