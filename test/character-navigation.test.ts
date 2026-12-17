import assert from 'node:assert/strict'
import { test } from 'node:test'
import { characterStep } from '../packages/scene-protocol/character-navigation.ts'
import type { SceneObject, Snapshot } from '../packages/scene-protocol/index.ts'
const actor: SceneObject = { id: 'npc', kind: 'character', characterId: 9, asset: null,
  transform: { position: [0, 0.8, 0], rotation: [0, 0, 0, 1], scale: [0.1, 0.1, 0.1] },
  collision: true, interaction: 'move' }
const room = (objects: SceneObject[] = [actor]): Snapshot => ({
  schemaVersion: 1, roomId: '13d1ce24-2894-4fb7-a527-858a63c613fc', locationId: 42, name: 'Test',
  access: { ownerId: 1, editors: [2], viewers: [3] },
  scene: { spawn: { position: [0, 1.6, 0], rotation: [0, 0, 0, 1] },
    environment: { background: '#123456', ambient: 0.5 }, lights: [], objects },
  revision: 1, parentRevision: null, authoredBy: 1, createdAt: '2026-12-17T00:00:00Z',
})
test('explicit authorized horizontal step faces direction and preserves authored input', () => {
  const snapshot = room()
  const result = characterStep(snapshot, 2, 'npc', [0, 0.8, -1])
  assert.deepEqual(result.position, [0, 0.8, -1])
  assert.ok(Math.abs(result.rotation[1]) < 1e-9)
  assert.equal(result.rotation[3], 1)
  assert.deepEqual(snapshot.scene.objects[0]?.transform.position, [0, 0.8, 0])
  assert.throws(() => characterStep(snapshot, 3, 'npc', [0, 0.8, -1]))
  for (const p of [[0, 0.9, -0.5], [0, 0.8, -1.1], [0, 0.8, 0]])
    assert.throws(() => characterStep(snapshot, 1, 'npc', p))
  assert.throws(() => characterStep(room([{ ...actor, collision: false }]), 1, 'npc', [0, 0.8, -1]))
})
test('swept collision rejects tunneling past an obstacle even with clear endpoints', () => {
  const obstacle: SceneObject = { ...actor, id: 'obstacle', kind: 'prop', characterId: null, interaction: 'none',
    transform: { ...actor.transform, position: [0, 0.8, -0.5] } }
  assert.throws(() => characterStep(room([actor, obstacle]), 1, 'npc', [0, 0.8, -1]), /crosses/)
  assert.deepEqual(characterStep(room([actor, obstacle]), 1, 'npc', [1, 0.8, 0]).position, [1, 0.8, 0])
})
