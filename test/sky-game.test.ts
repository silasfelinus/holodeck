import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isSkyTabletAction, tabletActionAt } from '../apps/client/src/toolkitState.ts'
import { isSkyPreset } from '../packages/scene-protocol/sky.ts'

test('the sky game uses its own settings controls and does not become a savable room sky', () => {
  for (const [x, key] of [[125, 'sky-game'], [525, 'sky-game-dome']] as const) {
    assert.equal(tabletActionAt('sky', x, 405), key)
    assert.ok(isSkyTabletAction(key))
    assert.ok(!isSkyPreset(key))
  }
  assert.equal(tabletActionAt('sky', 681, 475), 'sky-save')
  assert.equal(tabletActionAt('sky', 410, 338), 'effects')
  assert.equal(isSkyPreset('constellation-prize'), false)
})
