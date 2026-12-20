import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STATION_BUDGET, STATION_STYLES, isStationStyle, nextStationStyle, stationLabel, stationLayout } from '../apps/client/src/mediaStationLayout.ts'

test('three styled stations plus a plain screen, cycling in order', () => {
  assert.deepEqual([...STATION_STYLES], ['kind-robots-nexus', 'storybook-cottage', 'cyberpunk-operations', 'plain'])
  assert.equal(nextStationStyle('plain'), 'kind-robots-nexus')
  assert.equal(stationLabel('storybook-cottage'), 'Enchanted viewing window')
  assert.equal(stationLabel('cyberpunk-operations'), 'Wall-sized monitor')
  assert.equal(isStationStyle('kind-robots-nexus'), true)
  assert.equal(isStationStyle('../../etc'), false)
  assert.deepEqual(stationLayout('plain', 1.6).parts, [])
})

test('every station stays inside the Quest 2 budget and reaches the floor', () => {
  for (const style of STATION_STYLES.filter(s => s !== 'plain')) {
    const layout = stationLayout(style, 1.6)
    assert.ok(layout.parts.length > 5 && layout.parts.length <= STATION_BUDGET.parts, style + ' part count')
    assert.ok(new Set(layout.parts.map(p => p.material)).size <= STATION_BUDGET.materials, style + ' materials')
    for (const color of Object.values(layout.colors)) assert.match(color, /^#[0-9a-f]{6}$/)
    const lowest = Math.min(...layout.parts.map(p => p.position[1] - p.size[1] / 2))
    assert.ok(Math.abs(lowest - -1.6) < 0.02, style + ' touches the floor (' + lowest + ')')
    // Nothing in front of the screen rises into the sightline from the spawn
    // (eye at 1.6 m, 4 m back) to the bottom edge of the picture.
    for (const part of layout.parts.filter(p => p.position[2] < -0.5)) {
      const top = part.position[1] + part.size[1] / 2
      const sight = -2.25 / 2 + (1.125) * (-part.position[2] / 4)
      assert.ok(top < sight, style + ' part at z ' + part.position[2] + ' blocks the screen')
    }
    // The prism behind the picture is always first and sits behind the screen plane.
    const bezel = layout.parts[0]!
    assert.equal(bezel.shape, 'box')
    assert.ok(bezel.size[0] > 4 && bezel.size[1] > 2.25 && bezel.position[2] - bezel.size[2] / 2 > 0)
  }
})

test('stands follow the room eye height but stay sane', () => {
  const tall = stationLayout('kind-robots-nexus', 2.4).parts
  assert.ok(Math.abs(Math.min(...tall.map(p => p.position[1] - p.size[1] / 2)) + 2.4) < 0.02)
  const odd = stationLayout('storybook-cottage', Number.NaN).parts
  assert.ok(Math.abs(Math.min(...odd.map(p => p.position[1] - p.size[1] / 2)) + 1.6) < 0.02)
})

test('the theater has no raised furniture in the center aisle in front of the screen', () => {
  for (const style of STATION_STYLES) {
    for (const eyeHeight of [1.25, 1.65, 2.4]) {
      const raisedForeground = stationLayout(style, eyeHeight).parts.filter(part =>
        Math.abs(part.position[0]) < 1.9 && part.position[2] < -0.7 &&
        part.position[1] + part.size[1] / 2 > -eyeHeight + 0.06)
      assert.deepEqual(raisedForeground, [], style + ' leaves the aisle clear')
    }
  }
})
