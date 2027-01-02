import assert from 'node:assert/strict'
import test from 'node:test'
import { cityNoticePose } from '../apps/client/src/cityNoticePose.ts'

test('flat city notices keep their existing low overlay', () => {
  assert.deepEqual(cityNoticePose({ x: 0, y: 0, z: 1 }, false), {
    x: 0, y: -0.52, z: 2.1, yaw: 0, pitch: 0.2, group: 2,
  })
})

test('immersive notices sit high and share depth with hands and tools', () => {
  const pose = cityNoticePose({ x: 1, y: 0, z: 0 }, true)
  assert.equal(pose.y, 0.46)
  assert.equal(pose.x, 2.1)
  assert.equal(pose.group, 0)
  assert.equal(pose.yaw, Math.PI / 2)
})

test('a seated player looking down still sees the notice above their aim', () => {
  for (const pitch of [-Math.PI / 3, 0, Math.PI / 3]) {
    const y = Math.sin(pitch), z = Math.cos(pitch)
    const pose = cityNoticePose({ x: 0, y, z }, true)
    assert.ok(Math.abs(pose.y * z - pose.z * y - 0.46) < 1e-9)
    assert.ok(Math.abs(pose.y * y + pose.z * z - 2.1) < 1e-9)
  }
  assert.ok(Number.isFinite(cityNoticePose({ x: 0, y: -1, z: 0 }, true).yaw))
})
