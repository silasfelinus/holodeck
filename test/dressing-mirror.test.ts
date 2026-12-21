import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyForViewer, followViewer, mirrorEye, mirrorRefresh, WARDROBE_MIRROR } from '../apps/client/src/hubWardrobeLayout.ts'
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

test('each eye sees exactly what a mirror shows it, at the right place on the glass', () => {
  const glass: [number, number, number] = [-2, 1.45, 5]
  const w = 1.65, h = 2.45
  for (const eye of [[-2, 1.6, 3.5], [-1.4, 1.7, 4.2], [-2.6, 1.2, 2]] as [number, number, number][]) {
    const view = mirrorEye(eye, glass, w, h)!
    const m = view.projection
    for (const q of [[-2.1, 1.0, 3], [-1.5, 1.8, 1.5], [-2.8, .3, 4.2], eye] as [number, number, number][]) {
      // Where a real mirror shows q to this eye: the line from the eye to q's reflection meets the glass.
      const reflected = [q[0], q[1], 2 * glass[2] - q[2]]
      const t = (glass[2] - eye[2]) / (reflected[2]! - eye[2])
      const hitX = eye[0] + (reflected[0]! - eye[0]) * t, hitY = eye[1] + (reflected[1]! - eye[1]) * t
      // The glass mesh is mirrored in x, so its texture's left edge is the glass's +x edge.
      const u = (glass[0] + w / 2 - hitX) / w, v = (hitY - (glass[1] - h / 2)) / h
      // The mirror camera's picture of q itself.
      const c = [-(q[0] - view.position[0]), q[1] - view.position[1], -(q[2] - view.position[2])]
      const clipX = c[0]! * m[0]! + c[2]! * m[8]!, clipY = c[1]! * m[5]! + c[2]! * m[9]!, w4 = c[2]!
      close((clipX / w4 + 1) / 2, u); close((clipY / w4 + 1) / 2, v)
      // In front of the glass means in front of the near plane.
      const clipZ = c[2]! * m[10]! + m[14]!
      assert.ok(clipZ / w4 > -1 && clipZ / w4 < 1)
    }
  }
  assert.equal(mirrorEye([-2, 1.6, 5.2], glass, w, h), undefined, 'nothing to draw from behind the glass')
  const half = mirrorEye([-2, 1.6, 3.5], glass, w, h, 30, true)!
  assert.ok(half.projection[10]! > 0 && half.projection[14]! < 0)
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
