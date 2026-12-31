import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickCouchCourse } from './couch-course.ts'
import { QuestRoomPlaneReader } from './quest-room-planes.ts'
import type { QuestPlaneFrame } from './quest-room-planes.ts'

const polygon=[{x:-1.5,y:0,z:-1.2},{x:1.5,y:0,z:-1.2},{x:1.5,y:0,z:1.2},{x:-1.5,y:0,z:1.2}]
const wallMatrix=[1,0,0,0,0,0,-1,0,0,1,0,0,0,1.2,1.6,1]
const plane={planeSpace:1,polygon,semanticLabel:'wall',lastChangedTime:2}
const ref={}
const frame = (changes: Partial<QuestPlaneFrame<number,object>>={}): QuestPlaneFrame<number,object> => ({
  detectedPlanes:new Set([plane]),getViewerPose:()=>({}),
  getPose:()=>({transform:{matrix:wallMatrix}}),...changes,
})

test('a consented WebXR face becomes an actual finite wall only after confirming the current preview',()=>{
  const reader=new QuestRoomPlaneReader<number,object>()
  const preview=reader.read(frame(),ref)
  assert.equal(preview.status,'preview')
  assert.ok(preview.room)
  assert.equal(pickCouchCourse(preview.room,preview.confirmedWalls,[0,1,-1],[0,0,1]).lanes.length,0)
  assert.equal(reader.confirmWall(preview.candidates[0]!.id),true)
  const bound=reader.read(frame(),ref)
  assert.equal(bound.status,'confirmed')
  assert.ok(bound.room)
  const stage=pickCouchCourse(bound.room,bound.confirmedWalls,[0,1,-1],[0,0,1])
  assert.equal(stage.lanes.length,1)
  assert.deepEqual(bound.room.trace([0,.65,1.3],[0,.65,1.9],.09)?.normal,[0,0,-1])
  assert.equal(bound.room.trace([2,.65,1.3],[2,.65,1.9],.09),null)
})

test('pose drift unrelated to lastChangedTime invalidates approval; missing tracking resets the IDs',()=>{
  const reader=new QuestRoomPlaneReader<number,object>()
  const first=reader.read(frame(),ref).candidates[0]!.id
  assert.ok(reader.confirmWall(first))
  const matrix=[...wallMatrix];matrix[14]=1.7
  const drift=reader.read(frame({getPose:()=>({transform:{matrix}})}),ref)
  assert.equal(drift.status,'preview')
  assert.equal(drift.candidates[0]!.id,first)
  assert.deepEqual(drift.confirmedWalls,[])
  assert.ok(reader.confirmWall(first))
  assert.equal(reader.read(frame({getViewerPose:()=>null}),ref).status,'tracking-lost')
  assert.equal(reader.confirmWall(first),false)
  const resumed=reader.read(frame(),ref)
  assert.notEqual(resumed.candidates[0]!.id,first)
  assert.deepEqual(resumed.confirmedWalls,[])
  assert.ok(reader.confirmWall(resumed.candidates[0]!.id))
  assert.equal(reader.read(frame(),{}).status,'preview')
})

test('does not promote doors or convert irregular geometry to a rectangle; handles absent/denied features',()=>{
  const reader=new QuestRoomPlaneReader<number,object>()
  const door={...plane,semanticLabel:'door'}
  assert.deepEqual(reader.read(frame({detectedPlanes:[door]}),ref).candidates,[])
  const bed={...plane,semanticLabel:'bed'}
  assert.deepEqual(reader.read(frame({detectedPlanes:[bed]}),ref).candidates,[])
  const unlabeled={...plane,semanticLabel:null}
  assert.equal(reader.read(frame({detectedPlanes:[unlabeled]}),ref).candidates.length,1)
  const triangle={...plane,polygon:polygon.slice(0,3)}
  const irregular={...plane,polygon:polygon.map((p,i)=>i===1?{...p,z:-.6}:p)}
  assert.equal(reader.read(frame({detectedPlanes:[triangle,irregular]}),ref).status,'no-planes')
  assert.equal(reader.read(frame({detectedPlanes:undefined}),ref).status,'unavailable')
  assert.equal(reader.read({...frame(),get detectedPlanes(){throw new Error('denied')}},ref).status,'unavailable')
})

test('a plane edit requires fresh confirmation even without moving its pose',()=>{
  const reader=new QuestRoomPlaneReader<number,object>()
  const changing={...plane}
  const read=()=>reader.read(frame({detectedPlanes:[changing]}),ref)
  const id=read().candidates[0]!.id
  assert.ok(reader.confirmWall(id))
  changing.lastChangedTime++
  assert.equal(read().status,'preview')
  assert.equal(read().candidates[0]!.id,id)
  assert.deepEqual(read().confirmedWalls,[])
  assert.equal(reader.read(frame({detectedPlanes:[]}),ref).status,'no-planes')
  assert.equal(reader.confirmWall(id),false)
})

test('overlapping doorway revokes an approved bounce wall and leaves a separate clear wall usable',()=>{
  const reader=new QuestRoomPlaneReader<number,object>()
  const door={...plane,planeSpace:2,semanticLabel:'door',polygon:polygon.map(p=>({...p,x:p.x*.25,z:p.z*.83}))}
  const clear={...plane,planeSpace:3}
  const pose=(space:number)=>({transform:{matrix:wallMatrix.map((n,i)=>i===12 && space===3 ? 3.5 : n)}})
  const read=(present:boolean)=>reader.read(frame({getPose:pose,detectedPlanes:present?[plane,door,clear]:[plane,clear]}),ref)
  const [blockedId,clearId]=read(false).candidates.map(c=>c.id)
  assert.ok(reader.confirmWall(blockedId!));assert.ok(reader.confirmWall(clearId!))
  const blocked=read(true)
  assert.deepEqual(blocked.candidates.map(c=>c.id),[clearId])
  assert.deepEqual(blocked.confirmedWalls,[clearId])
  assert.equal(reader.confirmWall(blockedId!),false)
  assert.equal(blocked.room!.trace([0,.65,1.3],[0,.65,1.9],.09),null)
  assert.equal(blocked.room!.traceContact([3.5,.65,1.3],[3.5,.65,1.9],.09)?.surfaceId,clearId)
  const restored=read(false)
  assert.ok(restored.candidates.some(c=>c.id===blockedId))
  assert.deepEqual(restored.confirmedWalls,[clearId],'losing the opening does not silently renew the old confirmation')
})

test('a door at another depth does not reject a clear foreground wall',()=>{
  const reader=new QuestRoomPlaneReader<number,object>()
  const door={...plane,planeSpace:2,semanticLabel:'door'}
  const isolated=reader.read(frame({detectedPlanes:[door,plane],getPose:space=>({transform:{matrix:wallMatrix.map((n,i)=>i===14 && space===2 ? n+1 : n)}})}),ref)
  assert.equal(isolated.candidates.length,1)
  assert.equal(isolated.room!.surfaces[0]?.label,'wall')
})
