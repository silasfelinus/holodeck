import test from 'node:test'
import assert from 'node:assert/strict'
import { boundPose, poseAt, readPoseSequences } from './familiar-poses.ts'

test('a wave interpolates independently from the rest of the rig without mutating keys',()=>{
  const frames=[{time:0,pose:{RightArm:[0,0,0]}},{time:2,pose:{RightArm:[80,0,-60],RightHand:[0,30,0]}}]
  const saved=JSON.stringify(frames)
  const mid=poseAt(frames as Parameters<typeof poseAt>[0],1)
  assert.deepEqual(mid.RightArm,[40,0,-30])
  assert.deepEqual(mid.RightHand,[0,15,0])
  assert.deepEqual(mid.LeftHand,[0,0,0])
  mid.RightArm![0]=99
  assert.equal(JSON.stringify(frames),saved)
})
test('only validated local clips load and the full set of joints remains bounded',()=>{
  const frames=[{time:0,pose:{}},{time:1,pose:{RightArm:[400,-400,400],LeftLeg:[-400,400,400]}}]
  const stored=readPoseSequences(JSON.stringify({version:1,sequences:[
    {name:'MY WAVE',loop:true,frames},
    {name:'drop this clip',loop:true,frames:[frames[1],frames[0]]},
  ]}))
  assert.equal(stored.length,1)
  assert.deepEqual(stored[0].frames[1].pose.RightArm,[160,-70,100])
  assert.deepEqual(stored[0].frames[1].pose.LeftLeg,[-135,8,8])
  assert.deepEqual(boundPose('Head',[NaN,Infinity,-85]),[0,0,-40])
  assert.deepEqual(readPoseSequences('{'),[])
})