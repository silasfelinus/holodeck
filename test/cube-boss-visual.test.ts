import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bossPlates, BOSS_PLATES } from '../packages/cube-world/bossVisual.ts'

test('boss armor has a bounded deterministic layout and monotonically disappears', () => {
  let previous = BOSS_PLATES
  for (let hp = 12; hp >= 0; hp--) {
    const layout = bossPlates(hp, 12)
    assert.equal(layout.length, BOSS_PLATES)
    assert.deepEqual(layout, bossPlates(hp, 12))
    assert.ok(layout.every(p => Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) <= 0.72))
    const visible = layout.filter(p => p.visible).length
    assert.ok(visible <= previous)
    previous = visible
  }
  assert.equal(previous, 0)
  assert.equal(bossPlates(100, 12).filter(p => p.visible).length, BOSS_PLATES)
  assert.equal(bossPlates(NaN, 0).filter(p => p.visible).length, 0)
})
