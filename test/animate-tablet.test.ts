import assert from 'node:assert/strict'
import test from 'node:test'
import { ANIMATE_CLIPS, TabletAnimation } from '../apps/client/src/animateTablet.ts'
import { tabletTabs, tabOf } from '../apps/client/src/toolkitState.ts'
import { DEBBIE_FLOOR_CLIPS } from '../packages/hidden-worlds/debbie-motion.ts'

test('Animate is shared on both tablet variants and only offers real pinned clips',()=>{
  assert.equal(tabOf('animate'),'animate')
  for(const admin of [false,true])assert.equal(tabletTabs(admin).filter(([id])=>id==='animate').length,1)
  assert.ok(ANIMATE_CLIPS.every(name=>DEBBIE_FLOOR_CLIPS.includes(name)))
  const animate=new TabletAnimation()
  assert.ok(animate.buttons(false).every(b=>b.disabled))
  assert.equal(animate.hit(45,300,true),undefined)
  assert.equal(animate.hit(45,222,true),'actor')
  animate.select('actor')
  assert.equal(animate.hit(500,300,true),'Walk')
  assert.equal(animate.hit(520,380,true),undefined)
})
test('Preview is one pass, loop is bounded, and selecting/resetting clears prior playback',()=>{
  const animate=new TabletAnimation()
  assert.equal(animate.start('preview',1),false)
  animate.select('actor')
  animate.select('Walk')
  assert.equal(animate.start('preview',Infinity),false)
  assert.equal(animate.start('preview',.1),true)
  assert.deepEqual(animate.sample(.05),{clip:'Walk',phase:0})
  assert.deepEqual(animate.sample(100),{clip:'Walk',phase:.5})
  assert.equal(animate.sample(.05),undefined)
  assert.equal(animate.mode,undefined)
  assert.equal(animate.start('loop',.1),true)
  for(let t=0;t<32;t++) assert.ok(animate.sample(.05)!.phase<1)
  assert.equal(animate.select('Idle'),true)
  assert.equal(animate.mode,undefined)
  assert.equal(animate.start('loop',1),true)
  assert.equal(animate.reset(),true)
  assert.equal(animate.actor,false)
  assert.equal(animate.mode,undefined)
})
