import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newSprint, toggleSprint, stepSprint, shootSprint, sprintTicks } from '../packages/cube-world/sprint.ts'
const config = { seed: 42, seconds: 30 as const, difficulty: 'competitive' as const, stance: 'seated' as const }
test('seeded timed sprint is repeatable, with bounded shots and combo scoring', () => {
  function play() {
    let s = toggleSprint(newSprint(config))
    for (let i = 0; i < 10; i++) {
      s = shootSprint(s, s.target.id)
      assert.equal(shootSprint(s, s.target.id), s)
      s = stepSprint(s, 5)
    }
    return s
  }
  const s = play()
  assert.deepEqual(s, play())
  assert.equal(s.hits, 10)
  assert.equal(s.bestCombo, 10)
  assert.equal(s.score, 1700)
  assert.equal(shootSprint(s, null).combo, 0)
  assert.notDeepEqual(newSprint(config).target, newSprint({...config, seed: 43}).target)
})
test('pause freezes ticks and score, completion rejects late hits', () => {
  const running = toggleSprint(newSprint(config))
  const paused = toggleSprint(stepSprint(running, 5))
  assert.equal(stepSprint(paused, 100), paused)
  assert.equal(shootSprint(paused, paused.target.id), paused)
  const done = stepSprint(toggleSprint(paused), sprintTicks(paused))
  assert.equal(done.phase, 'finished')
  assert.equal(done.tick, sprintTicks(paused))
  assert.equal(shootSprint(done, done.target.id), done)
  assert.throws(() => newSprint({...config, seconds: 0 as 30}))
})
