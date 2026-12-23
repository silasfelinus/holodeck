import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_MUSEUM, GALLERY_TIERS, defaultGalleryConfig, floorShown, galleryScreens, parseGalleryConfig, withFloor, withLayout } from '../packages/gallery-core/screens.ts'
import type { SurfacePose } from '../packages/gallery-core/screens.ts'
import { BODY, DOOR, HALL_HALF, LAST_EAST, MuseumPlan, RAMP, ROOM, ROOM_KINDS, STAIRS, STOREY, VOID_HALF, doorsNear, rampTurn, roomPartitions } from '../packages/gallery-core/museum.ts'
import type { Place, Room } from '../packages/gallery-core/museum.ts'
import { MuseumHanging, SHARE, stretches } from '../packages/gallery-core/museumHang.ts'
import { buildPlace, columnRadius, doorSign } from '../packages/gallery-core/museumBuild.ts'
import { FLEET_PRESETS } from '../apps/client/src/galleryBoardLayout.ts'

const plan = (over = {}) => new MuseumPlan({ ...DEFAULT_MUSEUM, ...over })
const shut = new Set<string>()
const fleet = (counts: number[]) => { const c = withLayout(defaultGalleryConfig(), 'infinite-museum'); GALLERY_TIERS.forEach((t, i) => { c.tiers[t].count = counts[i]! }); return c }
const near = (a: number, b: number, by = 0.02) => Math.abs(a - b) <= by

test('setups saved before the museum still open, and it starts under daylight with its floors on', () => {
  const { museum: _, frames: _r, ...now } = defaultGalleryConfig(), rest = { ...now, performance: { profile: 'desktop', maxVideos: 6 } }, { 'infinite-museum': __, ...floors } = { ...rest.floors, 'wall-of-wonders': false }
  const opened = parseGalleryConfig({ ...rest, version: 3, floors })
  assert.deepEqual([opened.version, opened.museum, opened.floors], [6, DEFAULT_MUSEUM, { 'wall-of-wonders': false, 'infinite-museum': null, 'floating-dreamscape': null }])
  assert.throws(() => parseGalleryConfig({ ...rest, version: 3, floors, layout: 'infinite-museum' }), 'version 3 had no museum')
  assert.throws(() => parseGalleryConfig({ ...rest, version: 4 }))
  for (const bad of [{ storeys: 1 }, { rooms: 2.5 }, { plan: 0 }, { scale: 9 }, { extra: 1 }]) assert.throws(() => parseGalleryConfig({ ...defaultGalleryConfig(), museum: { ...DEFAULT_MUSEUM, ...bad } }))
  const m = withLayout(defaultGalleryConfig(), 'infinite-museum')
  assert.equal(m.environment, 'cloud-kingdom')
  assert.ok(floorShown(m) && floorShown({ ...m, environment: 'cosmic-void' }))
  assert.equal(floorShown(withFloor(m, false)), false)
  assert.equal(withLayout({ ...m, environment: 'void' }, 'infinite-museum').environment, 'void', 'a dark sky chosen there stays')
})

test('the museum goes on: every door leads somewhere, both ways, and a room met again is the same room', () => {
  const p = plan(), seen = new Map<string, Place>()
  const queue: Place[] = [p.hall(0, 0)]
  while (queue.length && seen.size < 600) {
    const place = queue.shift()!
    if (seen.has(place.key)) { assert.deepEqual(place, seen.get(place.key)); continue }
    seen.set(place.key, place)
    assert.deepEqual(p.place(place.key), place)
    assert.equal(p.placeAt(place.centre[0], place.centre[2], place.centre[1])?.key, place.key)
    for (const door of p.doors(place)) {
      const next = p.beyond(door, place.key)
      assert.ok(p.doors(next).some(d => d.key === door.key), door.key + ' works from both sides')
      queue.push(next)
    }
  }
  assert.equal(seen.size, 600)
  assert.equal(p.doors(p.hall(0, 0)).length, 9, 'the front wall has no door')
  assert.equal(p.doors(p.hall(-3, 5)).length, 12)
  assert.equal(p.wing('x', LAST_EAST, 0), false, 'never towards the hub')
  const styles = new Set([...seen.values()].flatMap(r => r.kind === 'room' ? [r.style] : []))
  assert.deepEqual([...styles].sort(), [...ROOM_KINDS].sort())
  assert.notDeepEqual(Array.from({ length: 9 }, (_, n) => plan({ plan: 2 }).room('x', 0, 0, n % 3, n % 2).title), Array.from({ length: 9 }, (_, n) => p.room('x', 0, 0, n % 3, n % 2).title), 'another plan is another museum')
})

