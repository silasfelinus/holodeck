import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newCarnage, toggleCarnage, stepCarnage, shootCarnage, enemyPose, MAX_ENEMIES, MAX_TICKS, MAX_WAVES } from '../packages/cube-world/carnage.ts'

test('fixed-tick Carnage produces repeatable waves and bounded enemy poses', () => {
  function play(seed: number) {
    let s = toggleCarnage(newCarnage(seed, 'endurance'))
    const waves = new Set<number>()
    const patterns = new Set<string>()
    for (let i = 0; i < MAX_TICKS && s.phase === 'running'; i++) {
      s = stepCarnage(s)
      waves.add(s.wave)
      assert.ok(s.enemies.length <= MAX_ENEMIES)
      for (const e of s.enemies) {
        patterns.add(e.pattern)
        const p = enemyPose(e, s)
        assert.ok(Math.abs(p.x) <= 1.66 && Math.abs(p.y) <= 0.54 && p.z >= 4.5 && p.z <= 8)
      }
      if (s.enemies.length) s = shootCarnage(s, s.enemies[0]!.id)
    }
    assert.equal(s.phase, 'finished')
    assert.equal(s.completed, true)
    assert.equal(waves.size, MAX_WAVES)
    assert.ok(patterns.has('boss'))
    assert.equal(s.shots, s.hits)
    assert.ok(s.score > 0 && s.bestCombo > 0)
    return s
  }
  assert.deepEqual(play(42), play(42))
  assert.notDeepEqual(play(42), play(43))
})

test('pause, cooldown, missing IDs, and stale hits cannot create score', () => {
  let s = newCarnage(7, 'relaxed')
  assert.equal(stepCarnage(s), s)
  assert.equal(shootCarnage(s, 1), s)
  s = stepCarnage(toggleCarnage(s))
  assert.equal(s.enemies.length, 1)
  s = shootCarnage(s, 999)
  assert.equal(s.hits, 0)
  assert.equal(s.score, 0)
  assert.equal(shootCarnage(s, s.enemies[0]!.id), s)
  s = toggleCarnage(s)
  assert.equal(stepCarnage(s), s)
  assert.equal(shootCarnage(s, 1), s)
})

test('unattended session expires without awarding completion or score', () => {
  let s = toggleCarnage(newCarnage(99, 'endurance'))
  for (let i = 0; i < MAX_TICKS && s.phase === 'running'; i++) s = stepCarnage(s)
  assert.equal(s.phase, 'finished')
  assert.equal(s.completed, false)
  assert.equal(s.score, 0)
  assert.ok(s.escaped > 0)
  assert.equal(s.enemies.length, 0)
})

test('competitive practice has a distinct deterministic spawn cadence', () => {
  const relaxed = stepCarnage(toggleCarnage(newCarnage(42, 'relaxed')))
  const endurance = stepCarnage(toggleCarnage(newCarnage(42, 'endurance')))
  const competitive = stepCarnage(toggleCarnage(newCarnage(42, 'competitive')))
  assert.ok(competitive.nextSpawn < endurance.nextSpawn)
  assert.ok(endurance.nextSpawn < relaxed.nextSpawn)
  assert.deepEqual(competitive, stepCarnage(toggleCarnage(newCarnage(42, 'competitive'))))
})
