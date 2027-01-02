import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARCH, ARRIVAL, BALL, DOOR, JUKEBOX_SPOT, ROOM, SPOTS, STAGE, atDoor, floorStrip, solids, sparkAt, stageEdge } from '../packages/velvet-crypt/plan.ts'
import type { Vec3 } from '../packages/velvet-crypt/plan.ts'
import { VELVET_CRYPT } from '../packages/velvet-crypt/effect.ts'
import { CRYPT_SPACE, spaceZone } from '../apps/client/src/spaceLayout.ts'
import { placeGroups } from '../apps/client/src/placesList.ts'
import { WAYS } from '../packages/choreography/index.ts'

const walls = solids()
const blocked = (x: number, z: number, room = 0.3) => walls.find(({ at, size, yaw = 0 }) => {
  const dx = x - at[0], dz = z - at[2], s = Math.sin(yaw), c = Math.cos(yaw)
  return Math.abs(c * dx - s * dz) < size[0] / 2 + room && Math.abs(s * dx + c * dz) < size[2] / 2 + room
})

test('the club is a place of its own, and on the list of places', () => {
  const [x, y, z] = CRYPT_SPACE.origin
  for (const at of [ARRIVAL.at, [-6.4, 0, -7.4], [6.4, 0, 5.9], [0, 0, 7.4]]) assert.equal(spaceZone([x + at[0]!, y + 1.65, z + at[2]!]), 'velvet-crypt')
  assert.notEqual(spaceZone([0, 1.65, 2520]), 'velvet-crypt', 'not on the beach')
  assert.ok(placeGroups()[0]!.places.some(p => p.id === 'velvet-crypt'))
})
test('two stand on the stage, apart, in view from the door', () => {
  assert.equal(SPOTS.length, 2)
  assert.equal(new Set(SPOTS.map(s => s.who)).size, 2); assert.equal(new Set(SPOTS.map(s => s.by)).size, 2, 'a sister each, for as long as there is no model')
  const [a, b] = SPOTS
  assert.ok(Math.hypot(a!.at[0] - b!.at[0], a!.at[2] - b!.at[2]) > 1.8, 'arm’s length from each other')
  for (const { who, at } of SPOTS) {
    assert.equal(at[1], STAGE.high, who + ' is on the boards')
    assert.ok(at[2] > stageEdge(at[0]) + 0.9 && at[2] < ARCH.z - 1, who + ' is clear of the edge and the curtain')
    assert.ok(WAYS[who].job, who + ' has something to hold')
    for (let t = 0; t < 0.75; t += 0.05) assert.equal(blocked(ARRIVAL.at[0] + (at[0] - ARRIVAL.at[0]) * t, ARRIVAL.at[2] + (at[2] - ARRIVAL.at[2]) * t, 0.05), undefined, 'a clear line to ' + who)
  }
})
test('somebody can walk from the door to the stage, all round, and out again', () => {
  assert.equal(blocked(ARRIVAL.at[0], ARRIVAL.at[2]), undefined)
  assert.equal(atDoor(ARRIVAL.at), false, 'nobody arrives on the way out')
  for (let z = ARRIVAL.at[2]; z < stageEdge(0) - 0.4; z += 0.1) assert.equal(blocked(0, z), undefined, 'up the middle at ' + z.toFixed(1))
  let out = false
  for (let z = ARRIVAL.at[2]; z > ROOM.south + 0.35 && !out; z -= 0.05) { assert.equal(blocked(0, z), undefined); out = atDoor([0, 1.65, z]) }
  assert.ok(out, 'the door is reached before the wall')
  // Every wall is closed, and nobody gets onto the stage or behind the curtain.
  for (let x = -ROOM.half; x <= ROOM.half; x += 0.1) { assert.ok(blocked(x, ROOM.south - 0.1, 0)); assert.ok(blocked(x, ARCH.z + 0.1, 0)) }
  for (let z = ROOM.south; z <= ARCH.z; z += 0.1) for (const side of [-1, 1]) assert.ok(blocked(side * (ROOM.half + 0.1), z, 0))
  for (let x = -4; x <= 4; x += 0.1) assert.ok(blocked(x, stageEdge(x) + 0.08, 0), 'the stage is solid at ' + x.toFixed(1))
  const jukebox = JUKEBOX_SPOT.at, front = [-Math.sin(JUKEBOX_SPOT.yaw), -Math.cos(JUKEBOX_SPOT.yaw)] as const
  assert.equal(blocked(jukebox[0] + front[0] * 1.1, jukebox[2] + front[1] * 1.1), undefined, 'room in front of the jukebox')
  assert.ok(front[0] * (ARRIVAL.at[0] - jukebox[0]) + front[1] * (ARRIVAL.at[2] - jukebox[2]) > 0, 'it looks toward whoever comes in')
})
test('the floor ends where the stage begins', () => {
  const strip = floorStrip()
  assert.equal(strip[0]!.x, -ROOM.half); assert.equal(strip.at(-1)!.x, ROOM.half)
  for (const { x, from, to } of strip) { assert.ok(from < to); assert.ok(to <= ARCH.z); if (Math.abs(x) < 3) assert.ok(to < ARCH.z - 1) }
})
test('the sparks of the ball land on the floor, the walls and the stage, and nowhere else', () => {
  let found = 0
  for (let i = 0; i < 600; i++) {
    const y = -0.02 - 0.97 * i / 600, r = Math.sqrt(1 - y * y), hit = sparkAt([Math.sin(i * 2.4) * r, y, Math.cos(i * 2.4) * r])
    if (!hit) continue
    found++
    const { at, face } = hit
    assert.ok(Math.abs(at[0]) <= ROOM.half && at[2] >= ROOM.south && at[2] <= ARCH.z && at[1] > 0 && at[1] < ROOM.spring, 'inside: ' + at.map(v => v.toFixed(2)))
    if (face[1]) assert.ok(Math.abs(at[1] - 0.02) < 1e-6 || (Math.abs(at[1] - STAGE.high - 0.02) < 1e-6 && at[2] >= stageEdge(at[0]) - 1e-6))
    assert.ok((BALL.at[0] - at[0]) * face[0] + (BALL.at[1] - at[1]) * face[1] + (BALL.at[2] - at[2]) * face[2] > 0, 'on the side that the ball sees')
  }
  assert.ok(found > 400, found + ' of 600')
  assert.equal(sparkAt([0, 1, 0]), null, 'never on the vault')
  assert.equal(sparkAt([0, 0, 0] as Vec3), null)
  assert.ok(DOOR.high < ROOM.spring)
})
test('the show stays inside what a Quest 2 draws', () => {
  assert.ok(VELVET_CRYPT.cost.draws <= 50 && VELVET_CRYPT.cost.triangles <= 150_000)
})