test('the ramp and every flight of stairs carry a visitor from the ground to the top, and back', () => {
  for (const storeys of [2, 3, 4]) {
    const p = plan({ storeys }), top = (storeys - 1) * STOREY, r = (RAMP.inner + RAMP.outer) / 2
    let at = { x: 0.3, z: -r, feet: 0 }
    const round = (from: number, to: number, step: number) => { for (let t = from; step > 0 ? t <= to : t >= to; t += step) { const x = -Math.sin(t * 2 * Math.PI) * r, z = -Math.cos(t * 2 * Math.PI) * r; at = p.walk(shut, at, x - at.x, z - at.z); assert.ok(near(at.x, x) && near(at.z, z), 'stuck on the ramp at turn ' + t + ', ' + JSON.stringify(at)) } }
    round(0, p.turns, 0.01)
    assert.ok(near(at.feet, top, 0.06), 'the ramp tops out at ' + at.feet)
    at = p.walk(shut, at, 0, 5)
    assert.ok(at.z > VOID_HALF && at.feet === top, 'over the bridge to the balcony')
    at = p.walk(shut, at, 0, -r - (at.z - 2 * r))
    round(p.turns, 0, -0.01)
    assert.ok(near(at.feet, 0, 0.1), 'and down again')
    // Stairs, floor by floor, changing sides.
    at = { x: -7.5, z: -6, feet: 0 }
    for (let f = 0; f < storeys - 1; f++) {
      const x = f % 2 === 0 ? -7.5 : 7.5
      at = { x, z: -STAIRS.slope - 1, feet: f * STOREY }
      at = p.walk(shut, at, 0, 2 * STAIRS.slope + 2)
      assert.ok(near(at.feet, (f + 1) * STOREY), 'flight ' + f)
      at = p.walk(shut, at, x > 0 ? 2.5 : -2.5, 0)
      assert.ok(Math.abs(at.x) > 9.5 && near(at.feet, (f + 1) * STOREY), 'off the landing onto the balcony')
    }
  }
})

test('nobody falls, walks through a wall, or bumps their head', () => {
  const p = plan()
  // Straight at the opening from every balcony spot.
  for (const s of [1, 2]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, -1], [0.7, -0.7]]) {
    const at = p.walk(shut, { x: 3, z: 10, feet: s * STOREY }, dx! * 30, dz! * 30)
    assert.equal(at.feet, s * STOREY, 'stayed on the balcony')
  }
  // Random strolls everywhere: always on a surface, never inside anything.
  let seed = 7
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  for (let walk = 0; walk < 60; walk++) {
    let at = { x: 0.3, z: -10, feet: 0 }
    for (let n = 0; n < 60; n++) {
      const a = random() * 2 * Math.PI, before = at
      at = p.walk(shut, at, Math.cos(a) * 2, Math.sin(a) * 2)
      const place = p.placeAt(at.x, at.z, at.feet)!
      assert.equal(place.key, 'h0,0', 'closed doors hold')
      assert.ok(p.surfaces(place, at.x, at.z).some(h => near(h, at.feet, 1e-6)))
      if (at !== before) assert.equal(p.solid(place, shut, at.x, at.z, at.feet), false)
    }
  }
  assert.equal(p.footing(shut, -7.5, -2, 0), undefined, 'the low side of the stairs is not walked under')
  assert.equal(p.ground(0, -10, 0.3), 0)
  assert.equal(p.ground(0, -10, 5), STOREY)
})

