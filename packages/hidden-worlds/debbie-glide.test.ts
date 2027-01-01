import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GLIDE,GLIDE_MODES } from './debbie-glide.ts'
import { PlumberController } from './plumber-controller.ts'
import type { Input } from './plumber-controller.ts'
import { createRoomModel } from './room-model.ts'
import { stuntRoomWalls } from './stunt-presets.ts'

const relax: Input={x:0,z:0,jump:false,slide:false}
const drop = () => {
  const actor=new PlumberController()
  actor.position=[0,.9,0]; actor.yaw=0
  return actor
}

test('all three gliders slow an existing fall, with distinct sink and forward glide',()=>{
  const results=GLIDE_MODES.map(gear=>{
    const controller=drop()
    const first=controller.step({...relax,glide:gear},.025)
    assert.equal(first.motion,GLIDE[gear].motion)
    assert.equal(first.glide,gear)
    let actor=first
    for(let i=0;i<15;i++) actor=controller.step(relax,.025)
    return actor.position
  })
  const [squirrel,umbrella,chute]=results
  assert.ok(squirrel[1]<umbrella[1] && umbrella[1]<chute[1])
  assert.ok(squirrel[2]>.22)
  assert.equal(umbrella[2],0); assert.equal(chute[2],0)
  const plain=drop()
  for(let i=0;i<16;i++) plain.step(relax,.025)
  assert.ok(plain.position[1]<squirrel[1])
  assert.equal(plain.motion,'fall')
})

test('gear steers, never deploys on the floor, toggles off, and leaves aerial turns usable',()=>{
  const controller=new PlumberController()
  assert.equal(controller.step({...relax,glide:'umbrella'},.016).glide,undefined)
  controller.step(relax,.016)
  controller.position=[0,.9,0]
  assert.equal(controller.step({...relax,glide:'umbrella'},.016).glide,'umbrella')
  for(let i=0;i<12;i++) controller.step({...relax,x:1},.025)
  assert.ok(controller.position[0]>.07)
  assert.equal(controller.step({...relax,glide:'umbrella'},.025).glide,undefined)
  assert.equal(controller.step({...relax,airTurn:-1},.025).motion,'airTurn')
  controller.reset()
  assert.deepEqual(controller.step(relax,.025).position,[0,0,0])
})

test('landing, wall contacts and a charged cannon do not keep deployed gear',()=>{
  const open=drop()
  open.step({...relax,glide:'parachute'},.025)
  let landed
  for(let i=0;i<200;i++) landed=open.step(relax,.025)
  assert.equal(landed?.glide,undefined)
  assert.equal(landed?.position[1],0)
  const wall=new PlumberController(createRoomModel({planes:stuntRoomWalls()}))
  wall.position=[1.28,.4,0]; wall.yaw=Math.PI/2
  wall.step({...relax,glide:'squirrel',x:1},.025)
  let contact=false
  for(let i=0;i<30;i++) {
    const actor=wall.step({...relax,x:1},.025)
    if(actor.cues?.includes('wallContact')) { assert.equal(actor.glide,undefined); contact=true; break }
  }
  assert.ok(contact)
  const cannon=new PlumberController()
  assert.ok(cannon.enterCannon([0,.14,0],0)); assert.ok(cannon.launchCannon())
  for(let i=0;i<14;i++) assert.equal(cannon.step({...relax,glide:'squirrel'},.04).glide,undefined)
})
