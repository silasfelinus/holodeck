import assert from 'node:assert/strict'
import test from 'node:test'
import { Balls } from '../toys/balls.ts'
import { fall, LOOSE, thrown } from '../toys/hold.ts'
import { SPRING, sprung } from '../toys/springs.ts'
import { ArToyWorld } from './ar-toy-world.ts'
import { QuestRoomPlaneReader } from './quest-room-planes.ts'
import { createRoomModel } from './room-model.ts'

test('on the tracked floor without a scan, a ball rebounds and a dropped trampoline can settle', () => {
  const world = new ArToyWorld(), y = .65
  world.track(y)
  const body = thrown([.4,y+.9,.5], [0,0,0]), balls = new Balls()
  const shot = balls.shoot([0,y+1,0], [1,-1,0])
  let rebounds = 0
  for (let i = 0; i < 135; i++) {
    fall(body, 1/90, world)
    for (const event of balls.step(1/90, world, [])) if (event.kind === 'bounce') {
      assert.deepEqual(event.normal, [0,1,0])
      assert.equal(event.ball, shot)
      rebounds++
    }
  }
  assert.ok(rebounds > 0)
  assert.equal(body.rest, 1)
  const pad = { id: 1, at: [body.at[0],body.at[1]-LOOSE.radius,body.at[2]] as [number,number,number], press: 1, mega: false }
  assert.ok(Math.abs(pad.at[1]-y)<.003)
  let springs = 0
  const play = sprung(world, () => [pad], () => { springs++ })
  const hit = play.trace([.4,y+1,.5],[.4,y-.2,.5],.05)
  assert.ok(hit && Math.abs(hit.point[1] - (pad.at[1] + SPRING.high + .05)) < 1e-8)
  assert.equal(springs, 1)
  assert.equal(world.trace([0,y+1,0],[0,y+1,40],.085), null, 'no invisible wall in floor-only AR')
})

test('the approved finite wall uses rendered handedness/scale and the current translated floor', () => {
  const wall = createRoomModel({ planes: [{ id: 'panel', label: 'wall', center: [0,2,-3],
    normal: [0,0,1], u: [1,0,0], width: 2, height: 2 }] }).surfaces[0]!
  const world = new ArToyWorld()
  world.track(2, wall, 2, true)
  const hit = world.trace([0,4,4], [0,4,7], .1)
  assert.ok(hit)
  assert.equal(hit.point[2], 5.9)
  assert.deepEqual(hit.normal, [0,0,-1])
  assert.equal(world.trace([2.4,4,4], [2.4,4,7], .1), null, 'no wall outside the outline')
  assert.equal(world.trace([0,6.4,4], [0,6.4,7], .1), null, 'no fabricated ceiling')
  world.track(undefined, wall)
  assert.equal(world.floor, undefined)
  assert.equal(world.trace([0,4,4], [0,4,7], .1), null)
  world.track(2)
  assert.equal(world.hasWall, false, 'reacquiring floor never restores a stale wall')
  assert.equal(world.trace([0,4,4], [0,4,7], .1), null)
})

test('loss or a newly detected opening revokes the confirmed wall before toy traces', () => {
  const reader = new QuestRoomPlaneReader<object,object>(), world = new ArToyWorld(), ref = {}
  const polygon = (a: number,b: number) => [
    {x:-a,y:0,z:-b}, {x:a,y:0,z:-b}, {x:a,y:0,z:b}, {x:-a,y:0,z:b},
  ]
  const wall = { planeSpace: {}, polygon: polygon(2,1.4), semanticLabel: 'wall', lastChangedTime: 0 }
  const door = { planeSpace: {}, polygon: polygon(.45,1), semanticLabel: 'door', lastChangedTime: 0 }
  const frame = (detectedPlanes = [wall], tracking = true) => ({
    detectedPlanes,
    getViewerPose: () => tracking ? {} : null,
    getPose: (space: object) => ({transform: { matrix: [1,0,0,0, 0,0,1,0, 0,-1,0,0, 0,space===door.planeSpace ? 1 : 1.4,-2,1] }}),
  })
  const bind = (read: ReturnType<typeof reader.read>) => world.track(
    read.status === 'tracking-lost' ? undefined : 0,
    read.room?.surfaces.find(s => read.confirmedWalls.includes(s.id)), 1, true)
  const first = reader.read(frame(),ref)
  const shot = () => world.trace([0,1,1],[0,1,3],.05)
  bind(first)
  assert.equal(shot(),null, 'unconfirmed detection is not a collider')
  assert.ok(reader.confirmWall(first.candidates[0]!.id))
  bind(reader.read(frame(),ref))
  assert.ok(shot())
  bind(reader.read(frame([wall,door]),ref))
  assert.equal(shot(),null, 'an opening is never filled by the wall')
  bind(reader.read(frame([],false),ref))
  assert.equal(world.trace([0,1,0],[0,-1,0],.05),null, 'tracking loss clears contact')
})

test('eligible toy impacts leave a bounded, flat visual motif only on the confirmed face', () => {
  const wall = createRoomModel({ planes: [{ id: 'panel', label: 'wall', center: [0,2,-3],
    normal: [0,0,1], u: [1,0,0], width: 2, height: 2 }] }).surfaces[0]!
  const world = new ArToyWorld()
  const hit = () => world.trace([0,4,4], [0,4,7], .01)
  world.track(2, wall, 2, true)
  const before = hit()!
  const lines = world.markLines(before.point, before.normal)
  assert.ok(lines && lines.length === 5)
  for (const p of lines.flat()) {
    assert.ok(Math.abs(p[0]) < .2 && Math.abs(p[1] - 4) < .2)
    assert.ok(Math.abs(p[2] - 5.994) < 1e-9)
  }
  assert.deepEqual(hit(), before, 'mark does not change collision')
  assert.equal(world.markLines([1.95,4,5.99],[0,0,-1]), undefined, 'skip motifs crossing a finite edge')
  assert.equal(world.markLines([0,4,5.99],[0,1,0]), undefined, 'floor impacts do not mark the wall')
  assert.equal(world.markLines([0,4,5],[0,0,-1]), undefined, 'no floating marks')
  world.track(undefined)
  assert.equal(world.markLines(before.point, before.normal), undefined)
})
