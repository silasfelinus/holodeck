import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bindCharacterRig, CharacterAnimator, parseCharacterMotion, parseCharacterRig } from '../packages/scene-protocol/character.ts'
import type { SceneObject } from '../packages/scene-protocol/index.ts'

// Synthetic IDs only. No named character is assigned an invented catalog ID.
const asset = { id: 'fixture-rig', revision: 2 }
const object: SceneObject = { id: 'fixture-character', kind: 'character', characterId: 42, asset,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }, collision: true, interaction: 'inspect' }
const rig = { schemaVersion: 1, characterId: 42, asset,
  clips: { idle: 'Idle', listen: 'Listen', think: 'Think', speak: 'Speak', walk: 'Walk', gesture: 'Gesture' },
  morphs: { sil: 'Neutral', aa: 'AA', ee: 'EE', ih: 'IH', oh: 'OH', ou: 'OU', mbp: 'MBP', fv: 'FV' } }
const motion = { schemaVersion: 1, characterId: 42, asset, sequence: 1, state: 'speak', durationMs: 1200,
  cues: [{ atMs: 100, viseme: 'aa' }, { atMs: 500, viseme: 'mbp' }, { atMs: 900, viseme: 'sil' }] }

test('binds exact authorized character and asset revision, no fallback', () => {
  assert.deepEqual(bindCharacterRig(object, rig), rig)
  for (const changed of [{ ...object, characterId: 43 }, { ...object, asset: null },
    { ...object, asset: { ...asset, revision: 3 } }, { ...object, kind: 'prop' as const }]) {
    assert.throws(() => bindCharacterRig(changed, rig), /does not match/)
  }
  assert.throws(() => parseCharacterRig({ ...rig, url: 'https://example.test/model.glb' }))
  assert.throws(() => parseCharacterRig({ ...rig, morphs: { ...rig.morphs, aa: 'Neutral' } }))
})

test('samples finite audio-clock visemes and interruption without stale replay', () => {
  const animator = new CharacterAnimator(object, rig)
  assert.equal(animator.sample(0, false).state, 'idle')
  assert.equal(animator.accept(motion), true)
  assert.deepEqual(animator.sample(150, true), { state: 'speak', clip: 'Speak', morph: 'AA' })
  assert.equal(animator.sample(600, true).morph, 'MBP')
  assert.deepEqual(animator.sample(600, false), { state: 'listen', clip: 'Listen', morph: 'Neutral' })
  assert.equal(animator.sample(1200, true).state, 'idle')
  animator.interrupt()
  assert.equal(animator.accept(motion), false)
  assert.equal(animator.sample(150, true).morph, 'Neutral')
  assert.equal(animator.accept({ ...motion, sequence: 2, state: 'walk', cues: [] }), true)
  assert.equal(animator.sample(1, false).clip, 'Walk')
  assert.throws(() => animator.accept({ ...motion, sequence: 3, characterId: 99 }), /different rig/)
})

test('rejects unordered, oversized, unknown and non-speaking cues', () => {
  for (const value of [{ ...motion, durationMs: 60001 }, { ...motion, state: 'walk' },
    { ...motion, cues: [{ atMs: 1200, viseme: 'aa' }] },
    { ...motion, cues: [{ atMs: 5, viseme: 'aa' }, { atMs: 5, viseme: 'ee' }] },
    { ...motion, cues: [{ atMs: 0, viseme: 'unknown' }] },
    { ...motion, cues: Array.from({ length: 901 }, (_, atMs) => ({ atMs, viseme: 'aa' })) },
    { ...motion, sequence: 0 }, { ...motion, command: 'run script' }]) {
    assert.throws(() => parseCharacterMotion(value))
  }
  const animator = new CharacterAnimator(object, rig)
  assert.throws(() => animator.sample(NaN, true))
})
