import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearCoursePath } from './room-course.ts'
import { createRoomModel } from './room-model.ts'
import { ROOM_FIXTURES } from './room-fixtures.ts'
import { PlumberController } from './plumber-controller.ts'
import { courseSurface, emptyLevel, PIECES } from './stunt-layout.ts'
import { bindTabletopStage, placeTabletopPiece } from './stunt-tabletop.ts'

const tabletop = 'table-1-1'
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`)

test('anchors a portable layout to a rotated tabletop with an edge margin', () => {
  const yaw = .7
  const room = createRoomModel({ boxes: [{ id: 'table', label: 'table', center: [2, .38, -1], size: [1.3, .76, .8], yaw }] })
  const stage = bindTabletopStage(room, tabletop)
  assert.ok(stage)
  assert.deepEqual(stage.origin, [2,.76,-1])
  near(stage.scale, (.8 - .06) / 3)
  const world = stage.toWorld([.65, .3, -.4])
  stage.toLocal(world).forEach((n, i) => near(n, [.65,.3,-.4][i]!))
  const level = placeTabletopPiece(emptyLevel(), stage, { surfaceId: tabletop, position: stage.toWorld([.4,0,-.2]) },
    { id: 'pad', kind: 'crash', turn: 1 })
  assert.ok(level)
  const projected = stage.projectPiece(level.pieces[0]!)
  projected.position.forEach((n, i) => near(n, stage.toWorld([.4,0,-.2])[i]!))
  near(Math.sin(projected.yaw - stage.yaw), 1)
  near(projected.size[1], PIECES.crash.size[1] * stage.scale)
  assert.equal(Object.hasOwn(level, 'origin'), false)
  assert.equal(Object.hasOwn(level.pieces[0]!, 'surfaceId'), false)
})

test('refuses stale or wrong hits and pieces whose rotated footprint leaves the stage', () => {
  const stage = bindTabletopStage(createRoomModel(ROOM_FIXTURES.tidy), tabletop)
  assert.ok(stage)
  const level = emptyLevel()
  const piece = { id: 'pad', kind: 'crash', turn: 1 } as const
  assert.equal(placeTabletopPiece(level, stage, { surfaceId: 'floor', position: stage.origin }, piece), null)
  assert.equal(placeTabletopPiece(level, stage, { surfaceId: tabletop, position: [0,.8,0] }, piece), null)
  assert.equal(placeTabletopPiece(level, stage, { surfaceId: tabletop, position: stage.toWorld([1.3,0,0]) }, piece), null)
  assert.deepEqual(level.pieces, [])
})

test('missing, ambiguous, downward, sloped and undersized supports fail closed', () => {
  const room = createRoomModel(ROOM_FIXTURES.tidy)
  assert.equal(bindTabletopStage(room, 'table-1--1'), null)
  assert.equal(bindTabletopStage(createRoomModel(ROOM_FIXTURES.floorOnly), tabletop), null)
  assert.ok(bindTabletopStage(createRoomModel(ROOM_FIXTURES.floorOnly), 'floor'))
  const plane = { id: 'surface', label: 'surface', center: [0,.75,0], normal: [0,1,0], width: .4, height: 1 } as const
  // Fixture uses mutable tuples, like a device adapter would.
  const p = { ...plane, center: [0,.75,0] as [number,number,number], normal: [0,1,0] as [number,number,number] }
  assert.equal(bindTabletopStage(createRoomModel({ planes:[p] }), 'surface'), null)
  assert.equal(bindTabletopStage(createRoomModel({ planes:[{...p,width:1,normal:[0,1,.03]}] }), 'surface'), null)
  assert.equal(bindTabletopStage({ ...room, surfaces: [...room.surfaces, room.surfaces.find(s => s.id === tabletop)!] }, tabletop), null)
})

test('actual controller runs, jumps and lands on a placed pad; projected motion stays above the table', () => {
  const room = createRoomModel(ROOM_FIXTURES.tidy)
  const stage = bindTabletopStage(room, tabletop)
  assert.ok(stage)
  const level = placeTabletopPiece(emptyLevel(),stage,{surfaceId:tabletop,position:stage.toWorld([0,0,-.62])},
    { id:'landing',kind:'crash',turn:0 })
  assert.ok(level)
  const actor = new PlumberController(undefined, (x,z,height) => courseSurface(level.pieces,x,z,height))
  const states = Array.from({length:52}, (_,i) => actor.step({x:0,z:i<43?-1:0,jump:i===14,slide:false},1/60))
  assert.ok(states.some(s=>s.motion==='run'))
  assert.ok(states.some(s=>s.motion==='jump'))
  const contact = states.find(s=>s.motion==='land'&&Math.abs(s.position[1]-.10)<1e-8)
  assert.ok(contact)
  near(stage.toWorld(contact.position)[1],.76+.10*stage.scale)
  const centers = states.map(s=>stage.toWorld([s.position[0],s.position[1]+.24,s.position[2]]))
  assert.ok(clearCoursePath(room,centers,.15*stage.scale))
})
