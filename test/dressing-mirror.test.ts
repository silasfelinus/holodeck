import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyForViewer, mirrorRefresh, WARDROBE_MIRROR } from '../apps/client/src/hubWardrobeLayout.ts'
import { HUB_SPAWN } from '../apps/client/src/launchHubLayout.ts'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b)

test('your reflected body stands under your head, faces your way and meets your eyes', () => {
  const pose = bodyForViewer([1, 1.704, 2], [0, 0, 1], 1.704)
  close(pose.yaw, 0); close(pose.pitch, 0); close(pose.scale, 1)
  close(pose.position[0], 1); close(pose.position[1], 0); close(pose.position[2], 2 - .11)
  const turned = bodyForViewer([0, 1.704, 0], [1, 0, 0], 1.704)
  close(turned.yaw, Math.PI / 2)
  close(turned.position[0], -.11)
  // Looking down tips the head down (Babylon's positive pitch).
  assert.ok(bodyForViewer([0, 1.7, 0], [0, -.5, Math.sqrt(.75)], 1.704).pitch > .5)
  // Seated or tall players stay in a believable range.
  assert.equal(bodyForViewer([0, 1.1, 0], [0, 0, 1], 1.704).scale, .85)
  assert.equal(bodyForViewer([0, 2.4, 0], [0, 0, 1], 1.704).scale, 1.2)
})

test('the mirror redraws every frame up close, less across the hall, never behind or turned away', () => {
  const [x, y, z] = WARDROBE_MIRROR.position
  assert.equal(mirrorRefresh([x, y, z - 1.5], [0, 0, 1]), 1)
  const spawn = HUB_SPAWN.position
  assert.equal(mirrorRefresh(spawn, [0, 0, 1]), 3)
  assert.equal(mirrorRefresh(spawn, [0, 0, -1]), 0)
  assert.equal(mirrorRefresh([x, y, z + 1], [0, 0, -1]), 0)
  assert.equal(mirrorRefresh([x, y, z - 12], [0, 0, 1]), 0)
})
