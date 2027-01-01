import test from 'node:test'
import assert from 'node:assert/strict'
import { boardWorld } from './high-dive.ts'
import { midnightLadderFrame, MIDNIGHT_BEAT_SECONDS, MIDNIGHT_LADDER_CLIP, MIDNIGHT_MEOW_SECONDS, MIDNIGHT_RETREAT_CLIP, MIDNIGHT_WALK_CLIP } from './midnight-ladder.ts'
import type { Piece } from './stunt-layout.ts'

const board:Piece={kind:'ceilingBoard',id:'plumb',x:.81,y:0,z:-.09,turn:2}
const dist=(a:number[],b:number[])=>Math.hypot(...a.map((n,i)=>n-b[i]))
test('ground mark and orthographic profile rotate with the authored ladder',()=>{
  for(const turn of [0,1,2,3]){
    const p={...board,turn}
    const beat=midnightLadderFrame(p,0)!
    assert.ok(Math.abs(dist(beat.position,boardWorld(p,[0,0,-.29]))-.278)<1e-8)
    assert.ok(Math.abs(dist(beat.shot.position,beat.shot.target)-Math.hypot(1.23,.138,.107))<1e-8)
    assert.equal(beat.yaw,turn*Math.PI/2)
    assert.equal(beat.clip,MIDNIGHT_LADDER_CLIP)
  }
})
test('meow occurs with paw held, then Midnight backs clear before retreat and turns away',()=>{
  const meow=midnightLadderFrame(board,MIDNIGHT_MEOW_SECONDS)!
  assert.ok(meow.phase>.54 && meow.phase<.72)
  const start=midnightLadderFrame(board,0)!
  const retreat=midnightLadderFrame(board,2.61)!
  assert.equal(retreat.clip,MIDNIGHT_RETREAT_CLIP)
  assert.ok(Math.abs(dist(start.position,retreat.position)-.09)<1e-8)
  const leave=midnightLadderFrame(board,4.15)!
  assert.equal(leave.clip,MIDNIGHT_WALK_CLIP)
  assert.equal(leave.yaw-start.yaw,Math.PI)
  assert.equal(midnightLadderFrame(board,MIDNIGHT_BEAT_SECONDS),undefined)
  assert.equal(midnightLadderFrame({...board,kind:'highBoard'},1),undefined)
  assert.equal(midnightLadderFrame(board,NaN),undefined)
})
