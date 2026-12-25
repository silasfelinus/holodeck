import assert from 'node:assert/strict'
import test from 'node:test'
import { CLUB, CLUB_DOOR, CLUB_FX, CLUB_PRESETS, CLUB_REST, cityBar, clubGlow, crossesClubDoor } from '../packages/neon/club.ts'
import { EffectRack, FULL_PROFILE } from '../packages/resonance/effects.ts'
import { SILENCE } from '../packages/resonance/engine.ts'
import { MAX_BRIGHTNESS_SWING } from '../packages/resonance/flash.ts'
import { worldAt } from '../packages/resonance/profiles.ts'
import { cityPlan } from '../packages/superfamous/plan.ts'
import { spaceZone } from '../apps/client/src/spaceLayout.ts'

test('Chimera’s street entrance has clear ground and only opens on approach', () => {
  const [x, , z] = CLUB_DOOR.at
  for (const from of [CLUB_DOOR.at, CLUB_DOOR.approach])
    assert.equal(cityPlan().solids.some(s => from[0] > s.min[0] && from[0] < s.max[0] && 1.65 > s.min[1] && 1.65 < s.max[1] && from[2] > s.min[2] && from[2] < s.max[2]), false)
  assert.equal(crossesClubDoor([x - 1.2, 1.65, z], [x - .95, 1.65, z]), true)
  assert.equal(crossesClubDoor([x - 1.2, 5, z], [x - .95, 5, z]), false)
  assert.equal(crossesClubDoor([x - 5.0, 1.65, z], [x, 1.65, z]), false)
  assert.equal(crossesClubDoor([x, 1.65, z], [x, 1.65, z]), false)
  assert.equal(spaceZone([CLUB.origin[0], 1.65, CLUB.origin[2]]), 'neon')
  assert.equal(worldAt('neon').id, 'neon')
})

test('twelve mounted reactions use the shared rack, with separate visual presets', () => {
  assert.equal(Object.keys(CLUB_FX.channels).length, 12)
  assert.deepEqual(Object.keys(CLUB_PRESETS), ['lounge', 'groove', 'midnight'])
  assert.equal(CLUB_PRESETS.midnight.swarm, CLUB_FX.cost.particles)
  const rack = new EffectRack()
  let values = CLUB_REST
  let drops = 0
  const off = rack.mount(CLUB_FX, frame => { values = { ...frame.values }; if (frame.fired) drops++ })
  const high = { ...SILENCE, active: true, beat: .8, beatSure: 1, build: 1, surge: 1, events: ['drop'] as const }
  for (let i = 0; i < 20; i++) rack.update(high, FULL_PROFILE, 100)
  assert.equal(drops, 1)
  assert.ok(values.floor > .65 && values.holoCats > .7 && values.flock > .7)
  assert.equal(values.rings, 0)
  for (let i = 0; i < 60; i++) rack.update(SILENCE, { ...FULL_PROFILE, reacting: false }, 100)
  assert.ok(values.floor < .01 && values.flock < .04)
  off()
  assert.equal(rack.list().length, 0)
})

test('the loudest preset cannot exceed the broad light cap; reduced flashes reject drops', () => {
  assert.ok(clubGlow(1, CLUB_PRESETS.midnight.power) - clubGlow(0, 1) < MAX_BRIGHTNESS_SWING)
  assert.ok(cityBar(1, CLUB_PRESETS.midnight.power) > cityBar(1, CLUB_PRESETS.lounge.power))
  const rack = new EffectRack()
  let fired = false
  rack.mount(CLUB_FX, frame => { fired ||= frame.fired; assert.equal(frame.values.lasers, 0) })
  for (let i = 0; i < 40; i++) rack.update({ ...SILENCE, surge: 1, events: ['drop'] }, {
    ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: true },
  }, 100)
  assert.equal(fired, false)
})