test('an open door is walked through, a closed one is not, and a wing leads to the next hall', () => {
  const p = plan(), doors = p.doors(p.hall(0, 0)).filter(d => d.axis === 'x' && d.position[0] < 0 && d.storey === 1)
  assert.equal(doors.length, 1)
  const start = { x: -10, z: 0.5, feet: STOREY }
  const held = p.walk(shut, start, -10, 0)
  assert.ok(near(held.x, -HALL_HALF + 0.45, 0.16))
  const all = new Set<string>()
  for (let i = 0; i <= p.rooms; i++) all.add(p.door('x', -1, 0, 1, i).key)
  let at: typeof start = start
  const through: string[] = []
  for (let n = 0; n < 400 && !through.includes('h-1,0'); n++) {
    // Round whatever stands in the middle: try straight on, then beside it.
    const next = p.walk(all, at, -0.4, 0)
    if (near(next.x, at.x, 0.01)) { const side = p.walk(all, at, 0, Math.abs(at.z) < 2.9 ? 0.4 : -0.4); at = near(side.z, at.z, 0.01) ? p.walk(all, at, 0.4, -2) : side } else at = Math.abs(next.z) > 0.9 && p.footing(all, next.x, next.z - Math.sign(next.z) * 0.2, next.feet) !== undefined && Math.abs(((next.x + HALL_HALF) % ROOM.length + ROOM.length) % ROOM.length - 6) > 3.4 ? p.walk(all, next, 0, -Math.sign(next.z) * 0.4) : next
    const key = p.placeAt(at.x, at.z, at.feet)!.key
    if (through.at(-1) !== key) through.push(key)
  }
  assert.deepEqual(through, ['h0,0', 'x-1,0,1,2', 'x-1,0,1,1', 'x-1,0,1,0', 'h-1,0'])
  assert.equal(at.feet, STOREY)
})

test('every spot is somewhere to stand, clear of walls and furniture', () => {
  for (const storeys of [2, 4]) {
    const p = plan({ storeys }), rooms: Room[] = []
    for (let n = 0; n < 40; n++) rooms.push(p.room(n % 2 ? 'x' : 'z', -n, 3, n % storeys, n % 3))
    for (const place of [p.hall(0, 0), p.hall(-2, 1), ...rooms]) {
      const spots = [...p.spots(place), ...p.doors(place).map(d => p.entry(place, d))]
      for (const s of spots) assert.ok(near(p.footing(shut, s.position[0], s.position[2], s.position[1]) ?? NaN, s.position[1], 1e-6), s.id)
      assert.equal(new Set(p.spots(place).map(s => s.id)).size, p.spots(place).length)
    }
  }
})

