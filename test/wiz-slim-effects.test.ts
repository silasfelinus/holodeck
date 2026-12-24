import assert from 'node:assert/strict'
import test from 'node:test'
import { parseOptions, slimeStrength } from '../apps/client/src/wizOptions.ts'

test('slime defaults to Low, discards invalid values, and preserves valid choices', () => {
  assert.equal(parseOptions(undefined).slime, 'low')
  assert.equal(parseOptions({ slime: 'bright' }).slime, 'low')
  for (const slime of ['off', 'low', 'full']) {
    assert.equal(parseOptions(JSON.parse(JSON.stringify({ slime }))).slime, slime)
  }
})

test('Off omits goo and comfort keeps Full at the quieter strength', () => {
  assert.equal(slimeStrength('off', false), 0)
  assert.equal(slimeStrength('off', true), 0)
  assert(slimeStrength('low', false) < slimeStrength('full', false))
  assert.equal(slimeStrength('full', true), slimeStrength('low', false))
})
