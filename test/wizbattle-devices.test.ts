// WizBattle on every kind of device: what is kept, what keys, sticks, thumbs and
// a turned phone come to, the help that thumbs get, the map, and that no device
// can do what another cannot.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ACTIONS, OPTIONS, SPOTS, TOUCH_BUTTONS, actionOf, bindable, keyName, lensOf, parseOptions, rebind } from '../apps/client/src/wizOptions.ts'
import { WizPadReader, stepTo } from '../apps/client/src/wizPad.ts'
import type { PadLike } from '../apps/client/src/wizPad.ts'
import { AimHelp, lookRate, stick, tiltLook } from '../apps/client/src/wizAim.ts'
import { STEADY, Steady, shownAs } from '../apps/client/src/wizSteady.ts'
import { wild } from '../packages/wizbattle/moves.ts'
import { MAP_REACH, onMap } from '../apps/client/src/wizMap.ts'
import { DT, Match, PACE, still } from '../packages/wizbattle/match.ts'
import type { Input } from '../packages/wizbattle/match.ts'

test('settings come back as they were kept, and anything else comes back as the usual', () => {
  assert.deepEqual(parseOptions(null), OPTIONS); assert.deepEqual(parseOptions([]), OPTIONS); assert.deepEqual(parseOptions({ fov: NaN, mouse: 'fast', keys: 7, spots: { fire: [1] }, turn: 12, edges: 'x' }), OPTIONS)
  const mine = { ...OPTIONS, fov: 104, turn: 'slow' as const, edges: 'strong' as const, seated: true, spots: { ...SPOTS, jump: [7, 2] as [number, number] } }
  assert.deepEqual(parseOptions(JSON.parse(JSON.stringify(mine))), mine)
  assert.deepEqual([parseOptions({ fov: 500, mouse: 0 }).fov, parseOptions({ fov: 500, mouse: 0 }).mouse], [115, 0.2])
})

test('every action keeps a key of its own, whatever is changed to what', () => {
  let o = rebind(OPTIONS, 'jump', 'KeyE')
  assert.equal(actionOf(o, 'KeyE'), 'jump'); assert.equal(o.keys.plant, 'Space', 'whoever had it gets the old one'); assert.equal(actionOf(o, 'KeyQ'), 'plant', 'the spare key still works')
  for (const code of ['Digit1', 'ArrowUp', 'Escape', 'KeyX', 'Enter', 'F5', '']) { assert.ok(!bindable(code), code); assert.equal(rebind(o, 'jump', code), o) }
  o = rebind(o, 'fire', 'ShiftRight')
  assert.equal(actionOf(o, 'ShiftRight'), 'fire', 'a spare key can be given away')
  const kept = parseOptions({ keys: { ahead: 'KeyS', back: 'KeyS', left: 'KeyW' } }), used = ACTIONS.map(a => kept.keys[a]).filter(Boolean)
  assert.equal(new Set(used).size, used.length)
  assert.deepEqual([keyName('ShiftLeft'), keyName('KeyE'), keyName('BracketLeft')], ['SHIFT', 'E', 'BRACKET LEFT'])
})

test('the usual view is the one the game had, and a phone held upright still sees something', () => {
  assert.ok(Math.abs(lensOf(OPTIONS.fov, 16 / 9) - 1.06) < 0.02)
  const wide = 2 * Math.atan(Math.tan(lensOf(92, 0.5) / 2) * 0.5)
  assert.ok(wide > 0.9 && lensOf(92, 0.5) < 2.1, String(wide))
})

test('the touch buttons do not lie on each other, and there is one for every power', () => {
  for (const a of TOUCH_BUTTONS) for (const b of TOUCH_BUTTONS) if (a < b) {
    const apart = Math.hypot(SPOTS[a][0] - SPOTS[b][0], SPOTS[a][1] - SPOTS[b][1]), need = (a === 'fire' || b === 'fire') ? 1.25 : 1
    assert.ok(apart >= need, `${a} and ${b}: ${apart}`)
  }
})

