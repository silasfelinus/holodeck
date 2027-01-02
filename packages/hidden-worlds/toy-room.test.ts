import assert from 'node:assert/strict'
import test from 'node:test'
import { Cats } from '../toys/cats.ts'
import { lie, move, wake } from '../toys/lying.ts'
import { LOOSE } from '../toys/hold.ts'
import type { Vec3 } from '../toys/world.ts'
import { ArToyWorld } from './ar-toy-world.ts'
import type { RoomPlane } from './room-model.ts'
import { ToyRoom, carve, lookedAt, roomParts, roomSaid } from './toy-room.ts'

// A made-up room, five metres by four, in the headset's own coordinates: nobody's home.
type Flat = { label: string | null; at: Vec3; /** Columns of its pose: along it, out of it, and the other way along it. */ pose: 'floor' | 'down' | 'north' | 'south' | 'east' | 'west'; w: number; h: number; five?: boolean; points?: [number, number][] }
const POSE = { floor: [1, 0, 0, 0, 1, 0, 0, 0, 1], down: [1, 0, 0, 0, -1, 0, 0, 0, -1], north: [1, 0, 0, 0, 0, 1, 0, -1, 0], south: [-1, 0, 0, 0, 0, -1, 0, -1, 0], east: [0, 0, 1, -1, 0, 0, 0, -1, 0], west: [0, 0, -1, 1, 0, 0, 0, -1, 0] } as const
const ROOM: Flat[] = [
  { label: 'floor', at: [0, 0, 0], pose: 'floor', w: 5, h: 4 }, { label: 'ceiling', at: [0, 2.4, 0], pose: 'down', w: 5, h: 4 },
  { label: 'wall', at: [0, 1.2, -2], pose: 'north', w: 5, h: 2.4 }, { label: 'wall', at: [0, 1.2, 2], pose: 'south', w: 5, h: 2.4 },
  { label: 'wall', at: [2.5, 1.2, 0], pose: 'east', w: 4, h: 2.4 }, { label: 'wall', at: [-2.5, 1.2, 0], pose: 'west', w: 4, h: 2.4 },
  { label: 'door', at: [1.5, 1, 2], pose: 'south', w: 0.9, h: 2 }, { label: 'window', at: [0, 1.5, -2], pose: 'north', w: 1.2, h: 1 },
  { label: 'table', at: [1, 0.75, -0.8], pose: 'floor', w: 1.4, h: 0.8 }, { label: 'couch', at: [-1.6, 0.42, 1], pose: 'floor', w: 0.9, h: 1.8 },
]
const planesOf = (room: Flat[]) => room.map(({ label, pose, at, w, h, five, points }, i) => {
  const p = points ?? [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], ...(five ? [[-w / 2, -h / 2]] : [])], m = POSE[pose]
  return { planeSpace: { i, matrix: [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, ...at, 1] }, polygon: p.map(([x, z]) => ({ x: x!, y: 0, z: z! })), semanticLabel: label, lastChangedTime: 0 }
})
type Space = ReturnType<typeof planesOf>[number]['planeSpace']
const frame = (planes: ReturnType<typeof planesOf> | undefined, tracked = true) => ({ detectedPlanes: planes, getViewerPose: () => tracked ? {} : null, getPose: (space: Space) => ({ transform: { matrix: space.matrix } }) })
const DT = 1 / 72
/** Look, say yes, and what toys then meet, with the scene's z turned round as it is in the client. */
function ready(room = ROOM) {
  const toys = new ToyRoom<Space, object>(), world = new ArToyWorld(), ref = {}, planes = planesOf(room); let now = 0
  const look = (list: typeof planes | null = planes, tracked = true) => { now += 0.3; toys.frame(frame(list ?? undefined, tracked), ref, 0, now); world.track(0, toys.solid, 1, true) }
  return { toys, world, look, planes }
}
/** A toy thrown there, and where it ends. */
function drop(world: ArToyWorld, at: Vec3, v: Vec3 = [0, 0, 0], seconds = 4) { const ball = lie('juggling-ball', at, v, 0.057); for (let t = 0; t < seconds; t += DT) move(ball, DT, world); return ball }

