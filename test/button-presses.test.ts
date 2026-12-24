import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DOUBLE_TAP_MS, HOLD_MS, PAIR_MS, QuickMedia, StickPair, TapHold } from '../apps/client/src/buttonPresses.ts'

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

/** Plays [time, left, right] frames: L or R for a stick by itself, T for the tablet. */
const clicks = (frames: [number, boolean | null, boolean | null][], pairs = true, sticks = new StickPair()) =>
  frames.map(([at, left, right]) => { const c = sticks.step({ left, right }, at, pairs); return (c.left ? 'L' : '') + (c.right ? 'R' : '') + (c.both ? 'T' : '') || '.' }).join('')

test('in a game both sticks clicked together are the tablet once, and neither does its own job', () => {
  assert.equal(clicks([[0, false, false], [10, true, true], [40, true, true], [900, true, true], [910, false, true], [920, false, false]]), '.T....')
  assert.equal(clicks([[0, false, false], [10, true, false], [150, true, true], [200, false, true], [2000, false, true], [2010, false, false]]), '..T...', 'one a little after the other')
  assert.equal(clicks([[0, false, false], [10, true, true], [50, false, false], [90, true, true], [120, false, false]]), '.T.T.', 'and again to put it away')
})

test('in a game one stick by itself keeps its own job, and running with one pressed in never makes a pair', () => {
  assert.equal(clicks([[0, false, false], [10, false, true], [90, false, false], [100, false, false]]), '..R.')
  assert.equal(clicks([[0, false, false], [10, true, false], [10 + PAIR_MS, true, false], [2000, true, true], [2080, true, false], [2500, false, false]]), '..L.R.', 'the walking stick leaned on while the other changes weapon')
  assert.equal(clicks([[0, false, false], [10, true, false], [90, false, true], [150, false, false]]), '..LR', 'one after the other is two clicks')
  assert.equal(clicks([[0, false, false], [10, true, false], [10 + PAIR_MS, true, true], [20 + PAIR_MS, false, false]]), '..LR', 'too late to be a pair')
})

test('anywhere else a stick clicks as it goes down, and one already down on arrival counts for nothing', () => {
  assert.equal(clicks([[0, false, false], [10, true, false], [20, true, true], [900, true, true], [910, false, false]], false), '.LR..')
  assert.equal(clicks([[0, true, true], [500, true, true], [510, false, false], [520, true, true]]), '...T')
  assert.equal(clicks([[0, false, false], [10, true, false], [20, null, null], [30, true, true], [40, false, false]]), '.....', 'a controller lost in the middle of a click')
  const sticks = new StickPair()
  assert.equal(clicks([[0, false, false], [10, true, false]], true, sticks) + clicks([[20, true, false], [30, false, false]], false, sticks), '..L.', 'a game that ends in the middle of a click')
})
