import assert from 'node:assert/strict'
import test from 'node:test'
import { CAT_APPARATUS } from './cat-playground.ts'
import { CatPlaygroundEquipment, nearCatApparatus } from './cat-playground-equipment.ts'
import type { Input } from './plumber-controller.ts'

const neutral:Input={x:0,z:0,jump:false,slide:false}
test('only a near, on-floor marker can acquire its own apparatus',()=>{
  for (const id of ['trapeze','pole','pool'] as const) {
    const e=new CatPlaygroundEquipment()
    const at=CAT_APPARATUS[id].entry
    assert.equal(nearCatApparatus(at),id)
    assert.equal(e.enter([at[0],.16,at[2]]),false)
    assert.equal(e.enter(at),true)
    assert.equal(e.active,id)
    assert.equal(e.enter(at),false)
    e.reset()
    assert.equal(e.step(neutral,.03),undefined)
  }
})
test('single room transfers land pole and swing safely back on the floor',()=>{
  for (const id of ['pole','trapeze'] as const) {
    const e=new CatPlaygroundEquipment()
    assert.ok(e.enter(CAT_APPARATUS[id].entry))
    for (let i=0;i<50;i++) e.step(neutral,1/60)
    const attached=e.step({...neutral,z:1},1/60)
    assert.ok(attached?.actor.grip)
    assert.equal(attached.actor.motion,id==='pole'?'poleClimb':'trapezeSwing')
    e.step({...neutral,jump:true},1/60)
    let exit:ReturnType<CatPlaygroundEquipment['step']>
    for(let j=0;j<120;j++){exit=e.step(neutral,1/60); if(exit?.exit)break}
    const position=exit?.exit?.position
    assert.ok(position)
    assert.equal(position[1],0)
    assert.ok(Math.abs(position[0])<=1.35 && Math.abs(position[2])<=1.35)
    assert.equal(e.active,undefined)
  }
})
test('the pool dives and climbs back to the same dry entry without reloading',()=>{
  const e=new CatPlaygroundEquipment(), spot=CAT_APPARATUS.pool.entry
  assert.ok(e.enter(spot))
  assert.equal(e.readyToLeave,false)
  for(let i=0;i<20;i++) e.step(neutral,1/60)
  assert.equal(e.step({...neutral,jump:true},1/60)?.actor.motion,'dive')
  assert.equal(e.readyToLeave,true)
  e.leave()
  const during=e.step(neutral,1/60)
  assert.equal(during?.actor.motion,'poleDismount')
  assert.equal(during?.exit,undefined)
  let exit:ReturnType<CatPlaygroundEquipment['step']>
  for(let i=0;i<50;i++){exit=e.step(neutral,1/60);if(exit?.exit)break}
  assert.deepEqual(exit?.exit?.position,spot)
})
