import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoomModel } from './room-model.ts'
import { PlumberController } from './plumber-controller.ts'
const still = { x: 0, z: 0, jump: false, slide: false }
const step = (c: PlumberController, count: number, input = still) => {
  const motions = new Set<string>()
  for (let i = 0; i < count; i++) motions.add(c.step(input, 1 / 60).motion)
  return motions
}
test('controller runs, turns, skids, slides, stays bounded and resets', () => {
  const c = new PlumberController()
  assert.ok(step(c, 40, { ...still, z: 1 }).has('run'))
  assert.ok(c.position[2] > .3)
  assert.ok(step(c, 30, { ...still, x: 1 }).has('turn'))
  assert.ok(step(c, 25, { ...still, x: 1, slide: true }).has('slide'))
  step(c, 90, { ...still, x: 1 })
  assert.ok(Math.abs(c.position[0]) <= 1.35)
  assert.ok(step(c, 80).has('idle'))
  c.reset()
  assert.deepEqual(c.position, [0, 0, 0])
})
test('jump is edge-triggered, second press flips, then lands without a third jump', () => {
  const c = new PlumberController()
  assert.ok(step(c, 8, { ...still, jump: true }).has('jump'))
  assert.ok(c.position[1] > 0)
  step(c, 3)
  assert.ok(step(c, 12, { ...still, jump: true }).has('doubleJump'))
  step(c, 3)
  const motions = step(c, 110, { ...still, jump: true })
  assert.ok(motions.has('flip') || c.motion === 'idle')
  assert.ok(motions.has('land'))
  assert.ok(!motions.has('doubleJump'))
  assert.equal(c.position[1], 0)
  assert.equal(c.motion, 'idle')
})
test('bad or long frames keep positions finite and bounded', () => {
  const c = new PlumberController()
  for (const dt of [NaN, -1, Infinity, 100]) {
    const a = c.step({ ...still, x: NaN, z: Infinity }, dt)
    assert.ok(a.position.every(Number.isFinite))
  }
  assert.deepEqual(c.position, [0, 0, 0])
})

test('three timed running ground jumps rise progressively and the third flips', () => {
  const c = new PlumberController()
  const run = { ...still, z: 1 }
  step(c, 25, run)
  const hop = (direction: number) => {
    const input = { ...run, z: direction }
    const launched = c.step({ ...input, jump: true }, 1 / 60)
    let peak = launched.position[1]
    for (let i = 0; i < 200 && c.position[1] > 0; i++) {
      const frame = c.step(input, 1 / 60)
      peak = Math.max(peak, frame.position[1])
    }
    assert.equal(c.position[1], 0)
    return { motion: launched.motion, peak }
  }
  const first = hop(1), second = hop(-1), third = hop(1)
  assert.equal(first.motion, 'jump')
  assert.equal(second.motion, 'chainJump')
  assert.equal(third.motion, 'tripleJump')
  assert.ok(first.peak < second.peak && second.peak < third.peak)
  step(c, 40, run)
  assert.equal(hop(1).motion, 'jump')
})
test('crouch plus jump performs a backflip without consuming the timed chain', () => {
  const c = new PlumberController()
  assert.equal(c.step({ ...still, crouch: true }, 1 / 60).motion, 'crouch')
  const launch = c.step({ ...still, crouch: true, jump: true }, 1 / 60)
  assert.equal(launch.motion, 'backflip')
  step(c, 24)
  assert.equal(c.motion, 'backflip')
  assert.ok(c.pose.angles.hips[0] < -100)
  step(c, 100)
  assert.equal(c.position[1], 0)
  assert.equal(c.step({ ...still, z: 1, jump: true }, 1 / 60).motion, 'jump')
})

test('airborne room-wall contact rebounds, retains momentum and permits a flip', () => {
  const wall = createRoomModel({planes:[{id:'east',label:'wall',center:[1.5,.5,0],normal:[-1,0,0],width:3,height:1}]})
  const c = new PlumberController(wall), right = {...still,x:1}
  step(c,72,right)
  const before=c.position[0]
  assert.ok(before>.9 && before<1.35)
  c.step({...right,jump:true},1/60)
  let bounced = false
  for(let i=0;i<45;i++) {
    const actor=c.step(right,1/60)
    assert.ok(actor.position[0]<=1.35)
    if(actor.motion==='wallBounce'){bounced=true;break}
  }
  assert.ok(bounced)
  const contact=c.position[0]
  step(c,6,right)
  assert.ok(c.position[0]<contact-.04)
  assert.equal(c.step({...right,jump:true},1/60).motion,'doubleJump')
  const motions=step(c,120)
  assert.ok(motions.has('flip'));assert.ok(motions.has('land'))
  assert.equal(c.position[1],0)
})
test('walking into a wall stops without an automatic jump', () => {
  const c=new PlumberController(createRoomModel({planes:[{id:'east',label:'wall',center:[1.5,.5,0],normal:[-1,0,0],width:3,height:1}]}))
  const m=step(c,150,{...still,x:1})
  assert.ok(!m.has('wallBounce'));assert.equal(c.position[1],0);assert.ok(c.position[0]<=1.35)
  c.step({...still,x:1,jump:true},1/60)
  assert.ok(step(c,8,{...still,x:1}).has('wallBounce'))
})
