import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildArcadeHall, createArcadeFixture } from '../packages/scene-protocol/arcade-hall.ts'
import { createPrivateNavigation } from '../packages/scene-protocol/private-navigation.ts'
const room = '00000000-0000-4000-8000-000000000079'
test('arcade cabinet envelopes and accessible positions respect authored navigation', () => {
  const l = buildArcadeHall(room), nav = createPrivateNavigation(l.manifestation)
  assert.equal(l.stations.length, 4)
  assert.equal(l.manifestation.scene.objects.length, 0)
  for (const s of l.stations) {
    assert.equal(nav.canStep(s.standing, s.standing), true)
    assert.ok(Math.hypot(...s.controls.map((x,i)=>x-s.seatedEye[i]!)) < .8)
    assert.ok(Math.hypot(...s.controls.map((x,i)=>x-s.standingEye[i]!)) < .9)
    assert.equal(nav.canStep([s.x,0,1.95],[s.x,0,2.2]), false)
  }
  const f = createArcadeFixture(room)
  assert.equal(f.step([0,0,-1.8]),true)
  assert.equal(f.step([0,0,4]),false)
})
test('focus ownership and keyboard/controller parity, unsupported and unavailable fixtures', () => {
  const f = createArcadeFixture(room)
  assert.equal(f.acquire('keyboard'),true)
  assert.equal(f.acquire('controller'),false)
  assert.equal(f.step([0,0,-1.8]),false)
  assert.equal(f.input('controller','next'),false)
  assert.equal(f.input('keyboard','next'),true)
  assert.equal(f.snapshot().selected,'fixture-pixel')
  assert.equal(f.input('keyboard','select'),true)
  assert.equal(f.snapshot().inspecting,true)
  assert.equal(f.input('keyboard','back'),true)
  assert.equal(f.snapshot().focus,null)
  assert.equal(f.acquire('controller'),true)
  assert.equal(f.input('controller','next'),true)
  assert.equal(f.snapshot().status,'unsupported')
  assert.equal(f.input('controller','select'),false)
  assert.equal(f.input('controller','next'),true)
  assert.equal(f.input('controller','select'),true)
  f.sourceAvailable(false)
  assert.equal(f.snapshot().focus,null)
  assert.equal(f.snapshot().inspecting,false)
  assert.equal(f.snapshot().status,'source-unavailable')
  assert.equal(f.acquire('touch'),true)
  assert.equal(f.input('touch','select'),false)
  f.release()
  assert.equal(f.snapshot().focus,null)
})
