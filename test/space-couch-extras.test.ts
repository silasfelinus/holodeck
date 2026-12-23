import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newCosmos, hearing, home, inReach, landed, panelOf, place, placesFor, press, prompt, reachIn, stepCosmos } from '../packages/space-couch/cosmos.ts'
import type { Cosmos } from '../packages/space-couch/cosmos.ts'
import { ENCOUNTERS } from '../packages/space-couch/encounters.ts'
import { CRUMBS, FURNITURE, ICE_MOST, LAP, SIGNALS, TAIL, ZERO, ZERO_BODY, carry, comet, inTail, meetComet, tailSpot } from '../packages/space-couch/extras.ts'
import { IONE, PLACES } from '../packages/space-couch/finds.ts'
import { NEW_LEDGER, readLedger, room, writeLedger } from '../packages/space-couch/ledger.ts'
import { COUCH, ROOM } from '../packages/space-couch/room.ts'
import { CRUMB_IDS, HOUSE_IDS, cometMesh, crumbMesh, furnitureMesh, tailMesh, zeroMesh } from '../packages/space-couch/oddments.ts'
import { WORLDS } from '../packages/space-couch/places.ts'
import { offers } from '../packages/space-couch/bounties.ts'
import type { Vec3 } from '../packages/space-couch/sculpt.ts'

const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const stay = (c: Cosmos, at: Vec3, seconds: number, now: { using?: boolean; tail?: boolean } = {}) => { const happened: string[] = []; for (let t = 0; t < seconds; t += 0.05) { const step = stepCosmos({ ...c, quiet: 1e9 }, { at, busy: false, using: now.using ?? false, tail: now.tail ?? false, seconds: 0.05, luck: () => 0.3 }); c = step.cosmos; happened.push(...step.happened) } return { c, happened } }

