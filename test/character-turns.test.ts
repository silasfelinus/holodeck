import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CharacterTurns } from '../apps/room-service/character-turns.ts'
import type { Snapshot, SceneObject } from '../packages/scene-protocol/index.ts'

const object = (id: string, characterId: number): SceneObject => ({ id, kind: 'character', characterId,
  asset: { id: `fixture-${id}`, revision: 1 }, collision: true, interaction: 'inspect',
  transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } })
const room: Snapshot = { schemaVersion: 1, roomId: '11111111-1111-1111-1111-111111111111',
  locationId: 1, name: 'Fixture', revision: 1, parentRevision: null, authoredBy: 1,
  createdAt: '2026-12-16T00:00:00.000Z', access: { ownerId: 1, editors: [], viewers: [2] },
  scene: { spawn: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    environment: { background: '#000000', ambient: 1 }, lights: [], objects: [object('a', 10), object('b', 20)] } }

test('explicit single addressed turn ends; concurrent admission and stale receipts fail', () => {
  const turns = new CharacterTurns(() => 0)
  const receipt = turns.start(room, 'peer', 2, 'a')
  assert.equal(receipt.speaker.characterId, 10)
  assert.equal(receipt.listener, null)
  assert.throws(() => turns.start(room, 'other', 1, 'b'), /already active/)
  assert.equal(turns.complete(room, receipt), null)
  assert.throws(() => turns.complete(room, receipt), /no longer active/)
})

test('explicit two-character exchange alternates at most four single-use receipts', () => {
  const turns = new CharacterTurns(() => 0)
  let receipt = turns.start(room, 'peer', 1, 'a', 'b')
  for (const [step, id] of [[1, 10], [2, 20], [3, 10], [4, 20]]) {
    assert.equal(receipt.step, step)
    assert.equal(receipt.speaker.characterId, id)
    const next = turns.complete(room, receipt)
    assert.throws(() => turns.complete(room, receipt), /no longer active/)
    if (step === 4) assert.equal(next, null)
    else { assert.ok(next); receipt = next }
  }
})

test('rejects unauthorized, unrigged, missing, and duplicate identity targets', () => {
  const turns = new CharacterTurns(() => 0)
  assert.throws(() => turns.start(room, 'peer', 3, 'a'), /access required/)
  assert.throws(() => turns.start(room, 'peer', 1, 'unknown'), /unavailable/)
  assert.throws(() => turns.start(room, 'peer', 1, 'a', 'a'), /distinct/)
  const duplicate = { ...room, scene: { ...room.scene, objects: [object('a', 10), object('b', 10)] } }
  assert.throws(() => turns.start(duplicate, 'peer', 1, 'a', 'b'), /distinct/)
  const unrigged = { ...room, scene: { ...room.scene, objects: [{ ...object('a', 10), asset: null }] } }
  assert.throws(() => turns.start(unrigged, 'peer', 1, 'a'), /unavailable/)
})

test('room revision, revocation, expiry, cancellation and disconnect end exchanges', () => {
  let now = 0
  const turns = new CharacterTurns(() => now)
  let receipt = turns.start(room, 'peer', 2, 'a', 'b')
  assert.equal(turns.cancel(room.roomId, 'other', 2, receipt.sessionId), false)
  assert.throws(() => turns.complete({ ...room, roomId: 'other' }, receipt), /Wrong room/)
  assert.throws(() => turns.complete({ ...room, revision: 2 }, receipt), /room changed/)
  receipt = turns.start(room, 'peer', 2, 'a', 'b')
  assert.throws(() => turns.complete({ ...room, access: { ...room.access, viewers: [] } }, receipt), /room changed/)
  receipt = turns.start(room, 'peer', 2, 'a', 'b')
  now = receipt.expiresAt
  assert.throws(() => turns.complete(room, receipt), /expired/)
  receipt = turns.start(room, 'peer', 2, 'a', 'b')
  assert.equal(turns.cancel(room.roomId, 'peer', 2, receipt.sessionId), true)
  const next = turns.start(room, 'peer', 2, 'a')
  assert.equal(turns.cancel(room.roomId, 'peer', 2, receipt.sessionId), false)
  turns.disconnect('peer')
  assert.throws(() => turns.complete(room, next), /no longer active/)
})

test('receipts are detached; stale receipts cannot mutate the internal exchange', () => {
  const turns = new CharacterTurns(() => 0)
  const receipt = turns.start(room, 'peer', 1, 'a', 'b')
  receipt.speaker.asset.id = 'forged'
  receipt.actorId = 999
  const next = turns.complete(room, receipt)
  assert.ok(next)
  assert.equal(next.actorId, 1)
  assert.equal(next.listener?.asset.id, 'fixture-a')
  turns.invalidateRoom(room.roomId)
  assert.throws(() => turns.complete(room, next), /no longer active/)
})
