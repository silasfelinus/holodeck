import test from 'node:test'
import assert from 'node:assert/strict'
import { catLife, clipWords } from './familiar-clips.ts'
import { FamiliarMind, seeded } from './familiar-mind.ts'
import { CAT_TEMPER } from './familiar-clips.ts'
import { FamiliarMotion } from './familiar-motion.ts'

const named=(...names:string[])=>names.map(name=>({name,seconds:2}))
test('names from different makers mean the same thing',()=>{
  assert.deepEqual(clipWords('ANIM_Cat_WalkF_IP'),['walk','forward'])
  assert.deepEqual(clipWords('Lying_Down2'),['lie','down','2'])
  assert.deepEqual(clipWords('Armature|CaressIdleSit'),['stroke','idle','sit'])
})
test('a full set of clips needs no stand-ins, and nobody is ever hurt',()=>{
  const life=catLife(named('Cat_Idle_1','Cat_Idle_2','Cat_Idle_3','Cat_Walk_F','Cat_Walk_B','Cat_Walk_L','Cat_Trot_F','Cat_Run_F','Cat_Run_L','Cat_Turn_L','Cat_Turn_R',
    'Cat_Sit_start','Cat_Sit_idle','Cat_Sit_end','Cat_Lie_start','Cat_Lie_idle','Cat_Sleep','Cat_Stretch','Cat_Lick','Cat_Caress_Idle_Sit','Cat_Caress_Idle_Lie','Cat_Meow',
    'Cat_Jump_Place','Cat_Death_1','Cat_Hit_Front','Cat_Attack_1'))
  assert.deepEqual(life.missing,[])
  assert.deepEqual(life.clips.sit,{name:'Cat_Sit_idle',loop:true,intro:'Cat_Sit_start'})
  assert.equal(life.clips.walk?.name,'Cat_Walk_F')
  assert.equal(life.clips.stand?.name,'Cat_Idle_1')
  assert.equal(life.clips.stroke?.name,'Cat_Caress_Idle_Sit')
  assert.equal(life.clips.turnRight?.name,'Cat_Turn_R')
  assert.ok(!Object.values(life.clips).some(c=>/Death|Hit|Attack/.test(c!.name)))
  assert.ok(life.moves.length>=11)
})
test('what is missing falls back to the nearest thing and is listed',()=>{
  // The first 32 of a pack, without a trot or a stretch.
  const life=catLife(named('Idle_1','Idle_2','Caress_idle_sit','Walk_F','Walk_B','Run_F','Sit','Lie','Sleep','EatDrink','Jump_Forward','Jump_Run'))
  assert.deepEqual(life.missing,[{want:'trot',uses:'run'},{want:'turn',uses:'walk'},{want:'stretch',uses:'stand'},{want:'groom',uses:'sit'},{want:'meow',uses:'sit'}])
  assert.equal(life.clips.trot?.name,'Run_F')
  assert.equal(life.clips.pounce?.name,'Jump_Forward')
  assert.ok(!life.moves.some(m=>m.id==='stretch'),'a stretch nobody can see is not chosen')
  assert.equal(catLife(named('Walk_RM','Walk_IP','Idle')).clips.walk?.name,'Walk_IP','in place first, but one that walks off will do')
  assert.equal(catLife(named('Walk_RM','Idle')).clips.walk?.name,'Walk_RM')
  const bare=catLife(named('Walk'))
  assert.equal(bare.clips.stand?.name,'Walk')
  assert.equal(bare.clips.sleep,undefined)
  assert.deepEqual(catLife([]).clips,{})
})
test('a cat left alone rests more than it rushes, and naps end in a stretch',()=>{
  const life=catLife(named('Idle_1','Walk_F','Run_F','Sit','Lie','Sleep','Stretch','Jump'))
  let slept=0,stretched=0
  for(let seed=1;seed<=12;seed++) {
    const cat=new FamiliarMotion(new FamiliarMind(CAT_TEMPER,life.moves,seeded(seed)))
    cat.setMode('free')
    let last='', rested=0
    for(let t=0;t<300;t+=1/60) {
      const s=cat.advance({position:[0,0,0],yaw:0,place:'x'},(x,z)=>Math.abs(x)<5&&Math.abs(z)<5?[x,0,z]:null,1/60)!
      if(s.act==='rest')rested+=1/60
      const now=s.move?.id??s.act
      if(now!==last){if(now==='sleep')slept++;if(last==='sleep'&&now==='stretch')stretched++;last=now}
    }
    assert.ok(rested>70,`seed ${seed} rested ${rested}`)
  }
  assert.ok(slept>=6,`${slept} naps`)
  assert.ok(stretched>=slept*.6,`${stretched} of ${slept}`)
})
