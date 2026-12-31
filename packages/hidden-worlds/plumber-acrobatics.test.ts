import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PlumberController } from './plumber-controller.ts'
import { CLIPS, STUNTS, sampleMotion } from './plumber-motion.ts'
import { createRoomModel } from './room-model.ts'
const dt = 1 / 60
const input = { x:0,z:0,jump:false,slide:false }

test('all four ground stunts play through authored poses and travel in distinct stage directions',()=>{
  for (const stunt of STUNTS) {
    const actor = new PlumberController()
    const frames = Array.from({length:74},()=>actor.step({...input,stunt},dt))
    assert.equal(frames[0]!.motion,stunt)
    assert.equal(frames.at(-1)!.motion,'idle')
    assert.ok(frames.filter(f=>f.motion===stunt).length >= CLIPS[stunt].seconds/dt-1)
    assert.ok(frames.every(f=>f.position[1]===0))
    const [x,,z] = actor.position
    if (stunt === 'cartwheel') assert.ok(x < -.45 && Math.abs(z)<.01)
    else if (stunt === 'backHandspring') assert.ok(z > .45 && Math.abs(x)<.01)
    else assert.ok(z < -.4 && Math.abs(x)<.01)
    const mid = sampleMotion(stunt,CLIPS[stunt].seconds*.53)
    const angle = stunt==='cartwheel' ? mid.angles.hips[2] : mid.angles.hips[0]
    assert.ok(Math.abs(angle) > 160 && Math.abs(angle) < 240)
    if(stunt.includes('Handspring')) assert.ok(mid.angles.leftArm[0]>150 && mid.angles.rightArm[0]>150)
    if(stunt==='somersault') assert.ok(mid.angles.leftShin[0]>90)
    actor.step(input,dt)
    assert.equal(actor.step({...input,stunt},dt).motion,stunt)
  }
})

test('ground stunts do not interrupt a jump, a balance rope or the existing crouch backflip',()=>{
  const actor = new PlumberController()
  assert.equal(actor.step({...input,jump:true,stunt:'somersault'},dt).motion,'jump')
  actor.step(input,dt)
  assert.notEqual(actor.step({...input,stunt:'cartwheel'},dt).motion,'cartwheel')
  const rope = new PlumberController(undefined,()=>({height:0,contact:'rope'}))
  assert.equal(rope.step({...input,stunt:'backHandspring'},dt).motion,'ropeIdle')
  actor.reset()
  assert.equal(actor.step({...input,jump:true,crouch:true},dt).motion,'backflip')
})

test('prop edges and room collisions stop a stunt without letting it roll through',()=>{
  const room = createRoomModel({ planes:[{id:'side',label:'wall',center:[0,.4,-.32],normal:[0,0,1],width:3,height:1}] })
  const nearWall = new PlumberController(room)
  for(let i=0;i<60;i++) nearWall.step({...input,stunt:'frontHandspring'},dt)
  assert.ok(nearWall.position[2] < 0 && nearWall.position[2] > -.18)
  assert.equal(nearWall.motion,'idle')
  const onTable = new PlumberController(undefined,(_x,z)=>({height:z>=-.15?.2:0,contact:'solid'}))
  onTable.position = [0,.2,0]
  for(let i=0;i<60;i++) onTable.step({...input,stunt:'somersault'},dt)
  assert.ok(onTable.position[2] >= -.15 && onTable.position[1]===.2)
})
