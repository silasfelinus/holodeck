import assert from 'node:assert/strict'
import test from 'node:test'
import { mouthAt, mouthSteps, mouthTime } from '../apps/client/src/mouthShapes.ts'

test('a spoken line opens and closes the mouth in order and ends closed', () => {
  const steps = mouthSteps('Mama, five.')
  assert.deepEqual(steps.map(step => step.shape), ['mbp', 'aa', 'mbp', 'aa', 'sil', 'fv', 'ih', 'fv', 'ih', 'sil'])
  assert.ok(steps.every((step, i) => !i || step.at >= steps[i - 1]!.at))
  assert.equal(mouthAt(steps, 0), 'mbp')
  assert.equal(mouthAt(steps, 999), 'sil')
  assert.deepEqual(mouthSteps('').map(step => step.shape), ['sil'])
})

test('a voice that says which word it is on moves the mouth to that word', () => {
  const steps = mouthSteps('Hello there moon')
  assert.equal(mouthAt(steps, mouthTime(steps, 'Hello there '.length)), 'mbp')
  assert.equal(mouthAt(steps, mouthTime(steps, 99)), 'sil')
})
