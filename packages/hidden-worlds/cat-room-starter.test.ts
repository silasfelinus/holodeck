import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAT_ARRIVAL, CAT_ROOM, CAT_ROAM_SECONDS, CAT_SOFA, catRoomRoam, inCatRoom } from './cat-room-starter.ts'

test('starter arrival and a complete roaming loop stay in bounds and clear the couch', () => {
  assert.ok(inCatRoom(CAT_ARRIVAL.position[0], CAT_ARRIVAL.position[2]))
  const motions = new Set<string>()
  for (let t = 0; t < CAT_ROAM_SECONDS; t += .02) {
    const { position: [x,y,z], yaw, motion } = catRoomRoam(t)
    motions.add(motion)
    assert.equal(y, 0)
    assert.ok(Number.isFinite(yaw))
    assert.ok(inCatRoom(x,z))
    assert.ok(Math.abs(x-CAT_SOFA.x) > CAT_SOFA.width/2 + .23 ||
      Math.abs(z-CAT_ROOM.center[2]-CAT_SOFA.z) > CAT_SOFA.depth/2 + .23)
  }
  assert.deepEqual([...motions], ['idle','run'])
  assert.deepEqual(catRoomRoam(0), catRoomRoam(CAT_ROAM_SECONDS))
  assert.deepEqual(catRoomRoam(Number.NaN), catRoomRoam(0))
})
