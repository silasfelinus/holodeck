import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PRACTICE_STYLES } from '../packages/hidden-worlds/practice-targets.ts'
import { GROUPS, ITEMS, ITEM_ORDER, REGISTER, TOY_IDS, counted, placeOf, shelfOf, toyCount } from '../packages/toys/items.ts'
import type { ToyId } from '../packages/toys/items.ts'

test('no toy is missing from the register, and what it says agrees with the shelves', () => {
  for (const id of ITEM_ORDER) assert.ok(REGISTER[id], id + ' has no line in REGISTER (packages/toys/items.ts)')
  for (const style of PRACTICE_STYLES) assert.ok(REGISTER[('target-' + style) as ToyId], style)
  for (const id of TOY_IDS) assert.ok(placeOf(id), id + ' can be found somewhere')
  const ar = new Set([...shelfOf('toys', true), ...shelfOf('party', true)]), page = new Set([...shelfOf('toys'), ...shelfOf('party')])
  for (const id of ITEM_ORDER.filter(id => !ITEMS[id].hidden)) {
    assert.equal(REGISTER[id].works.includes('ar'), ar.has(id), id + ' in AR')
    assert.equal(REGISTER[id].works.includes('flat'), page.has(id), id + ' on the page')
  }
})
test('a look at another toy, or half of one, is not one of the hundred', () => {
  const { have, want, groups } = toyCount()
  assert.equal(want, Object.values(GROUPS).reduce((a, b) => a + b)); assert.equal(have, TOY_IDS.filter(counted).length)
  for (const { group, want, have } of groups) assert.ok(have.length <= want, `${group} has more than it is to have: an extra?`)
  for (const id of TOY_IDS) { const { sameAs, missing } = REGISTER[id]; if (sameAs) assert.ok(REGISTER[sameAs] && !REGISTER[sameAs].sameAs, id); if (sameAs || missing) assert.ok(!counted(id), id) }
  assert.ok(!counted('bubble-gun'))
})
test('a headset try has a day and a device, and no emulator is one', () => {
  for (const id of TOY_IDS) { const { tried } = REGISTER[id]; if (tried) { assert.match(tried.on, /^20\d\d-\d\d-\d\d$/, id); assert.ok(tried.device && !/emul|simul|iwer|browser|chromium/i.test(tried.device), id) } }
})
