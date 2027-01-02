import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CARD_TABLE,CARD_TABLE_NINE,CARD_TABLE_PARK,cardTableWorld,findCardTable,tablePoint} from './card-table.ts'
import type {World} from './world.ts'
const floor:World={under:(_x,_z,y)=>y>=0 ? 0 : -Infinity,trace:()=>null}
test('places in reach facing the player and only on level finite support',()=>{
 const p=findCardTable(floor,[3,1.2,4],0,Math.PI/2)
 assert.ok(p); assert.deepEqual(tablePoint(p,0,0),[3.84,.74,4])
 assert.equal(findCardTable({...floor,under:()=>-Infinity},[3,1.2,4],0,0),null)
 assert.equal(findCardTable({...floor,under:x=>x>3 ?.25:0},[3,1.2,4],0,0),null)
 assert.equal(findCardTable({...floor,trace:()=>({at:.1,point:[3,.74,4],normal:[0,0,-1]})},[3,1.2,4],0,0),null)
})
test('rotated tabletop catches downward card traces without replacing real surfaces',()=>{
 const p={at:[3,0,4] as [number,number,number],yaw:Math.PI/2}
 const world=cardTableWorld(floor,p)
 assert.equal(world.under(3,4.42,1),.74)
 assert.equal(world.under(3.40,4,1),0)
 assert.equal(world.under(3,4,.5),0)
 assert.equal(world.trace([3,1.2,4],[3,0,4],.005)?.point[1],.745)
 assert.equal(world.trace([3.4,1.2,4],[3.4,0,4],0),null)
 assert.equal(world.trace([3,0,4],[3,1.2,4],0),null)
 const blocker={at:.1,point:[3,1.08,4] as [number,number,number],normal:[0,1,0] as [number,number,number]}
 assert.equal(cardTableWorld({...floor,trace:()=>blocker},p).trace([3,1.2,4],[3,0,4],0),blocker)
 assert.equal(floor.under(3,4,1),0)
})

test('nine full-size cards fit with finger room and a separate deck lane',()=>{
 const footprints=[...CARD_TABLE_NINE,CARD_TABLE_PARK]
 const w=.064,h=.089,grasp=.02
 for(const [x,z] of footprints){
  assert.ok(Math.abs(x)+w/2+grasp < CARD_TABLE.playX)
  assert.ok(Math.abs(z)+h/2+grasp < CARD_TABLE.playZ)
 }
 for(let i=0;i<footprints.length;i++) for(let j=i+1;j<footprints.length;j++){
  const [x,z]=footprints[i]!, [a,b]=footprints[j]!
  assert.ok(Math.abs(x-a)>w+2*grasp || Math.abs(z-b)>h+2*grasp)
 }
})
