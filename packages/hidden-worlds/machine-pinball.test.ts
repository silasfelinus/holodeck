import assert from 'node:assert/strict'
import test from 'node:test'
import { fitsStage, machineOf, MAX_SPEED, standOnDeck } from './machine-piece.ts'
import type { MachineKind, PlacedMachine } from './machine-piece.ts'
import { MachineRun } from './machine-run.ts'
import type { MachineInput } from './machine-run.ts'
import { MachineTally } from './machine-score.ts'

const piece = (kind: MachineKind, id: string, change: Partial<PlacedMachine> = {}): PlacedMachine => ({ id, kind, x: 0, y: 0, z: 0, turn: 0, ...change })
const still = { x: 0, z: 0 }
const table = piece('deck', 'table', { y: .62, set: { pitch: 12 } })
const on = (kind: MachineKind, id: string, x: number, z: number, set?: PlacedMachine['set']) => standOnDeck(piece(kind, id, { x, z, set }), [table])
const ballAt = piece('ball', 'ball', { x: -1.25, z: 1.25 })
/** Drop her on the table, in the ball or on her own. */
const drop = (pieces: PlacedMachine[], at: [number, number], ball = true, v: [number, number, number] = [0, 0, 0]) => {
  const run = new MachineRun([ballAt, ...pieces])
  const y = standOnDeck(piece('target', 'probe', { x: at[0], z: at[1] }), [table]).y + .25
  if (ball) { assert.ok(run.climbIn([-1.25, 0, 1])); run.body!.p = [at[0], y, at[1]]; run.body!.v = [...v] } else run.tumble([at[0], y, at[1]], v)
  return run
}
const play = (run: MachineRun, seconds: number, input: MachineInput | ((run: MachineRun) => MachineInput) = still, until?: () => boolean) => {
  for (let i = 0; i < seconds * 60; i++) { run.step(typeof input === 'function' ? input(run) : input, 1 / 60); if (until?.()) return i / 60 }
  return seconds
}
const at = (run: MachineRun) => run.body!.p

test('pieces stand on a tilted table wherever they are put, and off it they stay put', () => {
  const low = on('bumper', 'a', 0, -.3), high = on('bumper', 'b', 0, .5)
  assert.ok(high.y > low.y + .1 && low.y > .5)
  assert.equal(high.set?.pitch, 12)
  assert.ok([low, high, on('flipper', 'f', -.4, -.4), on('target', 't', 0, .5)].every(fitsStage))
  const floor = piece('bumper', 'c', { x: 1.3, z: 0 })
  assert.equal(standOnDeck(floor, [table]), floor)
})

for (const ball of [true, false]) test(`a bumper throws her away${ball ? ' in the ball' : ' on her own'}, no harder than its setting`, () => {
  const run = drop([table, on('bumper', 'pop', 0, 0, { speed: 2, coat: 'mud' })], [.02, .5], ball)
  play(run, 3, still, () => run.body!.v[2] > .5)
  assert.ok(run.body!.v[2] > .8, 'sent back up the table')
  assert.equal(run.parts[2]!.state.phase, 'active')
  assert.ok(Math.hypot(...run.body!.v) < 2.4)
  assert.deepEqual(run.earned(), ['bumper-bounce'])
  assert.deepEqual(run.splashed().map(s => s.coat), ['mud'])
})

test('two bumpers cannot juggle her for good', () => {
  for (const ball of [true, false]) {
    const run = drop([table, on('bumper', 'l', -.27, 0, { speed: 4 }), on('bumper', 'r', .27, 0, { speed: 4 })], [0, .35], ball)
    const seconds = play(run, 20, still, () => at(run)[2] < -.35)
    assert.ok(seconds < 12, 'free after ' + seconds)
  }
})

