import test from 'node:test'
import assert from 'node:assert/strict'
import { PlumberController } from './plumber-controller.ts'
import type { Input } from './plumber-controller.ts'
import { CLIPS, airTurnPose, sampleMotion } from './plumber-motion.ts'

const idle:Input = { x:0, z:0, jump:false, slide:false }
const dt = .01

test('an unattended drop cycles asymmetric flailing arms on Debbie, then lands', () => {
  const driver = new PlumberController()
  driver.position = [0,.9,0]
  const frames = Array.from({length:80},()=>driver.step(idle,dt))
  const falls = frames.filter(a=>a.motion==='fall')
  assert.ok(falls.length>20)
  assert.ok(new Set(falls.map(a=>a.pose.angles.leftArm[0])).size>12)
  assert.ok(Math.abs(falls[13].pose.angles.leftArm[0]-falls[13].pose.angles.rightArm[0])>20)
  assert.ok(frames.some(a=>a.motion==='land'))
})

test('each deliberate turn blends in and travels a bounded full revolution', () => {
  for (const direction of [-1,1] as const) {
    const neutral = sampleMotion('fall',.14)
    const at = (fraction:number) => airTurnPose(neutral,{direction,seconds:CLIPS.airTurn.seconds*fraction})
    assert.deepEqual(at(0),neutral)
    assert.equal(at(.5).angles.hips[1],180*direction)
    assert.equal(at(1).angles.hips[1],360*direction)
    assert.deepEqual(at(1).angles.leftArm,neutral.angles.leftArm)
    assert.notDeepEqual(at(.5).angles.leftArm,neutral.angles.leftArm)
  }
})

test('a turn never changes trajectory, steering or landing, nor retriggers when held', () => {
  const normal = new PlumberController(), turned = new PlumberController()
  normal.position = [0,1.3,0]; turned.position = [0,1.3,0]
  let turns = 0, lastTurn = -1, landed = false
  for (let i=0;i<95;i++) {
    const movement = {...idle,x:.4,z:.2}
    const a = normal.step(movement,dt)
    const b = turned.step({...movement,airTurn:i>7 ? 1 : undefined},dt)
    assert.deepEqual(b.position,a.position)
    assert.equal(b.yaw,a.yaw)
    assert.deepEqual(b.cues,a.cues)
    if (b.airTurn) {
      if (b.airTurn.seconds<lastTurn || lastTurn<0) turns++
      lastTurn = b.airTurn.seconds
    }
    if (b.motion==='land') {
      landed = true
      assert.equal(b.airTurn,undefined)
    }
  }
  assert.equal(turns,1)
  assert.equal(landed,true)
  turned.reset()
  assert.equal(turned.step({...idle,airTurn:-1},dt).airTurn,undefined)
})

test('a chosen flip takes over from an air turn; the cannon can opt in after launch', () => {
  const actor = new PlumberController()
  actor.step({...idle,jump:true},dt)
  assert.ok(actor.step({...idle,airTurn:-1},dt).airTurn)
  assert.equal(actor.step({...idle,jump:true},dt).motion,'doubleJump')
  actor.reset()
  assert.ok(actor.enterCannon([0,.14,0],0))
  assert.equal(actor.step({...idle, airTurn:1},dt).airTurn,undefined)
  assert.ok(actor.launchCannon())
  for (let i=0;i<20;i++) actor.step(idle,dt)
  assert.equal(actor.step({...idle,airTurn:1},dt).motion,'airTurn')
})

test('an ongoing long drop goes back to flailing after a flip completes', () => {
  const actor = new PlumberController()
  actor.position = [0,2,0]
  actor.step({...idle,jump:true},dt)
  const moves = Array.from({length:200},()=>actor.step(idle,dt).motion)
  assert.ok(moves.includes('flip'))
  assert.ok(moves.indexOf('fall')>moves.indexOf('flip'))
  assert.ok(moves.indexOf('land')>moves.indexOf('fall'))
})
