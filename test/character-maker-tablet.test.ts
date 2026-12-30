import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TAB_X, tabletActionAt, tabletTabAt, tabletTabs, tabOf, tabWidth } from '../apps/client/src/toolkitState.ts'

test('Character Maker has one main header hit for guest and admin without moving initial Powers or taking Settings', () => {
  for (const admin of [false,true]) {
    const tabs = tabletTabs(admin)
    assert.equal(tabs[0]?.[0],'powers')
    assert.equal(tabs.at(-1)?.[0],'comfort')
    const i = tabs.findIndex(([id]) => id === 'avatar-wardrobe')
    assert.equal(tabs[i]?.[1],'Character Maker')
    const x = TAB_X(i,tabs.length) + tabWidth(tabs.length)/2
    assert.equal(tabletTabAt(x,117,admin),'avatar-wardrobe')
    assert.equal(tabletActionAt('powers',x,117,{admin}),'avatar-wardrobe')
    assert.equal(tabletActionAt('looks',x,117,{admin}),'avatar-wardrobe')
    assert.equal(tabletTabAt(x,151,admin),undefined)
    assert.equal(tabletTabAt(x,NaN,admin),undefined)
  }
  for (const page of ['avatar-wardrobe','avatar-head','avatar-pieces','avatar-makeover'] as const) assert.equal(tabOf(page),'avatar-wardrobe')
  assert.equal(tabOf('looks'),'comfort')
  assert.equal(tabOf('effects'),'comfort')
})
