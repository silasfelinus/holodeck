import { test } from 'node:test'
import assert from 'node:assert/strict'
import { containRect, levelCount, levelSize, nextPart, pictureLevels } from '../packages/gallery-core/pictureLevels.ts'
import type { PicturePart } from '../packages/gallery-core/pictureLevels.ts'

test('a picture comes with the smaller copies the graphics chip expects', () => {
  const width = 384, height = 148, pixels = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels.set([x < width / 2 ? 200 : 40, y < height / 2 ? 100 : 20, 7, 255], (y * width + x) * 4)
  const picture = pictureLevels(pixels, width, height)
  assert.equal(picture.levels.length, levelCount(width, height) + 1)
  picture.levels.forEach((level, l) => { const [w, h] = levelSize(width, height, l); assert.equal(level.length, w * h * 4, 'level ' + l) })
  // Left stays left, the lowest row stays the first, and the opaque stays opaque.
  const last = picture.levels.at(-1)!, [w, h] = levelSize(width, height, 5)
  assert.deepEqual([...last.subarray(0, 4)], [200, 100, 7, 255])
  assert.deepEqual([...last.subarray((w * h - 1) * 4)], [40, 20, 7, 255])
  // Each pixel is the mean of the four it stands for.
  assert.deepEqual([...pictureLevels(new Uint8Array([0, 0, 0, 255, 100, 0, 0, 255, 0, 200, 0, 255, 100, 200, 0, 255]), 2, 2).levels[1]!], [50, 100, 0, 255])
  assert.deepEqual([levelCount(1, 1), levelCount(1024, 576), levelSize(4, 1, 2)], [0, 5, [1, 1]])
  assert.throws(() => pictureLevels(new Uint8Array(4), 2, 2))
})

test('a picture is handed over in pieces that miss nothing and keep to their size', () => {
  for (const [width, height] of [[1024, 576], [640, 360], [384, 216], [256, 144], [192, 64]] as const) for (const bytes of [192 * 1024, 30_000, 100]) {
    const rows = Array.from({ length: levelCount(width, height) + 1 }, () => 0)
    for (let part: PicturePart | undefined = nextPart(width, height, undefined, bytes); part; part = nextPart(width, height, part, bytes)) {
      assert.equal(part.row, rows[part.level], 'the next row, in order')
      assert.equal(part.bytes, part.rows * levelSize(width, height, part.level)[0] * 4)
      assert.ok(part.bytes <= bytes || part.rows === 1)
      rows[part.level]! += part.rows
    }
    assert.deepEqual(rows, rows.map((_, l) => levelSize(width, height, l)[1]))
  }
})

test('a picture hangs whole and in the middle of its screen', () => {
  assert.deepEqual(containRect(1600, 1000, 640, 360), { x: 32, y: 0, width: 576, height: 360 })
  assert.deepEqual(containRect(100, 400, 200, 200), { x: 75, y: 0, width: 50, height: 200 })
})
