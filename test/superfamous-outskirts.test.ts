import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityPlan } from '../packages/superfamous/plan.ts'
import type { Panel, Part, Vec3 } from '../packages/superfamous/plan.ts'
import { outskirts } from '../packages/superfamous/outskirts.ts'
import { curio } from '../packages/superfamous/curio.ts'
import { observatory } from '../packages/superfamous/observatory.ts'
import { pond } from '../packages/superfamous/pond.ts'
import { outfall } from '../packages/superfamous/outfall.ts'
import { sluice } from '../packages/superfamous/sluice.ts'
import { placeAt, places } from '../packages/superfamous/places.ts'
import { castCity } from '../packages/superfamous/shape.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { placeOf, spotOf } from '../packages/superfamous/town.ts'
import { town } from '../packages/superfamous/townFronts.ts'

const plan = cityPlan(), list = [...outskirts(), pond(), curio(), observatory()], edges = [...list, sluice(), outfall()], solids = new Solids([...plan.solids, ...places().flatMap(p => p.solids), ...town().solids, ...edges.flatMap(p => p.solids)])
const stands = (x: number, z: number) => solids.free([x, 0.62, z], 0.34) && solids.free([x, 1.2, z], 0.34) && solids.free([x, 1.6, z], 0.2)
/** Everywhere that can be walked to from here without leaving the outskirts and the streets before them. */
function walked(from: Vec3) {
  // Three of them are turned to the side, at the ends of their own streets.
  const [mx, mz, wide] = Math.abs(from[0]) > 100 ? [Math.sign(from[0]) * 122, Math.sign(from[2]) * 45, 24] : [0, -127, 100]
  const start = [Math.round(from[0] * 2) / 2, Math.round(from[2] * 2) / 2] as const, seen = new Set([start.join()]), queue: (readonly [number, number])[] = [start]
  while (queue.length) { const [x, z] = queue.pop()!; for (const [a, c] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const) { const n = [x + a, z + c] as const; if (seen.has(n.join()) || Math.abs(n[0] - mx!) > wide! || Math.abs(n[1] - mz!) > 23 || !stands(...n)) continue; seen.add(n.join()); queue.push(n) } }
  return seen
}

test('the farm, the wood, the pond, the curio shop and the observatory: in by the gate, and up to the way in, which nobody falls through', () => {
  assert.deepEqual(list.map(p => p.id), ['farm', 'wood', 'pond', 'curio', 'observatory'])
  for (const { id, entrance: { feet, look, mouth, shut } } of list) {
    const across = Math.abs(Math.sin(mouth.yaw)) > 0.5 ? 2 : 0
    const seen = walked(spotOf(placeOf(id)!).feet)
    assert.ok(seen.has([Math.round(feet[0] * 2) / 2, Math.round(feet[2] * 2) / 2].join()), id + ': nobody can walk to its way in')
    const between = solids.trace([feet[0], 1.65, feet[2]], mouth.at)?.solid
    assert.ok(between === shut || !between, id + ': its mouth cannot be seen from where one stands')
    assert.ok(Math.hypot(look[0] - mouth.at[0], look[2] - mouth.at[2]) < 3, id + ': they face something else')
    assert.ok(!solids.free([(shut.min[0] + shut.max[0]) / 2, 1.2, (shut.min[2] + shut.max[2]) / 2], 0.3), id + ': its mouth stands open on nothing')
    assert.ok(Math.abs(mouth.at[across] - (shut.min[across] + shut.max[across]) / 2) < 0.1)
  }
})

