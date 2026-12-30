import { test } from 'node:test'
import { deepEqual, equal, ok } from 'node:assert/strict'
import { privateGuestSlot, publicCastPlan, STAFFED_CAST_WORLDS } from '../packages/resonance/castPlan.ts'
import { EFFECT_WORLDS, DREAM_THEATRE, GARDEN_WORLD } from '../packages/resonance/profiles.ts'

test('every staffed Soundscape plans each canonical actor exactly once with distinct roles', () => {
  deepEqual(new Set(STAFFED_CAST_WORLDS), new Set(EFFECT_WORLDS.filter(world => world.controls.includes('djs')).map(world => world.id)))
  const ids = ['serendipity', 'sabrina', 'tsunamona', 'pompadorsal', 'crabigail', 'kickline']
  for (const world of STAFFED_CAST_WORLDS) {
    const cast = publicCastPlan(world, true)
    deepEqual(cast.map(role => role.actor), ids)
    equal(new Set(cast.map(role => role.role)).size, ids.length)
    equal(cast.filter(role => role.source === 'resident').length, 2)
    equal(cast.filter(role => role.source === 'procedural').length, world === 'sunset' ? 4 : 0)
    equal(cast.filter(role => role.source === 'planned').length, world === 'sunset' ? 0 : 4)
  }
  for (const actor of ids) {
    equal(new Set(STAFFED_CAST_WORLDS.map(world => publicCastPlan(world, true).find(role => role.actor === actor)?.role)).size, STAFFED_CAST_WORLDS.length)
  }
})

test('maturity-hidden resident is absent with no placeholder and unknown or unstaffed worlds do not pretend enrollment', () => {
  for (const world of STAFFED_CAST_WORLDS) {
    const cast = publicCastPlan(world)
    equal(cast.length, 5)
    ok(cast.every(role => role.actor !== 'sabrina'))
  }
  for (const id of [DREAM_THEATRE.id, GARDEN_WORLD.id, 'rooms', 'constructor', '__proto__']) {
    deepEqual(publicCastPlan(id, true), [])
    equal(privateGuestSlot(id, { room: 'private', approvedPrivateCast: true }), null)
  }
})

test('guest ensemble slots fail closed unless a private room has a current grant', () => {
  const labels = new Set()
  for (const world of STAFFED_CAST_WORLDS) {
    equal(privateGuestSlot(world), null)
    equal(privateGuestSlot(world, { room: 'public', approvedPrivateCast: true }), null)
    equal(privateGuestSlot(world, { room: 'private', approvedPrivateCast: false }), null)
    const slot = privateGuestSlot(world, { room: 'private', approvedPrivateCast: true })
    ok(slot)
    labels.add(slot.role)
    deepEqual(Object.keys(slot).sort(), ['fallback', 'maxActive', 'role', 'slot'])
    equal(slot.maxActive, 1)
    equal(slot.fallback, 'none')
  }
  equal(labels.size, STAFFED_CAST_WORLDS.length)
})
