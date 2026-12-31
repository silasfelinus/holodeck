import test from 'node:test'
import assert from 'node:assert/strict'
import { PlumberController } from './plumber-controller.ts'
import { createRoomModel } from './room-model.ts'
import { courseSurface, parseLevelJson } from './stunt-layout.ts'
import { openStuntPreset, stuntRoomWalls } from './stunt-presets.ts'

const still={x:0,z:0,jump:false,slide:false}
const setup=()=>{
  const level=parseLevelJson(JSON.stringify(openStuntPreset('cannon')))
  const cannon=level.pieces.find(p=>p.kind==='cannon')!
  const actor=new PlumberController(createRoomModel({planes:stuntRoomWalls()}),(x,z,y)=>courseSurface(level.pieces,x,z,y))
  return {actor,level,cannon}
}
test('loads a reusable cannon piece, explicitly enters and aims, and lands on the authored pad',()=>{
  for(const hz of [24,30,60,90,144]) {
    const {actor,level,cannon}=setup()
    assert.deepEqual([cannon.x,cannon.z,cannon.turn],[-1.01,0,1])
    assert.equal(actor.launchCannon(),false)
    const enter=()=>actor.enterCannon([cannon.x,cannon.y+.14,cannon.z],Math.PI/2)
    assert.equal(enter(),false)
    actor.position=[level.start![0],0,level.start![1]]
    assert.equal(enter(),true)
    actor.aimCannon(999)
    assert.ok(Math.abs(actor.yaw-Math.PI*.6)<1e-9)
    actor.aimCannon(0)
    assert.deepEqual(actor.step({...still,x:-1,jump:true},.04).position,[-1.01,.14,0])
    assert.equal(actor.launchCannon(),true)
    assert.equal(actor.launchCannon(),false)
    let touchdowns=0,peak=0
    for(let n=0;n<hz*2;n++){
      const step=actor.step(still,1/hz)
      peak=Math.max(peak,step.position[1])
      if(step.cues?.includes('crashPad'))touchdowns++
    }
    assert.ok(peak>.5)
    assert.equal(touchdowns,1,'crash pad landings at '+hz+' Hz')
    assert.equal(actor.cannonPhase,undefined)
    assert.equal(actor.position[1],.10)
    const x=actor.position[0]
    for(let n=0;n<hz/4;n++)actor.step({...still,x:-1},1/hz)
    assert.ok(actor.position[0]<x)
  }
})
test('wall ahead interrupts a launch via the same room collision path, and reset exits the prop',()=>{
  const {actor}=setup()
  actor.position=[1,0,0]
  assert.ok(actor.enterCannon([1,.14,0],Math.PI/2))
  assert.ok(actor.launchCannon())
  let contact=0
  for(let i=0;i<180;i++){
    const step=actor.step(still,1/90)
    if(step.cues?.includes('wallContact'))contact++
    assert.ok(step.position[0]<=1.35)
  }
  assert.equal(contact,1)
  assert.equal(actor.position[1],0)
  assert.equal(actor.cannonPhase,undefined)
  actor.reset()
  assert.deepEqual(actor.position,[0,0,0])
})
