import assert from 'node:assert/strict'
import test from 'node:test'
import { PIECE, Ribbons } from '../packages/toys/ribbons.ts'

test('marker eraser removes touched segments only and asks the renderer to upload the change', () => {
  const paint = new Ribbons(10)
  const mark = paint.begin('marker', [0, 0, 0], [0, 1, 0], 1, { tone: [1, .4, .5], wide: .01, stays: 1e6 })
  paint.draw(mark, [.2, 0, 0], [0, 1, 0], 2)
  paint.draw(mark, [.4, 0, 0], [0, 1, 0], 3)
  paint.changed()
  assert.equal(paint.data[19], 3)
  assert.equal(paint.visible(60), 2)
  assert.equal(paint.erase([.1, 0, 0], .02, 60), 1)
  assert.deepEqual(paint.changed(), [0, 1])
  assert.equal(paint.data[22], 0)
  assert.equal(paint.data[PIECE + 22], 1e6)
  assert.equal(paint.visible(60), 1)
  assert.equal(paint.erase([.1, 0, 0], .02, 60), 0)
})

test('drawing can be cleared independently of toy effects and erased rainbow segments cannot be played', () => {
  const paint = new Ribbons(10), trails = new Ribbons(10)
  const stroke = paint.begin('paint', [0, 0, 0], [0, 1, 0], 1)
  const sparks = trails.begin('light', [0, 0, 0], [0, 1, 0], 1)
  paint.draw(stroke, [.2, 0, 0], [0, 1, 0], 2)
  trails.draw(sparks, [.2, 0, 0], [0, 1, 0], 2)
  assert.ok(paint.near([0, 0, 0], .01, 2))
  assert.equal(paint.erase([.1, 0, 0], .02, 2), 1)
  assert.equal(paint.near([0, 0, 0], .01, 2), null)
  paint.clear()
  assert.equal(paint.visible(2), 0)
  assert.equal(trails.visible(2), 1)
})
