import test from 'node:test'
import assert from 'node:assert/strict'
import { ArToyWorld } from './ar-toy-world.ts'
import { ArPlungerPractice } from './ar-plunger-practice.ts'
import { createRoomModel } from './room-model.ts'
import { distanceStep, virtualAnchor, virtualTrialWalls } from './virtual-toy-room.ts'
const distances={front:2,back:1,left:1.5,right:3}

test('independent four distances follow a single frozen flat pose and ignore head height',()=>{
  const a=virtualAnchor([2,14,5],[1,.8,0],2.2,1)!
  const walls=virtualTrialWalls(a,distances)
  assert.deepEqual(walls.map(p=>p.center.map(n=>+n.toFixed(6))),[[4,3.275,4.25],[1,3.275,4.25],[2.5,3.275,6.5],[2.5,3.275,2]])
  assert.deepEqual(walls.map(p=>p.width),[4.5,4.5,3,3])
  assert.equal(virtualAnchor([0,1,0],[0,1,0],0,1),undefined)
  assert.equal(distanceStep(.75,-.25),.75)
  assert.equal(distanceStep(5,.25),5)
})

test('opt-in virtual surfaces are finite, never real, and cleared on loss or removal',()=>{
  const w=new ArToyWorld(), a=virtualAnchor([0,1.6,0],[0,0,1],0,1)!
  const virtual=virtualTrialWalls(a,distances), ray=()=>w.trace([0,1,0],[0,1,6],.04)
  w.track(0);assert.equal(ray(),null)
  w.track(0,undefined,1,false,virtual)
  assert.equal(w.virtualWalls,4);assert.ok(Math.abs(ray()!.point[2]-1.96)<.001)
  assert.notEqual(ray()?.real,true)
  assert.equal(w.trace([0,3,0],[0,3,6],.04),null)
  assert.equal(w.markLines([0,1,2],[0,0,-1]),undefined)
  w.track(undefined,undefined,1,false,virtual);assert.equal(ray(),null);assert.equal(w.virtualWalls,0)
  w.track(0);assert.equal(ray(),null)
})

test('confirmed real walls take precedence without resetting the tracked floor',()=>{
  const real=createRoomModel({planes:[{id:'owned-wall',label:'wall',center:[0,1.2,4],normal:[0,0,-1],width:4,height:2.4}]}).surfaces
  const w=new ArToyWorld(), a=virtualAnchor([0,1.6,0],[0,0,1],0,1)!
  w.track(0,real,1,false,virtualTrialWalls(a,distances))
  assert.equal(w.virtualWalls,0)
  assert.equal(w.trace([0,1,0],[0,1,6],.05)?.real,true)
  assert.ok(Math.abs(w.trace([0,1,0],[0,1,6],.05)!.point[2]-3.95)<.001)
  assert.equal(w.under(0,0,2),0)
})

test('actual AR plungers stick to the opted-in virtual wall instead of a duplicate ghost and clear on removal',()=>{
  const w=new ArToyWorld(), a=virtualAnchor([0,1.6,0],[0,0,1],0,1)!
  w.track(0,undefined,1,false,virtualTrialWalls(a,distances))
  const p=new ArPlungerPractice(w)
  assert.ok(p.equip({eye:[0,1.6,0],face:[0,0,1]}))
  assert.equal(p.snapshot().panel,null)
  assert.ok(p.shoot([0,1.6,.2],[0,0,1]))
  for(let i=0;i<45;i++)p.step(1/90)
  assert.equal(p.snapshot().shots[0]?.stuck?.surfaceId,'virtual-practice-front')
  assert.equal(p.snapshot().shots[0]?.stuck?.kind,'virtual-panel')
  w.track(0)
  assert.equal(p.snapshot().shots.length,0)
  assert.ok(p.snapshot().panel)
})