test('normal AR entry uses late room data without approval and stop is respected', () => {
  const { toys, world, look, planes } = ready()
  toys.enable(); look(null)
  assert.equal(toys.phase, 'looking')
  assert.equal(world.hasWall, false)
  assert.equal(world.under(1, 0.8, 4), 0)
  look(planes)
  assert.equal(toys.phase, 'on')
  assert.equal(world.trace([-1, 1, 0], [9, 1, 0], 0.05)?.real, true)
  assert.equal(world.under(1, 0.8, 4), 0.75)
  look(null)
  assert.equal(world.hasWall, false)
  look(planes)
  assert.equal(world.hasWall, true)
  toys.press(); look(planes)
  assert.equal(toys.phase, 'off')
  assert.equal(world.hasWall, false)
})
test('one look names it all, one press makes it count, and until then there is only the floor', () => {
  const { toys, world, look } = ready()
  look(); assert.deepEqual([toys.phase, toys.parts.length], ['off', 0])
  toys.press(); look()
  assert.equal(toys.phase, 'found')
  assert.deepEqual(toys.parts.map(part => part.name), ['Wall 1', 'Wall 2', 'Wall 3', 'Wall 4', 'Ceiling', 'Table', 'Couch'])
  assert.equal(roomSaid(toys.parts), '4 walls, ceiling, 1 table, 1 couch')
  assert.deepEqual([toys.solid.length, world.known, world.trace([0, 1, 0], [9, 1, 0], 0.05)], [0, 0, null])
  toys.press(); look()
  assert.equal(toys.phase, 'on'); assert.ok(world.hasWall)
  toys.press(); look(); assert.deepEqual([toys.phase, world.known, world.hasWall], ['off', 0, false])
})
test('a ball comes back from every wall and the ceiling, rests on the table and the couch, and goes out by the door and the window', () => {
  const { toys, world, look } = ready(); toys.press(); look(); toys.press(); look()
  // The scene's z runs the other way from the headset's.
  for (const [way, normal] of [[[9, 0, 0], [-1, 0, 0]], [[-9, 0, 0], [1, 0, 0]], [[0, 0, 9], [0, 0, -1]], [[0, 0, -9], [0, 0, 1]], [[0, 9, 0], [0, -1, 0]]] as const) {
    const from: Vec3 = [-1, 0.6, 0.2], hit = world.trace(from, [from[0] + way[0], from[1] + way[1], from[2] + way[2]], 0.085)
    assert.ok(hit?.real, String(way)); for (const i of [0, 1, 2]) assert.ok(Math.abs(hit.normal[i]! - normal[i]!) < 1e-6)
  }
  assert.ok(Math.abs(drop(world, [1, 1.4, 0.8]).at[1] - 0.807) < 0.01, 'on the table')
  assert.ok(Math.abs(drop(world, [-1.6, 1.4, -1]).at[1] - 0.477) < 0.01, 'on the couch')
  assert.ok(drop(world, [1, 1.4, 0.8], [1.6, 0, 0]).at[1] < 0.07, 'off the edge')
  assert.equal(world.trace([1.5, 1, 0], [1.5, 1, -6], 0.1), null, 'out by the door'); assert.equal(world.trace([0, 1.5, 0], [0, 1.5, 6], 0.1), null, 'out by the window')
  for (const from of [[0.5, 1], [1.5, 2.2]] as const) assert.ok(world.trace([from[0], from[1], 0], [from[0], from[1], -6], 0.1), 'not beside or over the door')
  for (const from of [[0, 0.5], [0, 2.2], [1, 1.5]] as const) assert.ok(world.trace([from[0], from[1], 0], [from[0], from[1], 6], 0.1), 'not round the window')
  assert.equal(world.under(1, 0.8, 2), 0.75); assert.equal(world.under(1, 0.8, 0.5), 0); assert.equal(world.under(0, 0, 9), 0)
  assert.equal(world.under(1, 0.8, Infinity), 0)
})
test('one that is switched off is gone for toys, stays off when the room is lost and found, and can come back', () => {
  const { toys, world, look, planes } = ready(); toys.press(); look(); toys.press()
  const couch = toys.parts.find(part => part.kind === 'Couch')!
  toys.flip(couch.id); look()
  assert.ok(drop(world, [-1.6, 1.4, -1]).at[1] < 0.07)
  toys.lost(); world.track(0, toys.solid, 1, true); assert.equal(world.known, 0)
  look(planesOf(ROOM)); assert.equal(toys.phase, 'on', 'the yes holds for the visit')
  assert.deepEqual(toys.parts.filter(part => !part.on).map(part => part.name), ['Couch'])
  toys.flip(toys.parts.find(part => part.kind === 'Couch')!.id); look(planes); assert.ok(Math.abs(drop(world, [-1.6, 1.4, -1]).at[1] - 0.477) < 0.01)
})
test('a lost reading takes the room away at once, what lay on the table falls, and the floor still works', () => {
  const { toys, world, look, planes } = ready(); toys.press(); look(); toys.press(); look()
  const hat = lie('magic-hat', [1, 1.2, 0.8], [0, 0, 0], LOOSE.radius), was = () => world.changes
  for (let t = 0; t < 4; t += DT) move(hat, DT, world)
  assert.equal(hat.rest, 1); assert.ok(hat.at[1] > 0.8)
  const before = was(); toys.lost(); world.track(0, toys.solid, 1, true)
  assert.deepEqual([world.known, world.hasWall], [0, false]); assert.ok(was() > before, 'whoever lies somewhere is told')
  wake(hat); for (let t = 0; t < 4; t += DT) move(hat, DT, world)
  assert.ok(Math.abs(hat.at[1] - LOOSE.radius) < 0.01)
  for (const [list, tracked] of [[null, true], [[], true]] as [typeof planes | null, boolean][]) { look(list, tracked); assert.equal(toys.solid.length, 0) }
  assert.ok(toys.nothing)
})
test('a room that stands still is not built again, a small shiver is ignored, and a new door opens at once', () => {
  const { toys, world, look, planes } = ready(ROOM.filter(one => one.label !== 'door')); toys.press(); look(); toys.press(); look()
  const solid = toys.solid, state = world.state
  for (const one of planes) one.planeSpace.matrix[12]! += 0.004
  look(); world.track(0.003, toys.solid, 1, true)
  assert.equal(toys.solid, solid); assert.equal(world.state, state)
  assert.ok(world.trace([1.5, 1, 0], [1.5, 1, -6], 0.1))
  look([...planes, ...planesOf(ROOM.filter(one => one.label === 'door'))]); assert.equal(world.trace([1.5, 1, 0], [1.5, 1, -6], 0.1), null)
})
test('odd rooms: closed outlines, a ceiling that is no rectangle, nothing named, tables in heaps and a wall full of windows', () => {
  const parts = (room: Flat[]) => { const { toys, look } = ready(room); toys.press(); look(); return toys.parts.map(part => part.name + ' ' + part.solid.length) }
  assert.deepEqual(parts([{ label: 'wall', at: [0, 1, -2], pose: 'north', w: 2, h: 2, five: true }]), ['Wall 1'])
  assert.deepEqual(parts([{ label: 'ceiling', at: [0, 2.4, 0], pose: 'down', w: 0, h: 0, points: [[-2, -2], [2, -2], [2, 0], [0, 0], [0, 2], [-2, 2]] }]), ['Ceiling 1'])
  assert.deepEqual(parts([{ label: null, at: [0, 0.01, 0], pose: 'floor', w: 4, h: 4 }, { label: null, at: [0, 0.7, 0], pose: 'floor', w: 1, h: 1 }, { label: null, at: [0, 2.5, 0], pose: 'down', w: 4, h: 4 }, { label: null, at: [0, 1, -2], pose: 'north', w: 2, h: 2 }]), ['Wall 1', 'Ceiling 1', 'Surface 1'])
  assert.deepEqual(parts([1, 2, 3].map(x => ({ label: 'table', at: [x, 0.5, 0], pose: 'floor', w: 0.6, h: 0.6 }))), ['Table 1 1', 'Table 2 1', 'Table 3 1'])
  const wall: RoomPlane = { id: 'w', label: 'wall', center: [0, 1.2, 0], normal: [0, 0, 1], u: [1, 0, 0], width: 6, height: 2.4 }, gaps = [-2, 0, 2].map((x, i): RoomPlane => ({ id: 'g' + i, label: 'window', center: [x, 1.4, 0.03], normal: [0, 0, -1], u: [1, 0, 0], width: 1, height: 1 }))
  const left = carve(wall, gaps), area = left.reduce((sum, one) => sum + one.width * one.height, 0)
  assert.ok(Math.abs(area - (6 * 2.4 - 3 * 1.04 * 1.04)) < 1e-6, 'area ' + area); assert.equal(new Set(left.map(one => one.id)).size, left.length)
  assert.deepEqual(carve(wall, [{ ...gaps[0]!, center: [0, 1.4, 1] }]).map(one => one.width), [6], 'a window elsewhere is not in this wall')
  assert.deepEqual(roomParts([], 0), [])
})
test('the one that is looked at is the nearest in the way', () => {
  const { toys, look } = ready(); toys.press(); look()
  assert.equal(lookedAt(toys.parts, [1, 1.6, 0.5], [0, -0.55, -0.83])?.name, 'Table'); assert.equal(lookedAt(toys.parts, [0, 1.6, 0], [0, 1, 0])?.name, 'Ceiling')
  assert.equal(lookedAt(toys.parts, [0, 1.6, 0], [0, 0, -1])?.kind, 'Wall'); assert.equal(lookedAt([], [0, 1, 0], [0, 1, 0]), null)
})
test('a cat lands on the couch and gets down again on its way home', () => {
  const { toys, world, look } = ready(); toys.press(); look(); toys.press(); look()
  const cats = new Cats(1); cats.fire([-1.6, 1.2, -1], [0.05, 0.1, 0]); let high = 0, home = false
  for (let t = 0; t < 12 && !home; t += DT) { home = cats.step(DT, world, [], [1.5, 0.6, -1], 0).some(event => event.kind === 'home'); const cat = cats.list[0]!; if (cat.does === 'land') high = cat.at[1] }
  assert.ok(Math.abs(high - 0.42) < 0.02, 'landed at ' + high); assert.ok(home)
})

test('gym can offer a detected floor before anything counts for toys', () => {
  const { toys, world, look } = ready()
  assert.equal(toys.gymInventory(),null)
  toys.press(); look()
  assert.equal(toys.gymInventory()?.floor.label,'floor')
  assert.deepEqual(toys.gymInventory()?.obstacles,[])
  assert.equal(world.known,0)
  toys.press(); look()
  assert.ok(toys.gymInventory()?.obstacles.length)
  toys.lost()
  assert.equal(toys.gymInventory(),null)
})
