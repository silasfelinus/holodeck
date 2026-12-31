import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeStuntCue } from '../../apps/client/src/stuntSound.ts'
import { PlumberController } from './plumber-controller.ts'
import type { Input, StuntCue } from './plumber-controller.ts'
import { createRoomModel } from './room-model.ts'
import { courseSurface } from './stunt-layout.ts'
import type { Piece } from './stunt-layout.ts'
const still:Input={x:0,z:0,jump:false,slide:false}
const ticks=(c:PlumberController,n:number,input:Input=still) =>
  Array.from({length:n},()=>c.step(input,1/60)).flatMap(actor=>actor.cues??[])
const room=()=>createRoomModel({planes:[{id:'east',label:'wall',center:[1.5,.8,0],normal:[-1,0,0],width:3,height:1.6}]})

test('accepted jump and purposeful ground reversal cue once while input stays held',()=>{
  const c=new PlumberController()
  assert.deepEqual(ticks(c,26,{...still,z:1}),[])
  assert.deepEqual(ticks(c,5,{...still,x:.15,z:1}),[])
  assert.deepEqual(ticks(c,12,{...still,z:-1}),['reversal'])
  assert.deepEqual(ticks(c,9,{...still,jump:true}),['jump'])
  ticks(c,2)
  assert.deepEqual(ticks(c,5,{...still,jump:true}),['jump'])
  ticks(c,2)
  assert.deepEqual(ticks(c,5,{...still,jump:true}),[])
  c.reset()
  assert.deepEqual(ticks(c,10),[])
})

test('wall contact and deliberate wall kick-off remain separate non-repeating cues',()=>{
  const c=new PlumberController(room())
  ticks(c,72,{...still,x:1})
  const alongWall={...still,wallRun:true,x:1,z:.65}
  const events=ticks(c,1,{...alongWall,jump:true})
  for(let i=0;i<30 && !c.motion.startsWith('wallRun');i++) events.push(...ticks(c,1,alongWall))
  assert.ok(c.motion.startsWith('wallRun'))
  assert.deepEqual(events,['jump','wallContact'])
  assert.deepEqual(ticks(c,5,alongWall),[])
  assert.deepEqual(ticks(c,4,{...alongWall,jump:true}),['kickOff'])
  c.reset()
  assert.deepEqual(ticks(c,100,{...still,x:1}),[]) // stationary against the wall stays quiet
  assert.deepEqual(ticks(c,18,{...still,x:1,jump:true}),['jump','wallContact'])
})

test('crash pad cues an actual landing once, never a normal platform',()=>{
  for(const kind of ['crash','platform'] as const){
    const piece:Piece={id:'fixture',kind,x:0,y:0,z:0,turn:0}
    const c=new PlumberController(undefined,(x,z,h)=>courseSurface([piece],x,z,h))
    c.position=[0,.25,0]
    assert.deepEqual(ticks(c,45),kind==='crash'?['crashPad']:[])
  }
})

test('all original cue waveforms have distinct bounded audible transients and silent ends',()=>{
  const cues:StuntCue[]=['jump','reversal','wallContact','kickOff','crashPad']
  const durations=cues.map(name=>{
    const data=makeStuntCue(name,48000)
    assert.deepEqual(data,makeStuntCue(name,48000))
    assert.ok(data.every(a=>Number.isFinite(a)&&Math.abs(a)<.65))
    assert.ok(data.some(a=>Math.abs(a)>.04))
    assert.equal(Math.abs(data[0]!),0); assert.equal(Math.abs(data[data.length-1]!),0)
    return data.length
  })
  assert.equal(new Set(durations).size,cues.length)
})

test('a near-contact crash pad snap after wall bounce still cues at 90 Hz',()=>{
  const piece:Piece={id:'pad',kind:'crash',x:.77,y:0,z:0,turn:0}
  const c=new PlumberController(room(),(x,z,h)=>courseSurface([piece],x,z,h))
  c.position=[1.18,0,0]
  const cues:StuntCue[]=[]
  let bounced=false
  for(let frame=0;frame<160;frame++){
    const actor=c.step({...still,x:bounced?0:1,jump:frame===0},1/90)
    if(actor.motion==='wallBounce')bounced=true
    cues.push(...actor.cues??[])
  }
  assert.ok(bounced)
  assert.deepEqual(cues,['jump','wallContact','crashPad'])
  assert.equal(c.position[1],.10)
})
