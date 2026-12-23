import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HUB, HUB_CLICK_REACH, hubLayout, portalAt } from '../apps/client/src/launchHubLayout.ts'
import { COUCH_SPACE, couchEntry, couchExit, couchLocal, couchPoint, spaceZone } from '../apps/client/src/spaceLayout.ts'
import { rowAt, rowBoxes } from '../apps/client/src/spaceCouchScreens.ts'
import { COUCH, CONSOLE, ENTRY_Z, EXIT_Z, LID, RIDER, ROOM, STAND, TV, buttonMesh, couchMesh, floorMesh, housingMesh, lidMesh, roofMesh, roomMesh, roomSolids } from '../packages/space-couch/room.ts'
import { FIRST_FLIGHT, WORLDS, cloudMesh, groundMesh, skyMesh, solarMesh, starsMesh, veilMesh } from '../packages/space-couch/places.ts'
import { CLEARANCE, FLYING, STILL, TIMES, ascentAt, autopilot, descentAt, flyStep, heightAt, steerFrom, stillAt, temperature } from '../packages/space-couch/voyage.ts'
import type { Flight } from '../packages/space-couch/voyage.ts'
import { ENCOUNTERS, HOOPS, NEW_TRIP, RACE_START, answer, approach, encounter, flyOn, nearest, raceStep } from '../packages/space-couch/encounters.ts'
import { toward } from '../packages/space-couch/sculpt.ts'
import type { MeshData } from '../packages/space-couch/sculpt.ts'

const near = (a: number, b: number, within = 1e-6) => assert.ok(Math.abs(a - b) <= within, a + ' is not ' + b)
const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

test('the hall doorway steps into the living room and back out, stride and heading kept', () => {
  const portals = hubLayout().portals, door = portals.find(p => p.destination.id === 'space-couch')!
  assert.equal(door.destination.mode, 'portal')
  const at: [number, number, number] = [door.membrane[0] - Math.sin(door.yaw) * 0.4, 1.65, door.membrane[2] - Math.cos(door.yaw) * 0.4]
  assert.equal(portalAt(at, portals), 'space-couch')
  const inside = couchEntry(at, ENTRY_Z)
  assert.equal(spaceZone(inside), 'space-couch')
  near(couchLocal(inside)[2], ENTRY_Z)
  assert.ok(ENTRY_Z > EXIT_Z + 0.4, 'arriving is not leaving again')
  const back = couchExit(couchPoint([0.3, 1.65, EXIT_Z - 0.05]))
  assert.equal(spaceZone(back), 'hub')
  assert.equal(portalAt(back, portals), undefined, 'leaving does not walk straight back in')
  // The way out is as far to the side as the way in was: the doorway is one doorway.
  near(couchLocal([back[0] + COUCH_SPACE.away, back[1], back[2]])[0], 0.3)
  for (const local of [[-3, 1, 2], [2.2, 0, 7]] as const) near(distance(couchLocal(couchPoint([...local])), local), 0)
  assert.ok(COUCH_SPACE.from > HUB.center[0] + 200, 'far enough that neither place is ever drawn from the other')
  assert.ok(HUB_CLICK_REACH > 0)
})

test('there is room to walk in, sit down and stand up again', () => {
  const { walls, couch } = roomSolids()
  const hits = (x: number, z: number, solids: typeof walls) => solids.some(([size, at]) => Math.abs(x - at[0]) < size[0] / 2 + 0.32 && Math.abs(z - at[2]) < size[2] / 2 + 0.32)
  for (let x = -0.75; x <= 0.75; x += 0.25) assert.ok(!hits(x, ENTRY_Z, [...walls, couch]), 'arrival at ' + x)
  assert.ok(!hits(COUCH[0] + STAND[0], COUCH[2] + STAND[2], [...walls, couch]), 'on their feet beside the couch')
  // Everything in the armrest is within a seated arm's reach, and the TV is ahead.
  const eyes = [RIDER.x, RIDER.eyes, RIDER.z]
  for (const part of [CONSOLE.launch, CONSOLE.side, CONSOLE.screen]) assert.ok(distance(part, eyes) < 0.85, 'within reach')
  assert.ok(LID.hinge[0] > RIDER.x, 'the armrest at the right hand')
  assert.ok(TV.at[2] - COUCH[2] > 2.5 && TV.at[2] < ROOM.depth)
})

