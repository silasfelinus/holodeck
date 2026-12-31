import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PlumberController } from './plumber-controller.ts'
import { createRoomModel } from './room-model.ts'
import { courseSurface, parseLevel } from './stunt-layout.ts'
import { openStuntPreset, stuntRoomWalls } from './stunt-presets.ts'
import type { StuntPreset } from './stunt-presets.ts'

function exercise(id:StuntPreset) {
  const level=openStuntPreset(id), room=createRoomModel({planes:stuntRoomWalls()})
  const contact=new Set<string>()
  const controller=new PlumberController(room,(x,z,y)=>courseSurface(level.pieces,x,z,y))
  const [sx,sz]=level.start!
  controller.position=[sx,0,sz]
  assert.equal(courseSurface(level.pieces,sx,sz,1).contact,'solid')
  let finished=false
  for (let i=0;i<120;i++) {
    const dir=i<(id==='warmup'?32:50)?1:i<85?-1:0
    const actor=controller.step({x:dir,z:id==='corner'?dir:0,jump:i===0,slide:false},1/60)
    if(actor.motion==='wallBounce'){
      if(actor.position[0]>1.34)contact.add('right')
      if(actor.position[2]>1.34)contact.add('back')
    }
    if(actor.motion==='land'&&actor.position[1]===.1){finished=true;break}
  }
  assert.equal(finished,true)
  return [...contact]
}

test('each preset can reach its pad using real collision and the appropriate walls',()=>{
  assert.deepEqual(exercise('warmup'),['right'])
  assert.deepEqual(exercise('corner'),['right','back'])
})

test('the warm-up landing tolerates releasing movement at several frame rates',()=>{
  const room=createRoomModel({planes:stuntRoomWalls()})
  for(const fps of [20,30,45,60,90,144]){
    const layout=openStuntPreset('warmup')
    const controller=new PlumberController(room,(x,z,y)=>courseSurface(layout.pieces,x,z,y))
    const [sx,sz]=layout.start!
    controller.position=[sx,0,sz]
    let bounced=false, land=0
    for(let i=0;i<fps*2;i++){
      const actor=controller.step({x:bounced?0:1,z:0,jump:i===0,slide:false},1/fps)
      bounced ||= actor.motion==='wallBounce'
      if(bounced&&actor.position[1]===.1){land=actor.position[1];break}
    }
    assert.ok(bounced,String(fps))
    assert.equal(land,.1,String(fps))
  }
})

test('preset starts and pads survive save/load and stay independent of earlier runs',()=>{
  const preset=openStuntPreset('warmup')
  assert.deepEqual(parseLevel(JSON.parse(JSON.stringify(preset))),preset)
  preset.start![0]=0
  preset.pieces[0]!.z=1
  assert.deepEqual(openStuntPreset('warmup').start,[1.18,0])
  assert.equal(openStuntPreset('warmup').pieces[0]!.z,0)
  for(const start of [[2,0],[0,0,0],['1',0],null]) {
    assert.throws(()=>parseLevel({...openStuntPreset('corner'),start}),/launch point/)
  }
})
