import { test } from 'node:test'
import assert from 'node:assert/strict'
import { castGround, castParts, dune } from '../packages/wasteland/cast.ts'
import type { Vec3 } from '../packages/wasteland/cast.ts'
import { FOE_IDS, FOLK_IDS, plainFoeCasts, plainFolkCast } from '../packages/wasteland/figures.ts'
import { COVER, GULCH, MARSHAL_SPOTS, STRETCHES } from '../packages/wasteland/gulch.ts'
import { BOUNDS, RIFT, wastePlan } from '../packages/wasteland/plan.ts'
import { POST, WASTE_PLACES, postBoards } from '../packages/wasteland/places.ts'
import { LAB_RIFT, LAB_SPOT, TOWN_RIFT, through } from '../packages/wasteland/rift.ts'
import { planMark } from '../packages/wasteland/set.ts'
import { GAMES } from '../packages/scene-protocol/games.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { untypable, typeWidth } from '../apps/client/src/woodType.ts'
import { sheetOf } from '../apps/client/src/wastePaint.ts'
import { WASTE_SPACE, spaceZone } from '../apps/client/src/spaceLayout.ts'

const plan = wastePlan(), solids = new Solids(plan.solids)
const stands = (x: number, z: number) => x > BOUNDS.min[0] && x < BOUNDS.max[0] && z > BOUNDS.min[1] && z < BOUNDS.max[1] && [0.62, 1.2, 1.6].every(y => solids.free([x, y, z], 0.32))
/** Everywhere somebody can walk to from where they arrive. */
const reached = (() => {
  const seen = new Set<string>(), start: [number, number] = [0, RIFT.at[2] + 3], queue = [start]
  seen.add(start.join())
  while (queue.length) { const [x, z] = queue.pop()!; for (const [a, c] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const) { const next: [number, number] = [x + a, z + c], key = next.join(); if (!seen.has(key) && stands(...next)) { seen.add(key); queue.push(next) } } }
  return seen
})()
const near = (x: number, z: number) => [0, 0.5, -0.5].some(a => [0, 0.5, -0.5].some(c => reached.has([Math.round(x * 2) / 2 + a, Math.round(z * 2) / 2 + c].join())))

test('every place can be walked to from the tear, and stands clear', () => {
  assert.ok(reached.size > 8000, 'most of the town is open: ' + reached.size)
  for (const { id, feet } of WASTE_PLACES) { assert.ok(stands(feet[0], feet[2]), id + ' puts people in something'); assert.ok(near(feet[0], feet[2]), id + ' cannot be walked to') }
  for (const { id, at } of plan.folk) if (id !== 'mittens') assert.ok([1.2, 1.8, 2.4, 3].some(r => Array.from({ length: 12 }, (_, i) => i / 6 * Math.PI).some(a => near(at[0] + Math.sin(a) * r, at[2] + Math.cos(a) * r))), id + ' cannot be visited')
})

test('nobody walks off the map, and the ground is flat where they walk', () => {
  for (const key of reached) { const [x, z] = key.split(',').map(Number) as [number, number]; assert.ok(Math.abs(dune(x, z)) < 0.02, key) }
})

test('every game here is one Holodeck can play, on a screen that is seen from where people stand', () => {
  const games = WASTE_PLACES.filter(place => place.game)
  assert.equal(games.length, 6)
  for (const { id, game, screen, feet } of games) {
    assert.ok(game! in GAMES, id)
    const dx = feet[0] - screen!.at[0], dz = feet[2] - screen!.at[2], ahead = dx * Math.sin(screen!.yaw) + dz * Math.cos(screen!.yaw)
    assert.ok(ahead > 0.9 && ahead < 4.6, id + ' is seen from ' + ahead)
    assert.ok(!solids.trace([feet[0], 1.6, feet[2]], [screen!.at[0] + dx / Math.hypot(dx, dz) * 0.9, screen!.at[1] + 0.1, screen!.at[2] + dz / Math.hypot(dx, dz) * 0.9]), id + ' has something in front of it')
  }
})

test('the post names every place once, on the side it lies', () => {
  const boards = postBoards()
  assert.deepEqual(boards.map(b => b.place.id).sort(), WASTE_PLACES.map(p => p.id).sort())
  for (const { left, place } of boards) assert.equal(left, place.feet[0] < POST.at[0])
  assert.ok(boards.every((b, i) => !i || b.at[1] - boards[i - 1]!.at[1] > POST.tall))
})