test('the ride goes up in the order it was asked for: roof, ground, cloud, cold, bubble, calm', () => {
  assert.ok(TIMES.roof < TIMES.open && TIMES.open < TIMES.lift && TIMES.lift < TIMES.clouds && TIMES.clouds < TIMES.cold && TIMES.cold < TIMES.bubble && TIMES.bubble < TIMES.warm && TIMES.warm < TIMES.arrive)
  assert.equal(ascentAt(TIMES.lift - 0.1).height, 0, 'nobody lifts off through a closed ceiling')
  assert.equal(ascentAt(TIMES.lift).roof, 1)
  let last = -1, coldest = Infinity
  for (let t = 0; t <= TIMES.arrive; t += 0.1) {
    const a = ascentAt(t)
    assert.ok(a.height >= last - 1e-9, 'never drops at ' + t); last = a.height
    // The ground goes and the globe comes only while cloud covers both.
    if (a.above !== ascentAt(t + 0.1).above) assert.ok(a.white > 0.95, 'the change of scene is hidden at ' + t)
    coldest = Math.min(coldest, temperature(a))
  }
  assert.ok(coldest < -50, 'really cold')
  assert.ok(temperature(ascentAt(TIMES.arrive)) > 60, 'and the bubble makes it right again')
  assert.ok(ascentAt(TIMES.arrive).done && ascentAt(TIMES.arrive).bubble === 1)
  // No jolt on the way: a seated rider feels a lift, not a launch.
  for (let t = TIMES.lift; t < TIMES.clouds; t += 0.05) assert.ok(Math.abs(heightAt(t + 0.1) - 2 * heightAt(t + 0.05) + heightAt(t)) / 0.0025 < 6, 'smooth at ' + t)
})

test('home again lands in the living room with the ceiling closed', () => {
  let t = 0
  while (!descentAt(t).landed && t < 60) t += 0.1
  assert.ok(t < 30, 'a shorter way down: ' + t)
  assert.equal(descentAt(t).height, 0)
  near(descentAt(t).roof, 0, 0.02)
})

test('with less motion asked for, the ride is a few still looks with fades between', () => {
  let moves = 0, was = stillAt(0).at
  for (let t = 0; t < 60; t += 0.05) { const s = stillAt(t); if (s.at !== was) { moves++; assert.ok(s.fade > 0.9 || stillAt(t - 0.05).fade > 0.9, 'a change behind a fade at ' + t); was = s.at } }
  assert.ok(moves >= 3)
})

test('the couch flies, turns, stops, and cannot be flown into anything or away for good', () => {
  let f: Flight = FIRST_FLIGHT
  const push = steerFrom(1, 0, 0)
  for (let i = 0; i < 60; i++) f = flyStep(f, push, 1 / 60, WORLDS)
  assert.ok(f.speed > 5 && f.speed <= FLYING.speed)
  const yaw = f.yaw
  for (let i = 0; i < 60; i++) f = flyStep(f, steerFrom(0, 1, 0), 1 / 60, WORLDS)
  assert.ok(f.yaw > yaw, 'right is right')
  for (let i = 0; i < 600; i++) f = flyStep(f, STILL, 1 / 60, WORLDS)
  near(f.speed, 0, 0.05)
  assert.deepEqual(steerFrom(0.05, -0.05, 0.04), STILL, 'a resting thumb does nothing')
  // Straight at the sun, for a minute, and then out into the dark for five.
  const sun = WORLDS[0]!
  f = { ...FIRST_FLIGHT, at: [sun.at[0], sun.at[1], sun.at[2] - sun.radius - 30], yaw: 0, speed: 0 }
  for (let i = 0; i < 3600; i++) { f = flyStep(f, push, 1 / 60, WORLDS); for (const w of WORLDS) assert.ok(distance(f.at, w.at) > w.radius + CLEARANCE - 0.5, 'outside ' + (w as { name?: string }).name) }
  f = { ...FIRST_FLIGHT, yaw: Math.PI }
  for (let i = 0; i < 9000; i++) f = flyStep(f, steerFrom(1, 0, 1), 1 / 30, WORLDS)
  assert.ok(Math.hypot(f.at[0], f.at[2]) <= FLYING.edge + 1 && f.at[1] <= FLYING.ceiling + 1)
})