const pad = (axes: number[], down: number[] = [], more: Partial<PadLike> = {}): PadLike => ({ index: 0, connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })), ...more })
test('a controller: sticks with their slack out, held buttons held, and single presses once', () => {
  const reader = new WizPadReader()
  assert.equal(reader.read([null]), null)
  assert.equal(reader.read([pad([0, 0, 0, 0], [7], { mapping: '' })]), null, 'one the browser does not know the layout of')
  let r = reader.read([pad([0.05, -1, 0.9, 0], [7, 3])])!
  assert.deepEqual([r.move[0] > 0 && r.move[0] < 0.1, r.move[1] > 0.95, r.look[0] > 0.8, r.fire, r.weapon, r.busy], [true, true, true, true, 1, true])
  r = reader.read([pad([0, -1, 0, 0], [7, 3])])!
  assert.deepEqual([r.fire, r.weapon], [true, 0], 'still held is not pressed again')
  assert.deepEqual(reader.read([pad([0.1, 0.05, 0, 0])])!.move, [0, 0])
  // One button is the tongue while it is down, and the weapon before as it goes down: whose it is depends on what somebody has grown.
  r = reader.read([pad([0, 0, 0, 0], [4])])!; assert.deepEqual([r.tongue, r.before, r.weapon], [true, true, 0])
  r = reader.read([pad([0, 0, 0, 0], [4])])!; assert.deepEqual([r.tongue, r.before], [true, false])
  // Whichever is touched last is the one that counts.
  assert.equal(reader.read([pad([0, 0, 0, 0]), pad([0, 0, 0, 0], [0], { index: 1 })])!.yes, true)
  assert.deepEqual(stick(0.1, 0), [0, 0]); assert.ok(Math.hypot(...stick(1, 1)) <= 1.0001)
  assert.ok(lookRate([0.3, 0], 1)[0] < 0.3 * lookRate([1, 0], 1)[0])
})

test('steps between buttons go to the next one that way, and stay put at the edge', () => {
  const grid = [0, 1, 2].flatMap(y => [0, 1, 2].map(x => ({ id: x + ',' + y, x: x * 100, y: y * 80, w: 90, h: 70 })))
  assert.equal(stepTo(grid, null, [1, 0]), '0,0'); assert.equal(stepTo(grid, '0,0', [1, 0]), '1,0'); assert.equal(stepTo(grid, '1,0', [0, 1]), '1,1'); assert.equal(stepTo(grid, '2,1', [1, 0]), '2,1')
})

test('the help with aiming slows a thumb near somebody, and never turns for anybody who does nothing', () => {
  const eyes: [number, number, number] = [0, 1.6, 0], at = (x: number) => [{ id: 1, at: [x, 1.6, 10] as [number, number, number], wide: 0.45 }]
  const help = new AimHelp()
  assert.deepEqual(help.step([0.02, 0], 1.5, 0, eyes, at(0), true, DT), [0.02, 0], 'nobody near the middle: no help')
  const [slow] = help.step([0.02, 0], 0, 0, eyes, at(0), true, DT)
  assert.ok(slow < 0.02 && slow >= 0.02 * 0.5)
  help.rest(); help.step([0, 0], 0, 0, eyes, at(0), false, DT)
  assert.deepEqual(help.step([0, 0], 0, 0, eyes, at(1), false, DT), [0, 0], 'hands off: nothing')
  help.rest(); help.step([0, 0], 0, 0, eyes, at(0), true, DT)
  const [drift] = help.step([0, 0], 0, 0, eyes, at(0.3), true, DT)
  assert.ok(drift > 0 && drift <= 0.9 * DT + 1e-9, 'a part of their pace, and never more than so much')
})

test('turning the device turns the view the same way, however it is held', () => {
  const near = (got: [number, number], want: [number, number]) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]!) < 1e-6, JSON.stringify([got, want])))
  const quarter = Math.PI / 2
  // Upright in the hand: a turn to the right is a turn back about the edge that points up.
  near(tiltLook({ alpha: 0, beta: 0, gamma: -90 }, { x: 0, y: 9.8, z: 0 }, 0, 1), [quarter, 0]); near(tiltLook({ alpha: 0, beta: 90, gamma: 0 }, { x: 0, y: 9.8, z: 0 }, 0, 1), [0, quarter])
  // On its side, with the picture turned along.
  near(tiltLook({ alpha: 0, beta: -90, gamma: 0 }, { x: 9.8, y: 0, z: 0 }, 90, 1), [quarter, 0]); near(tiltLook({ alpha: 0, beta: 0, gamma: -90 }, { x: 9.8, y: 0, z: 0 }, 90, 1), [0, quarter])
  // The same from makers who weigh it upside down, and lying nearly flat.
  near(tiltLook({ alpha: 0, beta: -90, gamma: 0 }, { x: -9.8, y: 0, z: 0 }, 90, 1), [quarter, 0]); near(tiltLook({ alpha: -90, beta: 0, gamma: 0 }, { x: 0, y: 0, z: 9.8 }, 90, 1), [quarter, 0])
  near(tiltLook(null, null, 0, 1), [0, 0])
})

