import test from 'node:test'
import assert from 'node:assert/strict'
import { BandPlate } from './band-plate.ts'

test('cough, bait and footsteps precede contact; only contact powers the band',()=>{
  for (const hz of [30,60,90,144]) {
    const plate=new BandPlate(), phases=new Set()
    plate.start()
    for(let i=0;i<hz*4;i++){ plate.step(1/hz); phases.add(plate.phase) }
    assert.deepEqual([...phases],['silent','cough','lure','follow','on'])
    plate.knockOff()
    assert.equal(plate.phase,'off')
    plate.step(.05)
    assert.equal(plate.phase,'off')
    plate.start()
    assert.equal(plate.phase,'silent')
    plate.reset()
    for(let i=0;i<100;i++)plate.step(.05)
    assert.equal(plate.phase,'silent')
  }
})
