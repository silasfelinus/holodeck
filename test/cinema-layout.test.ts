import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cinemaImageRect,cinemaScreenPose} from '../apps/client/src/cinemaLayout.ts'
test('cinema preserves aspect, crops only on request and bounds zoom',()=>{
  assert.deepEqual(cinemaImageRect(400,400,800,450,'contain',1),{x:175,y:0,width:450,height:450})
  assert.deepEqual(cinemaImageRect(400,400,800,450,'cover',1),{x:0,y:-175,width:800,height:800})
  assert.deepEqual(cinemaImageRect(800,450,800,450,'contain',2),{x:-400,y:-225,width:1600,height:900})
  assert.equal(cinemaImageRect(0,400,800,450,'contain',1),undefined)
  assert.equal(cinemaImageRect(400,400,800,450,'contain',3),undefined)
})
test('screen follows room-relative speaker placement',()=>{
  assert.deepEqual(cinemaScreenPose({position:[0,1.6,0],rotation:[0,0,0,1]}),{position:[0,1.6,-4],rotation:[0,0,0,1]})
})
