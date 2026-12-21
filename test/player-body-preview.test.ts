import assert from 'node:assert/strict'
import { test } from 'node:test'
import { previewTorso, peerRigPose, TORSO_OFFSET } from '../apps/client/src/playerBodyPreview.ts'

const head = { x: 3, y: 1.6, z: -5 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8)
test('fixed torso position uses the interpolated head, never inferred proportions', () => {
  const body = previewTorso(head, { x: 0, y: 0, z: 0, w: 1 }, 0)
  assert.deepEqual(body.position, { x: 3, y: 1.6 - TORSO_OFFSET, z: -5 })
  assert.equal(body.yaw, 0)
  assert.deepEqual(head, { x: 3, y: 1.6, z: -5 })
})
test('upright body follows horizontal head bearing independently of pitch', () => {
  const yaw = Math.PI / 3, pitch = Math.PI / 4
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2)
  const cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2)
  const q = { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp }
  const body = previewTorso(head, q, 0)
  close(body.yaw, yaw)
  close(previewTorso(head, { x: -q.x, y: -q.y, z: -q.z, w: -q.w }, 0).yaw, yaw)
})
test('vertical look retains previous horizontal direction', () => {
  for (const sign of [-1, 1]) {
    const q = { x: sign * Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }
    close(previewTorso(head, q, 0.71).yaw, 0.71)
  }
})

test('peer rig eyes stay aligned even on elevated floors and vertical looks', () => {
  const elevated = { x: 3, y: 8, z: -5 }
  const yaw = Math.PI / 2
  const pose = peerRigPose(elevated, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, yaw, 1.704)
  close(pose.position.x + .11, elevated.x)
  close(pose.position.y + 1.704, elevated.y)
  close(pose.position.z, elevated.z)
  close(pose.pitch, Math.PI / 2)
})
