import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Vec3 } from '../packages/wasteland/cast.ts'
import { grain, tall } from '../packages/wasteland/grain.ts'
import { CLOSEST, DUMMIES, Haunts, LURKS, MOST_NEAR, NEAR, SCARECROWS, scarecrow } from '../packages/wasteland/haunts.ts'
import type { Noise } from '../packages/wasteland/haunts.ts'
import { BOUNDS, wastePlan } from '../packages/wasteland/plan.ts'
import { WASTE_PLACES } from '../packages/wasteland/places.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { dice } from '../packages/superfamous/plan.ts'

const plan = wastePlan(), solids = new Solids(plan.solids), walls = new Solids(plan.solids.filter(({ min, max }) => max[1] - min[1] > 2.4 && Math.max(max[0] - min[0], max[2] - min[2]) > 2.2))
const ground = { free: (x: number, z: number) => solids.free([x, 1, z], 0.55), clear: (a: Vec3, b: Vec3) => !walls.trace(a, b), tall, quiet: () => false }
const WIDE = Math.cos(0.85), flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])
/** Somebody who walks up the road and down it, and keeps looking about. */
function* walk(seconds: number, dt = 1 / 30) {
  for (let t = 0; t < seconds; t += dt) { const z = -42 + 34 * (0.5 - 0.5 * Math.cos(t * 0.045)), turn = Math.sin(t * 0.33) * 2.6 + Math.sin(t * 0.081) * 2; yield { t, dt, sight: { eyes: [Math.sin(t * 0.1) * 1.5, 1.65, z] as Vec3, gaze: [Math.sin(turn), 0, Math.cos(turn)] as Vec3, wide: WIDE } } }
}

test('nothing is ever caught at it: a scarecrow that is looked at does not move, and they come no nearer than that', () => {
  const haunts = new Haunts(ground, plan.panes, dice(7)); let turned = 0, moved = 0, closest = 99
  for (const { dt, sight } of walk(400)) {
    const before = haunts.crows.map(({ at, yaw }) => ({ at: [...at] as Vec3, yaw, seen: haunts.sees(sight, at) }))
    haunts.update(dt, sight)
    haunts.crows.forEach((crow, i) => {
      const was = before[i]!, far = flat(was.at, crow.at)
      if (was.seen) { assert.equal(far, 0); assert.equal(crow.yaw, was.yaw) } else { if (far) { moved++; assert.ok(!haunts.sees(sight, crow.at), 'one of them appeared'); assert.ok(flat(crow.at, sight.eyes) >= CLOSEST - 0.01); assert.ok(ground.free(crow.at[0], crow.at[2])) } if (Math.abs(crow.yaw - was.yaw) > 0.2) turned++ }
      closest = Math.min(closest, flat(crow.at, sight.eyes))
    })
    void NEAR
  }
  assert.ok(moved > 12 && turned > 20, `${moved} moves, ${turned} turns`)
  assert.ok(MOST_NEAR === 2 && closest < 9, 'one of them follows: ' + closest)
})

test('whoever stands there is gone at the second look, and a window is empty again', () => {
  const haunts = new Haunts(ground, plan.panes, dice(11)); let stood = 0, looked = 0, windows = 0
  for (const { dt, sight } of walk(600)) {
    const shapes = haunts.shapes.map(s => ({ ...s, at: [...s.at] as Vec3, visible: s.here > 0 && haunts.sees(sight, s.at) })), panes = haunts.watchers.map(w => ({ ...w }))
    haunts.update(dt, sight)
    haunts.shapes.forEach((shape, i) => {
      const was = shapes[i]!
      if (was.visible && !was.going && flat(was.at, sight.eyes) > 9.6) assert.equal(shape.here, 1, 'it went while it was looked at')
      if (!was.here && shape.here) { stood++; assert.ok(!haunts.sees(sight, shape.at), 'it came while it was looked at') }
      if (was.seen > 0.4 && !shape.here) looked++
    })
    haunts.watchers.forEach((one, i) => { const was = panes[i]!; if (was.on !== one.on) { windows++; const { at } = plan.panes[one.pane]!; assert.ok(!haunts.sees(sight, [at[0], at[1] - 0.8, at[2]])) } })
  }
  assert.ok(stood > 8 && looked > 2 && windows > 8, `${stood} stood, ${looked} were seen, ${windows} windows`)
})

test('there is a good deal to hear, and steps behind stop for whoever turns round', () => {
  const haunts = new Haunts(ground, plan.panes, dice(3)), heard: Record<string, number> = {}; let dark = 0, through = 0
  for (const { dt, sight } of walk(300)) { for (const { kind } of haunts.update(dt, sight)) heard[kind] = (heard[kind] ?? 0) + 1; if (haunts.shadow.dark > 0.9) dark++; if (haunts.run.left > 0) { through++; assert.ok(haunts.run.wide <= 1.5) } }
  for (const kind of ['rustle', 'creak', 'caw', 'whisper', 'knock']) assert.ok(heard[kind], 'no ' + kind)
  assert.ok(dark > 20 && through > 60, `${dark} ${through}`)
  // Straight up the street, never looking back.
  const behind = new Haunts(ground, plan.panes, dice(5)), steps: Noise[] = []
  for (let t = 0; t < 14; t += 1 / 30) steps.push(...behind.update(1 / 30, { eyes: [0, 1.65, -30 + t * 2], gaze: [0, 0, 1], wide: WIDE }).filter(n => n.kind === 'step'))
  assert.ok(steps.length > 8 && steps.every(({ at }, i) => !i || at[2] > steps[i - 1]!.at[2]))
  for (let t = 0; t < 3; t += 1 / 30) for (const { kind } of behind.update(1 / 30, { eyes: [0, 1.65, -2 - t], gaze: [0, 0, 1], wide: WIDE })) assert.notEqual(kind, 'step')
})

test('everything it needs has somewhere to be', () => {
  for (const { at } of SCARECROWS) assert.ok(ground.free(at[0], at[2]) && flat(at, [0, 0, -45]) > 4, 'a scarecrow in something: ' + at)
  for (const at of LURKS) if (!at[1]) assert.ok(ground.free(at[0], at[2]) && at[0] > BOUNDS.min[0] && at[0] < BOUNDS.max[0], 'nobody can stand at ' + at)
  assert.ok(plan.panes.length > 12, plan.panes.length + ' lit windows')
  for (const kind of DUMMIES) assert.ok(scarecrow(kind).every(({ at, size }) => [...at, ...size].every(Number.isFinite)))
  const squares = grain(plan.lamps), triangles = squares.reduce((n, g) => n + g.indices.length / 3, 0)
  assert.ok(squares.length < 26 && triangles < 48_000 && squares.every(g => g.positions.length / 3 < 65_536), `${triangles} in ${squares.length}`)
  for (const { feet, id } of WASTE_PLACES) assert.equal(tall(feet[0], feet[2]), 0, 'grain grows at ' + id)
})
