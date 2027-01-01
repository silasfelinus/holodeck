import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamiliarMotion } from './familiar-motion.ts'
import type { V3 } from './plumber-motion.ts'

const floor=(x:number,z:number):V3=>[x,0,z]
const player={position:[0,0,0] as V3,yaw:0,place:'hub'}
test('one Debbie follows the player between places and disables instantly',()=>{
  const d=new FamiliarMotion()
  d.setMode('follow')
  const first=d.advance(player,floor,.05)!
  assert.equal(first.motion,'idle')
  const stepped={...player,position:[-2,0,-1] as V3}
  assert.equal(d.advance(stepped,floor,.05)?.motion,'run')
  const moved=d.advance({...player,place:'cat',position:[100,0,100]},floor,.05)!
  assert.ok(moved.position[0]>100)
  d.setMode('off')
  assert.equal(d.advance(player,floor,.05),null)
})
test('manual controls suspend follow, stop on obstacles, and return without respawn',()=>{
  const d=new FamiliarMotion()
  d.setMode('follow')
  const first=d.advance(player,floor,.05)!.position
  d.setMode('manual')
  assert.equal(d.command('left',player,()=>null),false)
  assert.equal(d.advance(player,floor,.05)?.motion,'idle')
  assert.ok(d.command('left',player,floor))
  const moved=d.advance(player,floor,.05)!
  assert.ok(moved.position[0]<first[0])
  d.setMode('follow')
  assert.deepEqual(d.advance(player,floor,.05)?.position,moved.position)
})
