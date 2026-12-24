import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../packages/alien-midwife/game.ts'
import type { Heard, Input } from '../packages/alien-midwife/game.ts'
import { BABIES, Shift, fresh, restore } from '../packages/alien-midwife/shift.ts'
import type { State } from '../packages/alien-midwife/shift.ts'
import { TOOLS } from '../packages/alien-midwife/tools.ts'
import { Trainee } from '../packages/alien-midwife/trainee.ts'

/** Up to where the clutch has hatched, or further. */
const out = (more: Partial<State> = {}): State => ({ ...fresh(), hello: true, opened: true, lit: true, drum: true, egg: 'hatched', ripe: 1, scale: true, tuned: true, twisted: 1, tickled: 1, goo: 0, thief: 'caught', called: true, inJar: 1, ...more })
const standing: Input = { eyes: [0, 1.6, 0], look: [0, -0.2, 1] }
const run = (game: Game, seconds: number, input: Input | (() => Input) = standing) => { const heard: Heard[] = []; for (let i = 0; i < seconds * 60; i++) { game.heard.length = 0; game.update(1 / 60, typeof input === 'function' ? input() : input); heard.push(...game.heard) } return heard }

test('a fist makes a baby bounce, and only the Lullaby puts it to bed, for good', () => {
  const shift = new Shift(out({ mallet: true }))
  assert.equal(shift.step, 'bonk'); assert.equal(shift.act({ verb: 'punch', on: 'baby' }), 'baby-bounces'); assert.equal(shift.act({ verb: 'punch', on: 'baby', with: 'encourager' }), 'baby-bounces'); assert.equal(shift.s.asleep, 0)
  for (let i = 0; i < 11; i++) assert.equal(shift.act({ verb: 'punch', on: 'baby', with: 'lullaby' }), 'baby-sleeps')
  assert.equal(shift.step, 'gather'); assert.equal(shift.act({ verb: 'suck', on: 'baby', with: 'extractoplasm' }), 'baby-slips')
  for (let i = 0; i < 11; i++) { assert.equal(shift.act({ verb: 'suck', on: 'baby', with: 'extractoplasm', asleep: true }), 'baby-sucked'); assert.equal(shift.act({ verb: 'put', on: 'jar', with: 'hose', asleep: true }), 'baby-in') }
  assert.equal(shift.gather(), 'gathered'); assert.equal(shift.s.inJar, BABIES); assert.equal(shift.s.asleep, 0)
})

test('whoever would rather catch them by hand still can', () => {
  const shift = new Shift(out()); assert.equal(shift.step, 'mallet')
  for (let i = 0; i < 11; i++) shift.act({ verb: 'put', on: 'jar', with: 'baby' })
  assert.equal(shift.step, 'gather'); shift.act({ verb: 'prod', on: 'jar-lid' }); assert.equal(shift.s.gathered, true); assert.notEqual(shift.step, 'mallet')
})

test('they run amok until Dennis has something for it, and every one of them comes within reach', () => {
  for (const seated of [false, true]) {
    const eyes: Input = { eyes: [0, seated ? 1.2 : 1.6, 0], look: [0, -0.2, 1] }, game = new Game(out()), near = new Set<number>(), told = new Set<string>()
    for (let i = 0; i < 90 && near.size < 11; i++) { for (const h of run(game, 1, eyes)) told.add(h.what); assert.ok(game.amok); }
    // Within an arm and a mallet of somebody's shoulders, or right in front of them.
    const game2 = new Game(out()); for (let i = 0; i < 60 * 60 && near.size < 11; i++) { game2.heard.length = 0; game2.update(1 / 60, eyes); for (const b of game2.brood.loose) if (Math.hypot(b.at[0] - eyes.eyes[0], b.at[1] - (eyes.eyes[1] - 0.3), b.at[2] - eyes.eyes[2]) < 1.15) near.add(b.id) }
    assert.equal(near.size, 11, `seated ${seated}`); for (const what of ['mallet-offered', 'baby-smash', 'baby-taunts', 'baby-hides']) assert.ok(told.has(what), what)
    assert.equal(game.tools[TOOLS.indexOf('lullaby')]!.where, 'offered')
  }
})

test('every sound of a baby says which', () => {
  const game = new Game(), trainee = new Trainee(game), unsigned = new Set<string>()
  trainee.run(trainee.follow(), 420, heard => { for (const h of heard) if (/^(baby-|bonk|hatchling)/.test(h.what) && h.who === undefined) unsigned.add(h.what) })
  assert.deepEqual([...unsigned], [])
})

test('sleepers stay where they were put, lid or no lid', () => {
  const game = new Game(out({ mallet: true, inJar: 6, asleep: 6, lid: false })); const heard = run(game, 40)
  assert.equal(game.state.inJar, 6); assert.ok(!heard.some(h => h.what === 'baby-escapes')); assert.equal(game.amok, false); assert.equal(game.brood.loose.filter(b => b.asleep).length, 6)
})

