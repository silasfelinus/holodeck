import assert from 'node:assert/strict'
import test from 'node:test'
import { connections, fitsStage, portsOf, snapPiece } from './machine-piece.ts'
import type { MachineKind, PlacedMachine } from './machine-piece.ts'
import { MachineRun } from './machine-run.ts'
import { emptyLevel, parseLevel, parseLevelJson } from './stunt-layout.ts'

const piece = (kind: MachineKind, id: string, change: Partial<PlacedMachine> = {}): PlacedMachine => ({ id, kind, x: 0, y: 0, z: 0, turn: 0, ...change })
const still = { x: 0, z: 0 }
/** Chain pieces end to end, the way the designer does. */
function chain(first: PlacedMachine, ...rest: [MachineKind, string, PlacedMachine['set']?][]): PlacedMachine[] {
  const built = [first]
  for (const [kind, id, set] of rest) {
    const end = portsOf(built[built.length - 1]!).find(p => p.role === 'out')!
    const next = piece(kind, id, { set, x: end.at[0] + end.out[0] * .3, y: end.at[1] - .24, z: end.at[2] + end.out[2] * .3, turn: built[built.length - 1]!.turn })
    built.push(snapPiece(next, built, 3))
  }
  return built
}
const play = (run: MachineRun, seconds: number, input: { x: number; z: number; use?: boolean } = still, until?: () => boolean) => {
  for (let i = 0; i < seconds * 60; i++) { run.step(input, 1 / 60); if (until?.()) return i / 60 }
  return seconds
}
const at = (run: MachineRun) => run.body!.p

test('straight, sloped, curved and forked tubes all join end to end and save', () => {
  const route = chain(piece('slope', 'a', { x: -1, y: .9, z: -.8, turn: 0, set: { size: [.48, .7, .7] } }), ['tube', 'b'], ['bend', 'c'], ['fork', 'd'])
  assert.equal(connections(route).length, 3)
  assert.ok(route.every(fitsStage))
  const level = { ...emptyLevel(), pieces: route }
  assert.deepEqual(parseLevelJson(JSON.stringify(level)), parseLevel(level))
})

const ride = (ball: boolean, push: number) => {
  const run = new MachineRun([piece('ball', 'ball', { x: -1.2, z: -1.2 }), ...chain(piece('slope', 'top', { x: -.6, y: .9, z: -.9, set: { size: [.48, 1, .9] } }), ['tube', 'mid'], ['bend', 'turn'])])
  if (ball) assert.ok(run.climbIn([-1, 0, -1.2])); else run.tumble([0, 0, 0])
  const [x, y, z] = portsOf(piece('slope', 'top', { x: -.6, y: .9, z: -.9, set: { size: [.48, 1, .9] } }))[0]!.at
  run.body!.p = [x, y, z - .05]; run.body!.v = [0, 0, push]
  return run
}
test('slow and fast rolls follow the whole route and come out facing the exit', () => {
  for (const ball of [true, false]) for (const push of [.3, 3.5]) {
    const run = ride(ball, push), seen = new Set<string>()
    play(run, 5, still, () => { if (run.body!.inside) seen.add(run.body!.inside); return at(run)[0] > .05 })
    assert.deepEqual([...seen], ['top', 'mid', 'turn'], `${ball} ${push}`)
    assert.ok(run.body!.v[0] > .5 && Math.abs(run.body!.v[2]) < .5)
  }
})

test('a fork goes the way she steers, keeps to it, and defaults when nobody steers', () => {
  const exit = (x: number, late = 0) => {
    const run = new MachineRun([piece('fork', 'y', { y: .6, z: .2 }), piece('ball', 'ball', { x: 1 })])
    assert.ok(run.climbIn([1, 0, .2]))
    run.body!.p = [0, 1.1, -.2]; run.body!.v = [0, 0, .5]
    play(run, 3, { x, z: 0 }, () => at(run)[2] > .15)
    play(run, 3, { x: late, z: 0 }, () => at(run)[2] > .55)
    return Math.sign(at(run)[0])
  }
  assert.deepEqual([exit(1), exit(-1), exit(0)], [1, -1, 1])
  assert.equal(exit(1, -1), 1, 'no changing her mind past the split')
  const turned = new MachineRun([piece('fork', 'y', { y: .6, turn: 2 })])
  turned.tumble([0, 1.1, .4], [0, 0, -.5])
  play(turned, 3, { x: -1, z: 0 }, () => at(turned)[2] < -.35)
  assert.ok(at(turned)[0] < 0, 'left is left from where the player sits, whichever way the fork faces')
})

test('leaning for a fork early does not roll the ball back up the tube', () => {
  const run = ride(true, .6)
  const seconds = play(run, 8, { x: -1, z: 0 }, () => at(run)[0] > -.2)
  assert.ok(seconds < 8)
})

test('without the ball she can crawl back up a slope', () => {
  const run = new MachineRun([piece('slope', 'hill', { set: { size: [.48, .8, .9] } })])
  run.tumble([0, .24, .4], [0, 0, 0])
  play(run, 6, { x: 0, z: -1 }, () => at(run)[2] < -.4)
  assert.ok(at(run)[2] < -.4 && at(run)[1] > .45)
})

test('a ball that stalls inside a tube wriggles free, and nothing keeps her for good', () => {
  const run = new MachineRun([piece('ball', 'ball', { x: 1.2 }), piece('tube', 'flat', { y: .8, set: { size: [.48, .48, 2] } })])
  assert.ok(run.climbIn([1, 0, 0]))
  run.body!.p = [0, 1.03, 0]; run.body!.v = [0, 0, 0]
  const seconds = play(run, 12, still, () => at(run)[2] > 1)
  assert.ok(seconds < 12 && seconds > 1)
  assert.ok(run.hear().includes('bump'))
})

test('a lift carries whoever rolls in up to its exit, comes back down, and waits', () => {
  const lift = piece('lift', 'up', { z: -.4 }), top = portsOf(lift).find(p => p.id === 'out')!.at
  const run = new MachineRun([piece('ball', 'ball', { x: .9, z: -.4 }), lift])
  assert.ok(run.climbIn([.9, 0, 0]))
  play(run, 4, { x: -1, z: 0 }, () => run.body!.held === 'up')
  play(run, 4, still, () => at(run)[2] > top[2])
  assert.ok(at(run)[1] > top[1] - .15, 'left at the top')
  play(run, 5)
  assert.ok(run.parts[1]!.state.amount === 0 && run.parts[1]!.state.phase === 'rest')
})

test('climb in, climb out where it stops, and reset puts the ball home', () => {
  const run = new MachineRun([piece('ball', 'ball', { x: .5 })])
  assert.ok(!run.climbIn([-.5, 0, 0]))
  assert.ok(run.climbIn([.3, 0, 0], 1))
  play(run, 1, { x: -1, z: 0 })
  assert.equal(run.standing, undefined, 'she stays in until she asks')
  play(run, 12, still, () => run.canClimbOut)
  assert.ok(run.climbOut())
  assert.ok(run.standing)
  run.release()
  assert.ok(run.idle[0]!.at[0] < .3)
  run.reset()
  assert.deepEqual(run.idle, [{ id: 'ball', at: [.5, .2, 0] }])
})
