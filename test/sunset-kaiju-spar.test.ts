import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KaijuSpar, visibleSparTime } from '../packages/sunset/kaijuSpar.ts'
import { kaijuKey } from '../packages/sunset/kaiju.ts'

test('Brawl has explicit starts, eight fair live pads, and no duplicate points', () => {
  const p = new KaijuSpar(), roles: string[] = []
  assert.equal(p.view(0).active, false)
  assert.equal(p.strike('left', 0.5), false)
  p.start(1, false)
  assert.equal(p.view(1.5).side, null)
  let now = 2
  for (let i = 0; i < 8; i++, now++) {
    const { side } = p.view(now)
    assert.ok(side); roles.push(side)
    assert.equal(p.strike(side === 'left' ? 'right' : 'left', now), false)
    assert.equal(p.strike(side, now), true)
    assert.equal(p.strike(side, now), false)
  }
  assert.deepEqual(roles.reduce((a, b) => ({ ...a, [b]: (a[b] ?? 0) + 1 }), {} as Record<string, number>), { left: 4, right: 4 })
  assert.equal(p.view(now).score, 8)
  assert.equal(p.view(now).done, true)
  p.start(now, false)
  assert.equal(p.view(now).score, 0)
  p.leave()
  assert.equal(p.view(now + 1).active, false)
})

test('tracked hands must be seen neutral after start or dropout, and a held hand cannot score twice', () => {
  const p = new KaijuSpar()
  p.start(0, false)
  p.hands({ left: 1 }, 1)
  assert.equal(p.view(1).score, 0)
  p.hands({ left: 0 }, 1.1)
  p.hands({}, 1.2)
  p.hands({ left: 1 }, 1.3)
  assert.equal(p.view(1.3).score, 0)
  p.hands({ left: 0 }, 1.4)
  p.hands({ left: 1 }, 1.5)
  p.hands({ left: 1, right: 1 }, 2.6)
  assert.equal(p.view(2.6).score, 1)
  p.hands({ right: 0 }, 2.7)
  p.hands({ right: 1 }, 2.8)
  assert.equal(p.view(2.8).score, 2)
})

test('regular targets move within a bounded lane, reduced motion holds still and gives a longer window', () => {
  const standard = new KaijuSpar(), gentle = new KaijuSpar()
  standard.start(10, false); gentle.start(10, true)
  for (let now = 11; now < 14.6; now += 0.1) {
    assert.ok(Math.abs(standard.view(now).shift) <= 0.85)
    assert.equal(gentle.view(now).shift, 0)
  }
  assert.equal(standard.view(15).index, 1)
  assert.equal(gentle.view(15).index, 0)
  assert.equal(standard.view(100).done, true)
  assert.equal(gentle.view(100).done, true)
  assert.equal(kaijuKey(0.15, 0.8), 'brawl')
  assert.equal(kaijuKey(0.5, 0.8, true), 'reset')
  assert.equal(kaijuKey(0.8, 0.8, true), 'release')
})


test('a frame drop does not consume the unrendered sparring cue', () => {
  const p = new KaijuSpar()
  let now = 0
  p.start(now, false)
  now += visibleSparTime(30, false)
  assert.equal(now, 0)
  for (let i = 0; i < 20; i++) now += visibleSparTime(1.4, true)
  assert.ok(now < 2.01)
  assert.equal(p.view(now).side, 'left')
  assert.ok(p.strike('left', now))
})