test('a hand in a headset can swing it, let go at something far away with it, and hoover up after', () => {
  const game = new Game(out()), mallet = game.tools[TOOLS.indexOf('lullaby')]!, hand = { id: 'right' as const, at: [0.2, 1.2, 0.2] as [number, number, number], turn: [0, 0, 0, 1] as [number, number, number, number], grip: false, trigger: false }, eyes = { eyes: [0, 1.2, 0] as [number, number, number], look: [0, 0, 1] as [number, number, number], hands: [hand] }
  const face = (to: readonly number[]) => { const d = [0, 1, 2].map(i => to[i]! - hand.at[i]!), yaw = Math.atan2(d[0]!, d[2]!), pitch = -Math.atan2(d[1]!, Math.hypot(d[0]!, d[2]!)), [a, b, c, e] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(pitch / 2), Math.cos(pitch / 2)]; hand.turn = [b * c, a * e, -a * c, b * e] }
  const shoot = (asleep: boolean) => { for (let i = 0; i < 60 * 60 && game.brood.loose.some(b => b.asleep === asleep); i++) { const b = game.brood.loose.find(q => q.asleep === asleep && Math.hypot(q.at[0] - hand.at[0], q.at[2] - hand.at[2]) < 1.9) ?? game.brood.loose.find(q => q.asleep === asleep)!; face(b.at); hand.trigger = i % 20 < 4; run(game, 1 / 60, eyes); if (i % 240 === 239) hand.at = [hand.at[0] > 0 ? -0.4 : 0.4, 1.1, i % 480 > 240 ? -0.5 : 0.3] } }
  run(game, 4, eyes); hand.at = [...mallet.at]; run(game, 0.1, eyes); hand.grip = true; run(game, 0.1, eyes); assert.ok(game.holding('lullaby'))
  hand.at = [0.2, 1.1, 0.2]; run(game, 0.5, eyes); shoot(false); assert.equal(game.state.asleep, 11); assert.equal(game.shift.step, 'gather')
  hand.grip = false; hand.trigger = false; run(game, 1, eyes); const bag = game.tools[TOOLS.indexOf('extractoplasm')]!; for (let i = 0; i < 600 && !game.holding('extractoplasm'); i++) { hand.at = [...bag.at]; hand.grip = i % 30 > 15; run(game, 1 / 60, eyes) }
  hand.at = [0.2, 1.1, 0.2]; run(game, 0.5, eyes); shoot(true); run(game, 2, eyes); assert.equal(game.state.gathered, true, `${game.state.inJar} in, ${game.state.asleep} asleep`)
})

test('she is full, and waits, until somebody pats her', () => {
  const full = { gathered: true, inJar: 0, inMachine: 12, tile: true, fuse: 'in' as const, power: true, blend: 1, unlocked: 1, poured: 1 }
  for (const act of [{ verb: 'punch', on: 'belly', with: 'lullaby' }, { verb: 'punch', on: 'mother' }] as const) {
    const shift = new Shift(out({ ...full, mallet: true })); assert.equal(shift.step, 'burp'); assert.equal(shift.act({ verb: 'tickle', on: 'belly' }), 'mother-laughs'); assert.equal(shift.s.done, false)
    assert.equal(shift.act(act), 'mother-burps'); assert.equal(shift.step, 'party'); assert.equal(shift.s.done, true)
  }
  const early = new Shift(out({ mallet: true })); assert.equal(early.act({ verb: 'punch', on: 'mother', with: 'lullaby' }), 'mother-glares')
})

test('a shift from before there was a Lullaby carries on', () => {
  const old = (more: Partial<State>) => { const { mallet, asleep, burped, ...rest } = out(more); void mallet; void asleep; void burped; return restore(JSON.parse(JSON.stringify(rest)))! }
  const finished = new Game(old({ gathered: true, inJar: 0, inMachine: 12, tile: true, fuse: 'in', power: true, blend: 1, unlocked: 1, poured: 1, done: true })); assert.equal(finished.shift.step, 'party')
  for (const [state, step] of [[{ inJar: 5 }, 'mallet'], [{ inJar: 12, gathered: true }, 'heart'], [{ gathered: true, inJar: 0, inMachine: 12, tile: true, fuse: 'in', power: true, blend: 1, unlocked: 1, poured: 0.4 }, 'pour']] as const) {
    const game = new Game(old(state as Partial<State>)), trainee = new Trainee(game); assert.equal(game.shift.step, step); assert.ok(trainee.run(trainee.follow(), 200), `${step}: stuck at ${game.shift.step}`)
  }
})
