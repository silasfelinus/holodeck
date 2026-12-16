import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CharacterRigPlayer } from '../apps/client/src/characterRigPlayer.ts'
import type { SceneObject } from '../packages/scene-protocol/index.ts'

const asset = { id: 'fixture-rig', revision: 2 }
const object: SceneObject = { id: 'npc', kind: 'character', characterId: 42, asset,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }, collision: true, interaction: 'inspect' }
const rig = { schemaVersion: 1, characterId: 42, asset,
  clips: { idle: 'Idle', listen: 'Listen', think: 'Think', speak: 'Speak', walk: 'Walk', gesture: 'Gesture' },
  morphs: { sil: 'Neutral', aa: 'AA', ee: 'EE', ih: 'IH', oh: 'OH', ou: 'OU', mbp: 'MBP', fv: 'FV' } }
const motion = { schemaVersion: 1, characterId: 42, asset, sequence: 1, state: 'speak', durationMs: 1000,
  cues: [{ atMs: 0, viseme: 'aa' }, { atMs: 500, viseme: 'mbp' }] }
function fixture() {
  const clips = Object.values(rig.clips).map(name => ({
    name, starts: [] as boolean[], stops: 0,
    start(loop = false) { this.starts.push(loop) },
    stop() { this.stops++ },
  }))
  const morphs = Object.values(rig.morphs).map(name => ({ name, influence: 0.5 }))
  const active = () => morphs.filter(m => m.influence !== 0).map(m => [m.name, m.influence])
  return { clips, morphs, active }
}

test('binds actual channels, changes clips once and samples exclusive audio-clock mouth shapes', () => {
  const { clips, morphs, active } = fixture()
  const player = new CharacterRigPlayer(object, rig, clips, morphs)
  assert.deepEqual(active(), [['Neutral', 1]])
  assert.equal(player.accept(motion), true)
  player.tick(100, true)
  assert.deepEqual(active(), [['AA', 1]])
  player.tick(600, true)
  assert.deepEqual(active(), [['MBP', 1]])
  assert.deepEqual(clips.find(c => c.name === 'Speak')!.starts, [true])
  player.tick(600, false)
  assert.deepEqual(active(), [['Neutral', 1]])
  assert.deepEqual(clips.find(c => c.name === 'Listen')!.starts, [true])
  player.tick(1000, false)
  assert.deepEqual(clips.find(c => c.name === 'Idle')!.starts, [true, true])
})

test('interruption rejects stale motions, gesture plays once, teardown resets owned channels only', () => {
  const { clips, morphs, active } = fixture()
  const unrelated = { name: 'Blink', influence: 0.4 }
  const player = new CharacterRigPlayer(object, rig, clips, [...morphs, unrelated])
  player.accept(motion)
  player.tick(100, true)
  player.interrupt()
  assert.equal(player.accept(motion), false)
  assert.deepEqual(active(), [['Neutral', 1]])
  assert.equal(player.accept({ ...motion, sequence: 2, state: 'gesture', cues: [] }), true)
  player.tick(50, false)
  player.tick(100, false)
  assert.deepEqual(clips.find(c => c.name === 'Gesture')!.starts, [false])
  assert.equal(player.accept({ ...motion, sequence: 3, state: 'gesture', cues: [] }), true)
  player.tick(0, false)
  assert.deepEqual(clips.find(c => c.name === 'Gesture')!.starts, [false, false])
  player.dispose()
  player.dispose()
  player.tick(0, true)
  assert.equal(player.accept({ ...motion, sequence: 4 }), false)
  assert.deepEqual(active(), [])
  assert.equal(unrelated.influence, 0.4)
})

test('fails closed on missing or ambiguous model channels and wrong asset version before mutation', () => {
  const { clips, morphs } = fixture()
  assert.throws(() => new CharacterRigPlayer(object, rig, clips.slice(1), morphs), /rig clip/)
  assert.throws(() => new CharacterRigPlayer(object, rig, clips, [...morphs, morphs[0]!]), /rig morph/)
  assert.throws(() => new CharacterRigPlayer({ ...object, asset: { ...asset, revision: 3 } }, rig, clips, morphs), /does not match/)
  assert.ok(clips.every(c => c.starts.length === 0 && c.stops === 0))
  assert.ok(morphs.every(m => m.influence === 0.5))
})
