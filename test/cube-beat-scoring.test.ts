import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBeatChart } from '../packages/cube-world/beatChart.ts'
import { BeatScoring, beatPlacement } from '../packages/cube-world/beatScoring.ts'

function chart(difficulty: 'relaxed' | 'endurance' | 'competitive' = 'endurance') {
  return buildBeatChart({ durationMs: 4000, onsetsMs: [], bpm: 120, offsetMs: 250, confidence: 1 },
    'a'.repeat(64), 12, difficulty)
}
test('perfect hits, duplicate callbacks and deterministic combo score', () => {
  const c = chart(), game = new BeatScoring(c)
  game.start()
  for (const note of c.notes) {
    assert.equal(game.swing(note, note.timeMs), 'perfect')
    assert.equal(game.swing(note, note.timeMs), 'ignored')
  }
  assert.equal(game.snapshot.hits, 8)
  assert.equal(game.snapshot.bestCombo, 8)
  assert.equal(game.snapshot.score, 1200)
  assert.equal(game.snapshot.accuracy, 1)
  assert.equal(game.advance(4000), true)
  assert.equal(game.finish(), true)
  assert.equal(game.finish(), false)
})
test('wrong hand, direction and reach break combo; missed notes settle once', () => {
  const c = chart(), game = new BeatScoring(c)
  game.start()
  const [a, b, d] = c.notes
  assert.equal(game.swing(a!, a!.timeMs), 'perfect')
  const opposite = b!.hand === 'left' ? 'right' : 'left'
  assert.equal(game.swing({ ...b!, hand: opposite }, b!.timeMs), 'miss')
  assert.equal(game.swing({ ...b!, direction: b!.direction === 'up' ? 'down' : 'up' }, b!.timeMs), 'miss')
  assert.equal(game.swing({ ...b!, x: 0 }, b!.timeMs), 'miss')
  assert.equal(game.advance(d!.timeMs), true)
  assert.equal(game.snapshot.combo, 0)
  assert.equal(game.snapshot.missed, 1)
  assert.equal(game.swing(b!, d!.timeMs), 'ignored')
  assert.equal(game.advance(4000), true)
  assert.equal(game.finish(), true)
  assert.equal(game.snapshot.missed, 7)
  assert.equal(game.snapshot.accuracy, 1 / 11)
})
test('calibration, compact placement, difficulty and pause/restart', () => {
  const c = chart('competitive'), game = new BeatScoring(c, 'compact', 40)
  const first = c.notes[0]!
  game.start()
  assert.equal(game.swing({ ...first, ...beatPlacement(first, 'compact') }, first.timeMs + 40), 'perfect')
  game.pause()
  assert.equal(game.advance(3000), false)
  assert.equal(game.snapshot.audioMs, 290)
  game.start()
  assert.equal(game.advance(100), false)
  const second = c.notes[1]!
  assert.equal(game.swing({ ...second, ...beatPlacement(second, 'compact') }, second.timeMs + 100), 'good')
  assert.equal(game.snapshot.hits, 2)
  game.restart()
  assert.equal(game.snapshot.phase, 'ready')
  assert.equal(game.snapshot.score, 0)
  assert.equal(game.snapshot.audioMs, 0)
  assert.throws(() => new BeatScoring(c, 'standard', 201), /Invalid/)
  assert.throws(() => new BeatScoring({ ...c, notes: [{ ...first, x: 1 }] }), /Invalid/)
})
test('chart mutation does not change scoring and last notes settle at audio end', () => {
  const c = chart(), game = new BeatScoring(c)
  const first = { ...c.notes[0]! }
  c.notes[0]!.x = 0
  game.start()
  assert.equal(game.finish(), false)
  assert.equal(game.swing(first, first.timeMs), 'perfect')
  game.advance(4000)
  assert.equal(game.finish(), true)
  assert.equal(game.snapshot.hits + game.snapshot.missed, game.snapshot.total)
})
