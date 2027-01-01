import assert from 'node:assert/strict'
import test from 'node:test'
import { CAT_APPARATUS, openCatPlayground } from './cat-playground.ts'
import { CatPlaygroundEquipment } from './cat-playground-equipment.ts'
import { boardContacts, boardWorld, HIGH_BOARD_HEIGHT, HighDive, nearHighBoard } from './high-dive.ts'
import { parseLevelJson } from './stunt-layout.ts'
const layout=openCatPlayground()
const board=layout.pieces.find(p=>p.kind==='highBoard')!
const contact=boardContacts(board)
const still={x:0,z:0,jump:false,slide:false}
const ready=(hz:number)=>{
  const rig=new HighDive()
  assert.equal(rig.enter(board,[0,0,0]),false)
  assert.ok(rig.enter(board,contact.ladder))
  let max=0
  for(let i=0;i<hz*2;i++)max=Math.max(max,rig.step(1/hz)!.actor.position[1])
  assert.equal(rig.phase,'board')
  assert.equal(max,HIGH_BOARD_HEIGHT)
  return rig
}
test('the serialized board binds ladder, mount, tip and handholds to one turn',()=>{
  const p=parseLevelJson(JSON.stringify(layout)).pieces.find(p=>p.kind==='highBoard')!
  assert.ok(nearHighBoard([p],contact.ladder))
  assert.equal(nearHighBoard([{...p,turn:0}],boardContacts({...p,turn:0}).ladder),undefined)
  const flexed=boardContacts(p,.08)
  assert.ok(contact.tip[2]<contact.mount[2])
  assert.ok(flexed.tip[1]<contact.tip[1])
  const z=flexed.underside.zMax
  assert.ok(Math.abs(flexed.top(z)-flexed.underside.heightAt(z)-.035)<1e-6)
  assert.notEqual(boardWorld(p,[flexed.underside.handX,0,z])[0],p.x)
})
test('a stronger bounce flexes the board farther then returns without leaving it',()=>{
  const analyze=(large:boolean)=>{
    const rig=ready(90)
    assert.ok(rig.bounce(large))
    let flex=0,y=0
    for(let i=0;i<90;i++){
      y=Math.max(y,rig.step(1/90)!.actor.position[1])
      flex=Math.max(flex,rig.flex)
    }
    assert.equal(rig.phase,'board')
    return {y,flex}
  }
  const small=analyze(false), large=analyze(true)
  assert.ok(large.y>small.y+.10)
  assert.ok(large.flex>small.flex)
})
test('the same approach yields a clean dive or flop that becomes steerable swimming',()=>{
  for(const hz of [30,60,90,144])for(const style of ['straight','flop'] as const){
    const rig=ready(hz)
    assert.ok(rig.launch(style))
    let entry
    for(let i=0;i<hz*3 && !entry;i++)entry=rig.step(1/hz)?.entry
    assert.ok(entry)
    assert.equal(entry.outcome,style==='straight'?'clean':'flop')
    assert.ok(Math.abs(entry.position[2]-CAT_APPARATUS.pool.origin[2])<.25)
    const pool=new CatPlaygroundEquipment()
    pool.enterPoolFromDive(entry.position,entry.yaw)
    const initial=pool.step(still,1/hz)!.actor.position
    assert.ok(Math.abs(initial[1]-entry.position[1])<.03)
    assert.ok(pool.step({...still,x:1},1/hz)!.actor.position[0]>initial[0])
    assert.equal(pool.readyToLeave,true)
  }
})
