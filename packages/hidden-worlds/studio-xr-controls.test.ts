import assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudioXRControls } from './studio-xr-controls.ts'

const hand = (handedness:string, mapping='xr-standard') => ({ handedness, targetRayMode:'tracked-pointer', gamepad:{mapping, axes:[0,0,0,0], buttons:Array.from({length:6},()=>({pressed:false}))} })

test('tracked right stick moves Debbie; offhand actions are separate and edge-triggered',()=>{
 const input=new StudioXRControls(), l=hand('left'), r=hand('right')
 assert.equal(input.sample([l,r],true).controllers,2)
 r.gamepad.axes=[.9,.9,.5,-.5]
 l.gamepad.axes=[0,0,-1,1]
 l.gamepad.buttons[0]!.pressed=true
 r.gamepad.buttons[0]!.pressed=true
 const frame=input.sample([l,r],true)
 assert.deepEqual([frame.x,frame.z,frame.use,frame.jump,frame.jumpEdge],[.5,.5,true,true,true])
 const held=input.sample([l,r],true)
 assert.deepEqual([held.use,held.jump,held.jumpEdge],[false,true,false])
 l.gamepad.buttons[4]!.pressed=true
 l.gamepad.buttons[5]!.pressed=true
 const other=input.sample([l,r],true)
 assert.equal(other.reset,true)
 assert.equal(other.exit,true)
})

test('loss and recovery cannot replay a held action; wrong devices and nonfinite axes are ignored',()=>{
 const input=new StudioXRControls(), r=hand('right')
 r.gamepad.buttons[0]!.pressed=true
 r.gamepad.buttons[5]!.pressed=true
 r.gamepad.axes=[0,0,.15,NaN]
 for(const tracked of [true,false,true]) {
  const frame=input.sample([r],tracked)
  assert.deepEqual([frame.x,frame.z,frame.jump,frame.use],[0,0,false,false])
 }
 r.gamepad.buttons[0]!.pressed=false
 input.sample([r],true)
 r.gamepad.buttons[0]!.pressed=true
 assert.equal(input.sample([r],true).jumpEdge,true)
 const gamepad=hand('right','standard'), gaze={...hand('left'),targetRayMode:'gaze'}
 assert.equal(input.sample([gamepad,gaze],true).controllers,0)
})
