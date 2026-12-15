import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EIDOVERSE_SPEC_PIN, toEidoRootTransform, fromEidoRootTransform } from '../packages/eidoverse-adapter/transform.ts'
import type { Transform } from '../packages/scene-protocol/index.ts'

test('pinned root transforms preserve handedness, axes, scale and quaternion order', () => {
  assert.equal(EIDOVERSE_SPEC_PIN.version, 4)
  const input: Transform = { position: [2, 3, 4], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], scale: [1, 2, 3] }
  const wire = toEidoRootTransform(input)
  assert.deepEqual(wire.pos, [2, 3, 4])
  assert.deepEqual(wire.scale, [1, 2, 3])
  const output = fromEidoRootTransform(wire, null)
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(output.rotation[i]! - input.rotation[i]!) < 1e-12)
  assert.deepEqual(output.position, input.position)
  assert.deepEqual(output.scale, input.scale)
  const zero = toEidoRootTransform({ position: [-0, 0, 0], rotation: [0, -0, 0, 1], scale: [1, 1, 1] })
  assert.equal(Object.is(zero.pos[0], -0), false)
  assert.equal(Object.is(zero.q[1], -0), false)
})
test('adapter refuses unsupported hierarchy, mirrors, invalid numbers and unexpected fields', () => {
  const good = { pos: [0, 0, 0], q: [0, 0, 0, 1], scale: [1, 1, 1] }
  for (const bad of [
    { ...good, scale: [-1, 1, 1] }, { ...good, q: [0, 0, 0, 0] },
    { ...good, pos: [Infinity, 0, 0] }, { ...good, pos: [1001, 0, 0] },
    { ...good, yaw: 1 }, { ...good, scale: [0, 1, 1] },
  ]) assert.throws(() => fromEidoRootTransform(bad, null))
  assert.throws(() => fromEidoRootTransform(good, 'parent' as unknown as null))
  const original: Transform = { position: [1, 2, 3], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }
  const wire = toEidoRootTransform(original)
  wire.pos[0] = 42
  assert.equal(original.position[0], 1)
})
