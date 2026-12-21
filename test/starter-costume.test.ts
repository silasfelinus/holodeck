import test from 'node:test'
import assert from 'node:assert/strict'
import { STARTER_COSTUME, DEFAULT_STARTER_PIECES, parseStarterPieces } from '../packages/scene-protocol/starter-costume.ts'
import { parsePlayerAppearance } from '../packages/scene-protocol/player-appearance.ts'
import { buildCompanionMesh } from '../apps/client/src/companionMesh.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'

test('each slot changes its own skinned geometry, not just the palette', () => {
  for (const slug of ['serendipity', 'sabrina'] as const) {
    const base = buildCompanionMesh(slug)
    const checks = { top: 'outfit', bottom: 'bottom', footwear: 'footwear', headwear: 'headwear' } as const
    for (const slot of Object.keys(checks) as (keyof typeof checks)[]) {
      for (const piece of STARTER_COSTUME[slot]) {
        if (piece === DEFAULT_STARTER_PIECES[slot]) continue
        const changed = buildCompanionMesh(slug, parseStarterPieces({ ...DEFAULT_STARTER_PIECES, [slot]: piece }))
        assert.notDeepEqual(changed[checks[slot]].positions, base[checks[slot]].positions)
        for (const other of Object.keys(checks) as (keyof typeof checks)[]) {
          if (other !== slot) assert.deepEqual(changed[checks[other]].positions, base[checks[other]].positions)
        }
      }
    }
    for (const top of STARTER_COSTUME.top) for (const bottom of STARTER_COSTUME.bottom) for (const footwear of STARTER_COSTUME.footwear) for (const headwear of STARTER_COSTUME.headwear) {
      const mesh = buildCompanionMesh(slug, { top, bottom, footwear, headwear })
      let triangles = 0
      for (const g of Object.values(mesh)) {
        const n = g.positions.length / 3
        triangles += g.indices.length / 3
        assert.equal(g.joints.length, n * 4)
        assert.equal(g.weights.length, n * 4)
        assert.ok(g.indices.every(i => i >= 0 && i < n))
        for (let i = 0; i < n; i++) assert.ok(Math.abs(g.weights.slice(i*4,i*4+4).reduce((a,b)=>a+b,0)-1)<1e-8)
      }
      assert.ok(triangles < 10000, slug + ': ' + triangles)
    }
  }
})

test('legacy appearances remain valid; independent slot choices are strictly allowlisted', () => {
  const old = { body: 'default', skin: '#abcdef', hair: '#abcdef', outfit: '#abcdef', gloves: '#abcdef' }
  assert.deepEqual(parsePlayerAppearance(old), old)
  const changed = { ...old, pieces: { ...DEFAULT_STARTER_PIECES, top: 'tailcoat', headwear: 'beret' } }
  assert.deepEqual(parsePlayerAppearance(changed), changed)
  assert.throws(() => parsePlayerAppearance({ ...changed, pieces: { ...changed.pieces, top: 'arbitrary URL' } }))
})

test('native tablet maps each costume slot and save/back controls', () => {
  assert.equal(tabletActionAt('avatar-wardrobe', 500, 485), 'avatar-pieces')
  assert.equal(tabletActionAt('avatar-pieces', 100, 250), 'avatar-piece-top')
  assert.equal(tabletActionAt('avatar-pieces', 500, 250), 'avatar-piece-bottom')
  assert.equal(tabletActionAt('avatar-pieces', 100, 325), 'avatar-piece-footwear')
  assert.equal(tabletActionAt('avatar-pieces', 500, 325), 'avatar-piece-headwear')
  assert.equal(tabletActionAt('avatar-pieces', 600, 450), 'avatar-save')
})
