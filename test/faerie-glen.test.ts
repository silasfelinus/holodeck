import assert from 'node:assert/strict'
import test from 'node:test'
import { GLEN_EFFECT, GLEN_PRESETS, GLEN_REST, glenPropPose, glenScenery } from '../packages/faerie/glen.ts'
import { EffectRack, FULL_PROFILE } from '../packages/resonance/effects.ts'
import { SILENCE } from '../packages/resonance/engine.ts'

test('the glen reuses the bounded woodland and continues to breathe in silence', () => {
  const props = glenScenery()
  const triangles = props.reduce((n, row) => n + row.mesh.indices.length / 3, 0)
  assert.ok(props.length >= 10 && props.length <= GLEN_EFFECT.cost.draws)
  assert.ok(triangles < GLEN_EFFECT.cost.triangles, String(triangles))
  const fireflies = props.find(prop => prop.name === 'fireflies-0')!
  assert.notDeepEqual(glenPropPose(fireflies, 0, GLEN_REST, 'glow'), glenPropPose(fireflies, 7, GLEN_REST, 'glow'))
  assert.deepEqual(Object.keys(GLEN_PRESETS), ['whisper', 'glow', 'revel'])
})

test('every Faerie reaction is independently addressable on the shared rack', () => {
  assert.equal(Object.keys(GLEN_EFFECT.channels).length, 12)
  const rack = new EffectRack()
  let values = GLEN_REST
  const leave = rack.mount(GLEN_EFFECT, frame => { values = { ...frame.values } })
  const nominal = { ...SILENCE, active: true, mid: 1, noteSure: 1, hitHigh: 1 }
  for (let i = 0; i < 12; i++) rack.update(nominal, FULL_PROFILE, 100)
  assert.ok(values.flower > 0.7 && values.mushrooms > 0.7 && values.spores > 0.7)
  assert.equal(values.ancient, 0)
  leave()
  assert.equal(rack.list().length, 0)
})

test('reduced flashing rejects percussive bursts without stopping the resting motion', () => {
  const rack = new EffectRack()
  let spores = 0
  rack.mount(GLEN_EFFECT, frame => { spores = frame.values.spores })
  for (let i = 0; i < 20; i++) rack.update({ ...SILENCE, hitHigh: 1 }, {
    ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: true },
  }, 100)
  assert.equal(spores, 0)
})
