import test from 'node:test'
import assert from 'node:assert/strict'
import { TrapezePractice, PolePractice, PoolPractice, TRAPEZE_PIVOT, TRAPEZE_LENGTH, POLE_HEIGHT } from './plumber-equipment.ts'
const still={x:0,z:0,jump:false,slide:false}
test('trapeze grab aligns hand anchor, pumps a fixed length pendulum, releases and lands',()=>{
 const c=new TrapezePractice()
 let a=c.step({...still,jump:true},1/60)
 assert.equal(a.motion,'trapezeGrab')
 for(let i=0;i<100;i++)a=c.step({...still,z:1},1/60)
 assert.equal(a.motion,'trapezeSwing')
 assert.equal(a.grip?.hand,'both')
 assert.deepEqual(a.grip?.point,a.bar)
 assert.ok(Math.abs(Math.hypot(a.bar![1]-TRAPEZE_PIVOT[1],a.bar![2])-TRAPEZE_LENGTH)<1e-7)
 assert.ok(Math.abs(a.bar![2])>.02)
 a=c.step({...still,jump:true},1/60)
 assert.equal(a.motion,'trapezeRelease');assert.equal(a.grip,undefined)
 const motions=new Set<string>()
 for(let i=0;i<120;i++){a=c.step(still,1/60);motions.add(a.motion)}
 assert.ok(motions.has('land'));assert.equal(a.motion,'idle');assert.equal(a.position[1],0)
})
test('pole grab, controlled climb, slide, dismount and recovery exercise distinct states',()=>{
 const c=new PolePractice()
 let a=c.step({...still,jump:true},1/60)
 assert.equal(a.motion,'poleGrab')
 for(let i=0;i<180;i++)a=c.step({...still,z:1},1/60)
 assert.equal(a.motion,'poleClimb');assert.equal(a.grip?.hand,'left')
 assert.ok(a.position[1]>.5&&a.position[1]<=POLE_HEIGHT-.45)
 const top=a.position[1]
 for(let i=0;i<25;i++)a=c.step({...still,slide:true},1/60)
 assert.equal(a.motion,'poleSlide');assert.ok(a.position[1]<top)
 a=c.step({...still,jump:true},1/60)
 assert.equal(a.motion,'poleDismount');assert.equal(a.grip,undefined)
 const seen=new Set<string>()
 for(let i=0;i<160;i++){a=c.step(still,1/60);seen.add(a.motion)}
 assert.ok(seen.has('land'));assert.equal(a.position[1],0)
})
test('pool moves in two axes, dives and resurfaces on separate button edges',()=>{
 const c=new PoolPractice()
 let a=c.step(still,1/60),surface=a.position[1]
 assert.equal(a.motion,'swim')
 a=c.step({...still,jump:true},1/60);assert.equal(a.motion,'dive')
 for(let i=0;i<100;i++)a=c.step({...still,x:1,z:-1,jump:true},1/60)
 assert.equal(a.motion,'swim');assert.ok(a.position[1]<surface)
 assert.ok(a.position[0]<=.91&&a.position[2]>=-.75)
 c.step(still,1/60);a=c.step({...still,jump:true},1/60)
 for(let i=0;i<60;i++)a=c.step(still,1/60)
 assert.ok(Math.abs(a.position[1]-surface)<1e-7)
})
