// Archive complete owned batch evidence before optional scratch reclamation.
// Trusted private workspace and storage; no public admission or source deletion.
import { createHash } from 'node:crypto'
import { randomUUID } from 'node:crypto'
import { lstatSync, realpathSync, readdirSync, readFileSync, writeFileSync,
  mkdirSync, mkdtempSync, linkSync, openSync, fsyncSync, closeSync, renameSync, rmSync } from 'node:fs'
import { basename, dirname, resolve, relative, join, isAbsolute, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deliverBatch } from './unreal-batch-delivery.mjs'
import { collectBatch } from './unreal-export-batch.mjs'
import { cacheIdentity, packageFingerprint } from './unreal-batch-resume.mjs'

function check(ok, message) { if (!ok) throw Error(message) }
const hash = data => createHash('sha256').update(data).digest('hex')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
function contains(parent, child) {
  const rel = relative(parent, child)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}
function directory(path) {
  const full = resolve(path), stat = lstatSync(full)
  check(stat.isDirectory() && !stat.isSymbolicLink() &&
    relative(full, realpathSync(full)) === '', 'Expected ordinary directory')
  return full
}
function ordinary(path) {
  const stat = lstatSync(path)
  check(stat.isFile() && !stat.isSymbolicLink() &&
    relative(path, realpathSync(path)) === '', 'Expected ordinary file')
  return stat
}
function readEvidence(path) {
  check(ordinary(path).size <= 64 * 1024 ** 2, 'Oversized batch evidence')
  return readFileSync(path)
}
function readJson(path) { return JSON.parse(readEvidence(path).toString('utf8')) }
function inspectTree(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name)
    const stat = lstatSync(path)
    check(!stat.isSymbolicLink() && relative(path, realpathSync(path)) === '',
      'Redirected scratch entry; refusing reclamation')
    if (stat.isDirectory()) inspectTree(path)
    else check(stat.isFile(), 'Unexpected scratch entry')
  }
}
function ownedTree(folder, batch) {
  const allowedDirectories = new Set(['Content','Config','Saved','Intermediate','DerivedDataCache'])
  const allowedFiles = new Set(['HolodeckInventory.uproject','batch-cache-identity.json',
    'batch-request.json','inventory.json','batch-engine-result.json','batch-result.json'])
  for (const req of batch.requests) {
    check(/^[a-f0-9]{32}\.glb$/.test(req.filename), 'Unexpected output name')
    allowedFiles.add(req.filename)
    allowedFiles.add(req.filename + '.receipt.json')
  }
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    check(entry.isDirectory() ? allowedDirectories.has(entry.name) :
      entry.isFile() && allowedFiles.has(entry.name),
    'Unknown top-level scratch entry; refusing reclamation: ' + entry.name)
  }
  inspectTree(folder)
}
function publish(root, name, bytes) {
  const dest = join(root, name)
  const tempRoot = mkdtempSync(join(root, '.archive-'))
  try {
    const temp = join(tempRoot, 'manifest.json')
    writeFileSync(temp, bytes, { flag: 'wx' })
    const fd = openSync(temp, 'r+')
    try { fsyncSync(fd) } finally { closeSync(fd) }
    try { linkSync(temp, dest) } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    check(readEvidence(dest).equals(bytes), 'Conflicting immutable batch archive')
  } finally { rmSync(tempRoot, { recursive: true, force: true }) }
  return dest
}
export function archiveBatch(source, workspace, batchFolder, editorPath, ledgerPath, deliveryRoot,
  { reclaim = false } = {}) {
  const vault = directory(source), work = directory(workspace), folder = directory(batchFolder),
    root = directory(deliveryRoot)
  check(dirname(folder) === work && /^unreal-inventory-[A-Za-z0-9]+$/.test(basename(folder)),
    'Expected exact direct child batch workspace')
  for (const [a,b] of [[vault,work],[vault,root],[work,root]]) {
    check(!contains(a,b) && !contains(b,a), 'Vault, scratch and private root must be disjoint')
  }
  check(ordinary(join(folder,'HolodeckInventory.uproject')).size > 0, 'Missing isolated project')
  const batch = readJson(join(folder,'batch-request.json'))
  const identity = readJson(join(folder,'batch-cache-identity.json'))
  const editor = realpathSync(resolve(editorPath))
  check(basename(editor).toLowerCase() === 'unrealeditor-cmd.exe' &&
    same(identity, cacheIdentity(vault, editor, batch)), 'Current source or exporter identity differs')
  check(same(packageFingerprint(join(folder,'Content')), identity.sourceFingerprint),
    'Staged source bytes differ')
  const saved = readJson(join(folder,'batch-result.json'))
  const engine = readJson(join(folder,'batch-engine-result.json'))
  check(saved.status === 'batch-finished' && engine.schemaVersion === 1 &&
    Array.isArray(batch.requests) && batch.requests.length >= 1 && batch.requests.length <= 25 &&
    Array.isArray(engine.results) && engine.results.length === batch.requests.length &&
    engine.results.every((row,i) => row.status === 'exported' &&
      row.objectPath === batch.requests[i].objectPath && row.filename === batch.requests[i].filename),
    'Only completed successful export windows can be archived')
  const actual = collectBatch(folder,batch,{engineSucceeded:true})
  check(same(actual,saved) && actual.results.every(row => row.status === 'exported-pending-validation'),
    'Completed batch evidence changed')
  if (reclaim) ownedTree(folder,batch)
  // Rechecks entitlement, current plan and all copied bytes; no model overwritten.
  const delivery = deliverBatch(vault,folder,ledgerPath,root)
  check(delivery.delivered.length === batch.requests.length, 'Incomplete private delivery')
  const evidence = {}
  for (const name of ['batch-cache-identity.json','batch-request.json','inventory.json',
    'batch-engine-result.json','batch-result.json','HolodeckInventory.uproject',
    ...batch.requests.map(req => req.filename + '.receipt.json')]) {
    evidence[name] = readEvidence(join(folder,name)).toString('base64')
  }
  // Archive paths relative to private storage, not machine-specific mount paths.
  const deliveries = delivery.delivered.map(row => ({
    objectPath: row.objectPath, sha256: row.sha256,
    model: relative(root,row.modelPath).split(sep).join('/'),
    receipt: relative(root,row.receiptPath).split(sep).join('/'),
    receiptSha256: hash(readEvidence(row.receiptPath)),
  }))
  const manifest = { schemaVersion:1, status:'private-batch-archived',
    cacheIdentity:identity, batch, evidence, deliveries,
    validationApproved:false, catalogApproved:false }
  const bytes = Buffer.from(JSON.stringify(manifest,null,2))
  check(bytes.length <= 64 * 1024 ** 2, 'Oversized batch archive')
  const archiveRoot = join(root,'unreal-batch-archives')
  mkdirSync(archiveRoot,{recursive:true})
  const archive = publish(directory(archiveRoot),hash(bytes)+'.json',bytes)
  if (reclaim) {
    // Only this exact completed owned directory. Preserve unknown files or
    // unresolved batches. Re-read private delivery after durable archive.
    ownedTree(folder,batch)
    check(same(deliverBatch(vault,folder,ledgerPath,root),delivery) &&
      readEvidence(archive).equals(bytes), 'Delivery or archive changed before reclamation')
    const retired = join(work,'unreal-inventory-reclaim-'+randomUUID())
    renameSync(folder,retired)
    // A failed removal leaves a clearly named retired scratch folder.
    rmSync(retired,{recursive:true,force:false})
  }
  return { status:'private-batch-archived', archive, delivered:deliveries.length,
    reclaimed:reclaim, catalogApproved:false }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2)
    const reclaim=args[0]==='--reclaim'
    if(reclaim) args.shift()
    check(args.length===6,'Usage: node tools/unreal-batch-archive.mjs [--reclaim] SOURCE WORKSPACE BATCH EDITOR LEDGER PRIVATE_ROOT')
    console.log(JSON.stringify(archiveBatch(...args,{reclaim}),null,2))
  } catch(error) { console.error('Archive rejected:',error.message); process.exitCode=1 }
}
