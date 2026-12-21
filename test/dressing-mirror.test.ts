import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyForViewer, followViewer, glassCamera, mirrorRefresh, WARDROBE_MIRROR } from '../apps/client/src/hubWardrobeLayout.ts'
import type { Follow } from '../apps/client/src/hubWardrobeLayout.ts'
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

test('the glass picture comes from a fixed camera at the glass, looking out at you', () => {
  const shot = glassCamera()
  const [x, , z] = WARDROBE_MIRROR.position
  close(shot.position[0], x)
  assert.ok(shot.position[2] < z - .08, 'in front of the glass, not behind it')
  assert.ok(shot.target[2] < shot.position[2], 'facing into the room, toward the viewer')
  assert.ok(shot.position[1] > 1.3 && shot.position[1] < 1.7, 'about eye height')
  // Head to knee of someone 1.5 m away fits the picture.
  const seen = 2 * 1.5 * Math.tan(shot.fov / 2)
  assert.ok(seen > 1.2 && seen < 2, 'covers ' + seen.toFixed(2) + ' m at 1.5 m')
  assert.deepEqual(glassCamera(), shot, 'the camera never moves')
})

test('your reflection settles: leaning in does not resize it, and the body turns after the head', () => {
  const eyes = 1.704
  let follow: Follow | null = null
  let pose = followViewer(follow, [0, 1.704, 0], [0, 0, 1], eyes, 1 / 72)
  close(pose.scale, 1); close(pose.headYaw, 0)
  follow = { yaw: pose.yaw, scale: pose.scale }
  // Lean in for a few frames: the head drops 20 cm, the body barely changes size.
  for (let i = 0; i < 10; i++) { pose = followViewer(follow, [0, 1.5, 0], [0, 0, 1], eyes, 1 / 72); follow = { yaw: pose.yaw, scale: pose.scale } }
  assert.ok(pose.scale > .98, 'scale ' + pose.scale)
  // Eyes still meet yours.
  close(pose.position[1] + eyes * pose.scale, 1.5)
  // Glance right: the head turns at once, the body follows later.
  pose = followViewer(follow, [0, 1.7, 0], [Math.sin(.5), 0, Math.cos(.5)], eyes, 1 / 72)
  assert.ok(pose.headYaw > .4 && pose.yaw < .1)
  follow = { yaw: pose.yaw, scale: pose.scale }
  for (let i = 0; i < 300; i++) { pose = followViewer(follow, [0, 1.7, 0], [Math.sin(.5), 0, Math.cos(.5)], eyes, 1 / 72); follow = { yaw: pose.yaw, scale: pose.scale } }
  assert.ok(Math.abs(pose.yaw - .5) < .01 && Math.abs(pose.headYaw) < .01, 'after a few seconds the body faces where you do')
  // A sharp turn never twists the neck past its limit.
  pose = followViewer(follow, [0, 1.7, 0], [Math.sin(-2.5), 0, Math.cos(-2.5)], eyes, 1 / 72)
  assert.ok(Math.abs(pose.headYaw) <= .9 + 1e-9)
})
