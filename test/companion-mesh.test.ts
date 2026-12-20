import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCompanionMesh, companionJoints } from '../apps/client/src/companionMesh.ts'

test('both distinct humanoids have the same valid hierarchy and weighted geometry', () => {
  assert.equal(companionJoints.length, 17)
  for (const [i, joint] of companionJoints.entries()) assert.ok(joint.parent < i)
  const a = buildCompanionMesh('serendipity'), b = buildCompanionMesh('sabrina')
  assert.notDeepEqual(a.hair.positions, b.hair.positions)
  for (const model of [a,b]) {
    let triangles = 0, blended = 0
    const driven = new Set<number>()
    for (const g of Object.values(model)) {
      const n = g.positions.length / 3
      assert.equal(g.joints.length, n * 4)
      assert.equal(g.weights.length, n * 4)
      assert.ok(g.positions.every(Number.isFinite))
      assert.ok(g.indices.every(i => Number.isInteger(i) && i >= 0 && i < n))
      triangles += g.indices.length / 3
      for (let i = 0; i < n; i++) {
        const w = g.weights.slice(i*4,i*4+4)
        assert.ok(w.every(x => x >= 0 && x <= 1))
        assert.ok(Math.abs(w.reduce((x,y)=>x+y,0)-1) < 1e-8)
        if (w[1]! > 0 && w[0]! > 0) blended++
        for (let j=0;j<4;j++) if (w[j]! > 0) driven.add(g.joints[i*4+j]!)
      }
    }
    assert.equal(driven.size, 17)
    assert.ok(blended > 0)
    assert.ok(triangles < 10000)
  }
})