test('nothing on a table outruns the speed limit or the walls, however hard it is set', () => {
  const hard = { speed: 4 }
  const run = drop([table, on('bumper', 'a', -.5, .2, hard), on('bumper', 'b', .5, .2, hard), on('bumper', 'c', 0, .5, hard)], [.1, 0], true, [5, 0, 5])
  let fastest = 0
  play(run, 8, r => ({ x: Math.sin(r.tick / 9), z: 1 }), () => {
    fastest = Math.max(fastest, Math.hypot(...run.body!.v))
    assert.ok(Math.abs(at(run)[0]) < 1.5 && Math.abs(at(run)[2]) < 1.5 && at(run)[1] < 2)
    return false
  })
  assert.ok(fastest < MAX_SPEED + 4.1)
})

test('each flipper answers its own button, both answer the one button, and a flip sends the ball up the table', () => {
  const pair = [table, on('flipper', 'left', -.41, -.42), on('flipper', 'right', .41, -.42, { dir: -1 })]
  const held = (input: Partial<MachineInput>) => {
    const run = new MachineRun(pair)
    play(run, .3, { ...still, ...input })
    return run.parts.slice(1).map(p => p.state.amount)
  }
  assert.deepEqual([held({ left: true }), held({ right: true }), held({ use: true }), held({})], [[1, 0], [0, 1], [1, 1], [0, 0]])
  for (const side of [-1, 1]) {
    const run = drop(pair, [side * .42, .1])
    play(run, 3, still, () => at(run)[2] < -.28)
    let top = -9
    play(run, 1.2, { ...still, left: side < 0, right: side > 0 }, () => { top = Math.max(top, at(run)[2]); return false })
    assert.ok(top > .15, 'side ' + side + ' reached ' + top)
    assert.ok(run.earned().includes('flipper-shot'))
  }
})

test('a target lights once, pays once, and only lighting all of them counts as cleared', () => {
  const run = drop([table, on('target', 'one', 0, .5), on('target', 'two', .7, .5)], [0, .1], true, [0, 0, 2])
  const tally = new MachineTally()
  const hit = (x: number) => { run.body!.p[0] = x; run.body!.p[2] = .1; run.body!.p[1] = 1.1; run.body!.v = [0, 0, 2.4] }
  play(run, 1, still, () => run.parts[2]!.state.phase === 'active')
  tally.take(run); const first = tally.snapshot().score
  assert.ok(first > 0 && !run.cleared)
  hit(0); play(run, .6); tally.take(run)
  assert.equal(tally.snapshot().score, first, 'hitting a lit target again pays nothing')
  hit(.7); play(run, 1, still, () => run.cleared)
  assert.ok(run.cleared)
  tally.take(run)
  assert.ok(tally.snapshot().score > first)
  run.reset(); tally.reset()
  assert.ok(!run.cleared && tally.snapshot().score === 0)
})

test('a lost ball drops onto the soft belt, which carries it back until the targets are lit, then onward', () => {
  const belt = piece('lane', 'belt', { z: -.72, x: 0, turn: 1, set: { size: [.5, .2, 2], trigger: 'targets' } })
  const goal = piece('target', 'goal', { x: 1.2, z: 1 })
  const ride = (lit: boolean) => {
    const run = drop([table, belt, goal], [0, .2])
    if (lit) run.parts.find(p => p.id === 'goal')!.touched = true
    play(run, 4, still, () => at(run)[1] < .3)
    assert.ok(Math.abs(at(run)[2] + .72) < .12, 'dropped straight down')
    play(run, 1.2)
    return Math.sign(run.body!.v[0])
  }
  assert.deepEqual([ride(false), ride(true)], [-1, 1])
})

test('on foot a bumper bowls her over and a target still counts', () => {
  const run = new MachineRun([piece('bumper', 'pop', { set: { speed: 1.5 } }), piece('target', 'bell', { x: 1 })])
  run.walk([-.17, 0, 0], 0)
  assert.ok(run.body && run.body.v[0] < -1)
  run.reset()
  run.walk([1, 0, -.1], 0); run.step(still, 1 / 30)
  assert.ok(run.cleared)
  assert.equal(machineOf(run.parts[1]!).hold, 0)
})
