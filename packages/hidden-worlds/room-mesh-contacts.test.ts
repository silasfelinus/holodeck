import test from 'node:test'
import assert from 'node:assert/strict'
import { ArToyWorld } from './ar-toy-world.ts'
import { roomMeshContacts, sameRoomMesh } from './room-mesh-contacts.ts'
import { ToyRoom } from './toy-room.ts'

const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
const ref={}
const make=(semanticLabel:string, vertices:number[], indices=[0,1,2, 0,2,3])=>({ semanticLabel,meshSpace:ref,vertices:new Float32Array(vertices),indices:new Uint32Array(indices) })
const left=[-2,0,-2, -0.5,0,-2, -0.5,2,-2, -2,2,-2]
const right=[.5,0,-2, 2,0,-2, 2,2,-2, .5,2,-2]
const floor=[-1,.08,-1, 1,.08,-1, 1,.08,1, -1,.08,1]
const frame=(detectedMeshes?:unknown[])=>({detectedMeshes,getPose:()=>({transform:{matrix}}),getViewerPose:()=>({})})
test('only valid labeled mesh patches affect toy contact; a gap remains open',()=>{
  const c=roomMeshContacts(frame([make('wall',left),make('wall',right),make('floor',floor)]),ref,0)!
  const world=new ArToyWorld()
  world.track(0,undefined,1,true,undefined,c.scan)
  assert.equal(c.walls,true)
  assert.equal(world.trace([-1,.9,0],[-1,.9,4],.04)?.real,true)
  assert.equal(world.trace([1,.9,0],[1,.9,4],.04)?.real,true)
  assert.equal(world.trace([0,.9,0],[0,.9,4],.04),null)
  assert.ok(Math.abs(world.under(0,0,.9)-.08)<.001)
  assert.equal(world.under(2,2,.9),0)
  assert.equal(world.markLines([-1,.9,2],[0,0,-1]),undefined)
})
test('ambiguous labels, missing poses, ceiling, sloping walls, oversized buffers and off-height floor are ignored',()=>{
  const raws=[make('global mesh',left),make('table',floor),make('floor',floor.map((v,i)=>i%3===1?v+1:v)),
    make('wall',floor), make('wall',left,Array(1500).fill(0)),make('wall',left,[0,1,99])]
  assert.equal(roomMeshContacts(frame(raws),ref,0),undefined)
  assert.equal(roomMeshContacts({...frame([make('wall',left)]),getPose:()=>null},ref,0),undefined)
})
test('late labeled mesh enters automatically, keeps a stable binding, and is cleared on loss or stop',()=>{
  const room=new ToyRoom<object,object>()
  room.enable(); room.frame(frame(),ref,0,0)
  assert.equal(room.mesh,undefined)
  const seen=frame([make('wall',left)])
  room.frame(seen,ref,0,.3)
  const first=room.mesh
  assert.equal(room.phase,'on');assert.equal(first?.walls,true)
  room.frame(seen,ref,0,.6)
  assert.equal(room.mesh,first)
  assert.equal(sameRoomMesh(first,roomMeshContacts(frame([make('wall',right)]),ref,0)),false)
  room.frame(frame(),ref,0,.9)
  assert.equal(room.mesh,undefined)
  room.frame(seen,ref,0,1.2)
  assert.equal(room.mesh?.walls,true)
  room.press();room.frame(seen,ref,0,1.5)
  assert.equal(room.phase,'off'); assert.equal(room.mesh,undefined)
})
