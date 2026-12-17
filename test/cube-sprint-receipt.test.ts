import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSprintIssue, SprintReceipt, verifySprintResult } from '../packages/cube-world/sprintReceipt.ts'
import type { SprintRequest } from '../packages/cube-world/sprintReceipt.ts'
import { replaySprint } from '../packages/cube-world/sprintReplay.ts'
const request: SprintRequest = { seconds: 30, difficulty: 'relaxed', stance: 'seated', partition: { device: 'desktop', reach: 'compact', height: 'low', hand: 'both' } }
const raw = { runId: 'a'.repeat(48), version: 1, ranked: false, config: { seed: 42, seconds: 30, difficulty: 'relaxed', stance: 'seated' }, partition: request.partition, durationMs: 30000, submissionGraceMs: 15000 }
test('validates server issue and rejects different rules or partition', () => {
  const issued = parseSprintIssue(raw, request)
  assert.equal(issued.config.seed, 42)
  assert.throws(() => parseSprintIssue({...raw, version: 2}, request))
  assert.throws(() => parseSprintIssue({...raw, ranked: true}, request))
  assert.throws(() => parseSprintIssue({...raw, partition: {...request.partition, device:'xr'}}, request))
})
test('receipt copies shots, rejects invalid timing and verifies server replay', () => {
  const issued = parseSprintIssue(raw, request)
  const receipt = new SprintReceipt(issued)
  receipt.append({ tick: 0, origin: [0,1.25,0], direction: [0,0,1] })
  assert.throws(() => receipt.append({ tick: 0, origin: [0,1.25,0], direction: [0,0,1] }))
  const submission = receipt.submission()
  const result = replaySprint(issued.config, issued.partition, submission.shots)
  assert.deepEqual(verifySprintResult({runId:issued.runId, ranked:false, result}, issued, submission.shots),result)
  assert.throws(() => verifySprintResult({runId:issued.runId, ranked:false, result:{...result, score:99999}}, issued, submission.shots))
  submission.shots[0]!.origin[0] = 999
  assert.equal(receipt.submission().shots[0]!.origin[0],0)
})
