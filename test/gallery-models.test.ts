import test from 'node:test'
import assert from 'node:assert/strict'
import { BASE, BODY, LEAF, PIECES, forgetModels, keepModel, pieceOf, prepareModel } from '../packages/gallery-core/models.ts'
import type { Piece, RawModel } from '../packages/gallery-core/models.ts'
import type { KitMesh, Vec3 } from '../packages/gallery-core/kit.ts'
import { defaultGalleryConfig } from '../packages/gallery-core/screens.ts'
import { HALL_STATUES, HALL_TREE, MuseumPlan } from '../packages/gallery-core/museum.ts'
import { buildPlace } from '../packages/gallery-core/museumBuild.ts'
import { environmentProps } from '../packages/gallery-core/environments.ts'
import { wallStage } from '../packages/gallery-core/stage.ts'

/** A turned solid by height and radius, put anywhere, any size and turned any way: what a generator hands over. */
function turned(rows: readonly (readonly [number, number])[], { size = 1, at = [0, 0, 0], along = 0, flat = 1, wrong = false }: { size?: number; at?: Vec3; along?: number; flat?: number; wrong?: boolean } = {}): RawModel {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], around = 16
  for (const [y, r] of rows) for (let s = 0; s < around; s++) {
    const a = s / around * 2 * Math.PI
    // Upright, or lying down with its first row at the far end of a level line.
    const p = along ? [y * Math.cos(along) - Math.cos(a) * r * Math.sin(along), Math.sin(a) * r * flat, y * Math.sin(along) + Math.cos(a) * r * Math.cos(along)] : [Math.cos(a) * r, y, Math.sin(a) * r]
    const n = along ? [-Math.cos(a) * Math.sin(along), Math.sin(a), Math.cos(a) * Math.cos(along)] : [Math.cos(a), 0, Math.sin(a)]
    positions.push(...p.map((v, k) => v! * size + at[k]!)); normals.push(...n)
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let s = 0; s < around; s++) {
    const a = r * around + s, b = r * around + (s + 1) % around, c = a + around, d = b + around
    indices.push(...(wrong ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
  }
  return { positions, normals, indices }
}
const TREE = turned([[0, 0.3], [0.1, 0.12], [0.3, 0.08], [0.45, 0.08], [0.55, 0.4], [0.8, 0.5], [1, 0.1]], { size: 7, at: [3, -2, 40] })
const POTTED = turned([[0, 0.25], [0.2, 0.3], [0.22, 0.06], [0.45, 0.06], [0.55, 0.35], [1, 0.2]], { size: 0.4 })
/** Two shapes as one. */
const both = (a: RawModel, b: RawModel): RawModel => ({ positions: [...Array.from(a.positions), ...Array.from(b.positions)], normals: [...Array.from(a.normals), ...Array.from(b.normals)], indices: [...Array.from(a.indices), ...Array.from(b.indices, i => i + a.positions.length / 3)] })
const FIGURE = turned([[0, 0.3], [0.5, 0.3], [0.7, 0.2], [1, 0.1]])
/** Blunt at the start of its line, with a thin tail stock and broad flukes at the end. */
const WHALE = (along: number) => turned([[0, 0.1], [0.12, 0.13], [0.35, 0.14], [0.6, 0.09], [0.8, 0.03], [0.88, 0.02], [0.95, 0.12], [1, 0.12]], { along, size: 3, at: [5, 5, 5] })

const points = (m: { positions: ArrayLike<number> }) => Array.from({ length: m.positions.length / 3 }, (_, i) => [m.positions[i * 3]!, m.positions[i * 3 + 1]!, m.positions[i * 3 + 2]!] as Vec3)
const near = (a: number, b: number, off: number, what: string) => assert.ok(Math.abs(a - b) <= off, `${what}: ${a} is not ${b}`)
const give = (piece: Piece, raw: RawModel) => { const m = prepareModel(piece, raw); assert.ok(m, piece); keepModel(piece, m); return m }

test('a model stands on the floor, a metre tall and over its foot, wound like the kits', () => {
  for (const wrong of [false, true]) {
    const m = prepareModel('gallery-hall-tree', turned([[0, 0.3], [1, 0.3]], { size: 9, at: [4, 8, -3], wrong }))!, all = points(m)
    near(Math.min(...all.map(p => p[1])), 0, 1e-6, 'foot'); near(Math.max(...all.map(p => p[1])), 1, 1e-6, 'top')
    near(all.reduce((sum, p) => sum + p[0], 0), 0, 1e-4, 'centre'); near(m.reach, 0.3, 1e-5, 'reach')
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => all[m.indices[i + k]!]!) as [Vec3, Vec3, Vec3], u = b.map((v, k) => v - a[k]!), v = c.map((w, k) => w - a[k]!)
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], out = m.normals.slice(m.indices[i]! * 3, m.indices[i]! * 3 + 3)
      assert.ok(n[0]! * out[0]! + n[1]! * out[1]! + n[2]! * out[2]! < 0)
    }
  }
})

