import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_HEAD_FEATURES, HEAD_FEATURES, parseHeadFeatures } from '../packages/scene-protocol/head-features.ts'
import { DEFAULT_STARTER_PIECES } from '../packages/scene-protocol/starter-costume.ts'
import { buildCompanionMesh } from '../apps/client/src/companionMesh.ts'
import { rigPalette } from '../apps/client/src/rigPalette.ts'
import { parseAccountAppearance, parseAvatarAccount, parseAvatarUpdate } from '../packages/scene-protocol/player-appearance.ts'
import { parsePresenceFrame, parsePoseUpdate } from '../packages/scene-protocol/presence.ts'
import { projectAvatarGeometry } from '../apps/client/src/avatarGeometryPreview.ts'

const look = { body: 'default' as const, skin: '#ab9876', hair: '#123456', outfit: '#abcdef', gloves: '#001122' }
const head = parseHeadFeatures({ ...DEFAULT_HEAD_FEATURES, hairstyle: 'curls', eyes: 'round', brows: 'arched', nose: 'button',
  mouth: 'smile', beard: 'goatee', iris: 'green' })
test('all head geometry choices are distinct and remain bound to the shared skeleton', () => {
  const base = buildCompanionMesh('player')
  for (const slot of ['hairstyle','eyes','brows','nose','mouth','beard'] as const) {
    const variants = HEAD_FEATURES[slot].map(value => {
      const model = buildCompanionMesh('player', DEFAULT_STARTER_PIECES, parseHeadFeatures({ ...DEFAULT_HEAD_FEATURES, [slot]: value }))
      assert.deepEqual(model.outfit, base.outfit)
      assert.deepEqual(model.footwear, base.footwear)
      for (const g of Object.values(model)) {
        const n = g.positions.length/3
        assert.equal(g.weights.length, n*4)
        assert.ok(g.positions.every(Number.isFinite))
        assert.ok(g.indices.every(i => Number.isInteger(i) && i >= 0 && i < n))
      }
      return JSON.stringify(model)
    })
    assert.equal(new Set(variants).size, HEAD_FEATURES[slot].length, slot)
  }
  const mohawk = parseHeadFeatures({ ...head, hairstyle: 'mohawk' })
  const tall = buildCompanionMesh('player', DEFAULT_STARTER_PIECES, mohawk)
  const hatted = buildCompanionMesh('player', { ...DEFAULT_STARTER_PIECES, headwear: 'top-hat' }, mohawk)
  assert.notDeepEqual(tall.hair.positions, hatted.hair.positions)
  assert.equal(rigPalette('player', { ...look, head }).iris, '#42936e')
  assert.notDeepEqual(projectAvatarGeometry('player', look, 0), projectAvatarGeometry('player', { ...look, head }, 0))
})
test('the optional head survives account receipts, CAS updates and server-owned presence only', () => {
  const appearance = { ...look, head }
  const receipt = { version: 1, revision: 7, appearance }
  assert.deepEqual(parseAvatarAccount(receipt), receipt)
  assert.deepEqual(parseAvatarUpdate({ baseRevision: 7, appearance }).appearance, appearance)
  assert.deepEqual(parseAccountAppearance(receipt), appearance)
  const pose = { mode: 'desktop', head: { position: [0,1,0], rotation: [0,0,0,1] }, left: null, right: null }
  const peer = { id: 'a'.repeat(32), sequence: 1, pose, appearance }
  const frame = { type: 'presence', revision: 1, self: 'b'.repeat(32), players: [peer] }
  assert.deepEqual(parsePresenceFrame(frame).players[0]?.appearance, appearance)
  assert.throws(() => parsePoseUpdate({ type: 'pose', revision: 1, sequence: 1, pose, appearance }))
  assert.throws(() => parseAvatarAccount({ ...receipt, appearance: { ...appearance, head: { ...head, iris: 'url:bad' } } }))
  assert.deepEqual(parseAvatarAccount({ ...receipt, appearance: look }).appearance, look)
})
