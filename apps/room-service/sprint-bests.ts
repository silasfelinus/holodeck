// Private server-owned personal bests, using the room store's exclusive
// publication pattern. Only a caller with fresh room authorization and a
// replay-derived result may invoke this adapter. No HTTP/client trust here.
import { createHash, randomUUID } from 'node:crypto'
import { link, mkdir, open, readdir, readFile, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { roomIdentifier, SceneError } from '../../packages/scene-protocol/index.ts'
import { newSprint, SPRINT_VERSION } from '../../packages/cube-world/sprint.ts'
import type { SprintConfig } from '../../packages/cube-world/sprint.ts'
import { parsePartition } from '../../packages/cube-world/sprintReplay.ts'
import type { SprintPartition, SprintResult } from '../../packages/cube-world/sprintReplay.ts'

export type BestScope = { userId: number; roomId: string; version: number; config: SprintConfig; partition: SprintPartition }
export type PersonalBest = { schemaVersion: 1; generation: number; scope: BestScope; runId: string; result: SprintResult }
const MAX_RECORDS = 2048
const MAX_BYTES = 4096
const errno = (e: unknown) => (e as NodeJS.ErrnoException)?.code
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code,message) }
function normalize(scope: BestScope): BestScope {
  if (!Number.isSafeInteger(scope.userId) || scope.userId < 1 || scope.version !== SPRINT_VERSION)
    return fail('invalid','Invalid best scope')
  const config = newSprint(scope.config).config
  const partition = parsePartition(scope.partition)
  // Canonical property order, independent of JSON input order.
  return { userId: scope.userId, roomId: roomIdentifier(scope.roomId), version: scope.version,
    config: { seed: config.seed, seconds: config.seconds, difficulty: config.difficulty, stance: config.stance },
    partition: { device: partition.device, reach: partition.reach, height: partition.height, hand: partition.hand } }
}
function checkRunId(id: unknown): string {
  if (typeof id !== 'string' || !/^[0-9a-f]{48}$/.test(id)) return fail('invalid','Invalid run ID')
  return id
}
function checkResult(raw: SprintResult, scope: BestScope): SprintResult {
  const max = scope.config.seconds * 10
  if (!raw || Object.keys(raw).length !== 5 ||
      ![raw.score,raw.hits,raw.shots,raw.bestCombo].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      raw.shots > max || raw.hits > raw.shots || raw.bestCombo > raw.hits ||
      raw.score < raw.hits * 100 || raw.score > raw.hits * 500 ||
      raw.accuracy !== (raw.shots ? Math.round(10000*raw.hits/raw.shots)/100 : 0))
    return fail('invalid','Invalid replay result')
  return { score:raw.score, hits:raw.hits, shots:raw.shots, bestCombo:raw.bestCombo, accuracy:raw.accuracy }
}
// Identical results preserve the earlier accepted record. No time or
// claimed hardware-tracking confidence is used as a tie breaker.
export function compareSprintResults(a: SprintResult,b: SprintResult): number {
  return a.score-b.score || a.hits-b.hits ||
    a.hits * Math.max(1,b.shots)-b.hits * Math.max(1,a.shots) || a.bestCombo-b.bestCombo
}
export class SprintBests {
  private readonly root: string
  private readonly namespace: string
  constructor(root:string, namespace = 'sprint-bests') {
    if (!root.trim()) fail('invalid','Trusted room storage required')
    if (!/^(sprint-bests|sprint-ranked-[1-9][0-9]{0,15}-[0-9]{1,4})$/.test(namespace)) fail('invalid','Invalid Sprint storage namespace')
    this.root=resolve(root)
    this.namespace=namespace
  }
  private dir(scope:BestScope) {
    const key=createHash('sha256').update(JSON.stringify(scope)).digest('hex')
    return join(this.root,scope.roomId,this.namespace,String(scope.userId),key)
  }
  private async latest(scope:BestScope):Promise<PersonalBest|null> {
    const dir=this.dir(scope)
    let names:string[]
    try { names=await readdir(dir) }
    catch(e) { if(errno(e)==='ENOENT')return null; throw e }
    const gens=names.filter(n=>/^[1-9]\d*\.json$/.test(n)).map(n=>Number(n.slice(0,-5))).sort((a,b)=>a-b)
    if(gens.length>MAX_RECORDS||gens.some((n,i)=>!Number.isSafeInteger(n)||n!==i+1))
      return fail('corrupt','Invalid personal-best history')
    if(!gens.length)return null
    const generation=gens.length
    try {
      const bytes=await readFile(join(dir,generation+'.json'))
      if(bytes.length>MAX_BYTES) return fail('corrupt','Personal-best record too large')
      const row=JSON.parse(bytes.toString('utf8'))
      if(!row||Object.keys(row).length!==5||row.schemaVersion!==1||row.generation!==generation||
        JSON.stringify(normalize(row.scope))!==JSON.stringify(scope)) return fail('corrupt','Personal-best scope mismatch')
      return {schemaVersion:1,generation,scope,runId:checkRunId(row.runId),result:checkResult(row.result,scope)}
    } catch { return fail('corrupt','Invalid stored personal best') }
  }
  async read(scope:BestScope){return this.latest(normalize(scope))}
  async record(scope:BestScope,runId:string,result:SprintResult):Promise<PersonalBest>{
    const key=normalize(scope), id=checkRunId(runId), score=checkResult(result,key)
    const dir=this.dir(key)
    // Concurrent writers cannot replace a best. The losing writer rereads
    // the winning record and retries only if its verified result improves it.
    for(let attempt=0;attempt<8;attempt++){
      const current=await this.latest(key)
      if(current&&compareSprintResults(score,current.result)<=0)return current
      const generation=(current?.generation??0)+1
      if(generation>MAX_RECORDS)return fail('unavailable','Personal-best history capacity')
      const record:PersonalBest={schemaVersion:1,generation,scope:key,runId:id,result:score}
      const bytes=Buffer.from(JSON.stringify(record)+'\n')
      if(bytes.length>MAX_BYTES)return fail('invalid','Personal-best record too large')
      await mkdir(dir,{recursive:true,mode:0o700})
      const pending=join(dir,'.pending-'+randomUUID())
      const handle=await open(pending,'wx',0o600)
      try{
        try{await handle.writeFile(bytes);await handle.sync()}finally{await handle.close()}
        try{await link(pending,join(dir,generation+'.json'));return record}
        catch(e){if(errno(e)!=='EEXIST')throw e}
      }finally{await unlink(pending).catch(()=>{})}
    }
    return fail('conflict','Personal best advanced; retry')
  }
}
