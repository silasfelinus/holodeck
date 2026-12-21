import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectAvatarGeometry } from '../apps/client/src/avatarGeometryPreview.ts'
import { DEFAULT_STARTER_PIECES } from '../packages/scene-protocol/starter-costume.ts'
import type { PlayerAppearance } from '../packages/scene-protocol/player-appearance.ts'

const look: PlayerAppearance = { body: 'default', skin: '#ab9876', hair: '#123456', outfit: '#abcdef', gloves: '#001122' }

test('preview projects the full shared mesh with deterministic sorted finite triangles', () => {
  const model = projectAvatarGeometry('player', look, 0)
  assert.deepEqual(model, projectAvatarGeometry('player', look, 0))
  assert.ok(model.length > 100 && model.length < 10000)
  assert.ok(model.every((t, i) => t.points.flat().every(Number.isFinite) && (i === 0 || t.depth >= model[i-1]!.depth)))
  assert.ok(model.some(t => t.channel === 'footwear'))
  assert.ok(model.some(t => t.channel === 'hair'))
  assert.ok(model.some(t => t.channel === 'gloves'))
  assert.notDeepEqual(model, projectAvatarGeometry('player', look, Math.PI/2))
})
test('actual outfit and character geometry changes in the preview', () => {
  const hat = projectAvatarGeometry('player', { ...look, pieces: { ...DEFAULT_STARTER_PIECES, top: 'tailcoat', headwear: 'top-hat' } }, 0)
  const plain = projectAvatarGeometry('player', look, 0)
  assert.ok(hat.some(t => t.channel === 'headwear'))
  assert.ok(!plain.some(t => t.channel === 'headwear'))
  assert.notDeepEqual(plain.filter(t => t.channel === 'outfit'), hat.filter(t => t.channel === 'outfit'))
  assert.notDeepEqual(plain.filter(t => t.channel === 'hair'), projectAvatarGeometry('serendipity', look, 0).filter(t => t.channel === 'hair'))
})