test('room is kept at each for a poster, medals, a best time and a quick start', () => {
  /** A panel's middle as somebody facing it has it: how far across, and how near. */
  const facing = ({ at: [x, , z], yaw }: Panel, turn: number) => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn), yaw] as const
  const over = (a: Panel, b: Panel) => { const [ax, az] = facing(a, a.yaw), [bx, bz] = facing(b, a.yaw); return Math.abs(ax - bx) < (a.width + b.width) / 2 && Math.abs(a.at[1] - b.at[1]) < (a.height + b.height) / 2 && Math.abs(az - bz) < 0.5 }
  for (const { id, signs, entrance } of list) {
    const kept = [entrance.poster, entrance.medals, entrance.best, entrance.start]
    kept.forEach((panel, i) => {
      for (const other of [...kept.slice(i + 1), ...signs]) assert.ok(!over(panel, other), id + ': two things share a piece of wall')
      const s = Math.sin(panel.yaw), c = Math.cos(panel.yaw), out: Vec3 = [panel.at[0] + s * 0.5, panel.at[1], panel.at[2] + c * 0.5]
      assert.ok(solids.free(out, 0.2) && !solids.free([panel.at[0] - s * 0.2, panel.at[1], panel.at[2] - c * 0.2], 0.05), id + ': a panel is not against the wall')
      assert.ok(!solids.trace([entrance.feet[0], 1.65, entrance.feet[2]], out), id + ': a panel is out of sight')
    })
    assert.ok(entrance.start.at[1] > 0.9 && entrance.start.at[1] < 1.6, id + ': the button is out of reach')
  }
})

test('nobody fights there, and nothing hidden is built over', () => {
  for (const { id, min, max, solids: own } of edges) {
    for (const x of [min[0], (min[0] + max[0]) / 2, max[0]]) for (const z of [min[1], max[1]]) assert.equal(placeAt(places(), x, z), null, id + ' reaches into a fight')
    for (const at of [...plan.orbs, ...plan.shrines.map(s => s.at), ...plan.rings]) for (const { min: a, max: b } of own) assert.ok(Math.hypot(...at.map((v, i) => Math.max(a[i]! - v, 0, v - b[i]!))) > 1.5, id + ' stands on something')
  }
})

test('light enough for a Quest 2, the crops only from close by', () => {
  for (const place of edges) for (const [parts, most] of [[place.parts, 13_000], [place.small, 8_500]] as const) {
    let all = 0
    for (const cast of castCity({ ...plan, parts, lamps: place.lamps, screens: [] })) { all += cast.indices.length / 3; for (const list of [cast.positions, cast.lights, cast.faces, cast.rims]) assert.ok(list.every(Number.isFinite), place.id) }
    assert.ok(all < most, `${place.id}: ${all} triangles`)
  }
})


/** Positive-area overlap of the oriented top faces, not just their bounding boxes. */
function flatTopsOverlap(a: Part, b: Part) {
  const axes = (yaw = 0) => [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]] as const
  const left = axes(a.yaw), right = axes(b.yaw)
  const projection = (n: readonly number[], h: Part, basis: ReturnType<typeof axes>) =>
    (h.size[0] * Math.abs(basis[0][0] * n[0]! + basis[0][1] * n[1]!) +
     h.size[2] * Math.abs(basis[1][0] * n[0]! + basis[1][1] * n[1]!)) / 2
  return [...left, ...right].every(n => {
    const distance = Math.abs((b.at[0] - a.at[0]) * n[0] + (b.at[2] - a.at[2]) * n[1])
    return distance < projection(n, a, left) + projection(n, b, right) - 1e-5
  })
}

test('near-ground flat models across the city never share overlapping top faces', () => {
  const surfaces = [
    ...plan.parts, ...town().parts, ...places().flatMap(p => p.parts), ...edges.flatMap(p => [...p.parts, ...p.small]),
  ].filter(p => p.shape === 'box' && p.size[1] <= 0.3 && Math.abs(p.at[1]) <= 0.4 && !p.tip && !p.roll)
  assert.ok(surfaces.length > 90, 'covers the whole city, not just named problem spots')
  for (const [index, a] of surfaces.entries()) for (const b of surfaces.slice(index + 1)) {
    if (Math.abs(a.at[1] + a.size[1] - (b.at[1] + b.size[1])) > 1e-5) continue
    assert.ok(!flatTopsOverlap(a, b), `coplanar surfaces at ${a.at.join(',')} and ${b.at.join(',')}`)
  }
})
