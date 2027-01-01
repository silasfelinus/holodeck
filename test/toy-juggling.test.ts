import assert from 'node:assert/strict'
import test from 'node:test'
import { ArToyWorld } from '../packages/hidden-worlds/ar-toy-world.ts'
import { fall, Grasp, thrown } from '../packages/toys/hold.ts'
import { ITEMS, shelfOf } from '../packages/toys/items.ts'
import { isJuggling, JUGGLING } from '../packages/toys/jugglingKit.ts'
import { PICTURED, shape } from '../packages/toys/shapes.ts'

for (const id of Object.keys(JUGGLING).filter(isJuggling)) {
  test(id + ' is a non-scoring pictured toy with a distinct authored grip', () => {
    assert.ok(shelfOf('toys', true).includes(id))
    assert.equal(ITEMS[id].weapon, false)
    assert.equal(ITEMS[id].board, null)
    assert.equal(PICTURED[id]?.[0]?.shape, id)
    const mesh = shape(id)
    assert.ok(mesh.indices.length > 0 && mesh.positions.every(Number.isFinite))
    const half = JUGGLING[id].radius, grip = JUGGLING[id].gripToCenter
    assert.ok(mesh.positions.every((p, n) => n % 3 === 1 || Math.abs(p) <= half))
    if (id === 'juggling-ball') assert.ok(grip[2] > 0 && grip[1] === 0)
    else assert.ok(grip[1] > .08 && grip[2] === 0)
  })

  test(id + ' settles at its prop radius on a nonzero tracked floor and nowhere on lost tracking', () => {
    const world = new ArToyWorld(), floor = 2.15, radius = JUGGLING[id].radius
    world.track(floor)
    const prop = thrown([0, floor + .9, 0], [.2, 1.8, -.12])
    let impacts = 0
    for (let i = 0; i < 400; i++) if (fall(prop, 1 / 90, world, radius)) impacts++
    assert.ok(impacts > 0)
    assert.equal(prop.rest, 1)
    assert.ok(Math.abs(prop.at[1] - floor - radius) < .004)
    world.track(undefined)
    const missing = thrown([0,floor + .9,0], [0,0,0])
    for (let i = 0; i < 180; i++) assert.equal(fall(missing, 1/90, world, radius), false)
    assert.ok(missing.at[1] < floor)
  })
}

test('grip-release and quick catch both work without auto-return', () => {
  const hand = new Grasp()
  assert.equal(hand.step(true, 1, true), null)
  assert.equal(hand.step(false, 1.1, true), 'drop')
  assert.equal(hand.step(true, 1.3, false), 'take')
  assert.equal(hand.step(false, 1.4, true), null)
})