test('lost things and stray channels are in the open, and nothing is on top of anything', () => {
  const things = [...FURNITURE, ...SIGNALS, ZERO]
  for (const it of things) {
    for (const w of [...WORLDS, ...IONE.bodies]) assert.ok(gap(it.at, w.at) > w.radius + 9, it.id)
    for (const p of PLACES) assert.ok(gap(it.at, p.at) > p.reach + 11, it.id + ' and ' + p.id)
    for (const e of ENCOUNTERS) assert.ok(gap(it.at, e.at) > e.reach + 4, it.id + ' and ' + e.id)
    for (const other of things) if (other !== it) assert.ok(gap(it.at, other.at) > 26, it.id + ' and ' + other.id)
    assert.ok(Math.hypot(it.at[0], it.at[2]) < 285 && Math.abs(it.at[1]) < 55, it.id)
  }
})
test('furniture is towed one piece at a time, and is yours once it is home', () => {
  for (const f of FURNITURE) {
    const got = stay(newCosmos(), f.at, 3, { using: true })
    assert.equal(got.c.towing, f.id); assert.deepEqual(got.happened, ['hooked']); assert.deepEqual(got.c.ledger.house, [])
    assert.equal(inReach(got.c, FURNITURE.find(x => x !== f)!.at), null, 'one at a time')
    const back = home({ ...got.c, toast: null })
    assert.deepEqual(back.ledger.house, [f.id]); assert.equal(back.towing, null); assert.match(back.toast!.words, new RegExp(f.name))
    assert.deepEqual(landed(got.c).ledger.house, [f.id], 'however you got home')
    assert.deepEqual(readLedger(writeLedger(back.ledger)), back.ledger)
    assert.equal(inReach(back, f.at), null)
    assert.match(prompt(newCosmos(), f.at, 'Hold F')!, new RegExp('a.? ' + f.name))
  }
  assert.equal(room({ ...NEW_LEDGER, house: ['fridge'] }), room(NEW_LEDGER) + 6)
})
test('furniture stands in the room without standing on the couch or in the way in', () => {
  for (const f of FURNITURE) {
    const [x, , z] = f.home
    assert.ok(Math.abs(x) < ROOM.halfWidth - 0.15 && z > 0.3 && z < ROOM.depth - 0.4, f.id)
    assert.ok(Math.abs(x - COUCH[0]) > 2.2 || Math.abs(z - COUCH[2]) > 1.3, f.id + ' is clear of the couch')
    assert.ok(Math.abs(x) > 1.7, f.id + ' leaves the way from the door clear')
  }
})
test('every trip puts something between the cushions, and everything comes out once', () => {
  let c = newCosmos()
  assert.equal(reachIn(c, () => 0), null, 'nothing before the first trip')
  const seen = new Set<string>()
  for (let trip = 0; trip < CRUMBS.length; trip++) { c = home(c); const got = reachIn(c, () => (trip * 0.37) % 1)!; seen.add(got.found.id); assert.equal(reachIn(got.cosmos, () => 0), null, 'one a trip'); assert.ok(got.cosmos.toast!.words.length < 150); c = got.cosmos }
  assert.equal(seen.size, CRUMBS.length); assert.equal(c.ledger.crumbs.length, CRUMBS.length); assert.ok(c.ledger.credits > NEW_LEDGER.credits)
  assert.ok(reachIn(home(c), () => 0.99), 'and then again')
  assert.deepEqual([...CRUMB_IDS].sort(), CRUMBS.map(x => x.id).sort())
})
test('three stray channels lead to a planet nobody lists', () => {
  let c = newCosmos()
  assert.ok(!placesFor(c.ledger).includes(ZERO)); assert.equal(stay(c, ZERO.at, 0.2).c.menu, null)
  for (const s of SIGNALS) {
    const near = hearing(c, [s.at[0] + 20, s.at[1], s.at[2]])!, far = hearing(c, [s.at[0] + 50, s.at[1], s.at[2]])!
    assert.equal(near.signal.id, s.id); assert.ok(near.strength > far.strength, 'warmer')
    const got = stay(c, s.at, 3.5, { using: true })
    assert.ok(got.happened.includes('tuned')); c = got.c; assert.ok(c.toast!.words.length < 260)
    assert.equal(hearing(c, s.at)?.signal.id === s.id, false)
  }
  assert.ok(placesFor(c.ledger).includes(ZERO)); assert.equal(place('zero'), ZERO)
  c = stay({ ...c, toast: null }, ZERO.berth, 0.2).c
  assert.equal(panelOf(c)!.title, 'Channel Zero'); assert.ok(gap(ZERO.berth, ZERO.at) > ZERO_BODY.radius + 4.2)
  const row = panelOf(c)!.rows.findIndex(r => r.label === 'Take the rabbit ears'), after = press(c, row, () => 0)
  assert.equal(after.ledger.credits, c.ledger.credits + 150); assert.ok(panelOf(after)!.rows.every(r => r.label !== 'Take the rabbit ears'), 'once')
})
test('the comet comes round clear of everything, and its tail carries whoever is in it', () => {
  for (let t = 0; t < LAP; t += 0.25) {
    const { at, yaw } = comet(t)
    for (const w of [...WORLDS, ...IONE.bodies]) assert.ok(gap(at, w.at) > w.radius + 8, 'clear at ' + t)
    const seat: Vec3 = [at[0] - Math.sin(yaw) * 25 + 1, at[1] + 0.5, at[2] - Math.cos(yaw) * 25]
    assert.ok(inTail(t, seat)); assert.ok(!inTail(t, [seat[0], seat[1] + 12, seat[2]]))
    const next = carry(t, 0.1, seat, 1), was = tailSpot(t, seat), now = tailSpot(t + 0.1, next.at)
    assert.ok(Math.abs(was.back - now.back) < 1e-6 && Math.abs(was.side - now.side) < 1e-6); assert.ok(Math.abs(next.yaw - 1) < 0.05, 'and turns gently')
  }
  assert.ok(gap(comet(0).at, comet(LAP).at) < 1e-6)
  const there = meetComet(10, [0, 20, 60], 15)
  assert.ok(Array.from({ length: LAP * 4 }, (_, i) => comet(10 + i / 4).at).some(at => gap(at, there) < 3))
  assert.ok(TAIL.long > 40)
})
test('surfing pays in ice while it lasts and in speed after', () => {
  const ride = stay(newCosmos(), [0, 30, 60], 14, { tail: true })
  assert.equal(ride.c.ledger.cargo.ice, ICE_MOST); assert.equal(ride.happened.filter(x => x === 'surf').length, 1)
  const off = stay(ride.c, [0, 40, 60], 0.1).c
  assert.equal(off.surf, null); assert.ok(off.burst > 6)
  assert.ok(stay({ ...ride.c, ledger: { ...ride.c.ledger, levels: { ...NEW_LEDGER.levels, wax: 1 } } }, [0, 40, 60], 0.1).c.burst > 13)
  assert.equal(stay(newCosmos({ ...NEW_LEDGER, house: ['clock'] }), [0, 30, 60], 14, { tail: true }).c.ledger.cargo.ice, ICE_MOST + 1)
  const full = newCosmos({ ...NEW_LEDGER, cargo: { ...NEW_LEDGER.cargo, springsteel: 8 } })
  assert.equal(stay(full, [0, 30, 60], 9, { tail: true }).c.ledger.cargo.ice, 0)
})
test('the extras are sound meshes a Quest can draw', () => {
  const sound = (name: string, m: ReturnType<typeof cometMesh>, most: number) => { assert.ok(m.indices.length / 3 < most, name + ' ' + m.indices.length / 3); assert.ok([...m.positions, ...m.normals, ...m.colors].every(Number.isFinite), name) }
  for (const id of HOUSE_IDS) sound(id, furnitureMesh(id), 6500)
  for (const id of CRUMB_IDS) sound(id, crumbMesh(id), 1600)
  sound('comet', cometMesh(), 2000); sound('tail', tailMesh(), 1000); sound('zero', zeroMesh(), 60000)
  assert.ok(offers(0, 0).length === 3)
})
