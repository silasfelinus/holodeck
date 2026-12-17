import { createHash } from 'node:crypto'
import { mkdir, open, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { roomIdentifier } from '../../packages/scene-protocol/index.ts'
import { SprintBests, compareSprintResults } from './sprint-bests.ts'
import type { BestScope } from './sprint-bests.ts'
import type { SprintResult } from '../../packages/cube-world/sprintReplay.ts'
import { roomRole, SceneError } from '../../packages/scene-protocol/index.ts'
import type { RoomAccess } from '../../packages/scene-protocol/index.ts'

export type LeaderboardRow = { rank: number; self: boolean; score: number; hits: number; shots: number; accuracy: number; bestCombo: number }
export const MAX_RANKED_ROWS = 257
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code,message) }

// Separate store: a private best does not automatically become a ranked entry.
// Caller must authenticate, read current room ACL/revision and provide only
// a verified replay result with explicit per-run opt-in. A room revision
// change invalidates visibility of earlier opted-in entries.
export class SprintLeaderboard {
  private readonly root: string
  constructor(root: string) { this.root = root }
  private consentDir(scope: BestScope, revision: number) {
    if (!Number.isSafeInteger(revision) || revision < 1 || !Number.isSafeInteger(scope.userId) || scope.userId < 1)
      return fail('invalid','Invalid consent scope')
    const {config,partition}=scope
    const key=createHash('sha256').update(JSON.stringify([scope.version,config.seed,config.seconds,config.difficulty,config.stance,partition.device,partition.reach,partition.height,partition.hand])).digest('hex')
    return join(this.root,roomIdentifier(scope.roomId),'sprint-consent',String(revision),String(scope.userId),key)
  }
  async epoch(scope: BestScope, revision: number) {
    let names:string[]
    try { names=await readdir(this.consentDir(scope,revision)) }
    catch(e) { if((e as NodeJS.ErrnoException).code==='ENOENT')return 0; throw e }
    const generations=names.map(n=>Number(n)).sort((a,b)=>a-b)
    if(generations.length>1024 || generations.some((n,i)=>n!==i+1 || !names.includes(String(n))))
      return fail('corrupt','Invalid consent history')
    return generations.length
  }
  async withdraw(scope: BestScope, revision: number, access: RoomAccess) {
    if(!roomRole(access,scope.userId))return fail('forbidden','Room access required')
    const epoch=await this.epoch(scope,revision)
    if(epoch>=1024)return fail('unavailable','Consent history capacity')
    const dir=this.consentDir(scope,revision)
    await mkdir(dir,{recursive:true,mode:0o700})
    try { const handle=await open(join(dir,String(epoch+1)),'wx',0o600); try{await handle.sync()}finally{await handle.close()} }
    catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e}
    return {withdrawn:true}
  }
  private store(revision: number, epoch: number) {
    if (!Number.isSafeInteger(revision) || revision < 1) return fail('invalid','Invalid room revision')
    return new SprintBests(this.root, 'sprint-ranked-' + revision + '-' + epoch)
  }
  async publish(scope: BestScope, revision: number, access: RoomAccess, runId: string, result: SprintResult, optedIn: boolean, expectedEpoch = 0) {
    if (optedIn !== true || !roomRole(access, scope.userId)) return fail('forbidden','Private ranking requires explicit consent and room access')
    if(await this.epoch(scope,revision)!==expectedEpoch)return false
    await this.store(revision,expectedEpoch).record(scope, runId, result)
    return await this.epoch(scope,revision)===expectedEpoch
  }
  async list(scope: BestScope, revision: number, access: RoomAccess): Promise<LeaderboardRow[]> {
    if (!roomRole(access, scope.userId)) return fail('forbidden','Room access required')
    const members = [...new Set([access.ownerId, ...access.editors, ...access.viewers])]
    if (members.length > MAX_RANKED_ROWS) return fail('invalid','Room membership exceeds bound')
    const entries: {userId:number; result:SprintResult}[] = []
    // Sequential bounded reads prevent a burst of filesystem work per request.
    for (const userId of members) {
      const memberScope={...scope,userId}
      const epoch=await this.epoch(memberScope,revision)
      const row = await this.store(revision,epoch).read(memberScope)
      if (row) entries.push({userId,result:row.result})
    }
    entries.sort((a,b) => compareSprintResults(b.result,a.result) || a.userId-b.userId)
    let rank = 0
    return entries.map((entry,i) => {
      if(i===0 || compareSprintResults(entry.result,entries[i-1]!.result)!==0) rank=i+1
      return {rank,self:entry.userId===scope.userId,...entry.result}
    })
  }
}
