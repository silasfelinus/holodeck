import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTarotRoom, createTarotFixture } from '../packages/scene-protocol/tarot-room.ts'
import { createPrivateNavigation } from '../packages/scene-protocol/private-navigation.ts'
const room='00000000-0000-4000-8000-000000000080'
test('private table and authored inspection geometry use validated clearance and reach',()=>{
  const l=buildTarotRoom(room),nav=createPrivateNavigation(l.manifestation)
  assert.equal(l.manifestation.scene.objects.length,0)
  for(const a of l.manifestation.anchors)assert.equal(nav.canStep(a.pose.position,a.pose.position),true)
  assert.equal(nav.canStep([0,0,-1.1],[0,0,-.95]),true)
  assert.equal(nav.canStep([0,0,-.95],[0,0,-.75]),false)
  for(const c of l.cards){
    assert.ok(Math.hypot(c.position[0]-l.seatedEye[0],c.position[2]-l.seatedEye[2])<1)
  }
})
test('only revealed synthetic faces expose glyph and orientation; blur resets all',()=>{
  const f=createTarotFixture()
  assert.ok(f.snapshot().cards.every(c=>c.face==='back'&&!('glyph' in c)&&!('reversed' in c)))
  assert.equal(f.acquire('keyboard'),true)
  assert.equal(f.acquire('controller'),false)
  assert.equal(f.input('keyboard','inspect'),false)
  assert.equal(f.input('keyboard','next'),true)
  assert.equal(f.input('keyboard','reveal'),true)
  assert.deepEqual(f.snapshot().cards[1],{id:'fixture-2',face:'front',glyph:'sun',reversed:true})
  assert.equal(f.input('keyboard','inspect'),true)
  f.release()
  assert.equal(f.snapshot().focus,null)
  assert.equal(f.snapshot().inspecting,false)
  assert.ok(f.snapshot().cards.every(c=>c.face==='back'))
})
test('controller parity, reduced motion and source loss conceal the spread',()=>{
  const f=createTarotFixture(true)
  assert.equal(f.snapshot().animate,false)
  assert.equal(f.snapshot().cameraMotion,false)
  assert.equal(f.acquire('controller'),true)
  assert.equal(f.input('controller','reveal'),true)
  assert.equal(f.snapshot().cards[0]?.face,'front')
  f.setAvailable(false)
  assert.equal(f.snapshot().focus,null)
  assert.ok(f.snapshot().cards.every(c=>c.face==='back'))
  assert.equal(f.acquire('touch'),false)
  f.setAvailable(true)
  assert.ok(f.snapshot().cards.every(c=>c.face==='back'))
  assert.equal(f.acquire('touch'),true)
  assert.equal(f.input('touch','next'),true)
  assert.equal(f.input('touch','back'),true)
  f.reset()
  assert.equal(f.snapshot().selected,'fixture-1')
})
