import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newCastInput, readCastInput, fireballEffects } from '../packages/cube-world/fireballGesture.ts'
import type { CastSample } from '../packages/cube-world/fireballGesture.ts'

function fixture() {
  let state = newCastInput()
  const read = (at: number, patch: Partial<CastSample> = {}) => {
    const result = readCastInput(state, { at, tracked: true, grip: false, trigger: false,
      position: { x: 0, y: 1.2, z: 0 }, aim: { x: 0, y: 0, z: 1 }, ...patch })
    state = result.state
    return result.cast
  }
  return read
}
const grip = (z: number, x = 0) => ({ grip: true, position: { x, y: 1.2, z } })
test('grip and a small deliberate forward gesture casts once, never on hold', () => {
  const read = fixture()
  assert.equal(read(0), null)
  assert.equal(read(20, grip(0)), null)
  assert.equal(read(60, grip(0.08)), null)
  assert.deepEqual(read(100, grip(0.15)), { direction: { x: 0, y: 0, z: 1 }, source: 'gesture' })
  assert.equal(read(120, grip(0.18)), null)
  assert.equal(read(200, grip(0.24)), null)
})
test('button fallback is a single edge and shares gesture cooldown', () => {
  const read = fixture()
  assert.equal(read(0, { trigger: true }), null)
  assert.equal(read(20), null)
  assert.equal(read(40, { trigger: true })?.source, 'button')
  assert.equal(read(50, { trigger: true }), null)
  assert.equal(read(100), null)
  assert.equal(read(120, grip(0)), null)
  assert.equal(read(210, grip(0.15)), null)
  for (const t of [250, 350, 400]) read(t)
  assert.equal(read(410, { trigger: true })?.source, 'button')
})
test('tracking loss or frame gaps cancel and require neutral before firing', () => {
  const read = fixture()
  read(0); read(20, grip(0))
  assert.equal(read(100, { ...grip(0.18), tracked: false }), null)
  assert.equal(read(120, grip(0.2)), null)
  read(140)
  assert.equal(read(300, { trigger: true }), null)
  assert.equal(read(320, { trigger: true }), null)
  read(340)
  assert.equal(read(360, { trigger: true })?.source, 'button')
})
test('lateral, huge, or unarmed motion and invalid aims cannot cast', () => {
  const read = fixture()
  read(0)
  assert.equal(read(50, { position: { x: 0, y: 1.2, z: 0.2 } }), null)
  read(60, grip(0))
  assert.equal(read(150, grip(0.15, 0.2)), null)
  assert.equal(read(170, grip(0.6)), null)
  assert.equal(read(200, grip(0.2)), null)
  read(220)
  assert.equal(read(240, { trigger: true, aim: { x: 0, y: 0, z: -1 } }), null)
  read(260)
  assert.equal(read(280, { trigger: true, aim: { x: NaN, y: 0, z: 1 } }), null)
})
test('late gestures and nonmonotonic timestamps never cast', () => {
  const read = fixture()
  read(0); read(20, grip(0))
  for (const t of [100, 200, 300, 400, 480]) assert.equal(read(t, grip(0.03)), null)
  assert.equal(read(500, grip(0.2)), null)
  assert.equal(read(490, { trigger: true }), null)
  assert.equal(read(510, { trigger: true }), null)
  read(530)
  assert.equal(read(550, { trigger: true })?.source, 'button')
})
test('reduced effects suppress trail and particles; neither mode uses flashes', () => {
  assert.equal(fireballEffects(true).trail, false)
  assert.equal(fireballEffects(true).burstParticles, 0)
  assert.ok(fireballEffects(false).burstParticles <= 12)
  assert.equal(fireballEffects(true).flash, false)
  assert.equal(fireballEffects(false).flash, false)
})
