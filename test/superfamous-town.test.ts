import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityPlan } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { places } from '../packages/superfamous/places.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { castCity } from '../packages/superfamous/shape.ts'
import { ARRIVAL, AVENUES, PLACES, PORCH, RING, ringSigns, spotOf } from '../packages/superfamous/town.ts'
import { GAMES } from '../packages/scene-protocol/games.ts'
import { WASTE_PLACES } from '../packages/wasteland/places.ts'
import { FRONT, TOPPERS, town } from '../packages/superfamous/townFronts.ts'

const plan = cityPlan(), built = town(), solids = new Solids([...plan.solids, ...places().flatMap(p => p.solids), ...built.solids])
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

test('every place has a front of its own, on a shop nobody else has', () => {
  assert.equal(new Set(PLACES.map(p => p.id)).size, PLACES.length)
  const taken = new Set<number>()
  for (const place of PLACES) {
    if (place.door.kind !== 'game' || place.id === 'media-room') continue
    const shop = plan.fronts.findIndex(f => Math.hypot(f.at[0] - place.at[0], f.at[2] - place.at[1]) < 0.3 && apart(f.yaw, place.yaw) < 0.01)
    assert.ok(shop >= 0 && !taken.has(shop), place.id + ' has no shop front'); taken.add(shop)
    assert.ok(plan.fronts[shop]!.width >= FRONT.screen.width + 0.6, place.id + ' is too narrow')
    assert.ok(TOPPERS[place.id], place.id + ' has nothing on top')
  }
  for (const avenue of Object.keys(AVENUES)) assert.ok(PLACES.filter(p => p.avenue === avenue).length <= 11, avenue + ' does not fit its page of the deck')
})

test('every game Holodeck can play has an address, and every address a game it can play', () => {
  const own: Record<string, string> = { lift: 'superfamous', manhole: 'slime-city', house: 'space-couch' }
  // Zuzu's are all on the far side of the accident in the laboratory (owner direction 2026-12-23).
  const behind = PLACES.some(place => place.door.kind === 'rift') ? WASTE_PLACES.flatMap(place => place.game ?? []) : []
  const destinations = [...behind, ...PLACES.flatMap(({ door }) => door.kind === 'game' ? [door.game] : own[door.kind] ?? [])]
  // Individual arcade games share Kind Arcade's street address; they are not separate shops.
  assert.ok(destinations.includes('arcade'))
  const cabinets = Object.entries(GAMES).filter(([id]) => id.startsWith('arcade-'))
  for (const [id, game] of cabinets) assert.equal(game.path, '/play/arcade?game=' + id.slice('arcade-'.length))
  assert.deepEqual([...destinations, ...cabinets.map(([id]) => id)].sort(), Object.keys(GAMES).sort())
})

test('nothing of the city shows through a front', () => {
  const flat = [...plan.blades, ...plan.screens, ...plan.tickers, ...plan.signs]
  for (const name of built.names) for (const other of flat) {
    if (Math.hypot(other.at[0] - name.at[0], other.at[2] - name.at[2]) > 6 || apart(other.yaw, name.yaw) > 0.1) continue
    const out = (other.at[0] - name.at[0]) * Math.sin(name.yaw) + (other.at[2] - name.at[2]) * Math.cos(name.yaw), across = Math.abs((other.at[0] - name.at[0]) * Math.cos(name.yaw) - (other.at[2] - name.at[2]) * Math.sin(name.yaw))
    const over = across < (other.width + name.width) / 2 && Math.abs(other.at[1] - name.at[1]) < (other.height + name.height) / 2
    assert.ok(!over || out < 0, `${name.place} has a sign in front of its name`)
  }
})

test('whoever is put down at a place stands clear, faces it, and can walk there from the middle', () => {
  const stands = (x: number, z: number) => solids.free([x, 0.62, z], 0.34) && solids.free([x, 1.2, z], 0.34) && solids.free([x, 1.6, z], 0.2)
  assert.ok(stands(0, 0))
  const seen = new Set(['0,0']), queue: [number, number][] = [[0, 0]]
  while (queue.length) {
    const [x, z] = queue.pop()!
    for (const [a, c] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const) { const n: [number, number] = [x + a, z + c], key = n.join(); if (seen.has(key) || Math.abs(n[0]) > 145 || Math.abs(n[1]) > 145 || !stands(...n)) continue; seen.add(key); queue.push(n) }
  }
  for (const place of PLACES) {
    const { feet: [x, y, z] } = spotOf(place)
    assert.ok(stands(x, z) && y === 0 && solids.under(x, z, 0.5) < 0.05, place.id + ' puts people in something')
    assert.ok(seen.has([Math.round(x * 2) / 2, Math.round(z * 2) / 2].join()), place.id + ' cannot be walked to')
  }
})

test('the ring: every place once, near the way it really lies, and no sign over another', () => {
  const ring = ringSigns(), wide = 2 * Math.atan(RING.wide / 2 / RING.radius)
  assert.deepEqual(ring.map(s => s.place.id).sort(), PLACES.map(p => p.id).sort())
  for (const sign of ring) {
    const { feet } = spotOf(sign.place), off = apart(Math.atan2(sign.at[0], sign.at[2]), Math.atan2(feet[0], feet[2]))
    assert.ok(off < 0.42, `${sign.place.id} is ${Math.round(off * 57.3)} degrees off`)
    assert.ok(sign.at[1] - RING.tall / 2 > 2.6, 'a sign hangs in the way')
    for (const other of ring) if (other !== sign && other.row === sign.row) assert.ok(apart(Math.atan2(sign.at[0], sign.at[2]), Math.atan2(other.at[0], other.at[2])) > wide, `${sign.place.id} and ${other.place.id} overlap`)
  }
  assert.ok(RING.rows.every((y, i) => !i || y - RING.rows[i - 1]! > RING.tall))
})

test('the town leaves the hidden things hidden, and in reach', () => {
  const eyes: Vec3 = [ARRIVAL.feet[0], 1.65, ARRIVAL.feet[2]]
  plan.orbs.forEach((orb, i) => { assert.ok(solids.free(orb, 0.45), 'ball ' + i + ' is in a wall'); assert.ok(solids.trace(eyes, orb), 'ball ' + i + ' is in sight from the middle') })
  for (const { min, max } of built.solids) for (const orb of plan.orbs) assert.ok(Math.hypot(...orb.map((v, i) => Math.max(min[i]! - v, 0, v - max[i]!))) > 1.5, 'a front stands on a ball')
  for (const shrine of plan.shrines) assert.ok(solids.free([shrine.at[0], shrine.at[1] + 1, shrine.at[2]], 0.6))
})

test('all of it is light enough for a Quest 2', () => {
  let all = 0
  for (const cast of castCity({ ...plan, parts: built.parts, lamps: built.lamps, screens: [] })) { all += cast.indices.length / 3; assert.ok(cast.positions.every(Number.isFinite)) }
  assert.ok(all < 22_000, 'triangles ' + all)
  assert.ok(built.solids.length < 80 && PORCH.deep < 1.6)
})
