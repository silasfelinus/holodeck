import test from 'node:test'
import assert from 'node:assert/strict'
import { CAT_APPARATUS, CAT_PLAYGROUND_ID, openCatPlayground, CAT_FLOOR_BRANCHES } from './cat-playground.ts'
import { PlumberController } from './plumber-controller.ts'
import { createRoomModel } from './room-model.ts'
import { courseSurface, parseLevelJson } from './stunt-layout.ts'
import { stuntRoomWalls } from './stunt-presets.ts'

const still={x:0,z:0,jump:false,slide:false}
const open=()=>{
  const layout=openCatPlayground()
  const support=(x:number,z:number,y=2)=>courseSurface(layout.pieces,x,z,y)
  const actor=new PlumberController(createRoomModel({planes:stuntRoomWalls()}),support)
  return {layout,support,actor}
}

test('Cat Room layout owns its pieces, round-trips and has walkable floor between entries',()=>{
  const {layout,support}=open()
  assert.equal(CAT_PLAYGROUND_ID,'cat-room-playground')
  assert.deepEqual(parseLevelJson(JSON.stringify(layout)),layout)
  assert.notEqual(openCatPlayground().pieces,layout.pieces)
  const cell=(n:number)=>Math.round(n*20)
  const start=[cell(layout.start![0]),cell(layout.start![1])]
  const queue=[start], seen=new Set([start.join(',')])
  for(let i=0;i<queue.length;i++){
    const [x,z]=queue[i]
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx=x+dx,nz=z+dz,key=[nx,nz].join(',')
      if(Math.abs(nx)>27 || Math.abs(nz)>27 || seen.has(key) || support(nx/20,nz/20).height>.02)continue
      // The pole/rig are free-standing; the pool footprint is not a walking route.
      const [poolX,,poolZ]=CAT_APPARATUS.pool.origin
      if(Math.abs(nx/20-poolX)<1.04*CAT_APPARATUS.pool.scale &&
        Math.abs(nz/20-poolZ)<.89*CAT_APPARATUS.pool.scale)continue
      seen.add(key)
      queue.push([nx,nz])
    }
  }
  for(const [key,{entry,origin}] of Object.entries(CAT_APPARATUS)){
    assert.equal(support(origin[0],origin[2]).height,0,key+' prop center is free')
    assert.ok(seen.has([cell(entry[0]),cell(entry[2])].join(',')),key+' entry is accessible')
  }
  for(const [x,z] of [[-.74,.22],[-.49,-.68],[.32,-.28],[-.55,1.19]])
    assert.ok(seen.has([cell(x),cell(z)].join(',')), 'open side route '+[x,z])
})

test('the cannon clears the room and reaches the crash pad consistently',()=>{
  for(const hz of [30,60,90,144]){
    const {actor,layout}=open()
    const cannon=layout.pieces.find(p=>p.kind==='cannon')!
    actor.position=[layout.start![0],0,layout.start![1]]
    assert.ok(actor.enterCannon([cannon.x,cannon.y+.14,cannon.z],cannon.turn*Math.PI/2))
    assert.ok(actor.launchCannon())
    let hits=0
    for(let i=0;i<hz*2;i++){
      const step=actor.step(still,1/hz)
      if(step.cues?.includes('crashPad'))hits++
      assert.ok(!step.cues?.includes('wallContact'))
    }
    assert.equal(hits,1)
    assert.equal(actor.position[1],.1)
  }
})

test('ramp connects to loft; spring mat rebounds and the rope balances with the real controller',()=>{
  const {actor,layout}=open()
  const ramp=layout.pieces.find(p=>p.kind==='ramp')!
  const spring=layout.pieces.find(p=>p.kind==='spring')!
  const rope=layout.pieces.find(p=>p.kind==='rope')!
  actor.position=[ramp.x,0,ramp.z-.50]
  for(let i=0;i<74;i++)actor.step({...still,z:1},1/60)
  assert.ok(actor.position[1]>=.26,'climbed onto loft')

  actor.reset()
  actor.position=[spring.x,0,spring.z]
  actor.step({...still,jump:true},1/60)
  let reached=false, roseAfterContact=false
  for(let i=0;i<80;i++){
    const y=actor.step(still,1/60).position[1]
    reached ||= y===.1
    roseAfterContact ||= reached && y>.45
  }
  assert.ok(reached && roseAfterContact)

  actor.reset()
  actor.position=[rope.x,0,rope.z]
  actor.step({...still,jump:true},1/60)
  let onRope=false
  for(let i=0;i<80;i++)onRope = actor.step(still,1/60).motion==='ropeIdle' || onRope
  assert.ok(onRope)
  const x=actor.position[0]
  for(let i=0;i<25;i++)actor.step({...still,x:1},1/60)
  assert.ok(actor.position[0]>x)
  assert.equal(actor.motion,'ropeBalance')
  assert.equal(actor.position[1],.24)
})


test('the balance branch lands on its east crash pad without filling the pool-side lane',()=>{
  const {layout,support,actor}=open()
  const rope=layout.pieces.find(piece=>piece.id==='cat-balance-rope')!
  const pad=layout.pieces.find(piece=>piece.id==='cat-rope-pad')!
  const [x,z]=CAT_FLOOR_BRANCHES.find(branch=>branch.id==='balance')!.points.at(-1)!
  assert.deepEqual([pad.x,pad.z],[x,z])
  assert.equal(support(x,z).contact,'crash')
  assert.equal(support(.35,-.69).height,0)
  actor.position=[rope.x,0,rope.z]
  actor.step({...still,jump:true},1/60)
  for(let i=0;i<75;i++)actor.step(still,1/60)
  assert.equal(actor.motion,'ropeIdle')
  let landing=false
  for(let i=0;i<145;i++){
    const f=actor.step(i<110?{...still,x:1}:still,1/60)
    landing ||= f.cues?.includes('crashPad')??false
  }
  assert.ok(landing,'stepping off the east end catches the marked pad')
})
