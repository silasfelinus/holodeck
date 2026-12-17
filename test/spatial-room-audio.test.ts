import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roomSpeakerPosition, spatialRoomMix } from '../apps/client/src/spatialRoomAudio.ts'
import type { Pose } from '../packages/scene-protocol/index.ts'
const pose: Pose = { position: [0, 1.6, 0], rotation: [0, 0, 0, 1] }
test('speaker is room-relative and follows spawn orientation', () => {
  assert.deepEqual(roomSpeakerPosition(pose), [0, 1.6, -4])
  const turned: Pose = { position: [3, 2, 5], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }
  const position = roomSpeakerPosition(turned)
  assert.ok(Math.abs(position[0] + 1) < 0.001)
  assert.ok(Math.abs(position[2] - 5) < 0.001)
})
test('spatial audio attenuates distance and pans with head orientation; stereo bypass is neutral', () => {
  assert.deepEqual(spatialRoomMix(pose, [1, 1.6, 0], true), { attenuation: 1, pan: 1 })
  assert.deepEqual(spatialRoomMix(pose, [-20, 1.6, 0], true), { attenuation: 0, pan: -1 })
  assert.deepEqual(spatialRoomMix(pose, [-20, 1.6, 0], false), { attenuation: 1, pan: 0 })
  assert.deepEqual(spatialRoomMix(null, null, true), { attenuation: 1, pan: 0 })
})
