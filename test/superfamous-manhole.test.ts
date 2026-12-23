import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Climb, MANHOLE, Rim, cutShaft, shaftShape } from '../packages/superfamous/manhole.ts'
import { cityPlan } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { castGround } from '../packages/superfamous/shape.ts'
import { SLIME, slimeSolids } from '../apps/client/src/slimeCityLayout.ts'

const area = ({ positions: p, indices: n }: { positions: ArrayLike<number>; indices: ArrayLike<number> }) => {
  let sum = 0
  for (let i = 0; i < n.length; i += 3) { const [a, b, c] = [n[i]! * 3, n[i + 1]! * 3, n[i + 2]! * 3]; sum += ((p[b]! - p[a]!) * (p[c + 2]! - p[a + 2]!) - (p[c]! - p[a]!) * (p[b + 2]! - p[a + 2]!)) / 2 }
  return sum
}

test('the hole in the street is just that: its own size, and nothing else moves', () => {
  const ground = castGround(cityPlan(), 400, 68), open = cutShaft(ground as never, MANHOLE.city, MANHOLE.radius) as unknown as typeof ground, r = MANHOLE.radius
  const hole = Math.abs(area(ground)) - Math.abs(area(open))
  assert.ok(Math.abs(hole - 2 * Math.SQRT2 * r * r) < 1e-3, 'hole ' + hole)
  for (const [kind, wide] of [['positions', 3], ['colors', 4], ['faces', 4]] as const) assert.equal(open[kind].length / wide, open.positions.length / 3)
  // Nobody can see street over the middle of it.
  for (let i = 0; i < open.indices.length; i += 3) {
    const at = [0, 1, 2].map(k => { const v = open.indices[i + k]! * 3; return [open.positions[v]! - MANHOLE.city[0], open.positions[v + 2]! - MANHOLE.city[1]] as const })
    const turn = at.map(([ax, az], k) => { const [bx, bz] = at[(k + 1) % 3]!; return ax * bz - az * bx })
    assert.ok(!(turn.every(v => v > 1e-6) || turn.every(v => v < -1e-6)), 'a triangle still covers it')
  }
  assert.equal(cutShaft(ground as never, [900, 900], 1), ground)
})

test('it opens into the alley and comes out clear of everything in the room', () => {
  const solids = new Solids(cityPlan().solids), [x, z] = MANHOLE.city
  for (const [dx, dz] of [[0, 0], [Climb.out[0], 0], [-4.4, 0]] as const) assert.ok(solids.free([x + dx, 1, z + dz], 0.34))
  const [rx, rz] = MANHOLE.room
  assert.ok(Math.abs(rx) + MANHOLE.radius + 0.1 < SLIME.half)
  for (const { size, position } of slimeSolids()) assert.ok(Math.abs(position[0] - rx) > size[0] / 2 + 0.3 || Math.abs(position[2] - rz) > size[2] / 2 + 0.3, 'the ladder stands in something')
  // Through the vault, and well above anybody's head.
  const { spring, crown } = SLIME.vault, vault = (at: number) => spring + (crown - spring) * Math.sqrt(1 - (at / SLIME.half) ** 2)
  assert.ok(MANHOLE.mouth > 2.4 && MANHOLE.mouth < vault(rx - MANHOLE.radius - 0.09))
})

test('down and up again: steady, across once where only the shaft is in sight, and out on the pavement', () => {
  for (const way of ['down', 'up'] as const) for (const tall of [1.2, 1.65, 2]) {
    const climb = new Climb(way, [0.3, 0, -0.2], tall)
    let crossings = 0, before: number | null = null, last = { side: climb.side, feet: [0, 0, 0] as number[] }
    for (let i = 0; i < 1000 && !climb.over; i++) {
      const now = climb.next(1 / 72), depth = now.side === 'city' ? -now.feet[1] : MANHOLE.drop - now.feet[1]
      if (now.crossed) { crossings++; const eyes = depth - tall; assert.ok(eyes > 1 && MANHOLE.drop - MANHOLE.mouth - eyes > 1, 'they see out of the shaft: ' + eyes) }
      if (before !== null) assert.ok(Math.abs(depth - before) < 0.06, 'a jump of ' + (depth - before))
      before = depth; last = now
    }
    assert.ok(climb.over); assert.equal(crossings, 1)
    assert.equal(last.side, way === 'down' ? 'room' : 'city'); assert.ok(Math.abs(last.feet[1]!) < 1e-6)
    if (way === 'up') assert.ok(Math.hypot(last.feet[0]!, last.feet[2]!) > MANHOLE.radius + 0.5)
  }
  const rim = new Rim([0, 0], 0.5)
  assert.equal(rim.step(0.1, 0), false, 'whoever has just arrived is left alone'); assert.equal(rim.step(1.3, 0), false); assert.equal(rim.step(0.4, 0), true); assert.equal(rim.step(0.4, 0), false)
  for (const where of ['city', 'room'] as const) { const { positions, colors, indices } = shaftShape(where); assert.ok(positions.every(Number.isFinite) && colors.every(v => v >= 0 && v <= 1) && indices.length / 3 < 1500) }
})