test('pot, trunk, leaves and stand are told apart by shape', () => {
  const part = (piece: Piece, raw: RawModel) => { const m = prepareModel(piece, raw)!; return points(m).map((p, i) => [p[1], m.part[i]!] as const).filter((_, i) => i % 16 === 0).map(p => p[1]) }
  assert.deepEqual(part('gallery-potted-tree', POTTED).slice(0, 3), [BASE, BASE, BODY])
  assert.deepEqual(part('gallery-hall-tree', TREE), [BODY, BODY, BODY, BODY, LEAF, LEAF, LEAF])
  assert.deepEqual(part('gallery-sculpture-bear', FIGURE), [BASE, BODY, BODY, BODY])
})

test('a figure stands on its plinth, the bear on its ball too, and the robot is one casting', () => {
  // A plinth, a ball of 0.1 about 0.22, and the figure on it.
  const raw = turned([[0, 0.14], [0.09, 0.14], [0.13, 0.04], [0.17, 0.0866], [0.22, 0.1], [0.27, 0.0866], [0.31, 0.04], [0.4, 0.15], [1, 0.1]])
  const parts = (piece: Piece) => Array.from(prepareModel(piece, raw)!.part).filter((_, i) => i % 16 === 0)
  assert.deepEqual(parts('gallery-sculpture-bear'), [BASE, BASE, BASE, BASE, BASE, BASE, BASE, BODY, BODY])
  assert.equal(parts('gallery-sculpture-embrace').filter(p => p === BASE).length, 1)
  assert.ok(parts('gallery-sculpture-reading-robot').every(p => p === BODY))
})

test('the shadow a picture left under a model is cut off level', () => {
  const sheet = turned([[0, 0.9], [0.02, 0.9]]), body = turned([[0, 0.2], [0.5, 0.2], [1, 0.1]])
  const kept = prepareModel('gallery-sculpture-reading-robot', both(sheet, body))!, all = points(kept)
  near(kept.reach, 0.2 / 0.95, 1e-3, 'the sheet is gone'); near(Math.max(...all.map(p => p[1])), 1, 1e-6, 'top')
  assert.equal(all.filter(p => p[1] < 1e-6).length, 16)
  // A newer robot made without one keeps its own foot.
  near(prepareModel('gallery-sculpture-reading-robot', body)!.reach, 0.2, 1e-3, 'nothing to cut')
  near(prepareModel('gallery-sculpture-embrace', both(sheet, body))!.reach, 0.9, 1e-3, 'only where there is one')
})

test('the ends of a bare potted tree get cushions of leaves', () => {
  const twigs = (at: Vec3) => turned(Array.from({ length: 8 }, (_, i) => [i * 0.01, 0.03] as const), { at })
  const raw = both(both(turned([[0, 0.2], [0.2, 0.2], [0.22, 0.04], [0.95, 0.04]]), twigs([0.3, 0.6, 0])), twigs([-0.25, 0.92, 0.1]))
  const m = prepareModel('gallery-potted-tree', raw)!
  for (const [x, y, z] of [[0.3, 0.6, 0], [-0.25, 0.92, 0.1]]) assert.equal(m.pads.filter(p => Math.hypot(p[0] - x!, p[1] - y!, p[2] - z!) < 0.12).length, 1, 'one at ' + [x, y, z])
  assert.ok(m.pads.length <= 7); assert.ok(m.pads.every(p => p[1] > 0.3 && p[3] > 0.1 && p[3] <= 0.15))
  assert.equal(prepareModel('gallery-hall-tree', raw)!.pads.length, 0)
})

