// Verify the rendered shadow overlay against triangles of the rendered sand, not just ground().
import assert from 'node:assert/strict'
import test from 'node:test'
import { sand, shadows } from '../packages/sunset/shapes.ts'

test('all beach shadow triangles follow the sand surface without intersecting it', () => {
  const terrain = sand(), shade = shadows()
  const xs = [...new Set(terrain.positions.filter((_, i) => i % 3 === 0))]
  const zs = [...new Set(terrain.positions.filter((_, i) => i % 3 === 2))]
  const yAt = (i: number, j: number) => terrain.positions[(j * xs.length + i) * 3 + 1]!
  const height = (x: number, z: number) => {
    const i = xs.findIndex(v => v > x) - 1, j = zs.findIndex(v => v > z) - 1
    assert.ok(i >= 0 && j >= 0)
    const u = (x - xs[i]!) / (xs[i + 1]! - xs[i]!), v = (z - zs[j]!) / (zs[j + 1]! - zs[j]!)
    return v <= u ? yAt(i, j) * (1 - u) + yAt(i + 1, j) * (u - v) + yAt(i + 1, j + 1) * v :
      yAt(i, j) * (1 - v) + yAt(i + 1, j + 1) * u + yAt(i, j + 1) * (v - u)
  }
  assert.ok(shade.indices.length / 3 < 2500, 'bounded for Quest')
  for (let i = 0; i < shade.indices.length; i += 3) {
    const corners = shade.indices.slice(i, i + 3).map(k => shade.positions.slice(k * 3, k * 3 + 3))
    // Vertices and interiors of every shadow triangle.
    for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5 - a; b++) {
      const [x, y, z] = corners[0]!.map((v, k) => (a * v + b * corners[1]![k]! + (5 - a - b) * corners[2]![k]!) / 5)
      const clearance = y! - height(x!, z!)
      assert.ok(clearance > 0.01 && clearance < 0.025, 'shadow clearance: ' + clearance)
    }
  }
  for (let i = 0; i < shade.own.length; i += 2) {
    assert.ok(Math.abs(shade.own[i]!) <= 1.000001)
    assert.ok(shade.own[i + 1]! >= -0.000001 && shade.own[i + 1]! <= 1.000001)
  }
})
