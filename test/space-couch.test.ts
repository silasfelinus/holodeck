import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildSpaceCouch, presentVoyageFixture } from '../packages/scene-protocol/space-couch.ts'
import { createPrivateNavigation } from '../packages/scene-protocol/private-navigation.ts'
import { parseManifestation } from '../packages/scene-protocol/manifestation.ts'
const room = '00000000-0000-4000-8000-000000000078'
test('authored spacecraft uses validated navigation, couch and station envelopes, no fake assets', () => {
  const layout = buildSpaceCouch(room), m = parseManifestation(layout.manifestation)
  assert.equal(m.scene.objects.length, 0)
  assert.equal(layout.parts.filter(p => p.id.startsWith('crew-cushion-')).length, 4)
  assert.equal(layout.parts.find(p => p.id === 'force-bubble')?.solid, false)
  const nav = createPrivateNavigation(m)
  assert.equal(nav.canStep([0,0,-2], [0,0,-1.8]), true)
  assert.equal(nav.canStep([0,0,-1.1], [0,0,-.9]), false)
  assert.equal(nav.canStep([4.6,0,0], [4.8,0,0]), false)
  assert.equal(nav.canStep([0,0,2.6], [0,0,2.4]), false)
  for (const a of m.anchors) assert.equal(nav.canStep(a.pose.position, a.pose.position), true)
  for (const control of layout.seatedControls) {
    assert.ok(Math.hypot(...control.map((x, i) => x - layout.seatedEye[i]!)) < .8)
  }
})
test('fixture modes remain distinct, replay is deterministic and reduced motion stops animation', () => {
  const receipt = { mode: 'expedition', revision: 3, cue: 'outfit', occupiedSeats: 4 }
  const view = presentVoyageFixture(receipt, false)
  assert.deepEqual(presentVoyageFixture(receipt, false), view)
  assert.equal(view.modeLabel, 'Expedition')
  assert.equal(view.cameraMotion, false)
  assert.equal(view.animateStars, true)
  assert.equal(view.animateCue, true)
  const still = presentVoyageFixture(receipt, true)
  assert.equal(still.animateStars, false)
  assert.equal(still.animateCue, false)
  assert.equal(presentVoyageFixture({ ...receipt, mode: 'classic', occupiedSeats: 1 }, true).modeLabel, 'Classic Solo')
  for (const bad of [{ ...receipt, privateClue: 'hidden' }, { ...receipt, occupiedSeats: 5 },
    { ...receipt, revision: -1 }, { ...receipt, mode: 'online' }, { ...receipt, cue: 'win' }]) {
    assert.throws(() => presentVoyageFixture(bad, false), /Invalid fixture/)
  }
})
