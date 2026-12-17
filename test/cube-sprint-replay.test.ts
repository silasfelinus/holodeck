import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newSprint, toggleSprint, stepSprint, shootSprint } from '../packages/cube-world/sprint.ts'
import { replaySprint } from '../packages/cube-world/sprintReplay.ts'
import type { SprintShot, SprintPartition } from '../packages/cube-world/sprintReplay.ts'
import { targetPlacement } from '../packages/cube-world/comfort.ts'
import { SprintRuns } from '../apps/room-service/sprint-runs.ts'
const config = { seed: 20261214, seconds: 30 as const, difficulty: 'competitive' as const, stance: 'seated' as const }
const partition: SprintPartition = { device: 'desktop', reach: 'compact', height: 'low', hand: 'both' }
function shots() {
  let s = toggleSprint(newSprint(config))
  const list: SprintShot[] = []
  for (let i = 0; i < 10; i++) {
    const t = targetPlacement(s.target, config.stance, partition.reach, partition.height)
    const v = [t.x,t.y-1.25,t.z]
    const n = Math.hypot(...v)
    list.push({ tick: s.tick, origin: [0,1.25,0], direction: v.map(x => x/n) as SprintShot['direction'] })
    s = stepSprint(shootSprint(s,s.target.id),5)
  }
  return { list, s }
}
test('server replay derives score from calibrated rays, rejects forged receipts', () => {
  const {list,s} = shots()
  assert.deepEqual(replaySprint(config,partition,list), {score:s.score,hits:10,shots:10,bestCombo:10,accuracy:100})
  assert.throws(() => replaySprint(config,partition,[{...list[0], score: 99999}]))
  assert.throws(() => replaySprint(config,partition,[list[0],list[0]]))
  assert.throws(() => replaySprint(config,partition,[{...list[0],tick:1500}]))
  assert.throws(() => replaySprint(config,partition,[{...list[0],origin:[10,1.25,0]}]))
  assert.throws(() => replaySprint(config,partition,[{...list[0],direction:[0,0,2]}]))
  assert.equal(replaySprint(config,partition,[{...list[0]!,direction:[0.6,0,0.8]}]).hits,0)
})
test('server run binds actor room revision, time window and idempotent receipt', () => {
  let now=1000
  const runs=new SprintRuns(()=>now)
  const scope={userId:1,roomId:'room',revision:1}
  const cmd={seconds:30,difficulty:'competitive',stance:'seated',partition}
  const issued=runs.start(scope,cmd)
  const receipt={runId:issued.runId,shots:shots().list}
  assert.equal(issued.ranked,false)
  assert.throws(()=>runs.start(scope,cmd))
  assert.throws(()=>runs.submit(scope,receipt))
  now+=30000
  assert.throws(()=>runs.submit({...scope,userId:2},receipt))
  assert.throws(()=>runs.submit({...scope,revision:2},receipt))
  const accepted=runs.submit(scope,receipt)
  assert.equal(accepted.result.hits,10)
  assert.deepEqual(runs.submit(scope,receipt),accepted)
  assert.throws(()=>runs.submit(scope,{...receipt,shots:[]}))
  now+=15000
  assert.throws(()=>runs.submit(scope,receipt))
})
