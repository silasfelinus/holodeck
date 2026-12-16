import { test } from 'node:test'
import assert from 'node:assert/strict'
import { samplePack, assessPack } from '../tools/pack-triage.mjs'

const row = (folder, name, className = 'StaticMesh') => ({ packageName: '/Game/Kit/' + folder + '/' + name, assetName: name, className })
const rows = [row('A','A'), row('A','B'), row('B','C'), row('C','D'), row('D','E'), row('D','F'),
  row('Actors','Creature','SkeletalMesh'), row('Clips','Idle','AnimSequence'), row('Maps','Demo','World'), row('Tex','T','Texture2D')]
const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, assets: rows }))
const plan = samplePack(bytes,'Kit')
const review = () => ({ schemaVersion: 1, inventorySha256: plan.inventorySha256, pack: 'Kit', samples: plan.samples.map(x => x.objectPath),
  licenseEvidence: 'synthetic test only', rights: { inspection:'allowed', rendering:'allowed', conversion:'allowed', privateBrowserDelivery:'allowed', generativeAI:'denied' },
  scores: Object.fromEntries(Object.keys(plan.scores).map(x => [x,{ score:2,evidence:'synthetic test only' }])) })

test('bounded diverse metadata sample, deterministic across ordering; no approval', () => {
  assert.equal(plan.assets,10)
  assert.equal(plan.samples.length,5)
  assert.equal(new Set(plan.samples.map(x=>x.objectPath)).size,5)
  assert.equal(new Set(plan.samples.map(x=>x.className)).size,4)
  assert.deepEqual(samplePack(Buffer.from(JSON.stringify({ schemaVersion:1, assets:[...rows].reverse() })),'Kit').samples,plan.samples)
  assert.ok(Object.values(plan.rights).every(x=>x==='unreviewed'))
  assert.ok(Object.values(plan.scores).every(x=>x===null))
  assert.equal(plan.executable,false)
  assert.throws(()=>samplePack(bytes,'Unknown'),/absent/)
  assert.throws(()=>samplePack(Buffer.from(JSON.stringify({schemaVersion:1,assets:[rows[0],rows[0]]})),'Kit'),/Duplicate/)
})
test('rights and unknown quality independently gate recommendations', () => {
  const r=review()
  assert.equal(assessPack(bytes,'Kit',r).recommendation,'prioritize-for-review')
  assert.equal(assessPack(bytes,'Kit',r).rights.generativeAI,'denied')
  r.scores.houseFit=null
  assert.equal(assessPack(bytes,'Kit',r).total,null)
  assert.equal(assessPack(bytes,'Kit',r).recommendation,'sample-and-assess')
  r.rights.rendering='unreviewed'
  assert.equal(assessPack(bytes,'Kit',r).recommendation,'hold-for-rights-review')
  r.rights.rendering='allowed';r.scores.houseFit={score:2,evidence:'test'};r.rights.conversion='denied'
  assert.equal(assessPack(bytes,'Kit',r).recommendation,'hold-for-conversion-or-delivery-rights')
  r.rights.conversion='allowed';for(const x of Object.keys(r.scores))r.scores[x]={score:1,evidence:'test'}
  assert.equal(assessPack(bytes,'Kit',r).recommendation,'cherry-pick-for-review')
  for(const x of Object.keys(r.scores))r.scores[x]={score:0,evidence:'test'}
  assert.equal(assessPack(bytes,'Kit',r).recommendation,'skip-low-value')
})
test('rejects stale or unsupported assessments and missing evidence', () => {
  const r=review()
  assert.throws(()=>assessPack(Buffer.concat([bytes,Buffer.from(' ')]),'Kit',r),/match/)
  assert.throws(()=>assessPack(bytes,'Kit',{...r,samples:[]}),/match/)
  r.scores.reuse={score:2,evidence:''}
  assert.throws(()=>assessPack(bytes,'Kit',r),/evidence-backed/)
  r.scores.reuse=null;r.rights.generativeAI='maybe'
  assert.throws(()=>assessPack(bytes,'Kit',r),/rights decision/)
})
