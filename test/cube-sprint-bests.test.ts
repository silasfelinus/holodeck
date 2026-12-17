import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SprintBests, compareSprintResults } from '../apps/room-service/sprint-bests.ts'
import type { BestScope } from '../apps/room-service/sprint-bests.ts'
const roomId='13d1ce24-2894-4fb7-a527-858a63c613fc'
const scope:BestScope={roomId,userId:1,version:1,config:{seed:42,seconds:30,difficulty:'competitive',stance:'seated'},
  partition:{device:'desktop',reach:'compact',height:'low',hand:'both'}}
const a={score:100,hits:1,shots:2,bestCombo:1,accuracy:50}
const b={score:200,hits:2,shots:2,bestCombo:2,accuracy:100}
const id=(n:string)=>n.repeat(48)
test('private best survives restart, preserves ties and separates challenge partitions',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sprint-best-'))
  try{
    const store=new SprintBests(root)
    assert.equal(await store.read(scope),null)
    const first=await store.record(scope,id('a'),a)
    assert.deepEqual(await new SprintBests(root).read(scope),first)
    const improved=await store.record(scope,id('b'),b)
    assert.equal(improved.generation,2)
    assert.deepEqual(await store.record(scope,id('c'),b),improved)
    assert.deepEqual(await store.record(scope,id('d'),a),improved)
    for(const other of [{...scope,userId:2},{...scope,config:{...scope.config,seed:43}},
      {...scope,partition:{...scope.partition,device:'xr' as const}}])
      assert.equal(await store.read(other),null)
    await assert.rejects(store.record({...scope,userId:-1},id('e'),b))
    await assert.rejects(store.record(scope,id('e'),{...b,accuracy:999}))
    assert.ok(compareSprintResults({...a,shots:1,accuracy:100},a)>0)
  }finally{await rm(root,{recursive:true,force:true})}
})
test('concurrent verified records cannot regress best; corrupt latest fails closed',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sprint-best-race-'))
  try{
    await Promise.all([new SprintBests(root).record(scope,id('a'),a),new SprintBests(root).record(scope,id('b'),b)])
    const store=new SprintBests(root)
    const best=await store.read(scope)
    assert.deepEqual(best?.result,b)
    const dir=join(root,roomId,'sprint-bests','1')
    const [partition]=await readdir(dir)
    await writeFile(join(dir,partition!,best!.generation+'.json'),'{}')
    await assert.rejects(store.read(scope))
    await assert.rejects(store.record(scope,id('c'),a))
  }finally{await rm(root,{recursive:true,force:true})}
})
