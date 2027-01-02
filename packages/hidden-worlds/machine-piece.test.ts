import assert from 'node:assert/strict'
import test from 'node:test'
import { connections, machineOf, MACHINES, parseSettings, portsOf, snapPiece } from './machine-piece.ts'
import type { MachineKind, PlacedMachine } from './machine-piece.ts'
import { MachineRun } from './machine-run.ts'
import { emptyLevel, machinesIn, parseLevel, parseLevelJson } from './stunt-layout.ts'

const piece = (kind: MachineKind, id: string, change: Partial<PlacedMachine> = {}): PlacedMachine => ({ id, kind, x: 0, y: 0, z: 0, turn: 0, ...change })
const still = { x: 0, z: 0 }
const launcher = piece('launcher', 'boing', { z: -.6, set: { speed: 3, delay: .5 } })

test('a gate dropped near a launcher snaps to its exit, facing the same way', () => {
  for (const turn of [0, 1, 2, 3]) {
    const fixed = { ...launcher, x: 0, z: 0, turn }
    const mouth = portsOf(fixed).find(p => p.id === 'out')!
    const loose = piece('gate', 'door', { x: mouth.at[0] + .1, z: mouth.at[2] - .08, turn: 0 })
    const snapped = snapPiece(loose, [fixed])
    const joined = connections([fixed, snapped])
    assert.ok(joined.some(({ from, to }) => from.piece !== to.piece), 'turn ' + turn)
  }
  const far = piece('gate', 'door', { x: 1.1, z: 1.1 })
  assert.equal(snapPiece(far, [launcher]), far)
})

test('resizing moves the connection points and out-of-range settings are refused', () => {
  const wide = piece('launcher', 'a', { set: { size: [.6, .3, .8] } })
  assert.deepEqual(portsOf(wide).find(p => p.id === 'out')!.at, [0, .24, .4])
  assert.deepEqual(machineOf(launcher).size, MACHINES.launcher.size)
  for (const bad of [{ speed: 90 }, { speed: NaN }, { size: [.1, .1, .1] }, { size: [.5, .3] }, { angle: 3 }, { dir: -1 },
    { trigger: 'always' }, { coat: 'mud' }, { course: 'first-run' }, [], 'x', null])
    assert.throws(() => parseSettings('launcher', bad), /Spring launcher/, JSON.stringify(bad))
})

test('the two sample pieces survive export and import, and older layouts still load', () => {
  const door = snapPiece(piece('gate', 'door', { z: -.3, set: { delay: 0, hold: 2 } }), [launcher])
  const level = { ...emptyLevel(), name: 'Two pieces', pieces: [launcher, door, { id: 'pad', kind: 'crash' as const, x: 0, y: 0, z: .8, turn: 0 }] }
  const back = parseLevelJson(JSON.stringify(parseLevel(level)))
  assert.deepEqual(back, level)
  assert.equal(connections(machinesIn(back.pieces)).length, 1)
  const old = { version: 1, name: 'Before machines', pieces: [{ id: 'r', kind: 'ramp', x: .2, y: 0, z: 0, turn: 1 }] }
  assert.deepEqual(parseLevel(old), old)
  assert.throws(() => parseLevel({ ...level, pieces: [{ ...launcher, x: 1.35 }] }), /inside/)
  assert.throws(() => parseLevel({ ...level, pieces: [{ ...launcher, set: { speed: 50 } }] }), /speed/)
})

test('a launcher winds up, throws whoever is in it, rests again, and resets', () => {
  const run = new MachineRun([launcher])
  run.tumble([0, .2, -.6])
  for (let i = 0; i < 24; i++) run.step(still, 1 / 60)
  assert.equal(run.parts[0]!.state.phase, 'windup')
  assert.equal(run.body!.held, 'boing')
  for (let i = 0; i < 18; i++) run.step(still, 1 / 60)
  assert.ok(run.body!.v[2] > 2 && run.body!.p[2] > -.5)
  assert.deepEqual(run.hear(), ['windup', 'launch'])
  for (let i = 0; i < 240; i++) run.step(still, 1 / 60)
  assert.equal(run.parts[0]!.state.phase, 'rest')
  assert.ok(run.standing, 'she gets up on her own')
  run.reset()
  assert.equal(run.body, undefined)
  assert.deepEqual(run.parts[0]!.state, { phase: 'rest', time: 0, amount: 0 })
})

test('a gate stops a body until its trigger opens it, then closes after its hold', () => {
  const door = (set: PlacedMachine['set']) => piece('gate', 'door', { set })
  const shut = new MachineRun([door({ trigger: 'targets' })])
  shut.tumble([0, .2, -.6], [0, 0, 1.5])
  for (let i = 0; i < 120; i++) shut.step({ x: 0, z: 1 }, 1 / 60)
  assert.ok(shut.body!.p[2] < 0, 'no targets are lit, so it stays shut')
  const kind = new MachineRun([door({ trigger: 'touch', delay: .1, hold: 1 })])
  kind.tumble([0, .2, -.6], [0, 0, 1.5])
  let open = 0
  for (let i = 0; i < 200; i++) { kind.step({ x: 0, z: 1 }, 1 / 60); open = Math.max(open, kind.parts[0]!.state.amount) }
  assert.equal(open, 1)
  assert.ok(kind.body!.p[2] > .3)
  assert.equal(kind.parts[0]!.state.amount, 0)
  const press = new MachineRun([door({ trigger: 'use', delay: 0 })])
  press.step({ ...still, use: true }, .05)
  assert.equal(press.parts[0]!.state.phase, 'active')
})

test('the same inputs give the same run at any frame rate', () => {
  const end = (fps: number) => {
    const run = new MachineRun([launcher])
    run.tumble([.1, .3, -.55])
    for (let i = 0; i < fps * 2; i++) run.step({ x: .4, z: 0 }, 1 / fps)
    return run.body!.p.map(n => n.toFixed(6))
  }
  assert.deepEqual(end(60), end(120))
  assert.deepEqual(end(60), end(40))
})

test('on foot a shut gate is solid and a launcher cup takes her', () => {
  const run = new MachineRun([piece('gate', 'door'), launcher])
  assert.ok(run.walk([0, 0, -.1], 0)[2] <= -.149)
  assert.deepEqual(run.walk([1, 0, 1], 0), [1, 0, 1])
  run.walk([.02, 0, -.6], 0)
  assert.ok(run.body, 'caught')
})
