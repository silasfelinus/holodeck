import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ArEffects } from '../src/arEffects.ts'
import { isActiveAR } from '../src/arControl.ts'

function fixture(reducedMotion = false) {
  let value = { opacity: 1, motion: 1 }, wipes = 0
  const effect = new ArEffects({
    arEffectPolicy: (opacity, motion) => { value = { opacity, motion } },
    clearArEffects: () => { wipes++ },
  }, reducedMotion)
  return { effect, policy: () => value, wipes: () => wipes }
}

test('AR effects start invisible, fade out on lost tracking and recover gradually', () => {
  const { effect, policy } = fixture()
  effect.start()
  assert.deepEqual(policy(), { opacity: 0, motion: 0 })
  effect.track(.125, true)
  assert.deepEqual(policy(), { opacity: .5, motion: 1 })
  effect.track(.0625, false)
  assert.deepEqual(policy(), { opacity: .25, motion: 0 })
  effect.track(.25, false)
  assert.deepEqual(policy(), { opacity: 0, motion: 0 })
  effect.track(.125, true)
  assert.deepEqual(policy(), { opacity: .5, motion: 1 })
})

test('Clear removes only registered transient visuals, preserves tracking/comfort and can be reused', () => {
  const { effect, policy, wipes } = fixture(true)
  effect.start()
  effect.track(.25, true)
  assert.deepEqual(policy(), { opacity: 1, motion: .2 })
  effect.clear()
  assert.equal(wipes(), 2)
  assert.deepEqual(policy(), { opacity: 1, motion: .2 })
  effect.track(.25, false)
  effect.clear()
  assert.equal(wipes(), 3)
  assert.deepEqual(policy(), { opacity: 0, motion: 0 })
})

test('comfort settings reach the live register and survive Clear', () => {
  const { effect, policy } = fixture()
  effect.start()
  effect.track(.25, true)
  effect.setSettings({ reducedMotion: true, horror: 'eerie', flashes: false, creatureDensity: .5 })
  assert.deepEqual(effect.settings(), { reducedMotion: true, creatureDensity: .5, horror: 'eerie', flashes: false })
  assert.deepEqual(policy(), { opacity: 1, motion: .2 })
  effect.clear()
  assert.deepEqual(policy(), { opacity: 1, motion: .2 })
  effect.cycleHorror()
  assert.equal(effect.settings().horror, 'frightening')
  effect.cycleDensity()
  assert.equal(effect.settings().creatureDensity, .75)
})

test('tracking can carry the player feet for later room effects', () => {
  const { effect, policy } = fixture()
  effect.start()
  effect.track(.25, true, [0, 0, 0])
  assert.deepEqual(policy(), { opacity: 1, motion: 1 })
  effect.track(.016, true, [2, 0, 0])
  assert.deepEqual(policy(), { opacity: 1, motion: 1 })
})

test('ending AR removes registered visuals once, restores VR presentation and ignores old callbacks', () => {
  const { effect, policy, wipes } = fixture()
  effect.start()
  effect.start()
  effect.track(.125, true)
  effect.stop()
  effect.stop()
  effect.track(.25, false)
  effect.clear()
  assert.equal(wipes(), 2)
  assert.deepEqual(policy(), { opacity: 1, motion: 1 })
  effect.start()
  assert.deepEqual(policy(), { opacity: 0, motion: 0 })
  assert.equal(wipes(), 3)
  assert.equal(isActiveAR('in-vr'), false)
  assert.equal(isActiveAR('switching'), false)
  assert.equal(isActiveAR('active-ar-only'), true)
})

test('cartoon wall marks register with the same opacity, motion and clear policy', () => {
  let applied, clears = 0
  const effect = new ArEffects({ arEffectPolicy() {}, clearArEffects() {} }, false, {
    policy: (opacity, motion) => { applied = [opacity, motion] },
    clear: () => { clears++ },
  })
  effect.start()
  assert.deepEqual(applied, [0, 0])
  effect.track(.125, true)
  assert.deepEqual(applied, [.5, 1])
  effect.setSettings({ reducedMotion: true, flashes: false })
  assert.deepEqual(applied, [.5, .2])
  effect.track(.25, false)
  assert.deepEqual(applied, [0, 0])
  effect.clear()
  assert.equal(clears, 1)
  effect.stop()
  assert.equal(clears, 2)
})

test('a larger thing signs in with all its parts, fades with everything else and goes with Clear all', () => {
  const { effect } = fixture(), said = {}, gone = []
  const part = (id, kind = 'toy', cost = 1) => ({ id, kind, cost, apply: p => { said[id] = p }, remove: () => gone.push(id) })
  assert.equal(effect.join([part('early')]), false, 'nothing is drawn in a room before there is one')
  effect.start(); effect.track(.25, true)
  assert.equal(effect.join([part('lab', 'toy', 30), part('cat', 'creature'), part('frog', 'creature')]), true)
  assert.equal(effect.join([part('other'), part('lab', 'toy', 30)]), false); assert.deepEqual(gone, ['other'], 'all of it or none')
  effect.track(.25, true); assert.equal(said.lab.opacity, 1); assert.equal(said.cat.opacity, 1)
  effect.setSettings({ creatureDensity: 0 }); effect.track(.25, true); assert.equal(said.lab.opacity, 1); assert.equal(said.cat.opacity, 0)
  effect.track(.25, false); assert.equal(said.lab.opacity, 0)
  gone.length = 0; effect.clear(); assert.deepEqual(gone.sort(), ['cat', 'frog', 'lab'])
  assert.equal(effect.join([part('lab', 'toy', 30)]), true); gone.length = 0; effect.part(['lab', 'never']); assert.deepEqual(gone, ['lab'])
  effect.stop()
})
