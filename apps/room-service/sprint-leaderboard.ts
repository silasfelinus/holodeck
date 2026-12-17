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
  private store(revision: number) {
    if (!Number.isSafeInteger(revision) || revision < 1) return fail('invalid','Invalid room revision')
    return new SprintBests(this.root, 'sprint-ranked-' + revision)
  }
  async publish(scope: BestScope, revision: number, access: RoomAccess, runId: string, result: SprintResult, optedIn: boolean) {
    if (optedIn !== true || !roomRole(access, scope.userId)) return fail('forbidden','Private ranking requires explicit consent and room access')
    await this.store(revision).record(scope, runId, result)
  }
  async list(scope: BestScope, revision: number, access: RoomAccess): Promise<LeaderboardRow[]> {
    if (!roomRole(access, scope.userId)) return fail('forbidden','Room access required')
    const members = [...new Set([access.ownerId, ...access.editors, ...access.viewers])]
    if (members.length > MAX_RANKED_ROWS) return fail('invalid','Room membership exceeds bound')
    const store = this.store(revision)
    const entries: {userId:number; result:SprintResult}[] = []
    // Sequential bounded reads prevent a burst of filesystem work per request.
    for (const userId of members) {
      const row = await store.read({...scope,userId})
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
