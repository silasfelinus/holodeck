import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boundedCharacterStep, MAX_WALK_STEPS, nextWalkStep, nextFollowStep } from '../apps/client/src/characterStepTarget.ts'

test('cardinal and near diagonal steps preserve target and source elevation', () => {
  assert.deepEqual(boundedCharacterStep([0, 0.8, 0], [1, 9, 0]), [1, 0.8, 0])
  assert.deepEqual(boundedCharacterStep([1, 2, 3], [1.4, 0, 3.4]), [1.4, 2, 3.4])
})
test('distant floor picks become a single bounded horizontal step', () => {
  const result = boundedCharacterStep([0, 0.8, 0], [30, 0, -40])
  assert.ok(result)
  assert.equal(result[1], 0.8)
  assert.ok(Math.abs(Math.hypot(result[0], result[2]) - 0.999) < 1e-9)
  assert.ok(result[0] > 0 && result[2] < 0)
})
test('invalid and stationary requests produce no step', () => {
  assert.equal(boundedCharacterStep([0, 0, 0], [0, 8, 0]), null)
  assert.equal(boundedCharacterStep([0, 0, 0], [NaN, 0, 1]), null)
  assert.equal(boundedCharacterStep([Infinity, 0, 0], [0, 0, 1]), null)
})

test('walk plans advance only through valid current character snapshots, then stop', () => {
  const snapshot = {
    scene: { objects: [{ id: 'npc', kind: 'character', characterId: 1, interaction: 'move',
      collision: true, transform: { position: [0, 0.8, 0] } }] },
  } as unknown as import('../packages/scene-protocol/index.ts').Snapshot
  const target: [number, number, number] = [1.75, 0.8, 0]
  const first = nextWalkStep(snapshot, 'npc', target, MAX_WALK_STEPS)
  assert.deepEqual(first, { kind: 'step', position: [0.999, 0.8, 0] })
  assert.equal(nextWalkStep(snapshot, 'npc', target, 0).kind, 'limit')
  assert.equal(nextWalkStep(snapshot, 'missing', target, 8).kind, 'invalid')
  assert.equal(nextWalkStep(snapshot, 'npc', [1, 0.9, 0], 8).kind, 'invalid')
  if (first.kind !== 'step') throw Error('Expected first step')
  snapshot.scene.objects[0].transform.position = first.position
  const second = nextWalkStep(snapshot, 'npc', target, 7)
  assert.deepEqual(second, { kind: 'step', position: target })
  snapshot.scene.objects[0].transform.position = target
  assert.equal(nextWalkStep(snapshot, 'npc', target, 0).kind, 'arrived')
  snapshot.scene.objects[0].collision = false
  assert.equal(nextWalkStep(snapshot, 'npc', target, 8).kind, 'invalid')
})

test('follow uses current local position, keeps separation and never exceeds the step budget', () => {
  const object = { id: 'npc', kind: 'character', characterId: 1, interaction: 'move',
    collision: true, transform: { position: [0, 0.8, 0], scale: [1, 1, 1] } }
  const snapshot = { scene: { objects: [object] } } as unknown as import('../packages/scene-protocol/index.ts').Snapshot
  const first = nextFollowStep(snapshot, 'npc', [4, 1.65, 0], 8)
  assert.equal(first.kind, 'step')
  if (first.kind !== 'step') throw Error('Expected step')
  assert.ok(first.position[0] > 0.99 && first.position[0] <= 1)
  assert.equal(first.position[1], 0.8)
  assert.equal(first.position[2], 0)
  object.transform.position = first.position
  const changed = nextFollowStep(snapshot, 'npc', [1, 1.65, 5], 7)
  assert.equal(changed.kind, 'step')
  if (changed.kind !== 'step') throw Error('Expected changed step')
  assert.ok(changed.position[2] > 0)
  assert.equal(nextFollowStep(snapshot, 'npc', [1.1, 1.65, 0], 7).kind, 'arrived')
  assert.equal(nextFollowStep(snapshot, 'npc', [8, 1.65, 0], 0).kind, 'limit')
  assert.equal(nextFollowStep(snapshot, 'npc', null, 8).kind, 'invalid')
  assert.equal(nextFollowStep(snapshot, 'npc', [NaN, 1.65, 0], 8).kind, 'invalid')
  object.transform.scale = [3, 3, 3]
  assert.equal(nextFollowStep(snapshot, 'npc', [5, 1.65, 0], 8).kind, 'arrived')
})
