import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoomModel } from './room-model.ts'
import { ROOM_FIXTURES } from './room-fixtures.ts'
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected)
test('every synthetic room has stable metadata, seed and floor fallback',()=>{
  assert.equal(Object.keys(ROOM_FIXTURES).length,5)
  for(const spec of Object.values(ROOM_FIXTURES)){
    const a=createRoomModel(spec),b=createRoomModel(spec)
    assert.equal(a.seed,b.seed)
    assert.deepEqual(a.surfaces,b.surfaces)
    assert.ok(a.surfaces.every(s=>s.width>0&&s.height>0&&Math.abs(Math.hypot(...s.normal)-1)<1e-7))
    assert.equal(new Set(a.surfaces.map(s=>s.id)).size,a.surfaces.length)
    assert.equal(a.under(20,20,2),0)
    assert.equal(a.trace([20,1,20],[20,-1,20],.1)?.normal[1],1)
  }
})
test('table top supports a character but does not pull them through its underside',()=>{
  const room=createRoomModel(ROOM_FIXTURES.tidy)
  close(room.under(0,0,2),.76)
  close(room.under(0,0,.5),0)
  const hit=room.trace([0,2,0],[0,0,0],.1)!
  close(hit.point[1],.86)
  assert.deepEqual(hit.normal,[0,1,0])
  const side=room.trace([0,.4,1],[0,.4,0],.1)!
  close(side.point[2],.5)
  assert.deepEqual(side.normal,[0,0,1])
  const tabletop=room.surfaces.find(s=>s.label==='table'&&s.normal[1]===1)!
  assert.ok(tabletop.tags.includes('platform'))
})
test('walls are finite, ceiling is not a standing surface, and nearest contact wins',()=>{
  const room=createRoomModel(ROOM_FIXTURES.tidy)
  const hit=room.trace([0,1.8,0],[4,1.8,0],.2)!
  close(hit.point[0],2.05)
  assert.deepEqual(hit.normal,[-1,0,0])
  close(room.trace([0,1.8,0],[0,3,0],.1)!.point[1],2.4)
  assert.equal(room.under(0,0,3),.76)
  assert.equal(room.trace([0,4,0],[4,4,0],.1),null)
})
test('a yaw-rotated box preserves top footprint and collision normal',()=>{
  const room=createRoomModel({boxes:[{id:'b',label:'bench',center:[0,.25,0],size:[2,.5,.4],yaw:Math.PI/2}]})
  assert.equal(room.under(0,.9,1),.5)
  assert.equal(room.under(.9,0,1),0)
  const hit=room.trace([1,.25,0],[0,.25,0],.1)!
  close(hit.point[0],.3)
  close(hit.normal[0],1)
})
test('optional scan triangles contribute exact face and edge contacts',()=>{
  const room=createRoomModel({scan:{vertices:[[0,.6,0],[1,.6,0],[0,.6,1]],indices:[0,1,2]}})
  close(room.under(.2,.2,1),.6)
  assert.equal(room.under(.9,.9,1),0)
  const top=room.trace([.2,1,.2],[.2,0,.2],.1)!
  close(top.point[1],.7)
  close(top.normal[1],1)
  const edge=room.trace([-.2,.6,.4],[.2,.6,.4],.05)!
  close(edge.point[0],-.05)
  close(edge.normal[0],-1)
})
test('malformed, partial and replaced scans safely degrade without retaining old furniture',()=>{
  for(const value of [null,undefined,{}, {planes:[{},null],boxes:[{center:[0,0,0],size:[0,1,1]}],scan:{vertices:[[0,0,0]],indices:[0,1,Infinity]}}]){
    const room=createRoomModel(value)
    assert.equal(room.under(0,0,1),0)
    assert.equal(room.trace([0,1,0],[0,-1,0],0)?.point[1],0)
    assert.equal(room.trace([NaN,1,0],[0,0,0],0),null)
  }
  const current=createRoomModel(ROOM_FIXTURES.tidy)
  const changed=createRoomModel(ROOM_FIXTURES.missedFurniture)
  assert.equal(current.under(0,0,2),.76)
  assert.equal(changed.under(0,0,2),0)
  assert.equal(changed.under(1.05,0,2),0)
  assert.equal(createRoomModel({planes:[{id:'f',label:'floor',center:[0,-.4,0],normal:[0,-1,0],width:3,height:3}]}).floor,-.4)
})
