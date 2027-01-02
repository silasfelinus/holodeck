import assert from 'node:assert/strict'
import test from 'node:test'
import { DebbieMess, inBowlWater } from './debbie-mess.ts'
import { PlumberController } from './plumber-controller.ts'

test('mud and slime build up in layers, and soap foams and fades by itself', () => {
  const mess = new DebbieMess()
  assert.ok(mess.clean)
  mess.add('mud', .3); const once = mess.state.mud
  mess.add('mud', .3); assert.ok(mess.state.mud > once)
  mess.add('slime', .5); mess.add('soap', .8)
  assert.deepEqual(mess.words, ['muddy', 'slimy', 'soapy'])
  for (let i = 0; i < 8 * 60; i++) mess.step(1 / 60)
  assert.deepEqual(mess.words, ['muddy', 'slimy'])
  for (let i = 0; i < 9; i++) mess.add('mud')
  assert.equal(mess.state.mud, 1)
})

test('brushes loosen dirt, water clears it and leaves her wet, a dryer leaves enormous hair', () => {
  const mess = new DebbieMess()
  mess.add('mud', .9); mess.add('slime', .6)
  mess.scrub(1)
  assert.equal(mess.state.mud, .25)
  mess.add('soap', .7); mess.add('water', .5); mess.add('water', .5)
  assert.deepEqual(mess.words, ['wet'])
  for (let i = 0; i < 20; i++) mess.dry(.08)
  assert.equal(mess.state.wet, 0)
  assert.ok(mess.state.puff > .8)
  assert.deepEqual(mess.words, ['enormous hair'])
  mess.add('water', .6)
  assert.equal(mess.state.puff, 0, 'a dunk flattens it')
})

test('time alone dries her, without the hair; reset clears everything', () => {
  const mess = new DebbieMess()
  mess.add('water', 1)
  for (let i = 0; i < 30 * 60; i++) mess.step(1 / 60)
  assert.ok(mess.clean)
  for (const coat of ['mud', 'slime', 'soap', 'water'] as const) mess.add(coat, .4)
  mess.dry(.2); mess.reset()
  assert.ok(mess.clean)
  assert.deepEqual(mess.words, [])
  mess.add('mud', NaN); mess.dry(Infinity); mess.step(NaN)
  assert.ok(mess.clean)
})

test('only the water inside the goldfish bowl washes her, not its glass', () => {
  const bowl = { center: [0, 1, 0] as const, inner: .5, surface: 1.2 }
  assert.ok(inBowlWater([0, .9, .1], bowl))
  assert.ok(!inBowlWater([0, 1, .55], bowl), 'the shell')
  assert.ok(!inBowlWater([0, 1.35, 0], bowl), 'above the waterline')
})

test('a filthy Debbie moves exactly like a clean one', () => {
  const act = (dirty: boolean) => {
    const mess = new DebbieMess(), her = new PlumberController(), trace: unknown[] = []
    for (let i = 0; i < 180; i++) {
      if (dirty) { mess.add((['mud', 'slime', 'soap', 'water'] as const)[i % 4]!, .5); mess.step(1 / 60) }
      const a = her.step({ x: Math.sin(i / 20), z: 1, jump: i % 50 === 3, slide: i % 70 === 40 }, 1 / 60)
      trace.push(a.position, a.yaw, a.motion)
    }
    return trace
  }
  assert.deepEqual(act(true), act(false))
})
