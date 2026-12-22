import assert from 'node:assert/strict'
import test from 'node:test'
import { openUnrealBridge, stageUnrealBridge, toUnrealTransform, fromUnrealTransform } from '../packages/scene-protocol/unreal-bridge.ts'
import type { Snapshot, Transform } from '../packages/scene-protocol/index.ts'
import { HUB_CAPABILITIES } from '../packages/scene-protocol/manifestation.ts'
import type { Manifestation } from '../packages/scene-protocol/manifestation.ts'

const pose = { position: [1, 0, 2], rotation: [0, 0, 0, 1] } as const
function cinema(): Snapshot {
  return {
    schemaVersion: 1, roomId: '00000000-0000-4000-8000-000000000001',
    locationId: 42, name: 'Cinema fixture', access: { ownerId: 1, editors: [], viewers: [] },
    revision: 1, parentRevision: null, authoredBy: 1, createdAt: '2026-12-21T00:00:00.000Z',
    scene: {
      spawn: structuredClone(pose) as unknown as Snapshot['scene']['spawn'],
      environment: { background: '#112233', ambient: 0.6 }, lights: [],
      objects: ['seat', 'screen'].map((id, i) => ({
        id, kind: 'prop', characterId: null, asset: { id: id + '-asset', revision: 2 },
        collision: true, interaction: 'inspect',
        transform: { position: [2.1234567 + i, 1, 3], rotation: [0, 0, 0, 1], scale: [1, 2, 3] },
      })),
    },
  }
}
test('UE basis and quaternion mapping are reversible, including nonuniform scale', () => {
  const t: Transform = { position: [1, 2, 3], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], scale: [1, 2, 3] }
  const ue = toUnrealTransform(t)
  assert.deepEqual(ue.position, [-300, 100, 200])
  assert.equal(ue.rotation[2], -Math.SQRT1_2)
  assert.deepEqual(ue.scale, [3, 1, 2])
  const back = fromUnrealTransform(ue)
  for (const key of ['position', 'rotation', 'scale'] as const) {
    back[key].forEach((n, i) => assert.ok(Math.abs(n - t[key][i]!) < 1e-12))
  }
})
test('three re-pulls preserve identity, assets, world transforms and opaque attachment metadata', () => {
  const s = cinema()
  const sidecar = [{ entityId: 'screen', parentId: 'seat', opaque: { unsupported: ['material', { v: 4 }] } }]
  for (let i = 0; i < 3; i++) {
    const edit = JSON.parse(JSON.stringify(openUnrealBridge(s, null, sidecar)))
    const staged = stageUnrealBridge(edit, s)
    assert.deepEqual(staged.diff, { added: [], removed: [], changed: [] })
    assert.deepEqual(staged.revision!.scene, s.scene)
    assert.deepEqual(staged.attachments, sidecar)
  }
})
test('manifestation AABBs and semantic screen/exit anchors survive coordinate conversion', () => {
  const s = cinema()
  const m: Manifestation = {
    schemaVersion: 1, roomId: s.roomId, id: 'cinema', revision: 1,
    styleKit: { id: 'cinema-style', revision: 1 }, scene: s.scene,
    navigation: [{ min: [0, 0, 0], max: [10, 4, 10] }], obstacles: [],
    fallback: s.scene.spawn, anchors: HUB_CAPABILITIES.map(capability => ({ capability, pose: s.scene.spawn })),
  }
  const edit = openUnrealBridge(s, m)
  assert.equal(edit.level.variant!.navigation[0]!.min[0], -1000)
  const staged = stageUnrealBridge(edit, s, m)
  assert.deepEqual(staged.manifestation, { ...m, revision: 2 })
  assert.equal(staged.revision, null)
})
test('changed/deleted props diff, stale base and invalid hierarchy fail closed', () => {
  const s = cinema()
  const edit = openUnrealBridge(s)
  edit.level.scene.objects[0]!.transform.position[0] -= 100
  edit.level.scene.objects.pop()
  assert.deepEqual(stageUnrealBridge(edit, s).diff, { added: [], removed: ['screen'], changed: ['seat'] })
  assert.throws(() => stageUnrealBridge(edit, { ...s, revision: 2, parentRevision: 1 }), /base revision changed/)
  assert.throws(() => stageUnrealBridge(edit, { ...s, name: 'Changed' }), /base revision changed/)
  const cyclic = [{ entityId: 'screen', parentId: 'seat', opaque: null }, { entityId: 'seat', parentId: 'screen', opaque: null }]
  assert.throws(() => openUnrealBridge(s, null, cyclic), /cycle/)
  edit.level.scene.objects[0]!.transform.position[0] = '100' as unknown as number
  assert.throws(() => stageUnrealBridge(edit, s), /transform components/)
})
