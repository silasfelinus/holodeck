import { randomBytes, createHash } from 'node:crypto'
import { SceneError } from '../../packages/scene-protocol/index.ts'
import { newSprint, SPRINT_VERSION } from '../../packages/cube-world/sprint.ts'
import type { SprintConfig } from '../../packages/cube-world/sprint.ts'
import { parsePartition, replaySprint, parseSprintShots } from '../../packages/cube-world/sprintReplay.ts'
import type { SprintPartition, SprintResult } from '../../packages/cube-world/sprintReplay.ts'
import type { BestScope } from './sprint-bests.ts'
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }
const RUN_LIMIT = 128
const SUBMISSION_GRACE_MS = 15000
const CHALLENGE_SEED = 20261214
type Scope = { userId: number; roomId: string; revision: number }
type Run = { id: string; scope: Scope; config: SprintConfig; partition: SprintPartition; start: number; expires: number;
  result?: SprintResult; digest?: string; rankEpoch?: number }
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k))

// Ephemeral server authority: no bearer tokens, no leaderboard persistence.
// Monotonic server clock; restart deliberately invalidates in-flight runs.
export class SprintRuns {
  private runs = new Map<string, Run>()
  private readonly now: () => number
  constructor(now = () => performance.now()) { this.now = now }
  prune() {
    const now = this.now()
    for (const [id, run] of this.runs) if (run.expires <= now) this.runs.delete(id)
  }
  clear() { this.runs.clear() }
  bestScope(scope: Scope, raw: unknown): BestScope {
    if (!exact(raw, ['seconds','difficulty','stance','partition'])) return fail('invalid', 'Invalid Sprint request')
    let config: SprintConfig, partition: SprintPartition
    try {
      config = newSprint({ seed: CHALLENGE_SEED, seconds: raw.seconds, difficulty: raw.difficulty, stance: raw.stance } as SprintConfig).config
      partition = parsePartition(raw.partition)
    } catch { return fail('invalid', 'Invalid Sprint configuration') }
    return { userId: scope.userId, roomId: scope.roomId, version: SPRINT_VERSION, config, partition }
  }
  acceptedScope(scope: Scope, runId: string): BestScope {
    const run = this.runs.get(runId)
    if (!run?.result || run.scope.userId !== scope.userId || run.scope.roomId !== scope.roomId || run.scope.revision !== scope.revision)
      return fail('forbidden', 'Run unavailable')
    return { userId: scope.userId, roomId: scope.roomId, version: SPRINT_VERSION, config: {...run.config}, partition: {...run.partition} }
  }
  rankingEpoch(scope:Scope, runId:string) {
    this.acceptedScope(scope,runId)
    return this.runs.get(runId)!.rankEpoch
  }
  start(scope: Scope, raw: unknown, rankEpoch?: number) {
    this.prune()
    const {config, partition} = this.bestScope(scope, raw)
    if ([...this.runs.values()].some(r => r.scope.userId === scope.userId && !r.result))
      return fail('conflict', 'Existing active Sprint')
    if (this.runs.size >= RUN_LIMIT) return fail('unavailable', 'Sprint capacity')
    const id = randomBytes(24).toString('hex')
    const start = this.now()
    this.runs.set(id, { id, scope: {...scope}, config, partition, start, rankEpoch,
      expires: start + config.seconds * 1000 + SUBMISSION_GRACE_MS })
    return { runId: id, version: SPRINT_VERSION, config: {...config}, partition: {...partition},
      durationMs: config.seconds * 1000, submissionGraceMs: SUBMISSION_GRACE_MS, ranked: rankEpoch !== undefined }
  }
  cancel(scope:Scope, raw:unknown) {
    if(!exact(raw,['runId'])||typeof raw.runId!=='string'||!/^[0-9a-f]{48}$/.test(raw.runId))return fail('invalid','Invalid run ID')
    const run=this.runs.get(raw.runId)
    if(!run||run.scope.userId!==scope.userId||run.scope.roomId!==scope.roomId||run.scope.revision!==scope.revision)return fail('forbidden','Run unavailable')
    if(!run.result)this.runs.delete(run.id)
    return {cancelled:true}
  }
  submit(scope: Scope, raw: unknown) {
    this.prune()
    if (!exact(raw, ['runId','shots']) || typeof raw.runId !== 'string' || !/^[0-9a-f]{48}$/.test(raw.runId))
      return fail('invalid', 'Invalid Sprint submission')
    const run = this.runs.get(raw.runId)
    if (!run || run.scope.userId !== scope.userId || run.scope.roomId !== scope.roomId ||
        run.scope.revision !== scope.revision) return fail('forbidden', 'Run unavailable')
    if (this.now() - run.start < run.config.seconds * 1000) return fail('conflict', 'Run not complete')
    let digest: string, result: SprintResult
    try {
      const shots = parseSprintShots(raw.shots, run.config, run.partition)
      digest = createHash('sha256').update(JSON.stringify(shots)).digest('hex')
      if (run.result) {
        if (run.digest !== digest) return fail('conflict', 'Run already submitted')
        return { runId: run.id, result: {...run.result}, ranked: false as const }
      }
      result = replaySprint(run.config, run.partition, shots)
    } catch (error) {
      if (error instanceof SceneError) throw error
      return fail('invalid', 'Invalid Sprint receipt')
    }
    run.digest = digest
    run.result = result
    return { runId: run.id, result: {...result}, ranked: false as const }
  }
}
