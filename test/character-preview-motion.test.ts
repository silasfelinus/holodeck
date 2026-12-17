import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planPreviewMotion, advancePreviewMotion, PREVIEW_MOTION_MS } from '../apps/client/src/characterPreviewMotion.ts'
import type { SceneObject, Snapshot, Vec3 } from '../packages/scene-protocol/index.ts'

function snapshot(revision: number, position: Vec3): Snapshot {
  return { roomId: 'room', locationId: 1, revision, parentRevision: revision - 1,
    scene: { objects: [{ id: 'npc', kind: 'character', characterId: 5, asset: null,
      collision: true, interaction: 'move', transform: { position, rotation: [0, 0, 0, 1], scale: [1, 1, 1] } }] },
  } as unknown as Snapshot
}
const npc = (s: Snapshot): SceneObject => s.scene.objects[0]!
test('confirmed small revisions ease only visual position, never mutate snapshots', () => {
  const before = snapshot(1, [0, 1, 0]), after = snapshot(2, [1, 1, 0])
  const motion = planPreviewMotion(before, after, npc(after), [0, 1, 0])
  assert.ok(motion)
  assert.deepEqual(advancePreviewMotion(motion, 0), { position: [0, 1, 0], active: true })
  assert.deepEqual(advancePreviewMotion(motion, PREVIEW_MOTION_MS / 2), { position: [0.5, 1, 0], active: true })
  assert.deepEqual(advancePreviewMotion(motion, PREVIEW_MOTION_MS), { position: [1, 1, 0], active: false })
  assert.deepEqual(npc(before).transform.position, [0, 1, 0])
  assert.deepEqual(npc(after).transform.position, [1, 1, 0])
})
test('replacements, discontinuities, vertical steps and excessive lag snap', () => {
  const before = snapshot(1, [0, 1, 0])
  const next = snapshot(2, [0.5, 1, 0])
  assert.equal(planPreviewMotion(null, next, npc(next), [0, 1, 0]), null)
  assert.equal(planPreviewMotion(before, next, npc(next), [-1, 1, 0]), null)
  for (const change of [
    (s: Snapshot) => { s.roomId = 'other' },
    (s: Snapshot) => { s.revision = 3 },
    (s: Snapshot) => { s.parentRevision = 0 },
    (s: Snapshot) => { npc(s).characterId = 6 },
    (s: Snapshot) => { npc(s).transform.scale = [2, 2, 2] },
    (s: Snapshot) => { npc(s).asset = { id: 'different', revision: 1 } },
    (s: Snapshot) => { npc(s).collision = false },
    (s: Snapshot) => { npc(s).transform.position = [0.5, 2, 0] },
    (s: Snapshot) => { npc(s).transform.position = [1.1, 1, 0] },
  ]) {
    const changed = structuredClone(next); change(changed)
    assert.equal(planPreviewMotion(before, changed, npc(changed), [0, 1, 0]), null)
  }
})
test('interrupted movement remains bounded and invalid clocks finish immediately', () => {
  const previous = snapshot(2, [0.5, 1, 0]), next = snapshot(3, [0.8, 1, 0])
  const motion = planPreviewMotion(previous, next, npc(next), [0.3, 1, 0])
  assert.ok(motion)
  assert.deepEqual(advancePreviewMotion(motion, 0).position, [0.3, 1, 0])
  assert.deepEqual(advancePreviewMotion(motion, NaN), { position: [0.8, 1, 0], active: false })
})
