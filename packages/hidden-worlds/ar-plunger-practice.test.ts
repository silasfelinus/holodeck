import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ArPlungerPractice } from './ar-plunger-practice.ts'
import { ArToyWorld } from './ar-toy-world.ts'
import { PlungerPop } from './plunger-pop.ts'
import { createRoomModel } from './room-model.ts'

const view = { eye: [0,3.4,0] as [number,number,number], face:[0,0,1] as [number,number,number] }
const wall = createRoomModel({ planes: [{ id:'approved',label:'wall',center:[0,3.4,2],
  normal:[0,0,-1],width:1,height:1 }] }).surfaces[0]!
const sweep = (g: ArPlungerPractice) => Array.from({length:27},()=>g.step(.05)).flat()

test('AR practice is scoreless, puts a distinct panel at tracked eye height, and caps and clears shots', () => {
  const world = new ArToyWorld(), g = new ArPlungerPractice(world)
  assert.equal(g.equip(view),false)
  world.track(2)
  assert.ok(g.equip(view))
  assert.equal(g.snapshot().panel?.label,'Virtual practice panel')
  assert.deepEqual(g.snapshot().panel?.center,[0,3.4,2.65])
  for(let i=0;i<25;i++) assert.ok(g.shoot(view.eye,view.face))
  assert.equal(g.snapshot().shots.length,20)
  const hits=sweep(g)
  assert.equal(hits.length,20)
  assert.ok(hits.every(x=>x.kind==='stick' && x.surfaceKind==='virtual-panel'))
  g.clearShots()
  assert.equal(g.snapshot().shots.length,0)
  assert.ok(g.snapshot().active)
  g.drop()
  assert.equal(g.snapshot().active,false)
})

test('uses only the finite, current confirmed wall and clears recalled wall contacts', () => {
  const world = new ArToyWorld(), g = new ArPlungerPractice(world)
  world.track(2,wall)
  assert.ok(g.equip(view))
  assert.equal(g.snapshot().panel,null)
  assert.ok(g.shoot(view.eye,view.face))
  assert.ok(g.shoot([.8,3.4,0],view.face))
  const hits=sweep(g)
  assert.equal(hits.length,1)
  assert.ok(hits[0]?.kind==='stick' && hits[0].surfaceKind==='confirmed-wall')
  assert.deepEqual(g.snapshot().shots[0]?.at,[0,3.4,2])
  world.track(2)
  assert.equal(g.snapshot().shots.length,0)
  assert.ok(g.snapshot().panel)
  world.track(undefined)
  assert.equal(g.snapshot().active,false)
  assert.equal(g.shoot(view.eye,view.face),null)
})

test('the standalone carnival rehearsal still generates its scored targets', () => {
  const game = new PlungerPop()
  assert.ok(game.equip(view))
  assert.ok(game.snapshot().targets.length > 0)
})

test('opt-in practice targets see only motion before real wall contact and in stage coordinates', () => {
  const world = new ArToyWorld(), g = new ArPlungerPractice(world)
  world.track(2,wall)
  assert.ok(g.equip(view))
  assert.ok(g.shoot(view.eye,view.face))
  const observed: number[] = []
  for (let i=0;i<27;i++) g.step(.05, (start,end,radius)=>{
    assert.equal(start[1],3.4)
    assert.ok(end[2]<2-radius)
    observed.push(end[2])
  })
  assert.ok(observed.length>0)
  assert.equal(g.snapshot().shots[0]?.stuck?.kind,'confirmed-wall')
})
