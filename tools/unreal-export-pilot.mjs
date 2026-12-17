// One licensed static mesh export attempt. Never admits assets to the catalog.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { planStaticMeshExports } from './unreal-export-plan.mjs'
import { stageProject } from './unreal-inventory.mjs'
import { inspectFile } from './inspect-glb.mjs'
import { preparePackPilot } from './fab-pack-policy.mjs'

function check(ok, message) {
  if (!ok) throw Error(message)
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

export function preparePilot(inventory, review, objectPath) {
  const plan = planStaticMeshExports(inventory, review, [objectPath])
  const entry = plan.entries[0]
  check(entry.status === 'eligible-for-export-review',
    'Export blocked: ' + entry.reasons.join('; '))
  const approval = review.pilotApproval
  check(approval?.objectPath === objectPath &&
    approval.inventorySha256 === plan.inventorySha256 &&
    approval.dependencyAudit === 'confirmed' &&
    typeof approval.reference === 'string' &&
    approval.reference.trim() && approval.reference.length <= 1000,
    'Explicit local pilot approval and complete dependency audit required')
  return {
    schemaVersion: 1, inventorySha256: plan.inventorySha256,
    objectPath, filename: entry.proposedFilename,
    approvalReference: approval.reference,
  }
}

export function runPilot(source, workspace, editorPath, inventoryPath, reviewPath, objectPath, { packLedger = false } = {}) {
  const editor = realpathSync(resolve(editorPath))
  check(basename(editor).toLowerCase() === 'unrealeditor-cmd.exe' &&
    lstatSync(editor).isFile(), 'Expected installed UnrealEditor-Cmd.exe')
  // Rights checks precede staging or launching the engine.
  const inventory = readFileSync(inventoryPath)
  const review = JSON.parse(readFileSync(reviewPath, 'utf8'))
  const request = packLedger ? preparePackPilot(inventory, review, source, objectPath) :
    preparePilot(inventory, review, objectPath)
  const staged = stageProject(source, workspace)
  const project = JSON.parse(readFileSync(staged.project, 'utf8'))
  project.Plugins.push({ Name: 'GLTFExporter', Enabled: true })
  writeFileSync(staged.project, JSON.stringify(project, null, 2))
  const requestPath = join(staged.folder, 'pilot-request.json')
  writeFileSync(requestPath, JSON.stringify(request, null, 2), { flag: 'wx' })
  const inventoryOut = join(staged.folder, 'inventory.json')
  const output = join(staged.folder, request.filename)
  const receiptPath = join(staged.folder, 'pilot-engine-receipt.json')
  const script = fileURLToPath(new URL('./unreal-export-pilot.py', import.meta.url))
  console.log('Isolated export workspace:', staged.folder)
  // Material baking can require rendering. Do not use NullRHI here.
  const result = spawnSync(editor, [staged.project, '-run=pythonscript',
    '-script=' + script, '-unattended', '-nop4', '-nosplash', '-nosound',
    '-AllowCommandletRendering'], {
    cwd: staged.folder, shell: false, stdio: 'inherit', timeout: 30 * 60 * 1000,
    env: { ...process.env, HOLODECK_UNREAL_INVENTORY_OUT: inventoryOut },
  })
  check(!result.error && result.status === 0, 'Unreal export failed; retain workspace')
  check(digest(readFileSync(inventoryOut)) === request.inventorySha256,
    'Fresh registry differs from approved inventory')
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'))
  check(receipt.schemaVersion === 1 && receipt.objectPath === objectPath &&
    receipt.filename === request.filename && Array.isArray(receipt.warnings) &&
    receipt.warnings.every(x => typeof x === 'string'), 'Invalid engine receipt')
  const stat = lstatSync(output)
  check(stat.isFile() && !stat.isSymbolicLink(), 'Expected ordinary GLB output')
  const metrics = inspectFile(output, { sourceBundle: true })
  const final = {
    schemaVersion: 1, status: 'exported-pending-validation', request,
    metrics, warnings: receipt.warnings, catalogApproved: false,
  }
  writeFileSync(join(staged.folder, 'pilot-result.json'),
    JSON.stringify(final, null, 2), { flag: 'wx' })
  return { folder: staged.folder, ...final }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    const packLedger = args[0] === '--pack-ledger'
    if (packLedger) args.shift()
    check(args.length === 6,
      'Usage: node tools/unreal-export-pilot.mjs [--pack-ledger] SOURCE WORKSPACE EDITOR inventory.json review-or-ledger.json OBJECT_PATH')
    console.log(JSON.stringify(runPilot(...args, { packLedger }), null, 2))
  } catch (error) {
    console.error('Export rejected:', error.message)
    process.exitCode = 1
  }
}
