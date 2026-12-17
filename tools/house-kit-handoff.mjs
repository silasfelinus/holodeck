// Generate original CPU-only fixtures and reuse the existing private GLB intake.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readFileSync, realpathSync, readdirSync } from 'node:fs'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectFile } from './inspect-glb.mjs'
import { stageReviewedGlbReport } from './asset-intake.mjs'

const names = ['wall','portal','terminal','floor','corner','window','light',
  'pod-seat','seed-planter','assembly','nexus-port','nexus-lounge']
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const generator = fileURLToPath(new URL('./house-kit.py', import.meta.url))
const allowedEnv = new Set(['PATH','SYSTEMROOT','WINDIR','COMSPEC','PATHEXT',
  'TEMP','TMP','TMPDIR','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','LANG','LC_ALL'])
function check(ok, message) { if (!ok) throw Error(message) }
function contains(a,b) {
  const rel = relative(a,b)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}
function ordinary(path, dir = false) {
  const full = resolve(path), stat = lstatSync(full)
  check(!stat.isSymbolicLink() && (dir ? stat.isDirectory() : stat.isFile()) &&
    relative(full, realpathSync(full)) === '', 'Expected ordinary local file or directory')
  return full
}

export function deliverHouseKit(pythonPath, workspace, privateRoot) {
  check(isAbsolute(pythonPath), 'Use an absolute installed Python executable path')
  // A normal installation may expose python through a symlink. Resolve it
  // once and invoke the actual executable, never a shell or user command.
  const python = realpathSync(pythonPath)
  check(/^python(?:3(?:\.\d+)?)?(?:\.exe)?$/i.test(basename(python)) &&
    lstatSync(python).isFile(), 'Expected installed Python executable')
  const work = ordinary(workspace,true), dest = ordinary(privateRoot,true)
  check(!contains(work,dest) && !contains(dest,work), 'Scratch and private storage must be disjoint')
  const generatorDigest = hash(readFileSync(generator))
  const runRoot = mkdtempSync(join(work,'house-kit-'))
  const output = join(runRoot,'kit')
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => allowedEnv.has(k.toUpperCase())))
  const execution = spawnSync(python,['-I',generator,output], {
    cwd:runRoot,env,shell:false,encoding:'utf8',timeout:120_000,maxBuffer:1024*1024,
  })
  check(!execution.error && execution.status === 0, 'Original kit generation failed; retained scratch: ' + runRoot)
  check(hash(readFileSync(generator)) === generatorDigest, 'Generator changed during execution')
  const receiptPath = ordinary(join(output,'receipt.json'))
  check(lstatSync(receiptPath).size <= 128*1024, 'Oversized generator receipt')
  const bytes = readFileSync(receiptPath)
  const receipt = JSON.parse(bytes)
  check(receipt.schemaVersion === 1 && receipt.style === 'kr-house-v1' &&
    receipt.source === 'original procedural geometry' &&
    receipt.generatorSha256 === generatorDigest && receipt.approval === 'candidate-only' &&
    receipt.units === 'meters' && receipt.up === '+Y' && receipt.front === '+Z' &&
    Array.isArray(receipt.thirdPartyInputs) && receipt.thirdPartyInputs.length === 0 &&
    Array.isArray(receipt.artifacts) && receipt.artifacts.length === names.length &&
    new Set(receipt.artifacts.map(a=>a.name)).size === names.length &&
    names.every(name=>receipt.artifacts.some(a=>a.name===name)), 'Invalid original generator receipt')
  const expected = new Set(['receipt.json',...names.map(n=>n+'.glb')])
  check(readdirSync(output).every(name=>expected.has(name)), 'Unexpected generator output')
  const sourceId = 'original-kr-house-v1'
  const files = [], assets = []
  for (const artifact of receipt.artifacts) {
    const path = artifact.name+'.glb'
    const metrics = inspectFile(ordinary(join(output,path)),{sourceBundle:true})
    check(metrics.sha256 === artifact.sha256 && metrics.bytes === artifact.bytes &&
      metrics.estimatedDefinitionTriangles === artifact.definitionTriangles &&
      Number.isSafeInteger(artifact.instances) && artifact.instances>0 &&
      Number.isSafeInteger(artifact.instanceTriangles) &&
      artifact.instanceTriangles>=artifact.definitionTriangles &&
      artifact.instanceTriangles<=(artifact.name.startsWith('nexus-')||artifact.name==='assembly'?150000:10000) &&
      metrics.embeddedImages===0 && metrics.animations===0 && metrics.skins===0,
      'Original artifact metrics mismatch: ' + artifact.name)
    files.push({root:sourceId,path,format:'portable-glb',inspection:{status:'inspected',metrics}})
    // This policy applies only to bytes just produced by the repository's
    // fixed original generator; it is not an entitlement for imported packs.
    assets.push({root:sourceId,path,sha256:metrics.sha256,
      evidence:'Original procedural kit, generator SHA-256 '+generatorDigest+
        '; generator receipt SHA-256 '+hash(bytes)+'; '+artifact.instances+
        ' instances; '+artifact.instanceTriangles+' instance triangles; no third-party inputs',
      conversion:'allowed',privateBrowserDelivery:'allowed'})
  }
  const delivered = stageReviewedGlbReport({schemaVersion:1,roots:[{id:sourceId,path:output}],files},
    {schemaVersion:1,assets},dest)
  return {schemaVersion:1,status:'original-kit-private-candidates',generatorSha256:generatorDigest,
    generatorReceipt:receiptPath,delivered,validationApproved:false,catalogApproved:false}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    check(process.argv.length===5,'Usage: node tools/house-kit-handoff.mjs ABSOLUTE_PYTHON SCRATCH PRIVATE_ROOT')
    console.log(JSON.stringify(deliverHouseKit(...process.argv.slice(2)),null,2))
  }catch(error){console.error('Kit handoff rejected:',error.message);process.exitCode=1}
}
