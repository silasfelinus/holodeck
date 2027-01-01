import test from 'node:test'
import assert from 'node:assert/strict'
import { DebbieMotion, debbiePelvisOffset } from './debbie-motion.ts'

test('walk accelerates to run and shares gait phase through turns without flicker', () => {
  const pose = new DebbieMotion()
  assert.equal(pose.step('idle',0,0)?.clip,'Idle')
  assert.equal(pose.step('run',.3,.016)?.clip,'Walk')
  for(let i=0;i<11;i++)pose.step('run',.5,.016)
  const walking=pose.step('run',.57,.016)!
  assert.ok(walking.phase>0)
  const running=pose.step('run',.71,.016)!
  assert.equal(running.clip,'Run')
  assert.equal(running.phase,walking.phase)
  assert.equal(running.blend,0)
  const turn=pose.step('turn',.55,.016)!
  assert.equal(turn.clip,'Run')
  assert.equal(turn.changed,false)
  assert.ok(turn.phase>running.phase)
  assert.ok(turn.blend>0 && turn.blend<1)
})
test('jump and flip use the action window, blend from the moment of interruption and never run out of bounds', () => {
  const pose = new DebbieMotion()
  pose.step('idle',0,0)
  const up=pose.step('jump',.9,.016)!
  assert.equal(up.clip,'RunningJump')
  assert.equal(up.blend,0)
  for(let i=0;i<60;i++)pose.step('jump',.9,.05)
  assert.equal(pose.step('jump',.9,.05)?.phase,.34)
  const second=pose.step('doubleJump',.9,.016)!
  assert.equal(second.changed,true)
  assert.equal(second.phase,up.phase)
  assert.equal(second.blend,0)
  const flip=pose.step('flip',.6,.016)!
  assert.equal(flip.clip,'Backflip')
  assert.equal(flip.phase,.14)
  assert.equal(pose.step('ropeIdle',0,0),undefined)
  assert.equal(pose.step('idle',0,0)?.blend,1)
})
test('pelvis compression is grounded and bounded; the airborne arc is entirely gameplay-owned', () => {
  assert.equal(debbiePelvisOffset('Slide',-.7),-.7)
  assert.equal(debbiePelvisOffset('Slide',-10),-.76)
  assert.equal(debbiePelvisOffset('Walk',.2),.11)
  assert.equal(debbiePelvisOffset('RunningJump',1.2),0)
  assert.equal(debbiePelvisOffset('Idle',NaN),0)
})

test('both wall portal directions reuse Debbie’s natural walk', () => {
  const pose = new DebbieMotion()
  for (const motion of ['wallEnter','wallExit'] as const) {
    assert.equal(pose.step(motion,.9,.016)?.clip,'Walk')
    assert.ok(pose.step(motion,.9,.05)!.phase>0)
  }
})
test('floor portal uses the existing climb and reverses it for descent', () => {
  const pose = new DebbieMotion()
  const up=pose.step('floorEnter',0,.016)!
  assert.equal(up.clip,'RopeClimb')
  assert.ok(pose.step('floorEnter',0,.05)!.phase > up.phase)
  const down=pose.step('floorExit',0,.016)!
  assert.equal(down.clip,'RopeClimb')
  assert.ok(pose.step('floorExit',0,.05)!.phase < down.phase)
})