import test from 'node:test'
import assert from 'node:assert/strict'
import { MagicDeck, GIFTS, HAT_OPENING, reachesHat, MAGIC_TOYS } from '../packages/toys/magicProps.ts'
import { ITEMS, shelfOf } from '../packages/toys/items.ts'
import { shape, PICTURED } from '../packages/toys/shapes.ts'
import { chances } from '../packages/toys/world.ts'

test('top hat surprises are randomized, complete in each round and never immediately repeat',()=>{
  const deck=new MagicDeck(chances(2027))
  const a=Array.from({length:24},()=>deck.draw())
  for(let i=0;i<a.length;i+=3) assert.deepEqual(new Set(a.slice(i,i+3)),new Set(GIFTS))
  a.slice(1).forEach((gift,i)=>assert.notEqual(gift,a[i]))
  assert.ok(new Set(Array.from({length:8},(_,i)=>a.slice(i*3,i*3+3).join(':'))).size>1)
})
test('hat only accepts a nearby hand through the opening, not across the room or through its base',()=>{
  const [x,y,z]=HAT_OPENING
  assert.ok(reachesHat([x+.03,y+.03,z-.04]))
  assert.ok(!reachesHat([x,y-.09,z]))
  assert.ok(!reachesHat([x+.12,y,z]))
  assert.ok(!reachesHat([x,y+.15,z]))
  assert.ok(!reachesHat([x,NaN,z]))
})
test('both toys have original illustrated shapes and no weapons, boards or charged attacks',()=>{
  assert.ok(MAGIC_TOYS.every(id=>shelfOf('toys',true).includes(id)))
  for(const id of MAGIC_TOYS){
    assert.ok(ITEMS[id].plain)
    assert.equal(ITEMS[id].weapon,false)
    assert.equal(ITEMS[id].board,null)
    assert.equal(PICTURED[id]?.[0]?.shape,id)
  }
  for(const id of [...MAGIC_TOYS,...GIFTS]){
    const mesh=shape(id)
    assert.ok(mesh.indices.length>0)
    assert.ok(mesh.positions.every(Number.isFinite))
  }
})