test('NEXT STOP finds everyone out there, and each answer has a reply', () => {
  let trip = NEW_TRIP, f: Flight = FIRST_FLIGHT
  while (nearest(trip, f.at)) {
    const next = nearest(trip, f.at)!
    let t = 0
    for (; !trip.open && t < 60; t += 1 / 30) { f = flyStep(f, autopilot(f, next.at, next.reach * 0.75, WORLDS), 1 / 30, WORLDS); trip = approach(trip, f.at) }
    assert.ok(trip.open, 'reached ' + next.id)
    trip = flyOn(answer(trip, 0))
  }
  assert.equal(trip.met.length, ENCOUNTERS.length)
  assert.equal(new Set(trip.keepsakes).size, trip.keepsakes.length)
  assert.ok(trip.keepsakes.length >= 3, 'some of them come along')
  for (const e of ENCOUNTERS) {
    assert.equal(e.choices.length, 3)
    for (const c of e.choices) assert.ok(c.label.length <= 26 && c.reply.length <= 200, e.id + ': ' + c.label)
    for (const w of WORLDS) assert.ok(distance(e.at, w.at) > w.radius + 2, e.id + ' is not inside a world')
    // Two people never talk at once.
    for (const other of ENCOUNTERS) if (other !== e) assert.ok(distance(e.at, other.at) > e.reach + other.reach, e.id + ' and ' + other.id)
  }
  assert.deepEqual(answer(NEW_TRIP, 0), NEW_TRIP, 'nothing to answer')
})

test('the race can be won by someone who slows for the bends and lost by sitting still', () => {
  assert.ok(encounter('counterfeit')!.choices.some(c => c.race))
  let race = RACE_START, f: Flight = { ...FIRST_FLIGHT, at: [...encounter('counterfeit')!.at], yaw: HOOPS[0]!.yaw, speed: 0 }
  for (let t = 0; !race.result && t < 90; t += 1 / 30) { const hoop = HOOPS[Math.min(race.hoop, HOOPS.length - 1)]!; const pilot = autopilot(f, hoop.at, 0, WORLDS); f = flyStep(f, { ...pilot, thrust: Math.abs(pilot.turn) > 0.6 ? 0.35 : 0.85 }, 1 / 30, WORLDS); race = raceStep(race, f.at, 1 / 30) }
  assert.equal(race.result, 'won')
  race = RACE_START
  for (let t = 0; !race.result && t < 90; t += 1 / 30) race = raceStep(race, [0, 50, 0], 1 / 30)
  assert.equal(race.result, 'lost')
})

test('the armrest stays open once it is open', () => {
  let lid = 0
  for (let i = 0; i < 9; i++) lid = toward(lid, 1, 0.45)
  assert.equal(lid, 1)
  assert.equal(toward(lid, 1, 0.45), 1)
  assert.equal(toward(0, 0, 0.45), 0)
})

test('a card is pressed where its answers are drawn', () => {
  for (const list of [false, true]) for (let count = 1; count <= (list ? 5 : 6); count++) {
    const boxes = rowBoxes(count, list)
    assert.equal(boxes.length, count)
    boxes.forEach(([l, t, r, b], i) => { assert.equal(rowAt((l + r) / 2, (t + b) / 2, count, list), i); assert.ok(l > 0.02 && r < 0.98 && t > 0.36 && b < 0.99) })
    const found = new Set<number | null>()
    for (let u = 0; u < 1; u += 0.01) for (let v = 0; v < 1; v += 0.01) found.add(rowAt(u, v, count, list))
    assert.equal(found.size, count + 1, 'each row can be reached, and only once')
    assert.equal(rowAt(0.5, 0.1, count, list), null, 'the words are not a button')
  }
})

test('it all fits a Quest 2: few pieces, and shapes that are whole', () => {
  const triangles = (m: MeshData) => m.indices.length / 3
  const room = [roomMesh(), floorMesh(), roofMesh(1), roofMesh(-1), couchMesh(), lidMesh(), buttonMesh(), housingMesh()], sky = [skyMesh(), starsMesh(), veilMesh(), solarMesh()], ground = [groundMesh(), cloudMesh(false)]
  const sum = (list: MeshData[]) => list.reduce((n, m) => n + triangles(m), 0)
  assert.ok(sum(room) + sum(ground) < 110000, 'on the ground: ' + sum(room) + ' and ' + sum(ground))
  assert.ok(sum(sky) < 60000, 'in space: ' + sum(sky))
  for (const m of [...room, ...sky, ...ground]) {
    const points = m.positions.length / 3
    assert.equal(m.colors.length, points * 4); assert.equal(m.normals.length, points * 3)
    assert.ok(m.positions.every(Number.isFinite) && m.normals.every(Number.isFinite) && m.colors.every(c => c >= 0 && c <= 2.5))
    assert.ok(m.indices.every(i => i < points))
  }
})
