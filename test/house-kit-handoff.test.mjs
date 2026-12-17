import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deliverHouseKit } from '../tools/house-kit-handoff.mjs'

test('real original kit generation feeds existing private intake without external assets',t=>{
  const probe=spawnSync(process.platform==='win32'?'python':'python3',
    ['-I','-c','import sys; print(sys.executable)'],{encoding:'utf8',shell:false,timeout:10000})
  assert.equal(probe.status,0,'Python is required for the original kit integration test')
  const python=probe.stdout.trim()
  const root=mkdtempSync(join(realpathSync(tmpdir()),'kr-house-delivery-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const work=join(root,'scratch'),dest=join(root,'private')
  mkdirSync(work);mkdirSync(dest)
  assert.throws(()=>deliverHouseKit(python,work,work),/disjoint/)
  const first=deliverHouseKit(python,work,dest)
  assert.equal(first.delivered.length,12)
  assert.equal(first.catalogApproved,false)
  assert.equal(first.validationApproved,false)
  const lounge=first.delivered.find(x=>x.receipt.provenance.path==='nexus-lounge.glb')
  assert.match(lounge.receipt.provenance.evidence,/13504 instance triangles/)
  assert.equal(lounge.receipt.metrics.bytes,459292)
  assert.equal(lounge.receipt.catalogApproved,false)
  const second=deliverHouseKit(python,work,dest)
  assert.deepEqual(second.delivered,first.delivered)
  assert.equal(readdirSync(join(dest,'portable-candidates')).length,12)
  assert.equal(JSON.parse(readFileSync(second.generatorReceipt,'utf8')).thirdPartyInputs.length,0)
})
