import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Vec3 } from '../toys/world.ts'
import { pickCouchCourse } from './couch-course.ts'
import { createRoomModel } from './room-model.ts'
import type { RoomPlane } from './room-model.ts'

const front: RoomPlane={id:'front',label:'wall',center:[0,1.2,1.6],normal:[0,0,-1],width:3,height:2.4,u:[1,0,0]}
const right: RoomPlane={id:'right',label:'wall',center:[1.5,1.2,0],normal:[-1,0,0],width:3.2,height:2.4,u:[0,0,1]}
const rear: RoomPlane={...front,id:'rear',center:[0,1.2,-1.6],normal:[0,0,1]}
const eye: Vec3=[-.3,1.05,-1]
const gaze: Vec3=[.4,0,1]

test('chooses the adjacent confirmed corner from one seated position',()=>{
  const room=createRoomModel({planes:[front,right,rear]})
  const result=pickCouchCourse(room,['front','right','rear'],eye,gaze)
  assert.deepEqual(result.lanes.map(x=>x.surfaceId).sort(),['front','right'])
  assert.equal(result.corners.length,1)
  assert.ok(Math.abs(result.corners[0]!.point[0]-1.5)<1e-8)
  assert.ok(Math.abs(result.corners[0]!.point[2]-1.6)<1e-8)
  assert.deepEqual(result,pickCouchCourse(room,['rear','right','front'],eye,gaze))
})

test('does not invent missing corner walls or bridge an opening',()=>{
  const room=createRoomModel({planes:[front,{...right,center:[1.5,1.2,-.4],width:2.4}]})
  assert.equal(pickCouchCourse(room,['front','right'],eye,gaze).corners.length,0)
  assert.deepEqual(pickCouchCourse(room,['floor-outline'],eye,gaze),{lanes:[],corners:[]})
  assert.deepEqual(pickCouchCourse(room,['front'],eye,gaze).lanes.map(l=>l.surfaceId),['front'])
  assert.deepEqual(pickCouchCourse(room,['missing'],eye,gaze),{lanes:[],corners:[]})
})

test('blocks a cabinet-obscured lane and rejects invalid seated direction',()=>{
  const room=createRoomModel({planes:[front],boxes:[{id:'cabinet',label:'cabinet',center:[0,.9,1.25],size:[3,1.8,.28]}]})
  assert.deepEqual(pickCouchCourse(room,['front'],eye,gaze),{lanes:[],corners:[]})
  assert.deepEqual(pickCouchCourse(createRoomModel({planes:[front]}),['front'],eye,[0,1,0]),{lanes:[],corners:[]})
})

test('a selected wall gives a real bounce normal, while the doorway gap stays open',()=>{
  const split=(id:string,x:number): RoomPlane=>({...front,id,center:[x,1.2,1.6],width:1})
  const room=createRoomModel({planes:[split('left-panel',-1),split('right-panel',1)]})
  const course=pickCouchCourse(room,['left-panel','right-panel'],[0,1,-1],[0,0,1])
  assert.equal(course.lanes.length,2)
  for (const lane of course.lanes) {
    const mid: Vec3=lane.start.map((n,i)=>(n+lane.end[i]!)/2) as Vec3
    const hit=room.trace(mid,[mid[0],mid[1],mid[2]+.4],.09)
    assert.ok(hit)
    assert.deepEqual(hit.normal,[0,0,-1])
  }
  assert.equal(room.trace([0,.65,1.3],[0,.65,1.9],.09),null)
})