test('on the map, ahead is up and right is right', () => {
  const [x, y] = onMap([0, 0, 0], Math.PI / 2, [10, 0, 0], 1); assert.ok(Math.abs(x) < 1e-9 && Math.abs(y + 10) < 1e-9)
  const [rx, ry] = onMap([0, 0, 0], Math.PI / 2, [0, 0, -5], 1); assert.ok(Math.abs(rx - 5) < 1e-9 && Math.abs(ry) < 1e-9)
  assert.ok(MAP_REACH < 24, 'it shows the lanes round somebody, not the whole arena')
})

test('real steps in a headset are a lunge and a walk, and nobody outruns a stick with them', () => {
  const run = (play: (i: number) => Partial<Input>, seconds: number) => {
    const match = new Match({ seed: 3, arena: 'undergloop', target: 0, countdown: 0, fighters: [{ name: 'A', kind: 'human' }, { name: 'B', kind: 'human' }] }), me = match.state.fighters[0]!
    match.step(new Map()); match.step(new Map())
    let far = 0
    for (let i = 0; i < seconds / DT; i++) { const was = [...me.at]; match.step(new Map([[me.id, { ...still(me.yaw), ...play(i) }]])); far += Math.min(1, Math.hypot(me.at[0] - was[0]!, me.at[2] - was[2]!)) }
    return far
  }
  // To and fro, so that no wall ends it.
  const pace = (i: number): [number, number] => [Math.floor(i / 6) % 2 ? 0.1 : -0.1, 0]
  const lunge = run(i => ({ nudge: i < 6 ? [0.1, 0] : [0, 0] }), 0.2), sprint = run(i => ({ nudge: pace(i) }), 5)
  assert.ok(lunge > 0.5, `a step of 0.6 m counts whole: ${lunge}`)
  assert.ok(sprint <= PACE.lunge + PACE.walk * 5 + 0.2 && sprint > 6, `${sprint} m in five seconds`)
})

test('whoever would rather not come along sees a leap as a few still pictures, and never more than three cuts a second', () => {
  const steady = new Steady(), eyes = (t: number): [number, number, number] => [t * 9, Math.max(0, 14 * t - 13 * t * t), 0]
  let cuts = 0, was = eyes(0), moved = 0, last = -1, soonest = 9
  for (let t = 0; t < 1; t += DT) {
    const { at, cut } = steady.step(eyes(t), true, DT), step = Math.hypot(at[0] - was[0], at[1] - was[1], at[2] - was[2])
    if (cut) { cuts++; if (last >= 0) soonest = Math.min(soonest, t - last); last = t } else moved = Math.max(moved, step)
    was = at
  }
  assert.equal(moved, 0, 'between two cuts nothing moves'); assert.ok(cuts >= 2 && cuts <= 3 && soonest >= STEADY.every - DT, `${cuts} cuts, ${soonest} s apart`)
  assert.ok(steady.holds)
  const down = steady.step([9.4, 0, 0], false, DT); assert.deepEqual([down.at, down.cut, steady.holds], [[9.4, 0, 0], true, false], 'and then they are where their body is')
  assert.equal(steady.step([9.5, 0, 0], false, DT).cut, false, 'walking is never cut')
  // What somebody really walks shows at once, whatever their mutant is doing.
  steady.step([0, 0, 0], true, DT, [0, 0]); assert.deepEqual(steady.step([0.1, 1, 0], true, DT, [0.1, 0]).at, [0.1, 0, 0])
  assert.deepEqual([shownAs('edges', true, true), shownAs('edges', true, false), shownAs('edges', false, true), shownAs('smooth', true, true), shownAs('steps', false, false)], ['steps', 'edges', 'edges', 'smooth', 'steps'])
})

test('an ordinary jump and a run are nothing to be spared from; a leap, a jet, a tongue and a tunnel are', () => {
  const ways = (taken: string[], play: (i: number) => Partial<Input>) => {
    const match = new Match({ seed: 5, arena: 'undergloop', target: 0, countdown: 0, fighters: [{ name: 'A', kind: 'human' }, { name: 'B', kind: 'human' }] }), me = match.state.fighters[0]!
    me.taken = taken
    match.step(new Map()); match.step(new Map())
    let any = false
    me.fuel = 60
    for (let i = 0; i < 100; i++) { match.step(new Map([[me.id, { ...still(me.yaw), ...play(i) }]])); any ||= wild(me) }
    return any
  }
  assert.equal(ways([], i => ({ move: [i % 40 < 20 ? 1 : -1, 0], jump: i % 50 === 5, dash: i === 60 })), false)
  for (const [taken, play] of [['frog-legs', i => ({ jump: i < 50 })], ['rocket-butt', () => ({ jump: true })], ['burrow', () => ({ dash: true })], ['grapple-tongue', () => ({ tongue: true, aim: [0, 1, 0] })]] as [string, (i: number) => Partial<Input>][]) assert.ok(ways([taken], play), taken)
})
