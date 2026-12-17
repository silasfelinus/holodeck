import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
import { HUB_CAPABILITIES, parseManifestation } from '../packages/scene-protocol/manifestation.ts'
import type { Manifestation } from '../packages/scene-protocol/manifestation.ts'
import type { Vec3 } from '../packages/scene-protocol/index.ts'
import { createPrivateNavigation } from '../packages/scene-protocol/private-navigation.ts'

const room = '00000000-0000-4000-8000-000000000066'
const layouts = () => buildNexusPortLayouts(room)
test('three independently arranged plans preserve one logical room and complete capabilities', () => {
  const all = layouts()
  assert.deepEqual(all.map(l => l.manifestation.id), [
    'storybook-cottage', 'kind-robots-nexus', 'cyberpunk-operations',
  ])
  assert.equal(new Set(all.map(l => JSON.stringify(l.manifestation.navigation))).size, 3)
  assert.equal(new Set(all.map(l => JSON.stringify(l.manifestation.anchors))).size, 3)
  for (const l of all) {
    const m = parseManifestation(l.manifestation)
    assert.equal(m.roomId, room)
    assert.deepEqual(m.anchors.map(a => a.capability).sort(), [...HUB_CAPABILITIES].sort())
    assert.deepEqual(m.scene.objects, [])
    assert.deepEqual(l.slots.map(s => s.family).sort(),
      ['architecture', 'arrival', 'display', 'focal', 'mirror', 'seating', 'workstation'])
    assert.equal(new Set(l.slots.map(s => s.name)).size, 7)
  }
  assert.equal(new Set(all.flatMap(l => l.slots.map(s => s.name))).size, 21)
  assert.deepEqual(all, layouts())
})
// Explore the actual preview movement contract, not a second collision
// approximation. All authored anchors are on this quarter-metre lattice.
// The proof is deliberately limited to authored volumes at the spawn height.
function reachable(m: Manifestation, origin: Vec3): Set<string> {
  const nav = createPrivateNavigation(m)
  assert.ok(nav.canStep(origin, origin), m.id + ': unsafe origin')
  const queue: Vec3[] = [origin]
  const seen = new Set([origin.join(',')])
  for (let i = 0; i < queue.length; i++) {
    const [x, y, z] = queue[i]!
    for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]] as const) {
      const next: Vec3 = [x + dx, y, z + dz]
      const key = next.join(',')
      if (!seen.has(key) && nav.canStep(queue[i]!, next) &&
          nav.canStep(next, queue[i]!)) {
        seen.add(key)
        queue.push(next)
        assert.ok(queue.length <= 10000, m.id + ': unexpected navigation extent')
      }
    }
  }
  return seen
}
test('actual preview movement connects every hub station, arrival and fallback in both directions', () => {
  for (const { manifestation: m } of layouts()) {
    const seen = reachable(m, m.scene.spawn.position)
    const destinations = [...m.anchors, { capability: 'fallback', pose: m.fallback }]
    for (const a of destinations) {
      assert.ok(seen.has(a.pose.position.join(',')), m.id + ': unreachable ' + a.capability)
    }
    // A restart at the fallback must recover the same connected component.
    const fallback = reachable(m, m.fallback.position)
    assert.deepEqual(fallback, seen, m.id + ': fallback component differs')
  }
})
test('hub walking acceptance retains floor-edge, elevation and step limits', () => {
  const m = layouts()[0]!.manifestation
  const nav = createPrivateNavigation(m)
  assert.equal(nav.canStep([1, 0, 2], [1.25, 0, 2]), true)
  assert.equal(nav.canStep([1, 0, 2], [1, 0.25, 2]), false)
  assert.equal(nav.canStep([1, 0, 2], [1.5, 0, 2]), false)
  // The outer edge has no adjoining navigation volume.
  assert.equal(nav.canStep([0.5, 0, 2], [0.25, 0, 2]), false)
})
test('large screens have distinct dimensions, facing and seated viewing positions', () => {
  const all = layouts()
  assert.equal(new Set(all.map(l => l.screen.width)).size, 3)
  for (const { screen, slots } of all) {
    const display = slots.find(s => s.family === 'display')!
    const seat = slots.find(s => s.family === 'seating')!
    const delta = screen.seatedEye.map((v, i) => v - screen.center[i]!)
    const distance = Math.hypot(delta[0]!, delta[2]!)
    assert.ok(distance >= 2 && distance <= 5)
    assert.ok(delta.reduce((sum, v, i) => sum + v * screen.normal[i]!, 0) > 0)
    assert.ok(Math.abs(screen.width / screen.height - 16 / 9) < 1e-9)
    for (const i of [0, 2]) {
      assert.ok(screen.center[i]! >= display.bounds.min[i]! && screen.center[i]! <= display.bounds.max[i]!)
      assert.ok(screen.seatedEye[i]! >= seat.bounds.min[i]! && screen.seatedEye[i]! <= seat.bounds.max[i]!)
    }
  }
})
