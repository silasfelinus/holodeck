import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../packages/alien-midwife/game.ts'
import { STEPS, restore } from '../packages/alien-midwife/shift.ts'
import { Surgeon } from '../packages/alien-midwife/trainee.ts'

const sound = (game: Game) => { for (const { sheet } of game.shows) assert.ok(sheet.parts.every(Number.isFinite), sheet.name) }

test('somebody in a headset who knows nothing gets through on the hints alone', () => {
  const game = new Game(), trainee = new Surgeon(game)
  assert.ok(trainee.run(trainee.follow(), 420), `stuck at ${game.shift.step}`); sound(game)
})

for (const seed of [1, 2, 3, 4]) test(`any mess can be got out of: ${seed}`, () => {
  const game = new Game(), trainee = new Surgeon(game, seed), messy = new Set([0, 1, 2, 3].map(k => STEPS[(seed * 7 + k * (5 + seed % 3)) % 25]))
  function* shift(): Generator<void> { let script = trainee.follow(); for (;;) { if (messy.delete(game.shift.step)) { yield* trainee.mischief(15); script = trainee.follow() } if (script.next().done) return; yield } }
  assert.ok(trainee.run(shift(), 480), `stuck at ${game.shift.step}`); sound(game)
})

test('a shift put away at any step can be taken up again', () => {
  const saves: string[] = []; { const game = new Game(), trainee = new Surgeon(game); let step = ''; trainee.run(trainee.follow(), 420, () => { if (game.shift.step !== step && game.shift.step !== 'party') { step = game.shift.step; saves.push(JSON.stringify(game.state)) } }) }
  assert.ok(saves.length >= 25)
  // Taken up, and carried two steps on.
  for (const [i, raw] of saves.entries()) { const state = restore(JSON.parse(raw))!, game = new Game(state), trainee = new Surgeon(game), from = STEPS.indexOf(game.shift.step); let on = false; trainee.run(trainee.follow(), 90, () => { on ||= STEPS.indexOf(game.shift.step) >= Math.min(from + 2, STEPS.length - 1); if (on) trainee.time = 1e9 }); assert.ok(on, `${i}: stuck at ${game.shift.step}`) }
})
