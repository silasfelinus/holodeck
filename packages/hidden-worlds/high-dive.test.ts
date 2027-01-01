import assert from 'node:assert/strict'
import test from 'node:test'
import { CAT_APPARATUS, CAT_STAGE_CEILING, openCatPlayground } from './cat-playground.ts'
import { CatPlaygroundEquipment } from './cat-playground-equipment.ts'
import { boardContacts, boardWorld, diveFlightPose, highBoardHeight, highBoardRungCount, HIGH_BOARD_HEIGHT, HighDive, nearHighBoard } from './high-dive.ts'
import { parseLevel, parseLevelJson } from './stunt-layout.ts'
const layout=openCatPlayground()
const tallBoard=layout.pieces.find(p=>p.kind==='ceilingBoard')!
const board={...tallBoard,kind:'highBoard'} as const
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
  const saved={...layout,pieces:layout.pieces.map(p=>p.id===board.id?board:p)}
  const p=parseLevelJson(JSON.stringify(saved)).pieces.find(p=>p.kind==='highBoard')!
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
  for(const hz of [30,60,90,144])for(const style of ['straight','tuck','pike','flop'] as const)for(const rotation of ['none','forward','backward'] as const){
    const rig=ready(hz)
    assert.ok(rig.launch(style,rotation))
    let entry
    for(let i=0;i<hz*3 && !entry;i++)entry=rig.step(1/hz)?.entry
    assert.ok(entry)
    assert.equal(entry.outcome,style==='flop'?'flop':'clean')
    assert.ok(Math.abs(entry.position[2]-CAT_APPARATUS.pool.origin[2])<.25)
    const pool=new CatPlaygroundEquipment()
    pool.enterPoolFromDive(entry.position,entry.yaw)
    const initial=pool.step(still,1/hz)!.actor.position
    assert.ok(Math.abs(initial[1]-entry.position[1])<.03)
    assert.ok(pool.step({...still,x:1},1/hz)!.actor.position[0]>initial[0])
    assert.equal(pool.readyToLeave,true)
  }
})

test('tuck bends both knees, pike stays straight, and both open before impact',()=>{
  const [straight,tuck,pike]=(['straight','tuck','pike'] as const).map(style=>diveFlightPose(style,'none',.52))
  assert.ok(tuck.angles.leftShin[0]>100 && tuck.angles.rightShin[0]>100)
  assert.equal(pike.angles.leftShin[0],0)
  assert.equal(pike.angles.rightShin[0],0)
  assert.ok(pike.angles.leftLeg[0]<-88 && straight.angles.leftLeg[0]>-40)
  const forward=diveFlightPose('tuck','forward',.5)
  const backward=diveFlightPose('pike','backward',.5)
  assert.ok(forward.angles.hips[0]>170 && backward.angles.hips[0]<-170)
  assert.deepEqual(diveFlightPose('tuck','none',1),diveFlightPose('straight','none',1))
  assert.equal(diveFlightPose('pike','backward',1).angles.hips[0],148-360)
})
test('board flips can rotate both directions but never drift into the pool',()=>{
  for(const rotation of ['forward','backward'] as const){
    const rig=ready(60)
    assert.ok(rig.bounce(true,rotation))
    assert.equal(rig.launch('straight'),false)
    let limit=0
    while(rig.phase==='bounce'){
      const frame=rig.step(1/60)!
      assert.equal(frame.entry,undefined)
      assert.equal(frame.water,undefined)
      assert.ok(Math.abs(frame.actor.position[0]-contact.tip[0])<1e-6)
      assert.ok(Math.abs(frame.actor.position[2]-contact.tip[2])<1e-6)
      limit=Math.max(limit,frame.actor.pose.angles.hips[0]*(rotation==='forward'?1:-1))
    }
    assert.ok(limit>350)
    assert.deepEqual(rig.step(1/60)?.actor.position,contact.tip)
    assert.ok(rig.launch('tuck','forward'))
    rig.reset()
    assert.equal(rig.step(1/60),undefined)
    assert.ok(rig.enter(board,contact.ladder))
  }
})

test('a demo handoff finishes the mount and waits for an explicit launch',()=>{
  const rig=new HighDive()
  assert.equal(rig.rehearseMount({...board,turn:0}),false)
  assert.equal(rig.rehearseMount(board),true)
  assert.equal(rig.phase,'mount')
  for(let i=0;i<200;i++)assert.equal(rig.step(1/60)?.water,undefined)
  assert.equal(rig.phase,'board')
  assert.ok(rig.launch('tuck','forward'))
  assert.equal(rig.phase,'flight')
})

test('ceiling board saves preserve tall geometry while old versions remain short',()=>{
  const roundTrip=parseLevelJson(JSON.stringify(layout))
  assert.deepEqual(roundTrip.pieces.find(p=>p.id===tallBoard.id),tallBoard)
  assert.ok(highBoardHeight(tallBoard)>3*HIGH_BOARD_HEIGHT)
  assert.ok(CAT_STAGE_CEILING-highBoardHeight(tallBoard)<.85)
  assert.equal(highBoardRungCount(tallBoard),21)
  assert.equal(highBoardRungCount(board),5)
  assert.ok(nearHighBoard([tallBoard],boardContacts(tallBoard).ladder))
  assert.throws(()=>parseLevel({...layout,pieces:[{...tallBoard,y:.1}]}),/floor/)
})
test('long climb and deep drop remain synchronized at 30 and 120 Hz',()=>{
  for(const hz of [30,120]){
    const dt=1/hz, rig=new HighDive(), c=boardContacts(tallBoard)
    assert.ok(rig.enter(tallBoard,c.ladder))
    let highest=0, count=0
    while(rig.phase!=='board' && count<hz*5){
      const frame=rig.step(dt)!
      if(frame.actor.grip)assert.ok(frame.actor.grip.point[1]<c.mount[1])
      highest=Math.max(highest,frame.actor.position[1])
      count++
    }
    assert.equal(rig.phase,'board')
    assert.ok(count>hz*3.5,'the full ladder must take longer to climb')
    assert.equal(highest,c.tip[1])
    assert.ok(rig.bounce(true,'backward'))
    let bounceTop=0
    while(rig.phase==='bounce')bounceTop=Math.max(bounceTop,rig.step(dt)!.actor.position[1])
    assert.ok(bounceTop+.4572<CAT_STAGE_CEILING)
    assert.ok(rig.launch('tuck','forward'))
    let result=rig.step(dt)!, travel=dt
    while(!result.water && travel<2){result=rig.step(dt)!;travel+=dt}
    assert.ok(travel>1)
    assert.equal(result.water?.outcome,'clean')
    assert.ok(Math.abs(result.water!.position[2]-CAT_APPARATUS.pool.origin[2])<.25)
    rig.reset()
    assert.ok(rig.rehearseMount(tallBoard))
    for(let n=0;n<hz*2;n++)assert.equal(rig.step(dt)?.water,undefined)
    assert.equal(rig.phase,'board')
    assert.equal(rig.step(dt)?.actor.position[1],c.tip[1])
  }
})
