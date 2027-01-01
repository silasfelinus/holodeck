import test from 'node:test'
import assert from 'node:assert/strict'
import { stageFollowShot,stageFeedDue,STAGE_FEED_INTERVAL_MS } from './stage-follow-camera.ts'

test('only camera target catches up with a bounded delay',()=>{
  const start=stageFollowShot(undefined,[0,0,0],0)!
  const subject:[number,number,number]=[.35,.2,.3]
  const moved=stageFollowShot(start,subject,1/60)!
  const center=[subject[0],subject[1]+.26,subject[2]]
  const error=Math.hypot(...center.map((x,i)=>x-moved.target[i]!))
  assert.ok(error>0&&error<=.1400001)
  assert.deepEqual(subject,[.35,.2,.3])
  assert.deepEqual(start.target,[0,.26,0])
  let settled=moved
  for(let i=0;i<35;i++)settled=stageFollowShot(settled,subject,1/60)!
  assert.ok(Math.hypot(...center.map((x,i)=>x-settled.target[i]!))<.001)
})
test('rehearsal jumps reset a stale shot and framebuffer rate cannot chase display rate',()=>{
  const shot=stageFollowShot(undefined,[0,0,0],0)!
  assert.deepEqual(stageFollowShot(shot,[3,0,0],0)?.target,[3,.26,0])
  assert.equal(stageFollowShot(shot,[Infinity,0,0],0),undefined)
  assert.equal(stageFeedDue(10,-Infinity),true)
  assert.equal(stageFeedDue(10+STAGE_FEED_INTERVAL_MS-1,10),false)
  assert.equal(stageFeedDue(10+STAGE_FEED_INTERVAL_MS,10),true)
  assert.equal(stageFeedDue(NaN,10),false)
})