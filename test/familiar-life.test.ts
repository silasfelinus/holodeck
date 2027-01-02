import test from 'node:test'
import assert from 'node:assert/strict'
import { DEBBIE_MOVES, DEBBIE_PLAN, DEBBIE_TEMPER } from '../apps/client/src/debbieMoves.ts'
import { FamiliarMotion } from '../packages/hidden-worlds/familiar-motion.ts'
import { FamiliarMind, seeded } from '../packages/hidden-worlds/familiar-mind.ts'
import type { V3 } from '../packages/hidden-worlds/plumber-motion.ts'

// Conductor holodeck-residents t-020: left alone for three minutes she visits at
// least four places and does at least six different things.
test('Debbie, left alone for three minutes, goes to four places and does six things',()=>{
  for(let seed=1;seed<=40;seed++) {
    const debbie=new FamiliarMotion(new FamiliarMind(DEBBIE_TEMPER,DEBBIE_MOVES,seeded(seed)))
    debbie.setMode('free')
    const things=new Set<string>(), places:V3[]=[]
    for(let t=0;t<180;t+=1/72) {
      const s=debbie.advance({position:[0,0,0],yaw:0,place:'cat-room'},(x,z)=>Math.abs(x)<2.7&&Math.abs(z)<2.2?[x,0,z]:null,1/72)!
      things.add(s.move?.id??s.act)
      if(s.gait==='still'&&!places.some(p=>Math.hypot(p[0]-s.position[0],p[2]-s.position[2])<.8))places.push([...s.position])
    }
    assert.ok(places.length>=4,`seed ${seed}: ${places.length} places`)
    assert.ok(things.size>=6,`seed ${seed}: ${[...things]}`)
  }
})
test('every move she may choose has a body to do it, and every gait has a stride',()=>{
  for(const move of DEBBIE_MOVES)assert.ok(DEBBIE_PLAN.moves[move.id],move.id)
  for(const gait of ['walk','trot','run'])assert.ok(DEBBIE_PLAN.moves[gait]!.stride)
  for(const [id,move] of Object.entries(DEBBIE_PLAN.moves)) {
    const pose=move.pose?.(.5,.5)
    for(const joint of Object.keys(pose?.turns??{}))if(joint!=='hips')assert.ok(DEBBIE_PLAN.joints[joint],id+' bends '+joint)
    assert.ok(Object.values(pose?.turns??{}).every(turn=>turn!.every(Number.isFinite)))
  }
})
