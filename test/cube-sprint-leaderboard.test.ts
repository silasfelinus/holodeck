import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SprintLeaderboard } from '../apps/room-service/sprint-leaderboard.ts'
import { SprintBests } from '../apps/room-service/sprint-bests.ts'
import type { BestScope } from '../apps/room-service/sprint-bests.ts'
const scope:BestScope={roomId:'13d1ce24-2894-4fb7-a527-858a63c613fc',userId:1,version:1,
  config:{seed:42,seconds:30,difficulty:'competitive',stance:'seated'},
  partition:{device:'desktop',reach:'compact',height:'low',hand:'both'}}
const access={ownerId:1,editors:[2],viewers:[3]}
const a={score:100,hits:1,shots:2,bestCombo:1,accuracy:50}
const b={score:200,hits:2,shots:2,bestCombo:2,accuracy:100}
test('ranking requires explicit opt-in, private bests stay private, ties share rank',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sprint-rank-'))
  try{
    const board=new SprintLeaderboard(root)
    await new SprintBests(root).record(scope,'a'.repeat(48),b)
    assert.deepEqual(await board.list(scope,1,access),[])
    await assert.rejects(board.publish(scope,1,access,'a'.repeat(48),b,false))
    await assert.rejects(board.publish({...scope,userId:4},1,access,'a'.repeat(48),b,true))
    await board.publish(scope,1,access,'b'.repeat(48),a,true)
    await board.publish({...scope,userId:2},1,access,'c'.repeat(48),b,true)
    await board.publish({...scope,userId:3},1,access,'d'.repeat(48),b,true)
    const rows=await new SprintLeaderboard(root).list(scope,1,access)
    assert.deepEqual(rows,[{rank:1,self:false,...b},{rank:1,self:false,...b},{rank:3,self:true,...a}])
    assert.deepEqual(await board.list(scope,2,access),[])
    assert.deepEqual(await board.list({...scope,partition:{...scope.partition,device:'xr'}},1,access),[])
    assert.deepEqual(await board.list(scope,1,{...access,viewers:[]}),[{rank:1,self:false,...b},{rank:2,self:true,...a}])
    await assert.rejects(board.list({...scope,userId:4},1,access))
  }finally{await rm(root,{recursive:true,force:true})}
})

 test('withdrawal prevents old consent from republishing and allows fresh opt-in',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sprint-withdraw-'))
  try{
    const board=new SprintLeaderboard(root)
    await board.publish(scope,1,access,'a'.repeat(48),b,true,0)
    assert.deepEqual(await board.withdraw(scope,1,access),{withdrawn:true})
    assert.deepEqual(await board.list(scope,1,access),[])
    assert.equal(await board.publish(scope,1,access,'a'.repeat(48),b,true,0),false)
    const epoch=await new SprintLeaderboard(root).epoch(scope,1)
    assert.equal(epoch,1)
    await board.publish(scope,1,access,'b'.repeat(48),a,true,epoch)
    assert.deepEqual(await board.list(scope,1,access),[{rank:1,self:true,...a}])
  }finally{await rm(root,{recursive:true,force:true})}
})
