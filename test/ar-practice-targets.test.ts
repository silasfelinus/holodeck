import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PracticeTargets, isPracticeTarget } from '../packages/hidden-worlds/practice-targets.ts'
import { Balls } from '../packages/toys/balls.ts'
import { long, sub, type World, type Vec3 } from '../packages/toys/world.ts'
import { ArToyWorld } from '../packages/hidden-worlds/ar-toy-world.ts'
import { createRoomModel } from '../packages/hidden-worlds/room-model.ts'
import { AR_TARGETS_CONTROLS, arTargetButtons, arTargetsHit } from '../apps/client/src/arTargetsTablet.ts'

const room: World = { trace: () => null, under: () => 0 }
const view = { eyes: [0, 1.14, 0] as Vec3, ahead: [0, 0, 1] as Vec3, floor: 0, wall: false }
test('scoreless practice stays off until opted in and keeps one stable virtual target in seated view', () => {
  const set = new PracticeTargets(() => .2)
  set.frame(view, room)
  assert.equal(set.current, null)
  set.toggle(); set.frame(view, room)
  const target = set.current
  assert.ok(target && isPracticeTarget(target.id))
  assert.equal(target.style, 'bullseye')
  assert.ok(target.at[2] > 1)
  assert.ok(long(sub(view.eyes, target.at)) < 2)
  assert.ok(target.at[1] - target.radius >= .46)
  set.frame({ ...view, ahead: [0, 0, -1] }, room)
  assert.equal(set.current, target)
  assert.equal('score' in set, false)
  set.toggle()
  assert.equal(set.current, null)
})
test('only a current synthetic hit pops the target and the next one uses a different location and id', () => {
  const set = new PracticeTargets(() => .32)
  set.toggle(); set.choose('balloon'); set.frame(view, room)
  const first = set.current!
  assert.equal(first.style, 'balloon')
  assert.equal(set.hit(1), null)
  assert.equal(set.hit(first.id), first)
  assert.equal(set.current, null)
  set.frame(view, room)
  const next = set.current!
  assert.notEqual(next.id, first.id)
  assert.ok(long(sub(next.at, first.at)) > .42)
  assert.equal(set.hit(first.id), null)
  set.choose('mosquito'); set.frame(view, room)
  assert.equal(set.current?.style, 'mosquito')
})
test('room confirmation only blocks finite physical surfaces and rejects newly hidden targets', () => {
  const set = new PracticeTargets(() => 0)
  const world = new ArToyWorld()
  world.track(0)
  set.toggle(); set.frame(view, world)
  const old = set.current!
  const smallWall = createRoomModel({ planes: [{
    id: 'wall', label: 'wall', center: [old.at[0] * .5, 1, .6],
    normal: [0, 0, -1], width: .42, height: 1.7, u: [1, 0, 0],
  }] }).surfaces[0]!
  world.track(0, smallWall)
  set.frame({ ...view, wall: true }, world)
  assert.notEqual(set.current?.id, old.id)
  assert.ok(set.current && !world.trace(view.eyes, set.current.at, set.current.radius))
  const fullWall = createRoomModel({ planes: [{
    id: 'wall', label: 'wall', center: [0, 1, .6], normal: [0, 0, -1], width: 4, height: 1.7, u: [1, 0, 0],
  }] }).surfaces[0]!
  world.track(0, fullWall)
  set.frame({ ...view, wall: true }, world)
  assert.equal(set.current, null)
  world.track(0)
  set.frame(view, world)
  assert.ok(set.current)
})
test('a swept virtual boomerang only pops an intersected current target, and tracking loss fences stale contact', () => {
  const set = new PracticeTargets(() => .7)
  set.toggle(); set.frame(view, room)
  const target = set.current!, [x, y, z] = target.at
  assert.equal(set.sweep([x, y, z], [x, y, z], .08), null)
  assert.equal(set.sweep([x + .4, y, z - .4], [x + .4, y, z + .4], .08), null)
  assert.equal(set.sweep([x, y, z - .4], [x, y, z + .4], .08), target)
  assert.equal(set.sweep([x, y, z - .4], [x, y, z + .4], .08), null)
  set.frame(view, room)
  const old = set.current!
  set.lost()
  assert.equal(set.hit(old.id), null)
  set.frame(view, room)
  assert.ok(set.current && set.current.id !== old.id)
  set.stop()
  assert.equal(set.enabled, false)
  assert.equal(set.current, null)
})
test('tablet draws exactly one on/off and three distinct style controls with corresponding hit areas', () => {
  const state = { enabled: true, style: 'mosquito' as const, toggle() {}, choose() {} }
  assert.deepEqual(arTargetButtons(state).map(({label, active}) => [label, active]),
    [['Targets: on', true], ['Bullseye', false], ['Mosquito', true], ['Balloon', false], ['← Room comfort', false]])
  for (const { rect } of AR_TARGETS_CONTROLS) assert.equal(AR_TARGETS_CONTROLS.filter(other =>
    arTargetsHit(other.rect, rect.x + rect.width / 2, rect.y + rect.height / 2)).length, 1)
})

test('existing virtual ball events use the target id and do not route along a farther blocked segment', () => {
  const set = new PracticeTargets(() => .5)
  set.toggle(); set.frame(view, room)
  const at = set.current!.at, id = set.current!.id
  const ball = new Balls()
  const from: Vec3 = [at[0], at[1], at[2] - .6]
  ball.shoot(from, [0,0,1])
  const blocked: World = { ...room, trace: (start, to) => to[2] > start[2] ? { at: .1, normal: [0,0,-1], point: [start[0],start[1],start[2]+.1] } : null }
  assert.equal(ball.step(.042, blocked, [set.current!]).some(event => event.kind === 'hit'), false)
  ball.clear(); ball.shoot(from, [0,0,1])
  const hit = ball.step(.042, room, [set.current!]).find(event => event.kind === 'hit')
  assert.ok(hit?.kind === 'hit')
  assert.equal(hit.target, id)
  assert.equal(set.hit(hit.target)?.id, id)
  assert.equal(set.current, null)
})
