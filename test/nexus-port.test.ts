import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
import { HUB_CAPABILITIES, parseManifestation } from '../packages/scene-protocol/manifestation.ts'
import type { Manifestation } from '../packages/scene-protocol/manifestation.ts'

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
// Conservative floor-grid proof: a 0.7 m wide, 1.8 m high envelope must
// remain inside a single authored navigation volume and outside all obstacles.
// Adjacent grid points are checked at their midpoint too; not a mesh/navmesh proof.
function clear(m: Manifestation, x: number, z: number): boolean {
  return m.navigation.some(b => b.min[1] === 0 && b.max[1] >= 1.8 &&
    x - 0.35 >= b.min[0] && x + 0.35 <= b.max[0] &&
    z - 0.35 >= b.min[2] && z + 0.35 <= b.max[2]) &&
    !m.obstacles.some(b => b.min[1] < 1.8 && b.max[1] > 0 &&
      x - 0.35 < b.max[0] && x + 0.35 > b.min[0] &&
      z - 0.35 < b.max[2] && z + 0.35 > b.min[2])
}
function reachable(m: Manifestation): Set<string> {
  const [x, , z] = m.scene.spawn.position
  const queue = [[x, z]]
  const seen = new Set([x + ',' + z])
  for (let i = 0; i < queue.length; i++) {
    const [a, b] = queue[i]!
    for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
      const next = [a! + dx!, b! + dz!]
      const key = next.join(',')
      if (!seen.has(key) && clear(m, next[0]!, next[1]!) &&
          clear(m, a! + dx! / 2, b! + dz! / 2)) {
        seen.add(key)
        queue.push(next)
      }
    }
  }
  return seen
}
test('arrival can reach every primary station and fallback on the authored floor grid', () => {
  for (const { manifestation: m } of layouts()) {
    const seen = reachable(m)
    for (const a of [...m.anchors, { capability: 'fallback', pose: m.fallback }]) {
      const [x, , z] = a.pose.position
      assert.ok(seen.has(x + ',' + z), m.id + ': unreachable ' + a.capability)
    }
  }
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
