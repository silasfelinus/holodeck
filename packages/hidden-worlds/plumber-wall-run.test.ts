import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PlumberController } from './plumber-controller.ts'
import { createRoomModel } from './room-model.ts'
const dt = 1/60
const room = (side:number, width=3) => createRoomModel({planes:[{
  id:'teal-wall',label:'wall',center:[side*.34,.6,0],normal:[-side,0,0],width,height:1.25,u:[0,0,1],
}]})
const running = (side:number) => ({x:side,z:1,jump:false,slide:false,wallRun:true})
function start(actor:PlumberController, side:number) {
  const input = running(side)
  for (let i=0;i<45;i++) {
    const step = actor.step({...input,jump:i===0},dt)
    if (step.motion==='wallRunLeft'||step.motion==='wallRunRight') return step
  }
  return null
}
test('jumping diagonally into either solid wall starts a short mirrored run; normal moving does not latch',()=>{
  for (const side of [-1,1]) {
    const actor = new PlumberController(room(side))
    const entry = start(actor,side)
    assert.ok(entry)
    assert.equal(entry.motion, side===1?'wallRunRight':'wallRunLeft')
    assert.ok(entry.position[1]>.04)
    const frames=Array.from({length:70},()=>actor.step(running(side),dt))
    const along=frames.filter(v=>v.motion===entry.motion)
    assert.ok(along.length>17 && along.length<45)
    assert.ok(along.at(-1)!.position[2]>entry.position[2]+.25)
    assert.ok(along.every(f=>Math.abs(f.position[0])<=.191))
    assert.ok(frames.some(f=>f.motion==='fall'))
  }
  const open = new PlumberController()
  assert.equal(start(open,1),null)
  const noIntent = new PlumberController(room(1))
  const moves = Array.from({length:55},(_,i)=>noIntent.step({...running(1),jump:i===0,wallRun:false},dt).motion)
  assert.ok(moves.includes('wallBounce'))
  assert.ok(!moves.some(m=>m.startsWith('wallRun')))
})
test('kickoff moves away; releasing or running beyond a finite wall falls without a phantom wall run',()=>{
  const actor = new PlumberController(room(1))
  const entry = start(actor,1)
  assert.ok(entry)
  assert.equal(actor.step({...running(1),jump:true},dt).motion,'wallBounce')
  assert.ok(actor.step(running(1),dt).position[0] < entry.position[0])
  actor.reset()
  assert.ok(start(actor,1))
  assert.equal(actor.step({...running(1),wallRun:false},dt).motion,'fall')
  const shortWall = new PlumberController(room(1,.6))
  const onWall = start(shortWall,1)
  assert.ok(onWall)
  const after = Array.from({length:35},()=>shortWall.step(running(1),dt))
  assert.ok(after.some(f=>f.motion==='fall'))
  assert.ok(after.filter(f=>f.motion.startsWith('wallRun')).length<29)
})
