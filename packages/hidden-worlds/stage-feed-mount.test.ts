import test from 'node:test'
import assert from 'node:assert/strict'
import { CAT_STAGE_CEILING, openCatPlayground } from './cat-playground.ts'
import { PIECES } from './stunt-layout.ts'
import { STAGE_FEED_CEILING_GAP, STAGE_FEED_FRAME, STAGE_FEED_GAP, stageFeedMount } from './stage-feed-mount.ts'

test('Cat Room high dive clears the highest equipment and original low mount without ceiling clipping',()=>{
  const pieces=openCatPlayground().pieces, top=Math.max(...pieces.map(p=>p.y+PIECES[p.kind].size[1]))
  const low=stageFeedMount(1.5), high=stageFeedMount(1.5,{equipmentTop:top,ceiling:CAT_STAGE_CEILING,boardX:.81})
  assert.ok(low.center[1]+STAGE_FEED_FRAME.height/2 < top)
  const half=high.scale*STAGE_FEED_FRAME.height/2
  assert.ok(high.center[1]-half>=top+STAGE_FEED_GAP-1e-9)
  assert.ok(high.center[1]+half<=CAT_STAGE_CEILING-STAGE_FEED_CEILING_GAP+1e-9)
  assert.ok(high.clear && high.high && high.center[2]<1.5)
  assert.equal(high.yaw,0)
})

test('a cramped imported layout uses the opposite high side bay instead of clipping or shrinking illegibly',()=>{
  for(const boardX of [-.8,.8]){
    const high=stageFeedMount(1.5,{equipmentTop:2.70,ceiling:CAT_STAGE_CEILING,boardX})
    assert.equal(high.clear,false)
    assert.ok(high.center[0]*boardX<0)
    assert.equal(high.scale,.50)
    assert.ok(high.center[1]+high.scale*STAGE_FEED_FRAME.height/2<CAT_STAGE_CEILING)
  }
})

test('beside a tall obstacle machine the screen hangs level with its top, inside the room',()=>{
  const {center:[x,y],scale}=stageFeedMount(1.5,{equipmentTop:2,ceiling:CAT_STAGE_CEILING,boardX:0,beside:true})
  assert.ok(Math.abs(y+STAGE_FEED_FRAME.height*scale/2-2)<1e-9)
  assert.ok(x+STAGE_FEED_FRAME.width*scale/2<=1.5 && x-STAGE_FEED_FRAME.width*scale/2>.5)
})
