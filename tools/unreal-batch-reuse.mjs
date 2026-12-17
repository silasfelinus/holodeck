// Archive-first batch wrapper. Keeps export fingerprint inputs unchanged.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cacheIdentity } from './unreal-batch-resume.mjs'
import { prepareBatch, runBatch } from './unreal-export-batch.mjs'
import { inspectFile } from './inspect-glb.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
function check(ok,message) { if(!ok) throw Error(message) }
function ordinary(path,dir=false) {
  const full=resolve(path), stat=lstatSync(full)
  check(!stat.isSymbolicLink() && (dir?stat.isDirectory():stat.isFile()) &&
    relative(full,realpathSync(full))==='', 'Redirected archive input')
  return full
}
function read(path,limit=64*1024**2) {
  const file=ordinary(path)
  check(lstatSync(file).size<=limit,'Oversized archive evidence')
  return readFileSync(file)
}
function contains(a,b) {
  const rel=relative(a,b)
  return rel==='' || (!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep))
}
function evidence(manifest,name) {
  const value=manifest.evidence?.[name]
  check(typeof value==='string' && value.length<=64*1024**2,'Missing archive evidence')
  const bytes=Buffer.from(value,'base64')
  check(bytes.toString('base64')===value,'Invalid archive evidence encoding')
  return bytes
}
function record(manifest,name) { return JSON.parse(evidence(manifest,name)) }

export function findArchivedBatch(privateRoot,identity,batch) {
  const root=ordinary(privateRoot,true)
  const dir=join(root,'unreal-batch-archives')
  if(!existsSync(dir)) return null
  ordinary(dir,true)
  for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    if(!entry.isFile()||!/^[a-f0-9]{64}\.json$/.test(entry.name)) continue
    const archive=join(dir,entry.name)
    try {
      const bytes=read(archive)
      check(hash(bytes)+'.json'===entry.name,'Archive hash mismatch')
      const m=JSON.parse(bytes)
      if(m.schemaVersion!==1||m.status!=='private-batch-archived'||!same(m.cacheIdentity,identity)||!same(m.batch,batch)) continue
      check(m.catalogApproved===false&&m.validationApproved===false,'Unexpected approval')
      check(same(record(m,'batch-cache-identity.json'),identity)&&same(record(m,'batch-request.json'),batch)&&
        hash(evidence(m,'inventory.json'))===batch.inventorySha256,'Archive identity mismatch')
      const saved=record(m,'batch-result.json'), engine=record(m,'batch-engine-result.json')
      check(saved.schemaVersion===1&&saved.status==='batch-finished'&&saved.inventorySha256===batch.inventorySha256&&
        saved.catalogApproved===false&&same(saved.held,batch.held)&&saved.nextOffset===batch.nextOffset&&
        saved.totalCandidates===batch.totalCandidates&&Array.isArray(saved.results)&&saved.results.length===batch.requests.length&&
        engine.schemaVersion===1&&Array.isArray(engine.results)&&engine.results.length===batch.requests.length&&
        Array.isArray(m.deliveries)&&m.deliveries.length===batch.requests.length,'Incomplete archived window')
      const results=batch.requests.map((request,i)=>{
        const item=saved.results[i], row=m.deliveries[i], receipt=record(m,request.filename+'.receipt.json')
        check(same(item.request,request)&&item.status==='exported-pending-validation'&&item.catalogApproved===false&&
          receipt.schemaVersion===1&&receipt.status==='exported'&&receipt.objectPath===request.objectPath&&
          receipt.filename===request.filename&&Array.isArray(receipt.warnings)&&
          receipt.warnings.every(w=>typeof w==='string')&&same(receipt.warnings,item.warnings)&&
          same(engine.results[i],receipt),'Archived engine receipt mismatch')
        const digest=item.metrics?.sha256
        check(typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)&&row.sha256===digest&&
          row.objectPath===request.objectPath,'Archived artifact identity mismatch')
        const provenance={source:identity.source,request}
        const prefix='unreal-candidates/'+digest+'/'
        const receiptName='source-'+hash(JSON.stringify(provenance))+'.json'
        check(row.model===prefix+'model.glb'&&row.receipt===prefix+receiptName,'Invalid archive locator')
        const model=ordinary(join(root,row.model)), marker=read(join(root,row.receipt),4*1024**2)
        check(hash(marker)===row.receiptSha256,'Delivery receipt digest mismatch')
        const metrics=inspectFile(model,{sourceBundle:true})
        check(same(metrics,item.metrics),'Archived GLB changed')
        check(same(JSON.parse(marker),{schemaVersion:1,status:'private-candidate-delivered',
          artifact:'model.glb',metrics,provenance,exporterWarnings:item.warnings,
          warningsComplete:false,validationApproved:false,catalogApproved:false}),'Delivery provenance mismatch')
        return {...item,modelPath:model,receiptPath:join(root,row.receipt)}
      })
      return {schemaVersion:1,status:'archived-batch-reused',reused:true,archive,
        inventorySha256:batch.inventorySha256,nextOffset:batch.nextOffset,
        totalCandidates:batch.totalCandidates,held:batch.held,results,catalogApproved:false}
    } catch {
      // Corrupt archives are never hits; leave the evidence untouched.
    }
  }
  return null
}

export function runArchiveFirst(source,workspace,editorPath,inventoryPath,ledgerPath,privateRoot,options={}) {
  const vault=ordinary(source,true), work=ordinary(workspace,true), root=ordinary(privateRoot,true)
  for(const [a,b] of [[vault,work],[vault,root],[work,root]])
    check(!contains(a,b)&&!contains(b,a),'Source, workspace and private root must be disjoint')
  const batch=prepareBatch(readFileSync(inventoryPath),JSON.parse(readFileSync(ledgerPath,'utf8')),vault,options)
  if(batch.requests.length) {
    const editor=realpathSync(resolve(editorPath))
    check(basename(editor).toLowerCase()==='unrealeditor-cmd.exe'&&lstatSync(editor).isFile(),'Expected Unreal editor')
    const identity=cacheIdentity(vault,editor,batch)
    const cached=findArchivedBatch(root,identity,batch)
    if(cached) return cached
  }
  return runBatch(vault,work,editorPath,inventoryPath,ledgerPath,options)
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2)
    check(args.length===6||args.length===8,'Usage: node tools/unreal-batch-reuse.mjs SOURCE WORKSPACE EDITOR INVENTORY LEDGER PRIVATE_ROOT [OFFSET LIMIT]')
    const result=runArchiveFirst(...args.slice(0,6),args.length===8?{offset:Number(args[6]),limit:Number(args[7])}:{})
    console.log(JSON.stringify(result,null,2))
    if(!['batch-finished','archived-batch-reused'].includes(result.status)||result.results.some(r=>r.status!=='exported-pending-validation'))process.exitCode=1
  }catch(error){console.error('Batch rejected:',error.message);process.exitCode=1}
}
