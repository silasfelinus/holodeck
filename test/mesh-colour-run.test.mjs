import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colourRequest, describe, parseArgs, SHORT_LIST } from '../tools/mesh-colour-run.mjs'

test('the short list names registered pictures and asks for colour with a stable key', () => {
  const options = parseArgs([])
  assert.deepEqual(options.assets, SHORT_LIST)
  const first = colourRequest(options, 'rubber-duck', 291244)
  assert.deepEqual(colourRequest(parseArgs([]), 'rubber-duck', 291244), first)
  assert.equal(first.payload.mesh3d.profile, 'trellis2')
  assert.throws(() => colourRequest(options, 'rubber-duck', undefined), /No registered picture/)
  assert.deepEqual(parseArgs(['--assets', 'rubber-duck,treasure-chest']).assets, ['rubber-duck', 'treasure-chest'])
  for (const bad of [['--assets', 'nope'], ['--seed', 'x'], ['--out'], ['--token', 'x'], ['--suite', '../x']])
    assert.throws(() => parseArgs(bad))
})

test('a plain fallback is never described as coloured', () => {
  const done = { asset: 'rubber-duck', status: 'DONE', coloured: true, triangles: 9500, bytes: 2.4e6, ms: 420000, peakVramMiB: 9000 }
  assert.match(describe(done), /in color, 9500 triangles, 2\.4 MB, 7\.0 minutes/)
  assert.match(describe({ ...done, coloured: false }), /PLAIN/)
  assert.match(describe({ ...done, status: 'FAILED', error: 'x' }), /failed, x/)
})
