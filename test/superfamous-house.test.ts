import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityPlan } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { town } from '../packages/superfamous/townFronts.ts'
import { HOUSE, HOUSE_SHUT, cityRound, comesIn, goesOut, houseLocal, housePoint } from '../packages/superfamous/townHouse.ts'
import { placeOf, spotOf } from '../packages/superfamous/town.ts'
import { EXIT_Z, ROOM } from '../packages/space-couch/room.ts'
import { COUCH_DOOR, cityPoint, couchPoint, spaceZone } from '../apps/client/src/spaceLayout.ts'

type Vec3 = [number, number, number]
const near = (a: readonly number[], b: readonly number[], what: string) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-6, `${what}: ${a} and ${b}`))

test('the city lies round the room so that its house is the room\'s own', () => {
  const { at, turn } = cityRound(COUCH_DOOR.at, COUCH_DOOR.yaw), s = Math.sin(turn), c = Math.cos(turn)
  // Any place in the city, seen from the room, is where it is seen from the house.
  for (const local of [[0, 0, 0], [3, 1, 6], [-2, 1.6, 0.8], [20, 5, -40]] as Vec3[]) {
    const [x, y, z] = housePoint(local)
    near([at[0] + c * x + s * z, at[1] + y + HOUSE.floor, at[2] - s * x + c * z], couchPoint(local), 'the house has slipped')
    near(houseLocal(housePoint(local)), local, 'there and back')
  }
})

test('in at the door and out again: nobody is sent back and forth, and nobody comes in through a wall', () => {
  assert.ok(comesIn(housePoint([0.5, 0, HOUSE.enter + 0.05])) && !comesIn(housePoint([0, 0, HOUSE.enter - 0.05])) && !comesIn(housePoint([0, 4, 3])))
  assert.ok(EXIT_Z < HOUSE.enter - 0.1)
  assert.ok(!goesOut([0, 0, HOUSE.enter], EXIT_Z) && goesOut([0, 0, EXIT_Z - 0.01], EXIT_Z) && goesOut([ROOM.halfWidth + 1, 0, 5], EXIT_Z) && goesOut([0, 0, -6], EXIT_Z))
  assert.equal(spaceZone(couchPoint([0, 1.65, HOUSE.enter])), 'space-couch'); assert.equal(spaceZone(cityPoint(housePoint([0, 1.65, 0]))), 'superfamous')
  const solids = new Solids([...cityPlan().solids, ...town().solids]), walk = (x: number, from: number, to: number) => { let at = housePoint([x, 1.65, from]); const way = housePoint([x, 1.65, to]); for (let i = 0; i < 200; i++) at = solids.slide(at, [Math.sign(way[0] - at[0]) * Math.min(0.05, Math.abs(way[0] - at[0])), 0, Math.sign(way[2] - at[2]) * Math.min(0.05, Math.abs(way[2] - at[2]))], 1.65); return houseLocal(at)[2] }
  assert.ok(walk(0, -4, 1) > HOUSE.enter, 'the way in is blocked')
  for (const x of [-3, 3]) assert.ok(walk(x, -4, 1) < 0, 'a wall lets someone through')
  assert.ok(walk(0, 14, 5) > ROOM.depth, 'the back wall lets someone through')
  solids.add(HOUSE_SHUT); assert.ok(walk(0, -4, 1) < 0, 'the shut door lets someone through')
  assert.ok(houseLocal(spotOf(placeOf('space-couch')!).feet)[2] < -3)
})
