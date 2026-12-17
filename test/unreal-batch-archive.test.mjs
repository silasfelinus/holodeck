import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, realpathSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepareBatch, collectBatch } from '../tools/unreal-export-batch.mjs'
import { cacheIdentity } from '../tools/unreal-batch-resume.mjs'
import { archiveBatch } from '../tools/unreal-batch-archive.mjs'
import { findArchivedBatch, runArchiveFirst } from '../tools/unreal-batch-reuse.mjs'

function glb() {
  const doc={asset:{version:'2.0'},buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteLength:36}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}]}
  const raw=Buffer.from(JSON.stringify(doc)), json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)])
  const buf=Buffer.alloc(28+json.length+36)
  buf.write('glTF');buf.writeUInt32LE(2,4);buf.writeUInt32LE(buf.length,8)
  buf.writeUInt32LE(json.length,12);buf.writeUInt32LE(0x4e4f534a,16);json.copy(buf,20)
  buf.writeUInt32LE(36,20+json.length);buf.writeUInt32LE(0x004e4942,24+json.length)
  return buf
}
function fixture(t) {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'ue-archive-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const source=join(root,'source'),work=join(root,'work'),folder=join(work,'unreal-inventory-fixture')
  const dest=join(root,'private'),editor=join(root,'UnrealEditor-Cmd.exe'),ledgerPath=join(root,'ledger.json')
  for(const p of [join(source,'Content'),join(folder,'Content'),dest]) mkdirSync(p,{recursive:true})
  for(const p of [source,folder]) writeFileSync(join(p,'Content','Pot.uasset'),'fixture')
  writeFileSync(editor,'fixture')
  const inventory=Buffer.from(JSON.stringify({schemaVersion:1,engine:'5.7.4',
    assets:[{packageName:'/Game/Pack/Meshes/Pot',assetName:'Pot',className:'StaticMesh',dependencies:[]}]}))
  const ledger={schemaVersion:1,packs:[{sourcePath:source,mount:'Pack',license:'fab-standard-personal',
    ueOnly:false,privateProjectUse:true,registryPilot:true,
    entitlement:{kind:'fab-library-record',reference:'synthetic acquired record fixture'}}]}
  writeFileSync(ledgerPath,JSON.stringify(ledger))
  const batch=prepareBatch(inventory,ledger,source)
  const req=batch.requests[0]
  const put=(name,data)=>writeFileSync(join(folder,name),JSON.stringify(data))
  put('HolodeckInventory.uproject',{FileVersion:3})
  put('batch-request.json',batch)
  put('batch-cache-identity.json',cacheIdentity(source,editor,batch))
  writeFileSync(join(folder,'inventory.json'),inventory)
  writeFileSync(join(folder,req.filename),glb())
  const receipt={schemaVersion:1,objectPath:req.objectPath,filename:req.filename,status:'exported',warnings:[]}
  put(req.filename+'.receipt.json',receipt)
  put('batch-engine-result.json',{schemaVersion:1,results:[receipt]})
  put('batch-result.json',collectBatch(folder,batch,{engineSucceeded:true}))
  return {source,work,folder,dest,args:[source,work,folder,editor,ledgerPath,dest]}
}
test('archive and readback precede optional exact owned scratch reclamation',t=>{
  const f=fixture(t)
  const first=archiveBatch(...f.args)
  assert.equal(first.reclaimed,false)
  assert.ok(existsSync(f.folder))
  const final=archiveBatch(...f.args,{reclaim:true})
  assert.equal(final.archive,first.archive)
  assert.equal(final.reclaimed,true)
  assert.equal(existsSync(f.folder),false)
  assert.ok(existsSync(join(f.source,'Content','Pot.uasset')))
  const archive=JSON.parse(readFileSync(final.archive))
  assert.equal(archive.catalogApproved,false)
  assert.ok(existsSync(join(f.dest,archive.deliveries[0].model)))
})
test('unknown scratch files and changed source block reclamation',t=>{
  const f=fixture(t)
  writeFileSync(join(f.folder,'personal.txt'),'keep')
  assert.throws(()=>archiveBatch(...f.args,{reclaim:true}),/Unknown top-level/)
  assert.ok(existsSync(join(f.folder,'personal.txt')))
  writeFileSync(join(f.source,'Content','Pot.uasset'),'changed')
  assert.throws(()=>archiveBatch(...f.args),/identity differs/)
  assert.ok(existsSync(f.folder))
})


test('archive-first reuse works after scratch removal and refuses changed stored bytes',t=>{
  const f=fixture(t)
  const [source,work,folder,editor,ledgerPath,dest]=f.args
  const inventory=readFileSync(join(folder,'inventory.json'))
  const inventoryPath=join(work,'approved-inventory.json')
  writeFileSync(inventoryPath,inventory)
  const batch=prepareBatch(inventory,JSON.parse(readFileSync(ledgerPath)),source)
  const identity=cacheIdentity(source,editor,batch)
  const archived=archiveBatch(...f.args,{reclaim:true})
  assert.equal(existsSync(folder),false)
  const result=runArchiveFirst(source,work,editor,inventoryPath,ledgerPath,dest)
  assert.equal(result.status,'archived-batch-reused')
  assert.equal(result.archive,archived.archive)
  assert.equal(result.results.length,1)
  assert.equal(result.catalogApproved,false)
  assert.equal(findArchivedBatch(dest,{...identity,changed:true},batch),null)
  const data=readFileSync(result.results[0].modelPath)
  data[data.length-1]^=1
  writeFileSync(result.results[0].modelPath,data)
  assert.equal(findArchivedBatch(dest,identity,batch),null)
})
