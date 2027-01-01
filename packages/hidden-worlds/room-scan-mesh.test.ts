import assert from 'node:assert/strict'
import { test } from 'node:test'
import { captureQuestRoom, locatedRoomMeshes, roomMeshPreview } from './room-scan-mesh.ts'
import { readRoomScan, type ScanFrame } from './room-scan-preview.ts'

const mesh=(x=0)=>({meshSpace:x,vertices:new Float32Array([0,0,0,4,0,0,0,0,6]), indices:new Uint32Array([0,1,2]),semanticLabel:'floor'})
const fixture=(meshes: Iterable<unknown>, located=true): ScanFrame<number,object> => ({
  detectedMeshes:meshes, getPose:x=>located?{transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,x,0,2,1]}}:null,
})

test('saves more than 48 located chunks without any planes, in room meters rather than play bounds',()=>{
  const f=fixture(Array.from({length:55},(_,i)=>mesh(i/10)))
  const sample=readRoomScan(f,{}), located=locatedRoomMeshes(f,{})
  const c=captureQuestRoom(sample,located)!
  assert.equal(c.coverage.meshesReported,55)
  assert.equal(c.coverage.meshesSaved,55)
  assert.equal(c.coverage.planesSaved,0)
  assert.deepEqual(c.coverage.observedSizeM,[9.4,0,6])
  assert.equal(c.coverage.truncated,false)
  const data=JSON.parse(c.json)
  assert.equal(data.playBoundaryUsed,false)
  assert.deepEqual(data.meshes[0],{label:'floor',vertices:[0,0,2,4,0,2,0,0,8],indices:[0,1,2]})
  assert.ok(roomMeshPreview(located.chunks).length>0)
})
test('rejects unlocated and malformed geometry without leaking the scene label',()=>{
  const invalid={...mesh(),indices:new Uint32Array([0,1,777])}
  for(const f of [fixture([{}]), fixture([invalid]), fixture([mesh()],false)]) {
    assert.equal(captureQuestRoom(readRoomScan(f,{}),locatedRoomMeshes(f,{})),undefined)
  }
  const f=fixture([{...mesh(),semanticLabel:'private custom name'},invalid])
  const c=captureQuestRoom(readRoomScan(f,{}),locatedRoomMeshes(f,{}))!
  assert.equal(c.coverage.truncated,true)
  assert.equal(c.coverage.meshesSaved,1)
  assert.ok(!c.json.includes('private custom name'))
})
test('oversized triangulation is sampled within the export budget while retaining multiple chunks',()=>{
  const many=new Uint32Array(150_000)
  for(let i=0;i<many.length;i++)many[i]=i%3
  const f=fixture([{...mesh(),indices:many},{...mesh(1),indices:many}])
  const c=captureQuestRoom(readRoomScan(f,{}),locatedRoomMeshes(f,{}))!
  assert.ok(c.coverage.trianglesSaved<=48_000)
  assert.equal(c.coverage.truncated,true)
  assert.equal(c.coverage.meshesSaved,2)
})
