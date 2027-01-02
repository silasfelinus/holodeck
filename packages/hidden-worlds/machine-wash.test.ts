import assert from 'node:assert/strict'
import test from 'node:test'
import { DebbieMess } from './debbie-mess.ts'
import { connections, machineOf, portsOf, snapPiece } from './machine-piece.ts'
import type { MachineKind, PlacedMachine } from './machine-piece.ts'
import { MachineRun } from './machine-run.ts'

const piece = (kind: MachineKind, id: string, change: Partial<PlacedMachine> = {}): PlacedMachine => ({ id, kind, x: 0, y: 0, z: 0, turn: 0, ...change })
const still = { x: 0, z: 0 }
const line = (...kinds: MachineKind[]) => {
  const built = [piece(kinds[0]!, kinds[0]! + 0, { z: -.9 })]
  for (const [i, kind] of kinds.slice(1).entries()) built.push(snapPiece(piece(kind, kind + (i + 1), { z: built[i]!.z + .4 }), built))
  return built
}
const full = () => line('brush', 'soaper', 'rinse', 'dryer')
type Way = 'ball' | 'loose' | 'foot'
/** Send a filthy Debbie through, and return her, the run and how long it took. */
function through(pieces: PlacedMachine[], way: Way, steer = (_: MachineRun) => still) {
  const run = new MachineRun([piece('ball', 'ball', { x: 1.2, z: 1.2 }), ...pieces]), mess = new DebbieMess()
  mess.add('mud', .9); mess.add('slime', .6)
  let on: [number, number, number] = [0, 0, -1.3]
  if (way === 'ball') { assert.ok(run.climbIn([1, 0, 1.2])); run.body!.p = [0, .2, -1.3]; run.body!.v = [0, 0, .6] }
  if (way === 'loose') run.tumble([0, .15, -1.3], [0, 0, .6])
  const end = portsOf(pieces[pieces.length - 1]!)[1]!.at[2]
  let seconds = 0
  for (; seconds < 15; seconds += 1 / 60) {
    if (way === 'foot') on = run.walk([on[0], 0, on[2] + .5 / 60], 0, 1 / 60)
    run.step(steer(run), 1 / 60)
    for (const splash of run.splashed()) mess.take(splash)
    if ((way === 'foot' ? on[2] : run.body!.p[2]) > end + .12) break
  }
  return { run, mess, seconds }
}

test('four separate stages join into one wash', () => {
  assert.equal(connections(full()).length, 3)
})

for (const way of ['ball', 'loose', 'foot'] as const) test(`filthy in, clean out with enormous hair: ${way}`, () => {
  const { mess, seconds } = through(full(), way)
  assert.ok(seconds < 9)
  assert.ok(mess.state.mud < .02 && mess.state.slime < .02, JSON.stringify(mess.state))
  assert.ok(mess.state.puff > .6 && mess.state.wet < .2, JSON.stringify(mess.state))
})

test('order matters, a skipped stage shows, and each stage works alone', () => {
  const after = (...kinds: MachineKind[]) => through(line(...kinds), 'ball').mess.words
  assert.deepEqual(after('dryer', 'rinse'), ['wet'], 'dried too early')
  assert.deepEqual(after('brush', 'soaper', 'dryer'), ['muddy', 'slimy', 'soapy', 'enormous hair'], 'no rinse: still dirty under the foam')
  assert.deepEqual(after('brush', 'soaper', 'rinse'), ['wet'], 'no dryer')
  assert.ok(after('brush').includes('muddy'))
  assert.ok(after('soaper').includes('soapy'))
  assert.deepEqual(after('rinse').includes('wet'), true)
  assert.ok(after('dryer').includes('enormous hair'))
})

test('a ball that stops inside is carried on, and fighting the brushes earns exactly one more pass', () => {
  const parked = new MachineRun([piece('ball', 'ball', { x: 1 }), ...full()])
  assert.ok(parked.climbIn([1, 0, .2]))
  parked.body!.p = [0, .2, -.5]
  for (let i = 0; i < 60 * 5; i++) parked.step(still, 1 / 60)
  assert.ok(parked.body!.p[2] > .3)
  const calm = through(full(), 'ball').seconds
  const fight = through(full(), 'ball', run => ({ x: 0, z: run.body!.p[2] > -.9 && run.body!.p[2] < -.6 ? -1 : 0 })).seconds
  assert.ok(fight > calm + .6 && fight < 9, `${calm} ${fight}`)
})

test('what is on her costume never changes the ride, and reset stops every stage', () => {
  // One run's splashes are collected and worn, the other's are left lying.
  const { run, seconds } = through(full(), 'ball'), ignored = new MachineRun(run.parts.map(p => [piece('ball', 'ball', { x: 1.2, z: 1.2 }), ...full()].find(q => q.id === p.id)!))
  assert.ok(ignored.climbIn([1, 0, 1.2])); ignored.body!.p = [0, .2, -1.3]; ignored.body!.v = [0, 0, .6]
  for (let t = 0; t <= seconds + 1e-9; t += 1 / 60) ignored.step(still, 1 / 60)
  assert.deepEqual(ignored.body, run.body)
  run.reset()
  assert.ok(run.parts.every(p => p.state.phase === 'rest' && p.state.amount === 0))
  assert.equal(machineOf(full()[0]!).trigger, 'touch')
})