/** A robot on a square block with antennas and bulging eyes, as points with their normals, turned any way. */
function readingRobot(yaw: number, eyes = true): RawModel {
  const all: [Vec3, Vec3][] = []
  for (const y of [0, 0.3]) for (const x of [-0.2, 0.2]) for (const z of [-0.15, 0.15]) all.push([[x, y, z], [0, 0, -1]])
  for (const x of [-0.17, 0.17]) for (const y of [0.97, 0.99, 1]) all.push([[x, y, 0], [0, 1, 0]])
  if (eyes) for (const x of [-0.07, 0.063]) for (let i = 0; i < 12; i++) all.push([[x + 0.03 * Math.cos(i), 0.81 + 0.03 * Math.sin(i), 0.17], [0, 0, 1]])
  while (all.length % 3 !== 2) all.push([[0, 0.5, 0], [0, 0, 1]])
  const c = Math.cos(yaw), s = Math.sin(yaw), turn = ([x, y, z]: Vec3) => [x * c + z * s, y, z * c - x * s]
  return { positions: all.flatMap(p => turn(p[0])), normals: all.flatMap(p => turn(p[1])), indices: [0, 1, 4, 1, 5, 4, 2, 3, 6, 3, 7, 6, ...all.slice(8).map((_, i) => i + 8)] }
}

test('the reading robot is turned to the front, on a block of its own colour, with eyes that look at its book', () => {
  for (const yaw of [0, 0.57, -0.6]) {
    const m = prepareModel('gallery-sculpture-reading-robot', readingRobot(yaw))!, all = points(m)
    assert.equal(m.eyes.length, 2); assert.deepEqual(Array.from(m.part.slice(0, 8)), new Array(8).fill(BASE)); assert.ok(m.part.slice(8).every(p => p === BODY))
    for (const p of all.slice(0, 8)) { near(Math.abs(p[0]), 0.2, 0.004, 'square to the room'); near(Math.abs(p[2]), 0.15, 0.004, 'square to the room') }
    assert.ok(all.slice(14, 38).every(p => p[2] > 0.16), 'its face is its +z')
  }
  const plain = prepareModel('gallery-sculpture-reading-robot', readingRobot(0.57, false))!
  assert.equal(plain.eyes.length, 0); assert.ok(plain.part.every(p => p === BODY)); near(points(plain)[7]![0], 0.2 * Math.cos(0.57) + 0.15 * Math.sin(0.57), 1e-5, 'another robot stays as it was made')
})

test('folds are darker than what stands in the open', () => {
  // A deep ring round a post: its inside sees less than its top.
  const m = prepareModel('gallery-sculpture-embrace', both(turned(Array.from({ length: 11 }, (_, i) => [i / 10, 0.12] as const)), turned([[0, 0.2], [0.5, 0.2]])))!
  assert.ok(m.open.every(o => o >= 0 && o <= 1)); assert.ok(m.open[32]! < m.open[144]! - 0.2, m.open[32] + ' in the ring, ' + m.open[144] + ' above it')
})

test('the whale is laid along its line with its nose first, whichever way it was made', () => {
  for (const along of [0.7, 0.7 + Math.PI, 2.5, -1.2]) {
    const m = prepareModel('gallery-whale', WHALE(along))!, all = points(m), head = all.slice(0, 16), flukes = all.slice(-16)
    assert.ok(head.every(p => p[0] < -0.4), 'nose at ' + head[0] + ' for ' + along); assert.ok(flukes.every(p => p[0] > 0.4))
    near(Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0])), 1, 1e-5, 'length')
  }
})

test('what is not a usable model is refused', () => {
  assert.equal(prepareModel('gallery-whale', { positions: [], normals: [], indices: [] }), null)
  assert.equal(prepareModel('gallery-hall-tree', { ...TREE, indices: [0, 1, 9999] }), null)
  assert.equal(prepareModel('gallery-hall-tree', { ...TREE, normals: [0] }), null)
  assert.equal(prepareModel('gallery-hall-tree', { ...TREE, positions: TREE.positions.length ? Array.from(TREE.positions, () => NaN) : [] }), null)
  assert.equal(prepareModel('gallery-hall-tree', { ...TREE, indices: new Array(30_003).fill(0) }), null)
})

test('a catalog entry is known by its key, or by the title it was approved under', () => {
  assert.equal(pieceOf({ key: 'gallery-whale', title: 'Big blue' }), 'gallery-whale')
  assert.equal(pieceOf({ key: null, title: ' Gallery hall tree ' }), 'gallery-hall-tree')
  assert.equal(pieceOf({ title: 'Mushroom Throne' }), null); assert.equal(pieceOf({}), null)
})

