import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cityPlan } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { PLACE_IDS, placeAt, places } from '../packages/superfamous/places.ts'
import type { PlaceId } from '../packages/superfamous/places.ts'
import { FIGHT, Fight } from '../packages/superfamous/fight.ts'
import type { FightEvent, How } from '../packages/superfamous/fight.ts'

const plan = cityPlan(), list = places(), solids = new Solids([...plan.solids, ...list.flatMap(p => p.solids)]), tall = 1.65
const at = (id: PlaceId) => list.find(p => p.id === id)!
const middle = (id: PlaceId): Vec3 => { const p = at(id); return id === 'zoo' ? [0, tall, -122] : [(p.min[0] + p.max[0]) / 2 + 1, tall, 0] }
const run = (fight: Fight, seconds: number, eyes: Vec3, each?: (events: FightEvent[]) => void) => { const all: FightEvent[] = []; for (let t = 0; t < seconds && !fight.over; t += 1 / 72) { const events = fight.step(1 / 72, eyes, tall); all.push(...events); each?.(events) } return all }

test('each place can be walked into from the street, and trouble starts in the open', () => {
  assert.deepEqual(list.map(p => p.id), [...PLACE_IDS])
  for (const place of list) {
    const inside: Vec3 = [place.gate[0] + place.face[0] * 9, tall, place.gate[2] + place.face[2] * 9]
    let eyes: Vec3 = [place.gate[0] * 0.8, tall, place.gate[2] * 0.8]
    for (let i = 0; i < 400; i++) eyes = solids.slide(eyes, [place.face[0] * 0.1, 0, place.face[2] * 0.1], tall)
    assert.ok(placeAt(list, eyes[0], eyes[2]) === place, `${place.id}: stopped at ${eyes}`)
    assert.ok(solids.free([inside[0], 1, inside[2]], 0.5))
    assert.ok(place.spots.length >= 8)
    for (const [x, , z] of place.spots) { assert.ok(solids.free([x, 1.1, z], 0.45), `${place.id}: ${x}, ${z}`); assert.ok(placeAt(list, x, z) === place) }
    // Nothing of a place stands in the city's own blocks.
    for (const s of place.solids) assert.ok(Math.max(Math.abs(s.min[0]), Math.abs(s.max[0]), Math.abs(s.min[2]), Math.abs(s.max[2])) > 108)
  }
})

test('whoever stands about loses, in every place', () => {
  for (const id of PLACE_IDS) {
    const fight = new Fight(at(id), solids, 5), events = run(fight, 120, middle(id))
    assert.ok(fight.over, `${id}: still ${fight.lives} lives after two minutes, wave ${fight.wave}`)
    assert.ok(events.some(e => e.kind === 'hurt'))
    assert.equal(fight.score, 0)
  }
})

test('a visitor who fights clears waves, and everybody who comes can get to them', () => {
  for (const id of PLACE_IDS) for (const seed of [1, 2, 3]) {
    const fight = new Fight(at(id), solids, seed), start = middle(id), eyes: Vec3 = [...start]
    let cool = 0
    run(fight, 200, eyes, () => {
      cool -= 1 / 72
      // A step to the side when something is thrown, and back again.
      const shot = fight.shots.find(s => Math.hypot(s.at[0] - eyes[0], s.at[2] - eyes[2]) < 5), want = shot ? 1.6 : 0
      eyes[2] += Math.max(-0.04, Math.min(0.04, start[2] + want - eyes[2]))
      const near = fight.standing().filter(f => Math.hypot(f.at[0] - eyes[0], f.at[2] - eyes[2]) < (f.prey === null ? 9 : 30)).sort((a, b) => Math.hypot(a.at[0] - eyes[0], a.at[2] - eyes[2]) - Math.hypot(b.at[0] - eyes[0], b.at[2] - eyes[2]))[0]
      if (near && cool <= 0) { cool = 0.45; fight.hit(near.id, 2, [near.at[0] - eyes[0], 0, near.at[2] - eyes[2]], 'fire') }
      if (fight.wave >= 3) fight.over = true
    })
    assert.ok(fight.wave >= 3, `${id} ${seed}: wave ${fight.wave}, ${fight.score} down, ${fight.lives} left, ${JSON.stringify(fight.foes.map(f => [f.mood, f.at.map(Math.round)]))}`)
  }
})

