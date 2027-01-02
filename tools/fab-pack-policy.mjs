// Local pack-level entitlement records; no account login, purchase or inferred rights.
import { createHash } from 'node:crypto'
import { lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { planStaticMeshExports } from './unreal-export-plan.mjs'

const hash = value => createHash('sha256').update(value).digest('hex')
const standard = new Set(['fab-standard-personal', 'fab-standard-professional'])
const sources = new Set(['fab-library-record', 'purchase-receipt', 'owner-reviewed-record'])
const mountName = /^[A-Za-z0-9_-]+$/
function check(condition, message) { if (!condition) throw Error(message) }
function same(a, b) { return relative(a, b) === '' }
function directory(path) {
  check(typeof path === 'string' && isAbsolute(path), 'Expected absolute pack path')
  const full = resolve(path)
  const stat = lstatSync(full)
  check(stat.isDirectory() && !stat.isSymbolicLink() && same(realpathSync(full), full),
    'Expected ordinary Fab pack directory')
  return full
}

export function classifyPackLicense(row) {
  const proof = row?.entitlement
  if (row?.ueOnly === true) return 'blocked-ue-only'
  if (!standard.has(row?.license)) return 'held-license'
  if (row.ueOnly !== false || row.privateProjectUse !== true) return 'held-scope'
  if (!sources.has(proof?.kind) || typeof proof.reference !== 'string' ||
      proof.reference.trim().length < 12 || proof.reference.length > 800)
    return 'held-entitlement'
  return 'eligible-private-candidate'
}

// Epic's own textures inside a model: fine privately, checked before any release.
export function engineContentNote(entry) {
  return entry.engineContent ? { engineContent: entry.engineContent, publicRelease: 'needs-licence-check' } : {}
}

// Pictures a model's materials ask for that the pack does not hold.
export function missingTextureNote(entry) {
  return entry.missingTextures ? { missingTextures: entry.missingTextures } : {}
}

// A trusted, local ledger records acquired edition and pack-level policy once.
// Its entries are not claims made by marketplace listings or download names.
export function planPackCandidates(inventory, ledger, source, selected, options = {}) {
  check(Buffer.isBuffer(inventory), 'Expected exact inventory bytes')
  check(ledger?.schemaVersion === 1 && Array.isArray(ledger.packs) &&
    ledger.packs.length <= 10000, 'Invalid entitlement ledger')
  const folder = directory(source)
  const seen = new Set()
  let row
  for (const entry of ledger.packs) {
    check(typeof entry?.sourcePath === 'string' && isAbsolute(entry.sourcePath) &&
      typeof entry.mount === 'string' && mountName.test(entry.mount), 'Invalid ledger entry')
    const path = resolve(entry.sourcePath)
    const key = process.platform === 'win32' ? path.toLowerCase() : path
    check(!seen.has(key), 'Duplicate pack entitlement')
    seen.add(key)
    if (same(folder, path)) row = entry
  }
  const status = classifyPackLicense(row)
  if (status !== 'eligible-private-candidate') return { status, plan: null }
  const report = JSON.parse(inventory.toString('utf8'))
  check(Array.isArray(report.assets) && report.assets.length &&
    report.assets.every(asset => asset.packageName?.startsWith('/Game/' + row.mount + '/')),
    'Inventory contains a different or mixed mount')
  const review = {
    schemaVersion: 1, inventorySha256: hash(inventory),
    packs: [{ pack: row.mount, conversion: 'allowed', privateBrowserDelivery: 'allowed',
      evidence: row.license + ': ' + row.entitlement.kind + ': ' + row.entitlement.reference }],
  }
  // A copied project folder can point at a neighbouring folder the owner still
  // has, so its missing pictures keep holding the model until that is settled.
  const plan = planStaticMeshExports(inventory, review, selected, {
    ...options, allowMissingTextures: options.allowMissingTextures === true && !row.projectFolder })
  return { status, plan, registryPilot: row.registryPilot === true, generativeAI: 'not-authorized',
    entitlement: { license: row.license, kind: row.entitlement.kind,
      reference: row.entitlement.reference, mount: row.mount } }
}

// Pre-authorized registry-only private candidate export, not catalog/visual
// approval or a claim that registry dependencies prove every runtime behavior.
export function preparePackPilot(inventory, ledger, source, objectPath) {
  const decision = planPackCandidates(inventory, ledger, source, [objectPath])
  check(decision.status === 'eligible-private-candidate', 'Pack export held: ' + decision.status)
  check(decision.registryPilot, 'Pack-level registry pilot policy not enabled')
  const entry = decision.plan.entries[0]
  check(entry.status === 'eligible-for-export-review', 'Export blocked: ' + entry.reasons.join('; '))
  return {
    schemaVersion: 1, inventorySha256: decision.plan.inventorySha256, objectPath,
    filename: entry.proposedFilename, approvalReference: 'Pack-level local registry pilot policy',
    approvalMode: 'pack-ledger-private-candidate',
    entitlement: decision.entitlement, dependencyAudit: 'registry-closure-only',
    engineReferences: entry.engineReferences, ...engineContentNote(entry), generativeAI: 'not-authorized',
  }
}
