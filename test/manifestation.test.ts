import assert from 'node:assert/strict'
import test from 'node:test'
import { HUB_CAPABILITIES, parseManifestation, authorizeManifestationAssets,
  requireCurrentInstance } from '../packages/scene-protocol/manifestation.ts'
import type { Manifestation, InstanceBinding } from '../packages/scene-protocol/manifestation.ts'
import type { Pose } from '../packages/scene-protocol/index.ts'

const roomId = '00000000-0000-4000-8000-000000000001'
const pose = (x: number, z: number, y = 0): Pose => ({ position: [x, y, z], rotation: [0, 0, 0, 1] })
function fixture(wide = false): Manifestation {
  const offset = wide ? 10 : 0
  return {
    schemaVersion: 1, roomId, id: wide ? 'nexus' : 'cottage', revision: 1,
    styleKit: { id: wide ? 'biotech' : 'storybook', revision: 1 },
    scene: {
      spawn: pose(offset + 1, 1), environment: { background: '#112233', ambient: 0.7 },
      lights: [], objects: [{
        id: 'display', kind: 'prop', characterId: null, asset: { id: 'display-v1', revision: 1 },
        transform: { ...pose(offset + 3, 3), scale: [1, 1, 1] },
        collision: true, interaction: 'inspect',
      }],
    },
    navigation: [{ min: [offset, 0, 0], max: [offset + (wide ? 12 : 5), 3, 5] }],
    obstacles: [{ min: [offset + 2.6, 0, 2.6], max: [offset + 3.4, 2, 3.4] }],
    fallback: pose(offset + 1, 2),
    anchors: HUB_CAPABILITIES.map((capability, i) => ({
      capability, pose: pose(offset + 1 + i % 4 * 0.8, i < 4 ? 1 : 4),
    })),
  }
}
test('different floor plans preserve room identity and semantic capabilities, not coordinates', () => {
  const a = parseManifestation(fixture())
  const b = parseManifestation(fixture(true))
  assert.equal(a.roomId, b.roomId)
  assert.deepEqual(a.anchors.map(x => x.capability), b.anchors.map(x => x.capability))
  assert.notDeepEqual(a.anchors.map(x => x.pose), b.anchors.map(x => x.pose))
  assert.notDeepEqual(a.navigation, b.navigation)
})
test('reject missing, duplicate and unknown capabilities', () => {
  const a = fixture()
  a.anchors.pop()
  assert.throws(() => parseManifestation(a), /exactly one/)
  const b = fixture()
  b.anchors[1] = b.anchors[0]!
  assert.throws(() => parseManifestation(b), /exactly one/)
  assert.throws(() => parseManifestation({
    ...fixture(), anchors: [{ capability: 'arbitrary-command', pose: pose(1, 1) }],
  }), /Unknown semantic/)
})
test('reject unsafe spawn, fallback, anchor, inverted geometry and unknown fields', () => {
  const a = fixture()
  a.scene.spawn = pose(3, 3)
  assert.throws(() => parseManifestation(a), /clearance/)
  const b = fixture()
  b.fallback = pose(0.1, 1)
  assert.throws(() => parseManifestation(b), /clearance/)
  const c = fixture()
  c.anchors[0]!.pose = pose(1, 1, 0.5)
  assert.throws(() => parseManifestation(c), /clearance/)
  assert.throws(() => parseManifestation({ ...fixture(), navigation: [{ min: [2, 0, 0], max: [1, 3, 5] }] }), /bounds/)
  assert.throws(() => parseManifestation({ ...fixture(), executable: 'no' }), /unknown manifestation/)
})
test('catalog references are revision-bound and must be authorized', async () => {
  const a = fixture()
  await assert.rejects(authorizeManifestationAssets(a, async () => false), /not authorized/)
  const refs: unknown[] = []
  await authorizeManifestationAssets(a, async ref => { refs.push(ref); return true })
  assert.deepEqual(refs, [{ id: 'display-v1', revision: 1 }])
  a.scene.objects[0]!.asset = { id: '../bad', revision: 1 }
  assert.throws(() => parseManifestation(a), /identifier/)
})
test('reconnect requires same authorized instance, room revision and manifestation revision', () => {
  const binding: InstanceBinding = { roomId, instanceId: 'room-instance', roomRevision: 3,
    manifestationId: 'cottage', manifestationRevision: 1 }
  requireCurrentInstance(binding, { ...binding }, fixture())
  for (const mismatch of [
    { instanceId: 'other' }, { roomRevision: 2 }, { manifestationId: 'nexus' },
    { manifestationRevision: 2 },
  ]) assert.throws(() => requireCurrentInstance(binding, { ...binding, ...mismatch }, fixture()), /changed/)
  assert.throws(() => requireCurrentInstance(binding, binding, fixture(true)), /changed/)
  assert.throws(() => requireCurrentInstance(binding, binding, { ...fixture(), revision: 2 }), /changed/)
})
