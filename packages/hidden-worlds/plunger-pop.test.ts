import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRoomModel } from './room-model.ts'
import { PlungerPop, PLUNGER_LIMIT } from './plunger-pop.ts'
import { sub } from '../toys/world.ts'
import type { Vec3 } from '../toys/world.ts'
import type { RoomPlane } from './room-model.ts'

const eye:Vec3=[0,1.1,0],face:Vec3=[0,0,1]
const wall:RoomPlane={id:'front',label:'wall',center:[0,1.25,3],normal:[0,0,-1],width:3,height:2.5}
const sweep=(g:PlungerPop)=>Array.from({length:27},()=>g.step(.05)).flat()

test('held game has varied seated discs; a hit scores once, removes both and replaces elsewhere',()=>{
  const g=new PlungerPop()
  assert.equal(g.shoot(eye,face),null)
  assert.ok(g.equip({eye,face}))
  const before=g.snapshot().targets
  assert.equal(before.length,3)
  assert.ok(new Set(before.map(t=>t.radius)).size>1)
  const picked=before[0]!
  const id=g.shoot(eye,sub(picked.at,eye))
  assert.ok(id)
  const hits=sweep(g)
  assert.deepEqual(hits,[{kind:'target',targetId:picked.id,shotId:id,score:1}])
  assert.equal(g.snapshot().shots.length,0)
  assert.equal(g.score,1)
  const after=g.snapshot().targets
  assert.equal(after.length,3)
  assert.ok(after.every(t=>t.id!==picked.id))
  assert.ok(after.every(t=>String(t.at)!==String(picked.at)))
  assert.deepEqual(sweep(g),[])
})

test('a miss sticks to a confirmed wall and never scores',()=>{
  const g=new PlungerPop()
  assert.ok(g.equip({eye,face},{room:createRoomModel({planes:[wall]}),confirmedWallIds:['front']}))
  assert.equal(g.practicePanel,null)
  const id=g.shoot(eye,[.42,0,1])
  assert.deepEqual(sweep(g),[{kind:'stick',shotId:id,surfaceId:'front',surfaceKind:'confirmed-wall'}])
  const shot=g.snapshot().shots[0]!
  assert.ok(Math.abs(shot.at[2]-3)<1e-5)
  assert.equal(g.score,0)
  assert.deepEqual(sweep(g),[])
})

test('unconfirmed walls and furniture stop a miss but cannot receive a wall attachment',()=>{
  const g=new PlungerPop()
  g.equip({eye,face},{room:createRoomModel({planes:[{...wall,center:[0,1.25,2.2]}]}),confirmedWallIds:[]})
  assert.equal(g.practicePanel?.id,'plunger-practice-panel')
  g.shoot(eye,[.42,0,1])
  assert.deepEqual(sweep(g),[])
  assert.equal(g.snapshot().shots.length,0)
  const room=createRoomModel({planes:[wall],boxes:[{id:'dresser',label:'furniture',center:[.82,.7,1.96],size:[.25,1.4,.25]}]})
  g.updateRoom({room,confirmedWallIds:['front','dresser-2--1']})
  g.shoot(eye,[.42,0,1])
  assert.deepEqual(sweep(g),[])
  assert.equal(g.snapshot().shots.length,0)
})

test('no confirmed wall gives a distinct virtual-panel attachment and the shared cap evicts oldest',()=>{
  const g=new PlungerPop()
  g.equip({eye,face})
  assert.ok(g.practicePanel)
  const first=g.shoot(eye,[.4,0,1])
  assert.deepEqual(sweep(g),[{kind:'stick',shotId:first,surfaceId:'plunger-practice-panel',surfaceKind:'virtual-panel'}])
  for(let i=0;i<PLUNGER_LIMIT;i++)assert.ok(g.shoot(eye,face))
  assert.equal(g.snapshot().shots.length,20)
  assert.ok(!g.snapshot().shots.some(s=>s.id===first))
  g.clearShots()
  assert.equal(g.snapshot().shots.length,0)
  assert.equal(g.snapshot().targets.length,3)
  g.clearAll()
  assert.equal(g.snapshot().targets.length,0)
})

test('tracking loss and drop clear runtime state; reacquire is deliberate',()=>{
  const g=new PlungerPop()
  assert.equal(g.equip({eye:[NaN,0,0],face}),false)
  assert.ok(g.equip({eye,face}))
  g.shoot(eye,face)
  g.trackingLost()
  assert.equal(g.equipped,false)
  assert.deepEqual(g.snapshot(),{score:0,targets:[],shots:[]})
  assert.deepEqual(g.step(.05),[])
  assert.equal(g.shoot(eye,face),null)
  assert.ok(g.equip({eye,face}))
  g.drop()
  assert.deepEqual(g.snapshot(),{score:0,targets:[],shots:[]})
})

test('nearest contact reports the finite wall ID without changing the legacy contact shape',()=>{
  const room=createRoomModel({planes:[wall]})
  const from:Vec3=[0,1,2],to:Vec3=[0,1,4]
  const hit=room.traceContact(from,to,.02)
  assert.ok(hit)
  const {surfaceId,...legacy}=hit
  assert.equal(surfaceId,'front')
  assert.deepEqual(room.trace(from,to,.02),legacy)
  assert.equal(room.traceContact([1.7,1,2],[1.7,1,4],.02),null)
})
