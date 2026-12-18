import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toySphereHit, toyPointInside } from '../packages/cube-world/toyCollision.ts'
import { newSuperballs, toggleSuperballs, resetSuperballs, launchSuperball, stepSuperballs,
  SUPERBALL_MAX_ACTIVE, SUPERBALL_LIMIT_CHOICES, SUPERBALL_DEFAULT_LIMIT, setSuperballLimit, SUPERBALL_MAX_BOUNCES, SUPERBALL_LIFETIME, SUPERBALL_SESSION_TICKS } from '../packages/cube-world/superballs.ts'

test('shared swept sphere intersection includes tangent and rejects misses', () => {
  const a = { x: 0, y: 0, z: 0 }, b = { x: 4, y: 0, z: 0 }
  assert.equal(toySphereHit(a, b, { x: 2, y: 0, z: 0 }, 1), 0.25)
  assert.equal(toySphereHit(a, b, { x: 2, y: 1, z: 0 }, 1), 0.5)
  assert.equal(toySphereHit(a, b, { x: 2, y: 2, z: 0 }, 1), undefined)
  assert.equal(toySphereHit(a, b, a, 1), 0)
  assert.equal(toySphereHit(a, a, b, 1), undefined)
})
test('seeded balls ricochet without escape, deterministic capped workload', () => {
  const run = () => {
    let s = toggleSuperballs(newSuperballs(7, 'seated'))
    let max = 0, ricochet = false
    for (let i = 0; i < 600; i++) {
      s = launchSuperball(s, { x: 1, y: 0.7, z: 0.4 })
      s = stepSuperballs(s)
      max = Math.max(max, s.balls.length)
      for (const ball of s.balls) {
        assert.ok(toyPointInside(ball.position))
        assert.ok(ball.bounces < SUPERBALL_MAX_BOUNCES)
        assert.ok(s.tick - ball.born < SUPERBALL_LIFETIME)
        ricochet ||= ball.bounces > 0
      }
    }
    assert.ok(ricochet); assert.ok(max <= SUPERBALL_MAX_ACTIVE)
    assert.ok(s.shots > 1); return s
  }
  assert.deepEqual(run(), run())
})
test('stationary local target scores once, pause and reset clear practice', () => {
  let s = toggleSuperballs(newSuperballs(2, 'standing'))
  const target = s.targets[2]!
  const dx = target.position.x, dy = target.position.y - 1.65, dz = target.position.z - 2.25
  s = launchSuperball(s, { x: dx / dz, y: dy / dz + 0.09, z: 1 })
  assert.equal(s.shots, 1)
  assert.equal(launchSuperball(s, { x: 0, y: 0, z: 1 }), s)
  for (let i = 0; i < 100; i++) s = stepSuperballs(s)
  assert.equal(s.hits, 1); assert.equal(s.score, 100)
  assert.equal(s.targets.filter(t => t.hit).length, 1)
  assert.equal(resetSuperballs(s), s)
  s = toggleSuperballs(s)
  assert.equal(stepSuperballs(s), s)
  assert.equal(launchSuperball(s, { x: 0, y: 0, z: 1 }), s)
  assert.deepEqual(resetSuperballs(s), newSuperballs(2, 'standing'))
})
test('invalid directions are inert and session expires', () => {
  let s = toggleSuperballs(newSuperballs(3, 'seated'))
  for (const d of [{ x: NaN, y: 0, z: 1 }, { x: 0, y: 0, z: -1 },
    { x: 9, y: 0, z: 1 }, { x: 0, y: 0, z: 0.001 }]) assert.equal(launchSuperball(s, d), s)
  s = launchSuperball(s, { x: 0, y: 0, z: 1 })
  for (let i = 0; i < SUPERBALL_SESSION_TICKS; i++) s = stepSuperballs(s)
  assert.equal(s.phase, 'finished'); assert.equal(s.balls.length, 0)
  assert.equal(stepSuperballs(s), s)
})

test('full pool retires oldest IDs and continues firing, with no free score', () => {
  let s = toggleSuperballs(newSuperballs(7, 'seated', 8))
  // Advance the cooldown only to isolate FIFO policy from expiry and collisions.
  for (let i = 0; i < 12; i++) {
    s = launchSuperball(s, { x: 0, y: 0, z: 1 })
    s = { ...s, tick: s.tick + 4 }
  }
  assert.equal(s.shots, 12)
  assert.deepEqual(s.balls.map(b => b.id), [5, 6, 7, 8, 9, 10, 11, 12])
  assert.equal(s.hits, 0); assert.equal(s.score, 0)
  const before = s
  assert.equal(launchSuperball(s, { x: 0, y: 0, z: -1 }), before)
})
test('tablet limit contract trims oldest immediately and survives reset', () => {
  let s = toggleSuperballs(newSuperballs(7, 'standing'))
  assert.equal(s.ballLimit, SUPERBALL_DEFAULT_LIMIT)
  assert.deepEqual(SUPERBALL_LIMIT_CHOICES, [8, 16, 24, 32, 48])
  for (let i = 0; i < 20; i++) {
    s = launchSuperball(s, { x: 0, y: 0, z: 1 })
    s = { ...s, tick: s.tick + 4 }
  }
  s = setSuperballLimit(s, 8)
  assert.deepEqual(s.balls.map(b => b.id), [13, 14, 15, 16, 17, 18, 19, 20])
  assert.equal(s.shots, 20)
  assert.equal(setSuperballLimit(s, 49), s)
  assert.equal(setSuperballLimit(s, NaN), s)
  assert.equal(setSuperballLimit(s, '24'), s)
  s = setSuperballLimit(s, 48)
  assert.equal(s.balls.length, 8)
  assert.equal(s.ballLimit, 48)
  assert.equal(resetSuperballs(toggleSuperballs(s)).ballLimit, 48)
  assert.throws(() => newSuperballs(7, 'standing', 49 as never), /Invalid/)
})

test('ricochet immediately before a hit counts toward the bonus in the same tick', () => {
  let s = toggleSuperballs(newSuperballs(7, 'standing'))
  s = { ...s, balls: [{ id: 1, born: 0, bounces: 0, color: 'coral',
    position: { x: 2.65, y: 1.5, z: 4.5 }, velocity: { x: 8, y: 0, z: 0 } }],
    targets: [{ id: 1, position: { x: 2.4, y: 1.5, z: 4.5 }, radius: 0.05, hit: false }],
    shots: 1, nextId: 2 }
  s = stepSuperballs(s)
  assert.equal(s.hits, 1)
  assert.equal(s.score, 125)
  assert.equal(s.balls.length, 0)
  assert.equal(s.targets[0]!.hit, true)
  assert.equal(stepSuperballs(s).score, 125)
})
