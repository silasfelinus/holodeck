import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamiliarMotion, type FamiliarPlayer, type Surface } from './familiar-motion.ts'
import { FamiliarMind, seeded, type Move, type Temper } from './familiar-mind.ts'
import { FamiliarRoute, STRIDE } from './familiar-route.ts'
import type { V3 } from './plumber-motion.ts'

const MOVES:readonly Move[]=[
  {id:'gaze',act:'look',seconds:[2,4],eyes:'about'}, {id:'peer',act:'look',seconds:[2,3],eyes:'player'},
  {id:'sit',act:'rest',seconds:[5,9],restores:.02}, {id:'nap',act:'rest',seconds:[8,14],energy:[0,.5],restores:.03,then:'stretch',eyes:'shut'},
  {id:'stretch',act:'look',seconds:[2,3]}, {id:'roll',act:'play',seconds:[1,1],travel:.5}, {id:'hop',act:'play',seconds:[1,1]},
  {id:'bow',act:'show',seconds:[2,3],eyes:'player'}, {id:'wave',act:'greet',seconds:[2,3],eyes:'player'},
  {id:'purr',act:'petted',seconds:[2,3],eyes:'player'},
]
const TEMPERS:Temper[]=[{bold:.7,lively:.8,fond:.6},{bold:.5,lively:.35,fond:.4}]
const floor:Surface=(x,z)=>[x,0,z]
const player:FamiliarPlayer={position:[0,0,0],yaw:0,place:'hub'}
const make=(seed=1,temper=TEMPERS[0]!)=>new FamiliarMotion(new FamiliarMind(temper,MOVES,seeded(seed)))
const DT=1/72
const flat=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[2]-b[2])
/** A room with a wall across it and a gap at one end; steps are checked along their length. */
const room:Surface=(x,z,from=[x,0,z])=>{
  if(Math.abs(x)>4||Math.abs(z)>4)return null
  for(let n=0;n<=8;n++){const a=from[0]+(x-from[0])*n/8,b=from[2]+(z-from[2])*n/8;if(Math.abs(b-1.6)<.2&&a<2.6)return null}
  return [x,0,z]
}

test('left alone for three minutes it goes to four places and does six things, and never the same idle twice running',()=>{
  for(const temper of TEMPERS)for(let seed=1;seed<=25;seed++) {
    const d=make(seed,temper), places:V3[]=[], things=new Set<string>()
    d.setMode('free')
    let lastIdle='', before=-1, walked=false, close=Infinity
    for(let t=0;t<180;t+=DT) {
      const s=d.advance(player,room,DT)!
      close=Math.min(close,flat(s.position,player.position))
      const now=s.move?.id??(s.gait==='still'?'':s.act)
      if(now)things.add(now)
      if(s.gait!=='still')walked=true
      else if(walked&&s.move){walked=false;if(!places.some(p=>flat(p,s.position)<.8))places.push(s.position)}
      if(s.move&&(before<0||s.seconds<before)) { assert.notEqual(s.move.id,lastIdle,`seed ${seed} repeats ${s.move.id}`); lastIdle=s.move.id }
      before=s.move?s.seconds:-1
    }
    assert.ok(places.length>=4,`seed ${seed}: ${places.length} places`)
    assert.ok(things.size>=(temper.lively>.5?6:5),`seed ${seed}: ${[...things]}`)
    assert.ok(close>.6,`seed ${seed}: came within ${close} uncalled`)
  }
})

test('it always comes when called, from anywhere, from a nap, and through a wall if there is no other way',()=>{
  for(const surface of [floor,room])for(let seed=1;seed<=20;seed++) {
    const d=make(seed,TEMPERS[1])
    d.setMode('free')
    for(let t=0;t<seed*7;t+=DT)d.advance(player,surface,DT)
    d.call()
    let took=0
    while(d.act!=='greet'&&took<15){d.advance(player,surface,DT);took+=DT}
    assert.ok(took<15,`seed ${seed} never came`)
    assert.ok(flat(d.position!,player.position)<1.7)
  }
  const d=make(3);d.setMode('free')
  d.advance(player,floor,DT)
  d.position=[0,0,3]
  const walled:Surface=(x,z)=>Math.abs(z-2)<.3?null:[x,0,z]
  d.call()
  for(let t=0;t<8&&d.act!=='greet';t+=DT)d.advance(player,walled,DT)
  assert.equal(d.act,'greet')
  assert.ok(flat(d.position!,player.position)<1.7)
})