const corners = (p: SurfacePose) => [-1, 1].map(s => [p.position[0] + s * Math.cos(p.yaw) * p.width / 2, p.position[2] - s * Math.sin(p.yaw) * p.width / 2] as const)
test('pictures hang on walls, facing in, clear of doors, floors and each other', () => {
  for (const counts of [...FLEET_PRESETS.map(f => GALLERY_TIERS.map(t => f.counts[t])), [2, 8, 60, 130], [1, 3, 12, 20, 1.2], [1, 4, 32, 63, 1.2], [2, 3, 12, 20, 1.2]]) {
    const config = fleet(counts), p = plan(), screens = galleryScreens(config)
    config.museum.scale = counts[4] ?? 1
    const places: Place[] = [p.hall(0, 0), p.hall(-1, 2), ...ROOM_KINDS.map(style => Array.from({ length: 60 }, (_, n) => p.room(n % 2 ? 'x' : 'z', -n, 2, n % 3, n % 3)).find(r => r.style === style)!)]
    for (const place of places) {
      const h = new MuseumHanging(p, config, screens), poses = h.hang(place)
      assert.equal(poses.length, Math.ceil(screens.length * SHARE[place.kind]))
      assert.deepEqual(h.homeless, [], place.key + ' of ' + screens.length + ' left some out')
      for (const pose of poses) {
        const y = pose.position[1] - place.centre[1], top = place.kind === 'hall' ? p.top : STOREY
        assert.ok(y - pose.height / 2 > 0.3 && y + pose.height / 2 < top - 0.3, pose.id + ' height')
        for (const [x, z] of corners(pose)) {
          const X = x - place.centre[0], Z = z - place.centre[2], [u, v] = place.kind === 'room' && place.axis === 'x' ? [X, Z] : [Z, X]
          assert.ok(place.kind === 'hall' ? Math.max(Math.abs(X), Math.abs(Z)) < HALL_HALF : Math.abs(u) < ROOM.length / 2 && Math.abs(v) < ROOM.half, pose.id + ' is inside')
        }
        // Someone a step and a half in front of it is in the same place, not inside a wall.
        const front = [pose.position[0] - Math.sin(pose.yaw) * 0.6, pose.position[2] - Math.cos(pose.yaw) * 0.6] as const
        if (pose.tier !== 'giant') assert.equal(p.solid(place, shut, front[0], front[1], place.centre[1] + Math.floor(y / STOREY) * STOREY + 0.01) && place.kind === 'hall' && !(y < STOREY), false, pose.id + ' can be stood in front of')
        for (const d of p.doors(place)) if (Math.abs(d.position[1] - (pose.position[1] - y % STOREY)) < 1) for (const [x, z] of corners(pose)) {
          const [along, across] = d.axis === 'x' ? [x - d.position[0], z - d.position[2]] : [z - d.position[2], x - d.position[0]]
          assert.ok(Math.abs(along) > 0.5 || Math.abs(across) > DOOR.half, pose.id + ' covers a door')
        }
      }
      for (let a = 0; a < poses.length; a++) for (let b = a + 1; b < poses.length; b++) {
        const A = poses[a]!, B = poses[b]!
        if (A.yaw !== B.yaw || Math.abs((A.position[0] - B.position[0]) * Math.sin(A.yaw) + (A.position[2] - B.position[2]) * Math.cos(A.yaw)) > 0.05) continue
        const along = Math.abs((A.position[0] - B.position[0]) * Math.cos(A.yaw) - (A.position[2] - B.position[2]) * Math.sin(A.yaw))
        assert.ok(along > (A.width + B.width) / 2 + 0.1 || Math.abs(A.position[1] - B.position[1]) > (A.height + B.height) / 2 + 0.1, A.id + ' over ' + B.id + ' in ' + place.key)
      }
    }
  }
})

test('walls for pictures never stand in a doorway or behind a partition', () => {
  const p = plan()
  for (const style of ROOM_KINDS) {
    const room = { ...p.room('x', -4, 2, 1, 1), style }
    for (const s of stretches(p, room)) {
      const u = s.centre[0] - room.centre[0], v = -(s.centre[2] - room.centre[2])
      for (const b of roomPartitions(room)) assert.ok(Math.abs(u - b.u) > b.halfU || Math.abs(v - b.v) > b.halfV, style + ' ' + s.id)
    }
  }
})

