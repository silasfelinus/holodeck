import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JUKEBOX_BUTTONS, JUKEBOX_COLORS, JUKEBOX_DISPLAY, JUKEBOX_PARTS, jukeboxActionAt, jukeboxPose, jukeboxSpeaker } from '../apps/client/src/jukeboxLayout.ts'
import { posterWallPose } from '../apps/client/src/posterWallLayout.ts'

const spawn = { position: [0, 1.6, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }

test('each display button answers at its centre, is at least 14 cm, and the gaps answer nothing', () => {
  for (const [action, rect] of Object.entries(JUKEBOX_BUTTONS)) {
    assert.equal(jukeboxActionAt(rect.x + rect.width / 2, rect.y + rect.height / 2), action)
    assert.ok(rect.x >= 0 && rect.x + rect.width <= JUKEBOX_DISPLAY.width && rect.y + rect.height <= JUKEBOX_DISPLAY.height)
    assert.ok(Math.min(rect.width, rect.height) / JUKEBOX_DISPLAY.width * JUKEBOX_DISPLAY.metres[0] >= 0.14)
  }
  assert.equal(jukeboxActionAt(400, 100), null)
  assert.equal(jukeboxActionAt(208, 370), null)
})

test('the cabinet stands on the floor, is a handful of simple parts and its display is at standing height', () => {
  assert.ok(JUKEBOX_PARTS.length <= 10)
  assert.ok(new Set(JUKEBOX_PARTS.map(part => part.material)).size <= Object.keys(JUKEBOX_COLORS).length)
  const lowest = Math.min(...JUKEBOX_PARTS.filter(part => part.shape === 'box').map(part => part.position[1] - part.size[1] / 2))
  assert.ok(Math.abs(lowest) < 1e-9)
  assert.ok(JUKEBOX_DISPLAY.centre > 1.1 && JUKEBOX_DISPLAY.centre < 1.6)
})

test('it stands on the floor to the left of the entrance, facing it, clear of the docked poster wall', () => {
  const pose = jukeboxPose(spawn)
  assert.ok(pose.position[0] < -2.5 && Math.abs(pose.position[1]) < 1e-9 && pose.position[2] < -2 && pose.position[2] > -4)
  const [x, y, z, w] = pose.rotation
  // Its front (local -z in the client, +z here) leans back toward the entrance: +x and +z.
  const facing = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
  assert.ok(facing[0]! > 0.5 && facing[2]! > 0.5, JSON.stringify(facing))
  const wall = posterWallPose(spawn, true)
  assert.ok(wall.position[0] - pose.position[0] > 5, 'opposite sides of the room')
  const speaker = jukeboxSpeaker(spawn)
  assert.ok(Math.abs(speaker[0] - pose.position[0]) < 1e-9 && Math.abs(speaker[1] - 1) < 1e-9)
})
