import { newSprint, SPRINT_VERSION } from './sprint.ts'
import type { SprintConfig } from './sprint.ts'
import { parsePartition, parseSprintShots, replaySprint } from './sprintReplay.ts'
import type { SprintPartition, SprintShot, SprintResult } from './sprintReplay.ts'

export type SprintRequest = Omit<SprintConfig, 'seed'> & { partition: SprintPartition; ranked?: true }
export type SprintIssue = { runId: string; config: SprintConfig; partition: SprintPartition; durationMs: number; submissionGraceMs: number; ranked: boolean }
export type SprintTransport = {
  available: () => boolean
  start: (request: SprintRequest) => Promise<unknown>
  submit: (request: { runId: string; shots: SprintShot[] }) => Promise<unknown>
  cancel: (runId:string) => Promise<unknown>
  leaderboard: (request:SprintRequest) => Promise<unknown>
  withdraw: (request:SprintRequest) => Promise<unknown>
}
function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid Sprint response')
  return raw as Record<string, unknown>
}
export function parseSprintIssue(raw: unknown, request: SprintRequest): SprintIssue {
  const body = object(raw), c = object(body.config)
  if (typeof body.runId !== 'string' || !/^[0-9a-f]{48}$/.test(body.runId) ||
      body.version !== SPRINT_VERSION || body.ranked !== (request.ranked === true) ||
      c.seconds !== request.seconds || c.difficulty !== request.difficulty || c.stance !== request.stance ||
      body.durationMs !== request.seconds * 1000 || typeof body.submissionGraceMs !== 'number' ||
      !Number.isSafeInteger(body.submissionGraceMs) || body.submissionGraceMs < 1 || body.submissionGraceMs > 60000)
    throw Error('Unexpected Sprint issuance')
  const config = newSprint({ seed: c.seed, seconds: c.seconds, difficulty: c.difficulty, stance: c.stance } as SprintConfig).config
  const partition = parsePartition(body.partition)
  if (Object.keys(request.partition).some(k => partition[k as keyof SprintPartition] !== request.partition[k as keyof SprintPartition]))
    throw Error('Unexpected Sprint partition')
  return { runId: body.runId, config, partition, durationMs: body.durationMs as number, submissionGraceMs: body.submissionGraceMs, ranked: body.ranked === true }
}
export function verifySprintResult(raw: unknown, issued: SprintIssue, shots: SprintShot[]): SprintResult {
  const body = object(raw), result = object(body.result)
  if (body.runId !== issued.runId || typeof body.ranked !== 'boolean' || (body.ranked && !issued.ranked)) throw Error('Unexpected Sprint result')
  const expected = replaySprint(issued.config, issued.partition, shots)
  if (Object.keys(expected).some(k => result[k] !== expected[k as keyof SprintResult])) throw Error('Sprint replay mismatch')
  return expected
}
export function parsePersonalBest(raw: unknown, issued: SprintIssue): SprintResult {
  const row = object(object(raw).personalBest)
  const { score, hits, shots, bestCombo, accuracy } = row
  if (typeof score !== 'number' || typeof hits !== 'number' || typeof shots !== 'number' ||
      typeof bestCombo !== 'number' || typeof accuracy !== 'number' ||
      ![score,hits,shots,bestCombo].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      shots > issued.config.seconds * 10 || hits > shots || bestCombo > hits ||
      score < hits * 100 || score > hits * 500 ||
      accuracy !== (shots ? Math.round(10000*hits/shots)/100 : 0)) throw Error('Invalid personal best')
  return {score,hits,shots,bestCombo,accuracy}
}
export function parseLeaderboard(raw:unknown): {rank:number; self:boolean; score:number; accuracy:number}[] {
  const rows=object(raw).rows
  if(!Array.isArray(rows)||rows.length>257)throw Error('Invalid leaderboard')
  let prior=0
  return rows.map((raw,i)=>{
    const row=object(raw)
    if(typeof row.rank!=='number'||!Number.isSafeInteger(row.rank)||row.rank<1||row.rank<prior||row.rank>i+1||
       typeof row.self!=='boolean'||typeof row.score!=='number'||!Number.isSafeInteger(row.score)||row.score<0||row.score>450000||
       typeof row.accuracy!=='number'||!Number.isFinite(row.accuracy)||row.accuracy<0||row.accuracy>100)throw Error('Invalid ranking row')
    prior=row.rank
    return {rank:row.rank,self:row.self,score:row.score,accuracy:row.accuracy}
  })
}
export class SprintReceipt {
  readonly issue: SprintIssue
  private shots: SprintShot[] = []
  constructor(issue: SprintIssue) { this.issue = issue }
  append(shot: SprintShot) {
    // Validate the new ordered list before changing it; maximum 900 shots.
    this.shots = parseSprintShots([...this.shots, shot], this.issue.config, this.issue.partition)
  }
  submission() { return { runId: this.issue.runId, shots: this.shots.map(s => ({ ...s, origin: [...s.origin] as SprintShot['origin'], direction: [...s.direction] as SprintShot['direction'] })) } }
}
