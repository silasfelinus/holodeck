import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRoomEditor } from '../packages/room-editor/index.ts'
import { parseSnapshot } from '../packages/scene-protocol/index.ts'
import type { Reference, SceneObject, Snapshot } from '../packages/scene-protocol/index.ts'

function prop(id = 'orb'): SceneObject {
  return { id, kind: 'prop', asset: { id: 'fixture-orb', revision: 1 },
    characterId: null, transform: { position: [0, 1, 2], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
    collision: true, interaction: 'move' }
}
function fixture(): Snapshot {
  return parseSnapshot({ schemaVersion: 1, roomId: 'b9d1ce24-2894-4fb7-a527-858a63c613fc',
    locationId: 42, name: 'Fixture', revision: 1, parentRevision: null, authoredBy: 1,
    createdAt: '2026-12-17T20:00:00.000Z', access: { ownerId: 1, editors: [2], viewers: [3] },
    scene: { spawn: { position: [0, 1.6, 0], rotation: [0, 0, 0, 1] },
      environment: { background: '#123456', ambient: 0.5 }, lights: [], objects: [] } })
}
const allow = (_ref: Reference) => true
test('isolated prop and character placement, collision checks, scoped undo and redo', () => {
  const s = fixture(), e = createRoomEditor(s, 2, allow)
  e.place(prop())
  assert.equal(e.view().selected, 'orb')
  const npc: SceneObject = { ...prop('npc'), kind: 'character', asset: null, characterId: 7,
    transform: { ...prop().transform, position: [5, 1, 2] } }
  e.place(npc)
  assert.throws(() => e.move('npc', [0, 1, 2]), /overlap/i)
  assert.throws(() => e.place(prop('overlap')), /overlap/i)
  e.move('npc', [6, 1, 2])
  e.remove('orb')
  assert.equal(e.view().draft.scene.objects.length, 1)
  assert.ok(e.undo())
  assert.equal(e.view().draft.scene.objects.length, 2)
  assert.ok(e.undo())
  assert.deepEqual(e.view().draft.scene.objects[1]!.transform.position, [5, 1, 2])
  assert.ok(e.redo())
  assert.deepEqual(e.view().draft.scene.objects[1]!.transform.position, [6, 1, 2])
  e.rename('New draft')
  assert.equal(e.view().canRedo, false)
  assert.equal(s.scene.objects.length, 0)
  assert.equal(s.name, 'Fixture')
})
test('schema and reference failures do not mutate the working draft', () => {
  const e = createRoomEditor(fixture(), 1, ref => ref.kind !== 'character')
  e.place(prop())
  const before = e.view()
  assert.throws(() => e.place(prop()), /Duplicate/)
  assert.throws(() => e.move('orb', [Infinity, 0, 0]), /Invalid/)
  assert.throws(() => e.setEnvironment({ background: 'url(x)', ambient: 0.5 }))
  assert.throws(() => e.place({ ...prop('npc'), kind: 'character', asset: null, characterId: 7,
    collision: false }), /authorized/)
  assert.deepEqual(e.view(), before)
  const copy = e.view()
  copy.draft.scene.objects.length = 0
  assert.equal(e.view().draft.scene.objects.length, 1)
})
test('membership is owner-only and revocation closes the local editor', () => {
  const s = fixture()
  assert.throws(() => createRoomEditor(s, 3, allow), /Editor/)
  const e = createRoomEditor(s, 2, allow)
  assert.throws(() => e.setAccess({ ownerId: 1, editors: [2, 4], viewers: [] }), /owner/)
  const owner = createRoomEditor(s, 1, allow)
  assert.throws(() => owner.setAccess({ ownerId: 2, editors: [], viewers: [] }), /owner/)
  assert.throws(() => e.observe({ ...s, revision: 2, parentRevision: 1,
    access: { ownerId: 1, editors: [], viewers: [2] } }), /Editor/)
  assert.throws(() => e.view(), /closed/)
})
test('commit receipt must match pending edit and next revision', () => {
  const s = fixture(), e = createRoomEditor(s, 2, allow)
  e.rename('Edited')
  const edit = e.prepareCommit()
  assert.equal(edit.baseRevision, 1)
  assert.throws(() => e.undo(), /revision/)
  e.acceptCommit({ ...s, name: edit.name, access: edit.access, scene: edit.scene,
    revision: 2, parentRevision: 1, authoredBy: 2 })
  assert.equal(e.view().revision, 2)
  assert.equal(e.view().dirty, false)
  assert.equal(e.view().canUndo, false)
  e.rename('Next')
  e.prepareCommit()
  assert.throws(() => e.acceptCommit({ ...s, revision: 3, parentRevision: 2, authoredBy: 2 }), /receipt/)
  assert.equal(e.view().conflict, true)
})
test('external revision and ambiguous write require explicit discard and fresh reload', () => {
  const s = fixture(), e = createRoomEditor(s, 1, allow)
  e.rename('Local')
  const newer = { ...s, revision: 2, parentRevision: 1, name: 'Other editor' }
  e.observe(newer)
  assert.equal(e.view().draft.name, 'Local')
  assert.throws(() => e.prepareCommit(), /revision/)
  assert.throws(() => e.reload(s), /Stale/)
  e.reload(newer)
  assert.equal(e.view().draft.name, 'Other editor')
  assert.equal(e.view().canUndo, false)
  e.rename('Local again')
  e.prepareCommit()
  e.rejectCommit()
  assert.throws(() => e.prepareCommit(), /revision/)
  e.reload(newer)
  assert.equal(e.view().dirty, false)
})
test('bounded history and fresh catalog denial', () => {
  let allowed = true
  const e = createRoomEditor(fixture(), 1, () => allowed)
  for (let i = 0; i < 40; i++) e.rename('Draft ' + i)
  let count = 0
  while (e.undo()) count++
  assert.equal(count, 32)
  allowed = false
  assert.throws(() => e.view(), /authorized/)
  allowed = true
  assert.throws(() => e.view(), /closed/)
})
