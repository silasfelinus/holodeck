import assert from 'node:assert/strict'
import test from 'node:test'
import { scrubFraction, shuffleTracks, TABLET_TIMELINE, timeLabel, WALL_TIMELINE } from '../apps/client/src/mediaTransport.ts'

test('wall and tablet timelines map to the full position and reject clicks outside', () => {
  for (const rect of [TABLET_TIMELINE, WALL_TIMELINE]) {
    assert.equal(scrubFraction(rect.x, rect.y, rect), 0)
    assert.equal(scrubFraction(rect.x + rect.width * .5, rect.y + 10, rect), .5)
    assert.equal(scrubFraction(rect.x + rect.width, rect.y + 10, rect), 1)
    assert.equal(scrubFraction(rect.x - 1, rect.y + 10, rect), undefined)
    assert.equal(scrubFraction(rect.x + 10, rect.y + rect.height, rect), undefined)
    assert.equal(scrubFraction(NaN, rect.y + 10, rect), undefined)
  }
  assert.equal(timeLabel(3664.9), '1:01:04')
  assert.equal(timeLabel(NaN), '--:--')
})

test('a random play queue shuffles without duplicating or mutating source tracks', () => {
  const tracks = ['track-a', 'track-b', 'track-c', 'track-d']
  const queue = shuffleTracks(tracks, () => 0)
  assert.deepEqual(queue, ['track-b', 'track-c', 'track-d', 'track-a'])
  assert.deepEqual(tracks, ['track-a', 'track-b', 'track-c', 'track-d'])
  assert.deepEqual(shuffleTracks([]), [])
})
