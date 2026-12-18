import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAST_COOLDOWN_MS, newCastInput, readCastInput, fireballEffects } from '../packages/cube-world/fireballGesture.ts'
import { newFireballs, toggleFireballs, resetFireballs, castFireball, stepFireballs,
  FIREBALL_COOLDOWN, FIREBALL_STEP_MS, FIREBALL_MAX_ACTIVE, FIREBALL_LIFETIME, FIREBALL_SESSION_TICKS } from '../packages/cube-world/fireballs.ts'
import { toyPointInside } from '../packages/cube-world/toyCollision.ts'

const aim = { x: 0, y: 0, z: 1 }
test('actual gesture/button intent flows into one local projectile and shares simulation cooldown', () => {
  let input = newCastInput()
  const sample = { tracked: true, grip: false, trigger: false, position: { x: 0, y: 1.25, z: 0 }, aim }
  input = readCastInput(input, { ...sample, at: 0 }).state
  const { cast } = readCastInput(input, { ...sample, at: 20, trigger: true })
  assert.ok(cast)
  let s = toggleFireballs(newFireballs(2, 'seated'))
  s = castFireball(s, cast)
  assert.equal(s.casts, 1)
  assert.equal(s.balls[0]?.source, 'button')
  assert.equal(castFireball(s, { source: 'gesture', direction: aim }), s)
  assert.ok(FIREBALL_COOLDOWN * FIREBALL_STEP_MS >= CAST_COOLDOWN_MS)
  for (let i = 0; i < FIREBALL_COOLDOWN; i++) s = stepFireballs(s)
  assert.equal(castFireball(s, { source: 'gesture', direction: aim }).casts, 2)
})
test('seeded targets score exactly once, pause and reset restore local practice', () => {
  let s = toggleFireballs(newFireballs(4, 'standing'))
  const target = s.targets[2]!
  const dz = target.position.z - 2.25
  const direction = { x: target.position.x / dz, y: (target.position.y - 1.65) / dz, z: 1 }
  s = castFireball(s, { source: 'gesture', direction })
  for (let i = 0; i < FIREBALL_LIFETIME; i++) s = stepFireballs(s)
  assert.equal(s.hits, 1); assert.equal(s.score, 100)
  s = castFireball(s, { source: 'button', direction })
  for (let i = 0; i < FIREBALL_LIFETIME; i++) s = stepFireballs(s)
  assert.equal(s.score, 100)
  assert.equal(resetFireballs(s), s)
  s = toggleFireballs(s)
  assert.equal(stepFireballs(s), s)
  assert.equal(castFireball(s, { source: 'button', direction }), s)
  assert.deepEqual(resetFireballs(s), newFireballs(4, 'standing'))
})
test('swept hit selects earliest target even if target order is reversed', () => {
  let s = toggleFireballs(newFireballs(4, 'standing'))
  s = { ...s, targets: [
    { id: 1, position: { x: 0, y: 1.65, z: 2.6 }, radius: 0.02, hit: false },
    { id: 2, position: { x: 0, y: 1.65, z: 2.5 }, radius: 0.02, hit: false },
  ] }
  s = castFireball(s, { source: 'button', direction: aim })
  s = stepFireballs(stepFireballs(s))
  assert.equal(s.targets[1]?.hit, true)
  assert.equal(s.targets[0]?.hit, false)
  assert.equal(s.balls.length, 0)
})
test('invalid casts, walls, lifetime and session bound resources; replay deterministic', () => {
  const run = () => {
    let s = toggleFireballs(newFireballs(8, 'seated'))
    for (const direction of [{ x: NaN, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }, { x: 1, y: 1, z: 0.1 }])
      assert.equal(castFireball(s, { source: 'button', direction }), s)
    for (let i = 0; i < FIREBALL_SESSION_TICKS; i++) {
      s = castFireball(s, { source: 'gesture', direction: { x: 0.8, y: 0.4, z: 0.5 } })
      s = stepFireballs(s)
      assert.ok(s.balls.length <= FIREBALL_MAX_ACTIVE)
      for (const ball of s.balls) {
        assert.ok(toyPointInside(ball.position))
        assert.ok(s.tick - ball.born < FIREBALL_LIFETIME)
      }
    }
    assert.equal(s.phase, 'finished'); assert.equal(s.balls.length, 0)
    assert.ok(s.casts > 1)
    assert.equal(stepFireballs(s), s)
    return s
  }
  assert.deepEqual(run(), run())
  assert.equal(fireballEffects(true).flash, false)
  assert.equal(fireballEffects(false).flash, false)
})