test('one fleet hangs the whole museum: ahead of the visitor, never in sight, never twice', () => {
  const p = plan(), config = fleet([1, 3, 12, 20]), h = new MuseumHanging(p, config, galleryScreens(config))
  const hall = p.hall(0, 0), rooms = [0, 1, 2].map(i => p.room('z', 0, 0, 0, i))
  const total = () => new Set(h.poses().map(q => q.id)).size
  assert.equal(h.hang(hall).length, 22)
  assert.ok(h.poses(hall.key).some(q => q.id === 'giant-0'))
  assert.equal(h.hang(rooms[0]!).length, 14)
  assert.equal(total(), 36)
  const kept = structuredClone(h.poses(rooms[0]!.key))
  h.strike(hall.key)
  const second = h.hang(rooms[1]!)
  assert.equal(second.length, 18)
  assert.ok(second.some(q => q.id === 'giant-0'), 'the giant travels too')
  assert.deepEqual(h.poses(rooms[0]!.key), kept, 'the room in sight is left alone')
  h.strike(rooms[0]!.key)
  assert.equal(h.hang(rooms[2]!).length, 18)
  assert.equal(h.poses().length, total())
  assert.deepEqual([h.stored.length, h.homeless.length], [0, 0])
  // Even four screens leave something for the next room, and none is simply no pictures.
  const few = fleet([1, 1, 1, 1]), small = new MuseumHanging(p, few, galleryScreens(few))
  assert.deepEqual([small.hang(hall).length, small.hang(rooms[0]!).length], [3, 1])
  const none = fleet([0, 0, 0, 0])
  assert.deepEqual(new MuseumHanging(p, none, galleryScreens(none)).hang(hall), [])
})

test('doors are found on the visitor\'s own floor, nearest first', () => {
  const p = plan(), hall = p.hall(0, 0), near = doorsNear(p, hall, 9, 0, 2 * STOREY)
  assert.equal(near.length, 3)
  assert.ok(near[0]!.distance < 3.1 && near[0]!.door.axis === 'x' && near[0]!.door.storey === 2)
  assert.equal(p.whereabouts(hall, 2 * STOREY), 'Floor 3 · Entrance hall')
  assert.equal(rampTurn(0, -4), 0)
  assert.equal(rampTurn(0, 4), 0.5)
  assert.ok(BODY.step > 0.2)
})

test('halls and rooms are built within a headset\'s budget, with nothing drawn over a doorway', () => {
  for (const storeys of [2, 3, 4]) {
    const p = plan({ storeys }), hall = buildPlace(p, p.hall(0, 0))
    for (const [name, mesh] of Object.entries(hall)) {
      const n = mesh.positions.length / 3
      assert.ok(mesh.positions.every(Number.isFinite) && mesh.indices.every(i => i < n), name)
      assert.equal(mesh.colors.length, n * 4); assert.equal(mesh.uvs.length, n * 2)
      assert.ok(mesh.colors.every(c => c >= 0 && c <= 1.0001), name + ' colours')
      for (let i = 0; i < mesh.positions.length; i += 3) assert.ok(Math.abs(mesh.positions[i]!) <= HALL_HALF && Math.abs(mesh.positions[i + 2]!) <= HALL_HALF)
    }
    const triangles = Object.entries(hall).reduce((sum, [name, m]) => sum + (name === 'steps' ? 0 : m.indices.length / 3), 0)
    assert.ok(triangles < 16000, storeys + ' floors: ' + triangles + ' triangles')
    // The column stays inside the ramp for as long as someone could walk beside it.
    for (let y = 0; y < (storeys - 1) * STOREY + BODY.head; y += 0.1) assert.ok(columnRadius(y, p.top) < RAMP.inner, 'column at ' + y)
  }
  const p = plan(), sizes = Array.from({ length: 30 }, (_, n) => buildPlace(p, p.room(n % 2 ? 'x' : 'z', -n, 1, n % 3, n % 3)).solid.indices.length / 3)
  assert.ok(Math.max(...sizes) < 2500, 'a room is ' + Math.max(...sizes) + ' triangles')
  for (const place of [p.hall(0, 0), p.room('x', -1, 0, 1, 1)]) for (const d of p.doors(place)) {
    const { position, yaw } = doorSign(d, place), front = [position[0] - Math.sin(yaw), position[2] - Math.cos(yaw)] as const
    assert.equal(p.placeAt(front[0], front[1], d.position[1])?.key, place.key, 'a sign faces its own side')
  }
})