test('it steps out of the way of somebody walking',()=>{
  for(let seed=1;seed<=20;seed++) {
    const d=make(seed);d.setMode('free')
    const walker={...player,position:[0,0,-2] as V3}
    d.advance(walker,floor,DT)
    d.position=[.1,0,0]
    let least=Infinity
    for(let t=0;t<3.2;t+=DT){walker.position=[0,0,-2+t*.9];d.advance(walker,floor,DT);least=Math.min(least,flat(d.position!,walker.position))}
    assert.ok(least>.38,`seed ${seed} was walked into: ${least}`)
  }
})

test('it follows a player who leaves, turns up at their side after a doorway, and is gone when dismissed',()=>{
  const d=make();d.setMode('free')
  const p={...player,position:[0,0,0] as V3}
  for(let t=0;t<12;t+=DT){p.position=[t*.8,0,0];d.advance(p,floor,DT)}
  for(let t=0;t<4;t+=DT)d.advance(p,floor,DT)
  assert.ok(flat(d.position!,p.position)<4)
  const moved=d.advance({...p,place:'cat',position:[100,0,100]},floor,DT)!
  assert.ok(flat(moved.position,[100,0,100])<2)
  d.setMode('off')
  assert.equal(d.advance(p,floor,DT),null)
})

test('the tablet can steer it, stops at obstacles, and hands it back where it stands',()=>{
  const d=make();d.setMode('free')
  const first=d.advance(player,floor,DT)!.position
  d.setMode('manual')
  assert.equal(d.command('left',player,()=>null),false)
  assert.equal(d.advance(player,floor,DT)?.gait,'still')
  assert.ok(d.command('left',player,floor))
  const moved=d.advance(player,floor,DT)!
  assert.ok(moved.position[0]<first[0])
  assert.equal(moved.gait,'walk')
  d.setMode('free')
  assert.ok(flat(d.advance(player,floor,DT)!.position,moved.position)<.02)
})

test('a hand on it is answered at once and for as long as it stays',()=>{
  const d=make(5);d.setMode('free')
  for(let t=0;t<9;t+=DT)d.advance(player,floor,DT)
  for(let t=0;t<5;t+=DT){d.stroke();const s=d.advance(player,floor,DT)!;assert.equal(s.act,'petted');assert.equal(s.gait,'still')}
  for(let t=0;t<6;t+=DT)d.advance(player,floor,DT)
  assert.notEqual(d.act,'petted')
})

test('with a floor and no map it stays put but still lives and answers',()=>{
  const d=make(7), things=new Set<string>()
  d.setMode('free');d.set([.4,0,1.2],Math.PI,'ar')
  const here={...player,place:'ar'}
  for(let t=0;t<90;t+=DT){const s=d.advance(here,null,DT)!;assert.deepEqual(s.position,[.4,0,1.2]);if(s.move)things.add(s.move.id)}
  assert.ok(things.size>=5,[...things].join())
  assert.ok(!things.has('roll'),'nothing that travels')
  d.call();d.advance(here,null,DT)
  assert.equal(d.act,'greet')
})

test('a route goes round a wall, and says so when there is none',()=>{
  const run=(r:FamiliarRoute,s:Surface)=>{let n=0;while(r.step(s)==='finding'&&n++<400);return r}
  const round=run(new FamiliarRoute([0,0,0],[0,0,3]),room)
  assert.equal(round.state,'ready')
  let at:V3=[0,0,0]
  for(const p of round.points){assert.ok(room(p[0],p[2],at),'every step is clear');assert.ok(flat(p,at)<=STRIDE*1.5);at=p}
  assert.ok(flat(at,[0,0,3])<.45)
  const shut:Surface=(x,z)=>Math.hypot(x,z)>.9?null:[x,0,z]
  assert.equal(run(new FamiliarRoute([0,0,0],[0,0,3]),shut).state,'failed')
})