test('approved models take their places in every layout, and without them nothing changes', () => {
  const config = defaultGalleryConfig(), plan = new MuseumPlan(config.museum), hall = plan.hall(0, 0)
  const room = plan.beyond(plan.doors(hall)[0]!, hall.key)
  const wall = () => wallStage({ poses: [], radius: 12, distance: 10, elevation: 0 }, 'oceanic-dream', 'light')
  const whale = () => environmentProps('oceanic-dream').find(p => p.name === 'whale')!.mesh
  forgetModels()
  const before = [buildPlace(plan, hall), buildPlace(plan, room)], stage = wall(), swimmer = whale()
  for (const place of before) assert.equal(place.pieces.indices.length, 0)
  try {
    give('gallery-hall-tree', TREE); give('gallery-potted-tree', POTTED); give('gallery-whale', WHALE(1))
    for (const p of PIECES.filter(p => p.includes('sculpture'))) give(p, FIGURE)
    const sound = (m: KitMesh, what: string) => {
      const n = m.positions.length / 3
      assert.equal(m.colors.length / 4, n, what); assert.equal(m.uvs.length / 2, n, what); assert.ok(m.indices.every(i => i < n), what)
      assert.ok([...m.positions, ...m.colors].every(Number.isFinite), what); assert.ok(m.colors.every(c => c >= 0 && c <= 1), what)
    }
    const after = buildPlace(plan, hall), standing = points(after.pieces)
    sound(after.pieces, 'hall'); sound(buildPlace(plan, room).pieces, 'room')
    assert.ok(after.solid.indices.length < before[0]!.solid.indices.length, 'the code-made ones are gone from the walls')
    // Everything stands over its own plinth or pot and inside the hall.
    const [tx, tz] = HALL_TREE, tree = standing.filter(p => Math.hypot(p[0] - tx, p[2] - tz) < 2.2), others = standing.filter(p => !tree.includes(p))
    near(Math.max(...tree.map(p => p[1])), 4.39, 0.02, 'the top of the tree')
    for (const p of tree) if (p[1] < 0.55) assert.ok(Math.hypot(p[0] - tx, p[2] - tz) < 0.5, 'its roots stay in the pot')
    for (const p of others) assert.ok(HALL_STATUES.some(([x, z, r]) => Math.hypot(p[0] - x, p[2] - z) < r * 1.3), 'over a plinth: ' + p)
    const garden = wall(); sound(garden.solid, 'studio'); assert.notEqual(garden.solid.indices.length, stage.solid.indices.length)
    const swimming = whale(), far = (m: { positions: number[] }) => points(m).reduce((sum, p) => sum + Math.hypot(p[0], p[2]), 0) / (m.positions.length / 3)
    assert.notEqual(swimming.indices.length, swimmer.indices.length); near(far(swimming), far(swimmer), 6, 'as far off as before')
  } finally { forgetModels() }
  assert.deepEqual(buildPlace(plan, hall), before[0]); assert.deepEqual(wall(), stage); assert.deepEqual(whale(), swimmer)
})

test('with every model at its largest, each place keeps inside what a Quest 2 carried beside 36 screens', () => {
  // The owner's third speed test, 2026-12-24: 68 frames a second at about 240,000 triangles in view, 62 at 450,000.
  const LIMIT = 240_000, rows = Array.from({ length: 313 }, (_, i) => [i / 312, 0.2 + 0.1 * Math.sin(i / 20)] as const), full = turned(rows)
  assert.ok(full.indices.length / 3 > 9_900 && full.indices.length / 3 <= 10_000)
  const plan = new MuseumPlan(defaultGalleryConfig().museum), count = (...all: { indices: ArrayLike<number> }[]) => all.reduce((sum, m) => sum + m.indices.length / 3, 0)
  const size = (place: Parameters<typeof buildPlace>[1]) => count(...Object.values(buildPlace(plan, place)))
  try {
    for (const p of PIECES) give(p, full)
    let most = 0
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const hall = plan.hall(i, j); most = Math.max(most, plan.doors(hall).reduce((sum, d) => sum + size(plan.beyond(d, hall.key)), size(hall))) }
    assert.ok(most < LIMIT, 'a hall with every door open: ' + most)
    const sea = environmentProps('oceanic-dream').reduce((sum, p) => sum + count(p.mesh), 0)
    const { solid, block } = wallStage({ poses: [], radius: 12, distance: 10, elevation: 0 }, 'oceanic-dream', 'light')
    assert.ok(sea + count(solid, block) < LIMIT / 2, 'the Wall in Oceanic Dream: ' + (sea + count(solid, block)))
  } finally { forgetModels() }
})
