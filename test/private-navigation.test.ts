import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPrivateNavigation } from '../packages/scene-protocol/private-navigation.ts'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
const room = '00000000-0000-4000-8000-000000000064'
test('private walk enforces floor containment, bounded horizontal steps and obstacle sweep', () => {
  const m = buildNexusPortLayouts(room)[0]!.manifestation
  const nav = createPrivateNavigation(m)
  assert.equal(nav.canStep([1,0,2],[1,0,1.85]),true)
  assert.equal(nav.canStep([0.4,0,2],[0.25,0,2]),false)
  assert.equal(nav.canStep([1,0,2],[1,0.1,2]),false)
  assert.equal(nav.canStep([1,0,2],[1,0,3]),false)
  assert.equal(nav.canStep([1,0,2],[NaN,0,2]),false)
  assert.equal(nav.canStep([2.5,0,2.8],[2.7,0,2.8]),false)
  // An added thin obstacle can intersect the sweep even if both endpoints clear.
  const custom = structuredClone(m)
  custom.obstacles.push({min:[1.45,0,2.1],max:[1.5,2,2.15]})
  const blocked = createPrivateNavigation(custom)
  assert.equal(blocked.canStep([1,0,2],[1.2,0,2]),false)
})
test('overlapping eroded floor regions support transitions without jumping across gaps', () => {
  const nav = createPrivateNavigation(buildNexusPortLayouts(room)[0]!.manifestation)
  assert.equal(nav.canStep([7.5,0,2.2],[7.7,0,2.2]),true)
  assert.equal(nav.canStep([7.5,0,0.5],[7.7,0,0.5]),false)
})
