import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeQuestOutlineCapture, readRoomScan, type ScanFrame } from './room-scan-preview.ts'

const polygon=[{x:0,y:0,z:0},{x:2,y:0,z:0},{x:0,y:0,z:1}]
const ref={}
const fixture=(extra:Partial<ScanFrame<number,object>>={})=>({
  detectedPlanes:[{planeSpace:1,polygon,semanticLabel:'wall'}],
  getPose:()=>({transform:{matrix:[1,0,0,0,0,0,-1,0,0,1,0,0,3,2,4,1]}}),
  ...extra,
})

test('the visible room outlines use actual vertices and positions, not guessed rectangles',()=>{
  const report=readRoomScan(fixture({detectedMeshes:[{},{}]}),ref)
  assert.equal(report.planes,1)
  assert.equal(report.meshes,2)
  assert.deepEqual(report.outlines,[{label:'wall',vertices:[[3,2,4],[5,2,4],[3,3,4]]}])
})

test('unavailable, empty and unlocated planes are distinct; malformed geometry is not drawn',()=>{
  assert.deepEqual(readRoomScan(fixture({detectedPlanes:undefined}),ref),{planes:'unavailable',meshes:'unavailable',outlines:[],truncated:false})
  assert.equal(readRoomScan(fixture({detectedPlanes:[]}),ref).planes,0)
  assert.deepEqual(readRoomScan(fixture({getPose:()=>null}),ref).outlines,[])
  assert.deepEqual(readRoomScan(fixture({detectedPlanes:[{planeSpace:2,polygon:[...polygon,{x:NaN,y:0,z:0}]}]}),ref).outlines,[])
})

test('large captures are bounded without interpreting mesh geometry or private labels',()=>{
  const planes=Array.from({length:80},(_,i)=>({planeSpace:i,polygon,semanticLabel:'private custom label'}))
  const report=readRoomScan(fixture({detectedPlanes:planes,detectedMeshes:Array(80).fill({})}),ref)
  assert.equal(report.planes,48)
  assert.equal(report.meshes,80)
  assert.equal(report.truncated,true)
  assert.equal(report.outlines[0]?.label,'unlabeled')
})

test('local export is metric, unregistered and never includes mesh data or arbitrary labels',()=>{
  assert.equal(encodeQuestOutlineCapture(readRoomScan(fixture({detectedPlanes:[]}),ref)), undefined)
  const sample=readRoomScan(fixture({detectedMeshes:[{photo:'not retained'}]}),ref)
  const data=encodeQuestOutlineCapture(sample)!
  const result=JSON.parse(data)
  assert.equal(result.units,'meters')
  assert.equal(result.referenceSpace,'local-floor')
  assert.equal(result.registered,false)
  assert.equal(result.coverage.meshesReported,1)
  assert.deepEqual(result.planes,[{label:'wall',vertices:[[3,2,4],[5,2,4],[3,3,4]]}])
  assert.ok(!data.includes('not retained'))
})
