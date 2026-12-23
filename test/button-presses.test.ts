import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DOUBLE_TAP_MS, HOLD_MS, QuickMedia, TapHold } from '../apps/client/src/buttonPresses.ts'

/** Plays [time, pressed] frames and says what came of each, as t (tap), h (held) or a dot. */
const play = (button: TapHold, frames: [number, boolean | null][], holds = true) =>
  frames.map(([at, pressed]) => { const { tap, held } = button.step(pressed, at, holds); return tap && held ? 'BOTH' : tap ? 't' : held ? 'h' : '.' }).join('')

test('a short press is a tap when it comes up, a long one is a hold, and neither is ever both', () => {
  const button = new TapHold()
  assert.equal(play(button, [[0, false], [10, true], [60, true], [120, false], [130, false]]), '...t.')
  assert.equal(play(button, [[500, true], [500 + HOLD_MS - 1, true], [500 + HOLD_MS, true], [2000, true], [2010, false], [2020, false]]), '..hh..')
  assert.equal(play(button, [[3000, true], [3000 + 5 * HOLD_MS, false]]), '.t', 'a stalled frame that never saw it held calls it a tap')
})

test('with nothing to hold it for, the tap comes as the button goes down, once', () => {
  const button = new TapHold()
  assert.equal(play(button, [[0, false], [10, true], [20, true], [9000, true], [9010, false], [9020, true]], false), '.t...t')
  // Voice joined while the button was down: this press has had its say.
  assert.equal(play(button, [[9030, true], [9999, true], [10010, false]], true), '...')
})

test('a button already down on arrival counts for nothing until it is let go', () => {
  const button = new TapHold()
  assert.equal(play(button, [[0, true], [900, true], [910, false], [920, true], [950, false]]), '....t')
  assert.equal(play(button, [[1000, true], [1500, true], [1510, null], [1520, true], [3000, true], [3010, false]]), '.h....', 'losing the controller ends a hold')
})

test('left X plays or pauses once, and twice is the next one', () => {
  const x = new QuickMedia()
  const run = (frames: [number, boolean, boolean?][]) => frames.map(([at, pressed, active = true]) => x.step(pressed, active, at)).filter(Boolean)
  assert.deepEqual(run([[0, true], [900, true], [910, false]]), [], 'down before VR began')
  assert.deepEqual(run([[1000, true], [1050, false], [1000 + DOUBLE_TAP_MS - 1, false]]), [], 'waits to see whether a second comes')
  assert.deepEqual(run([[1000 + DOUBLE_TAP_MS, false], [2000, false]]), ['toggle'])
  assert.deepEqual(run([[3000, true], [3050, false], [3150, true], [3200, false], [4000, false]]), ['next'])
  assert.deepEqual(run([[5000, true], [6000, true], [7000, false]]), ['toggle'], 'keeping it down does not repeat')
  assert.deepEqual(run([[8000, true], [8050, false], [8100, false, false], [9000, false]]), [], 'walking into the city drops it')
})
