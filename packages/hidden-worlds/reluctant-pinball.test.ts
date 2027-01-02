import assert from 'node:assert/strict'
import test from 'node:test'
import { DebbieMess } from './debbie-mess.ts'
import { connections } from './machine-piece.ts'
import { MachineRun } from './machine-run.ts'
import type { MachineCue, MachineInput } from './machine-run.ts'
import { openReluctantPinball } from './reluctant-pinball.ts'
import { machinesIn, padsIn, parseLevelJson } from './stunt-layout.ts'

const open = () => { const { pieces } = openReluctantPinball(); return new MachineRun(machinesIn(pieces), padsIn(pieces)) }
const climb = (run: MachineRun) => assert.ok(run.climbIn([-1.05, 0, -.9]))
/** One player: picks a side at the fork, and flips as she reaches the flippers, unless they are asleep. */
function play(run: MachineRun, side: -1 | 1, awake = (_launches: number) => true, until = 60, fps = 60) {
  const mess = new DebbieMess(), cues: MachineCue[] = [], forks = new Set<string>()
  let launches = 0, press = 0, seconds = 0, dirtiest = 0
  for (; seconds < until && run.body; seconds += 1 / fps) {
    const b = run.body, tabled = b.p[1] > .6 && !b.inside && !b.held
    press -= 1 / fps
    if (tabled && !run.cleared && awake(launches) && b.v[2] < -.1 && press < -.17 && b.p[2] - .1 * Math.abs(b.v[2]) < -.42) press = .23
    const input: MachineInput = { x: b.inside ? side : 0, z: 0, use: press > 0 }
    if (b.inside === 'choice') forks.add(b.p[0] < 0 ? 'left' : 'right')
    run.step(input, 1 / fps)
    for (const splash of run.splashed()) mess.take(splash)
    dirtiest = Math.max(dirtiest, mess.state.mud + mess.state.slime)
    for (const cue of run.hear()) { cues.push(cue); if (cue === 'launch') launches++ }
    if (run.standing) break
  }
  return { cues, launches, seconds, mess, dirtiest, forks }
}

test('the run is ordinary layout data: it loads, joins up and survives a save', () => {
  const level = openReluctantPinball(), joined = connections(machinesIn(level.pieces)).map(c => [c.from.piece, c.to.piece].sort().join('+'))
  for (const pair of ['up+whoosh', 'down+up', 'down+turn', 'choice+turn', 'belt+wash-door', 'u1+wash-door', 'u1+u2', 'brushes+u2', 'brushes+suds', 'jets+suds', 'blow+jets'])
    assert.ok(joined.includes(pair), pair + ' in ' + joined)
  assert.deepEqual(parseLevelJson(JSON.stringify(level)), level)
})

for (const side of [-1, 1] as const) test(`start to finish by the ${side < 0 ? 'left' : 'right'} fork`, () => {
  const run = open(); climb(run)
  const { cues, seconds, mess, dirtiest, launches } = play(run, side)
  assert.ok(run.finished, `${seconds} ${launches} ${JSON.stringify(run.body)}`)
  for (const cue of ['launch', 'lift', 'target', 'cleared', 'gate', 'wash', 'pop'] as const) assert.ok(cues.includes(cue), cue + ' in ' + cues)
  assert.ok(dirtiest > .2, 'she should have got dirty: ' + dirtiest)
  assert.ok(mess.state.mud < .05 && mess.state.slime < .05 && mess.state.puff > .5, JSON.stringify(mess.state))
  const up = run.standing!
  assert.equal(up.position[1], .1, 'standing on the pad')
  run.release()
  assert.equal(run.idle.length, 0)
  for (let t = 0; t < 2; t += 1 / 60) run.step({ x: 0, z: 0 }, 1 / 60)
  assert.deepEqual(run.idle.map(b => b.at.map(n => +n.toFixed(2))), [[-1.24, .2, -.74]], 'a fresh ball waits at the start')
})

test('an early miss rides the belt back for another go', () => {
  const run = open(); climb(run)
  const { launches } = play(run, -1, shots => shots > 1)
  assert.ok(run.finished); assert.ok(launches >= 2, String(launches))
})

test('a late miss, or giving up half way, resets to exactly the authored run', () => {
  const fresh = open()
  for (const stop of [.3, 1.5, 4, 6.5, 9, 14]) {
    const run = open(); climb(run); play(run, 1, undefined, stop)
    run.reset()
    assert.deepEqual({ parts: run.parts, idle: run.idle, body: run.body }, { parts: fresh.parts, idle: fresh.idle, body: undefined }, String(stop))
    climb(run); const again = play(run, -1); const first = open(); climb(first)
    assert.equal(again.seconds, play(first, -1).seconds)
  }
})

test('she always gets out, whatever the frame rate', () => {
  for (const fps of [24, 30, 60, 72, 90]) for (const side of [-1, 1] as const) {
    const run = open(); climb(run); play(run, side, undefined, 90, fps)
    assert.ok(run.finished, `${fps} ${side}`)
  }
})

test('a ball pops only when it rolls onto the pad', () => {
  const at = (p: [number, number, number], v: [number, number, number]) => {
    const run = open(); climb(run); run.body!.p = [...p]; run.body!.v = [...v]
    for (let i = 0; i < 20; i++) run.step({ x: 0, z: 0 }, 1 / 60)
    return run.finished
  }
  assert.equal(at([-.5, .2, -1.2], [-1, 0, 0]), true)
  assert.equal(at([-.5, .2, -1.2], [.5, 0, 0]), false, 'rolling away')
  assert.equal(at([-.9, .2, -.74], [-.8, 0, 0]), false, 'the belt runs beside it')
})
