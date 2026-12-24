// WizBattle in third person in a headset: the arena on a table. That the wearer's hand finds what it points at there, that
// the maze stays still while it can and never flies, and that a gun goes where the hand says.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arenaOf } from '../packages/wizbattle/arena.ts'
import type { Vec3 } from '../packages/wizbattle/arena.ts'
import { BODY, DT, PACE } from '../packages/wizbattle/match.ts'
import { REACH, TABLE, Table, aimAt, drawn, pointAt } from '../apps/client/src/wizTable.ts'

const arena = arenaOf('undergloop'), near = (a: readonly number[], b: readonly number[], by = 1e-6) => a.every((v, i) => Math.abs(v - b[i]!) < by)

test('out of the arena onto the table and back is the same place, however it has been turned', () => {
  const table = new Table()
  table.step([4, 0, -7], arena, DT); table.at = [10, 1, 20]
  for (const turn of [0, 0.7, -2.4]) {
    table.turn = turn
    for (const p of [[4, 0, -7], [9, 2, -3], [-3, 1.6, 5]] as Vec3[]) assert.ok(near(table.in(table.out(p)), p, 1e-5))
    assert.ok(near(table.out([4, 0, -7]), [10, 1, 20])); assert.ok(near(table.out([4, 9, -7]), [10, 2, 20]))
    // Whoever looks along the arena's own yaw looks along that and the turn in the room.
    const a = table.out([4, 0, -7]), b = table.out([4 + Math.sin(0.4), 0, -7 + Math.cos(0.4)]), seen = Math.atan2(b[0] - a[0], b[2] - a[2])
    assert.ok(Math.abs(Math.atan2(Math.sin(seen - 0.4 - turn), Math.cos(seen - 0.4 - turn))) < 1e-6)
    const w = table.way([Math.sin(0.4 + turn), 0, Math.cos(0.4 + turn)]); assert.ok(near(w, [Math.sin(0.4), 0, Math.cos(0.4)]))
  }
})

test('the maze lies still while its mutant keeps near the middle, then follows evenly, and is cut to somewhere else', () => {
  const table = new Table()
  assert.equal(table.step([0, 0, 0], arena, DT), true)
  for (let i = 0; i < 60; i++) assert.equal(table.step([Math.sin(i / 5) * TABLE.play * 0.95, 0, 0], arena, DT), false)
  assert.deepEqual(table.middle, [0, 0], 'to and fro in the middle moves nothing')
  const long = { width: 400, depth: 40 }
  let x = 0, was = 0, speed = 0, jerk = 0, most = 0
  for (let i = 0; i < 150; i++) { x += PACE.run * DT; table.step([x, 0, 0], long, DT); const now = (table.middle![0] - was) / DT; was = table.middle![0]; jerk = Math.max(jerk, Math.abs(now - speed)); speed = now; most = Math.max(most, now) }
  // On the table that is a walk, and less.
  assert.ok(most * TABLE.scale < 1.1, String(most * TABLE.scale)); assert.ok(jerk * TABLE.scale < 0.12, String(jerk * TABLE.scale)); assert.ok(x - was < REACH * 0.6)
  assert.equal(table.step([x - 40, 0, 0], long, DT), true); assert.ok(near(table.middle!, [x - 40, 0]))
  // In every corner there is still mostly arena on the table, and the mutant in it.
  for (const [cx, , cz] of arena.spawns) { table.rest(); for (let i = 0; i < 3; i++) assert.equal(table.step([cx, 0, cz], arena, DT), i === 0); assert.ok(table.holds([cx, 0, cz], 0.8)) }
})

test('a hand points at the floor, at the top of a low wall and at whoever stands there, and at nothing over the rim of the world', () => {
  const eyes: Vec3 = [0, 13, -14], to = (at: Vec3): Vec3 => { const d = at.map((v, i) => v - eyes[i]!), l = Math.hypot(...d); return d.map(v => v / l) as Vec3 }
  let floors = 0
  for (let r = 1; r < arena.rows - 1; r++) for (let c = 1; c < arena.columns - 1; c++) {
    const [x, , z] = arena.middle(c, r), top = drawn(arena, x, z), hit = pointAt(arena, eyes, to([x, top, z]), [])!
    assert.ok(top <= 2 && hit && !hit.body)
    if (Math.hypot(hit.at[0] - x, hit.at[2] - z) < 0.4) floors++
  }
  assert.ok(floors > 300, String(floors))
  for (const at of arena.spawns) {
    const from: Vec3 = [at[0], 12, at[2] - 9], l = Math.hypot(11, 9), it = pointAt(arena, from, [0, -11 / l, 9 / l], [{ at, size: 1 }])!
    assert.equal(it.body, true); assert.ok(near(aimAt(it), [at[0], BODY.height * 0.55, at[2]]))
  }
  assert.equal(aimAt({ at: [1, 0, 1], body: false })[1], BODY.height / 2, 'over a floor it is where somebody would be hit')
  assert.equal(pointAt(arena, eyes, [0, 0.2, 1], []), null)
})
