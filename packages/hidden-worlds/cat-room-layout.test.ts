import test from 'node:test'
import assert from 'node:assert/strict'
import { CAT_ROOM, CAT_ARRIVAL } from './cat-room-starter.ts'
import { CAT_WALLS, catBoxContains, decodeCatLayout, encodeCatLayout, validCatBox, type CatBox } from './cat-room-layout.ts'
const box:CatBox={x:0,y:0,z:0,width:1.2,height:.6,depth:.3,solid:true}
test('rectangular dimensions, location and open/solid labels round trip',()=>{
  const mixed=[box,{...box,y:.8,solid:false},{...box,width:2,depth:.4}]
  const walls={...CAT_WALLS,right:3.5,front:-3.2,ceiling:3.05}
  assert.deepEqual(decodeCatLayout(encodeCatLayout(mixed,walls)),{walls,boxes:mixed})
  assert.deepEqual(decodeCatLayout(null),{walls:CAT_WALLS,boxes:[]})
  assert.deepEqual(decodeCatLayout(JSON.stringify({version:1,boxes:mixed})),{walls:CAT_WALLS,boxes:mixed})
})
test('invalid or excessive saved piece data cannot replace a local room',()=>{
  for(const data of ['junk','{"version":2,"boxes":[]}',encodeCatLayout(Array(33).fill(box)),
    encodeCatLayout([{...box,y:3}]),encodeCatLayout([{...box,x:4}]),encodeCatLayout([{...box,height:-1}])])
    assert.equal(decodeCatLayout(data),null)
})
test('open labels can mark the entrance but solid boxes cannot block spawn',()=>{
  const [x,,z]=CAT_ARRIVAL.position
  const atEntry={...box,x,z:z-CAT_ROOM.center[2]}
  assert.equal(validCatBox(atEntry),false)
  assert.equal(validCatBox({...atEntry,solid:false}),true)
  assert.equal(catBoxContains(box,0,0,0,.3,1.7),true)
  assert.equal(catBoxContains(box,0,0,1,.3,1.7),false)
})

test('an expanded wall admits a piece outside the default footprint; lowering the ceiling cannot clip it',()=>{
  const tall={...box,x:3.4,height:2.7}
  assert.equal(validCatBox(tall),false)
  assert.equal(validCatBox(tall,{...CAT_WALLS,right:4.2,ceiling:2.9}),true)
  assert.equal(decodeCatLayout(encodeCatLayout([tall],{...CAT_WALLS,right:4.2})),null)
  assert.equal(decodeCatLayout(encodeCatLayout([],{...CAT_WALLS,front:-1})),null)
})