test('the signs can be set, and all of them fit on one sheet', () => {
  for (const { text, line, kind } of plan.signs) if (kind !== 'glass') assert.deepEqual([...untypable(text), ...untypable(line ?? '')], [], text)
  for (const { head, foot } of plan.notices) assert.deepEqual([...untypable(head), ...untypable(foot)], [], foot)
  assert.ok(typeWidth('BOOT HILL') > typeWidth('HILL'))
  const sizes = plan.signs.map(s => [s.width * 100, s.height * 100] as const), at = sheetOf(sizes, 2048)
  at.forEach((a, i) => { assert.ok(a.x + a.w <= 2048 && a.y + a.h <= 2048 && a.w > 0); for (const b of at.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'two signs overlap') })
})

test('through the tear and back: the same step, the world turned, and nobody put where they are pulled back in', () => {
  const inTo = through(LAB_RIFT, TOWN_RIFT, [133.1, 1.65, -3.9], [133.6, 1.65, -3.9])!
  // Walking east with the middle on the left hand: out to the north, with it still on the left.
  assert.ok(Math.abs(inTo.turn + Math.PI / 2) < 1e-9); assert.ok(inTo.to[0] > 0.3 && inTo.to[0] < 0.5 && inTo.to[2] > TOWN_RIFT.at[2] + 0.3)
  const back = through(TOWN_RIFT, LAB_RIFT, [0.4, 1.65, -44.8], [0.4, 1.65, -45.1])!
  assert.ok(Math.abs(back.turn - Math.PI / 2) < 1e-9 || Math.abs(back.turn + Math.PI * 1.5) < 1e-9); assert.ok(back.to[0] < LAB_RIFT.at[0] - 0.3 && Math.abs(back.to[2] - (LAB_RIFT.at[2] - 0.4)) < 0.01)
  const one: Vec3 = [inTo.to[0], 1.65, inTo.to[2]]
  assert.equal(through(TOWN_RIFT, LAB_RIFT, one, [one[0], 1.65, one[2] + 0.4]), null)
  for (const [was, now] of [[[133.1, 1.65, 0], [133.6, 1.65, 0]], [[133.6, 1.65, -3.5], [133.1, 1.65, -3.5]], [[133.1, 9, -3.5], [133.6, 9, -3.5]], [[100, 1.65, -3.5], [136, 1.65, -3.5]]] as [Vec3, Vec3][]) assert.equal(through(LAB_RIFT, TOWN_RIFT, was, now), null)
  assert.ok(LAB_SPOT.feet[0] < LAB_RIFT.at[0] - 3)
  assert.equal(spaceZone([WASTE_SPACE.origin[0], 0, WASTE_SPACE.origin[2]]), 'wasteland')
  for (const { feet } of WASTE_PLACES) assert.equal(spaceZone([WASTE_SPACE.origin[0] + feet[0], 0, WASTE_SPACE.origin[2] + feet[2]]), 'wasteland')
})

test('light enough for a Quest 2, and every figure has all of its pieces', () => {
  let triangles = 0, meshes = 0
  for (const cast of castParts(plan.parts, plan.lamps)) { triangles += cast.indices.length / 3; meshes++; assert.ok(cast.positions.every(Number.isFinite) && cast.lights.every(v => v >= 0 && v <= 1), cast.name); assert.ok(cast.indices.every(i => i < cast.positions.length / 3)) }
  triangles += castGround(plan.lamps, 420, 84).indices.length / 3
  assert.ok(triangles < 139_000 && meshes < 34, `${triangles} triangles in ${meshes} meshes`)
  assert.ok(plan.solids.length < 180)
  for (const id of FOLK_IDS) assert.ok(plainFolkCast(id).indices.length)
  for (const id of FOE_IDS) assert.ok(plainFoeCasts(id).some(cast => cast.name === `foe-${id}-body`))
  assert.match(planMark(plan), /^[0-9a-f]{8}$/); assert.equal(planMark(plan), planMark(wastePlan()))
})

test('Boot Hill has room to walk between its cover, and to come up', () => {
  for (const { id, at } of COVER) assert.ok(at[0] > GULCH.from && at[0] < GULCH.to && Math.abs(at[2] - GULCH.mid) < GULCH.half, 'cover ' + id)
  for (const { name, spots, from, to } of STRETCHES) for (const { at } of spots) assert.ok(at[0] > from - 1 && at[0] < to && Math.abs(at[2] - GULCH.mid) < GULCH.half, name)
  for (const [x, , z] of MARSHAL_SPOTS) assert.ok(near(x, z))
})