test('a zombie gets up again unless it is finished on the ground or by fire', () => {
  const fight = new Fight(at('graves'), solids, 3), eyes: Vec3 = [-95, tall, 0]
  run(fight, 4, eyes)
  const knock = (how: How) => { const foe = fight.standing()[0]!; fight.hit(foe.id, 2, [1, 0, 0], how); return foe }
  const first = knock('punch')
  assert.equal(first.mood, 'lie'); assert.equal(fight.score, 0)
  assert.ok(run(fight, FIGHT.lies + 0.5, eyes).some(e => e.kind === 'again' && e.foe === first))
  fight.hit(first.id, 2, [1, 0, 0], 'punch'); assert.equal(first.mood, 'lie')
  fight.hit(first.id, 1, [1, 0, 0], 'punch'); assert.equal(fight.score, 1)
  const burnt = knock('fire')
  assert.ok(!fight.foes.includes(burnt)); assert.equal(fight.score, 2)
})

test('a mutant comes apart into two', () => {
  const fight = new Fight(at('lab'), solids, 3)
  run(fight, 3, [100, tall, 0])
  const foe = fight.standing()[0]!, before = fight.foes.length
  fight.hit(foe.id, 1, [1, 0, 0], 'punch'); assert.ok(fight.foes.includes(foe))
  fight.hit(foe.id, 3, [1, 0, 0], 'punch')
  assert.equal(fight.foes.length, before + 1); assert.equal(fight.foes.filter(f => f.kind === 'mite').length, 2)
})

test('aliens take animals unless they are stopped, and hurting an animal costs a life', () => {
  const eyes: Vec3 = [0, 60, -122], left = new Fight(at('zoo'), solids, 8)
  const seen = run(left, 60, eyes)
  assert.ok(seen.some(e => e.kind === 'beams') && seen.some(e => e.kind === 'taken'))
  const fight = new Fight(at('zoo'), solids, 8)
  let saved = false
  run(fight, 60, eyes, events => { for (const e of events) if (e.kind === 'beams' && !saved) { const foe = fight.foes.find(f => f.prey === e.animal.id)!; fight.hit(foe.id, 2, [1, 0, 0], 'punch') } else if (e.kind === 'saved') { saved = true; fight.over = true } })
  assert.ok(saved)
  const kind = new Fight(at('zoo'), solids, 1)
  kind.step(1 / 72, eyes, tall); kind.hurtAnimal(0); kind.hurtAnimal(0)
  assert.equal(kind.lives, FIGHT.lives - 1, 'once for one blow')
  assert.ok(kind.step(1 / 72, eyes, tall).some(e => e.kind === 'animal'))
  assert.equal(kind.animals[0]!.mood, 'flee')
})

test('frozen ones stand still and break easily; a carried one goes where it is taken', () => {
  const fight = new Fight(at('lab'), solids, 4), eyes: Vec3 = [118, tall, 0]
  run(fight, 3, eyes)
  const foe = fight.standing()[0]!
  fight.freeze(foe.id, 4)
  const where = [...foe.at]
  run(fight, 2, eyes)
  assert.ok(Math.hypot(foe.at[0] - where[0]!, foe.at[2] - where[2]!) < 0.01)
  fight.hit(foe.id, 1.5, [1, 0, 0], 'stone'); assert.ok(!fight.foes.includes(foe))
  const next = fight.standing()[0]!
  fight.carry(next.id, [120, 6, 0]); fight.step(1 / 72, eyes, tall)
  assert.deepEqual(next.at, [120, 6, 0])
})
