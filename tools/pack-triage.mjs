import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const classes = ['StaticMesh', 'SkeletalMesh', 'AnimSequence', 'World']
const dimensions = ['visualQuality', 'houseFit', 'reuse', 'technicalEfficiency', 'productionCost']
const operations = ['inspection', 'rendering', 'conversion', 'privateBrowserDelivery', 'generativeAI']
const decisions = ['allowed', 'denied', 'unreviewed']
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0
function check(ok, message) { if (!ok) throw Error(message) }
function evidence(value) { return typeof value === 'string' && value.trim() && value.length <= 1000 }

// Registry-only shortlist. No asset loading, license grant or quality inference.
export function samplePack(bytes, pack) {
  check(Buffer.isBuffer(bytes) && bytes.length <= 64 * 1024 ** 2, 'Expected bounded inventory bytes')
  check(typeof pack === 'string' && /^[A-Za-z0-9_-]+$/.test(pack), 'Invalid pack name')
  const report = JSON.parse(bytes.toString('utf8'))
  check(report?.schemaVersion === 1 && Array.isArray(report.assets) &&
    report.assets.length > 0 && report.assets.length <= 100000, 'Invalid inventory')
  const seen = new Set(), candidates = [], counts = Object.fromEntries(classes.map(c => [c, 0]))
  let assets = 0
  for (const row of report.assets) {
    check(typeof row?.packageName === 'string' && row.packageName.startsWith('/Game/') &&
      typeof row.assetName === 'string' && row.assetName && typeof row.className === 'string', 'Invalid registry row')
    const objectPath = row.packageName + '.' + row.assetName
    check(!seen.has(objectPath), 'Duplicate registry object')
    seen.add(objectPath)
    if (row.packageName.split('/')[2] !== pack) continue
    assets++
    if (!classes.includes(row.className)) continue
    counts[row.className]++
    candidates.push({ objectPath, className: row.className,
      folder: row.packageName.slice(0, row.packageName.lastIndexOf('/')), rank: hash(objectPath) })
  }
  check(assets > 0, 'Pack absent from inventory')
  candidates.sort((a,b) => compare(a.rank,b.rank) || compare(a.objectPath,b.objectPath))
  const picked = [], used = new Set(), folders = new Set()
  function add(row) { if (row) { picked.push(row); used.add(row.objectPath); folders.add(row.folder) } }
  for (const type of classes) add(candidates.find(row => row.className === type))
  while (picked.length < 5) {
    const row = candidates.find(x => !used.has(x.objectPath) && !folders.has(x.folder)) ??
      candidates.find(x => !used.has(x.objectPath))
    if (!row) break
    add(row)
  }
  return { schemaVersion: 1, inventorySha256: hash(bytes), pack, assets, counts,
    samples: picked.map(({ objectPath, className }) => ({ objectPath, className })),
    rights: Object.fromEntries(operations.map(x => [x, 'unreviewed'])),
    scores: Object.fromEntries(dimensions.map(x => [x, null])),
    recommendation: candidates.length ? 'hold-for-rights-review' : 'no-supported-samples', executable: false }
}

// Evidence-backed manual assessment, never an import or export authorization.
export function assessPack(bytes, pack, review) {
  const result = samplePack(bytes, pack)
  check(review?.schemaVersion === 1 && review.inventorySha256 === result.inventorySha256 && review.pack === pack &&
    JSON.stringify(review.samples) === JSON.stringify(result.samples.map(x => x.objectPath)), 'Review must match inventory and exact sample list')
  check(evidence(review.licenseEvidence), 'Acquired license evidence reference required')
  for (const op of operations) {
    check(decisions.includes(review.rights?.[op]), 'Invalid rights decision: ' + op)
    result.rights[op] = review.rights[op]
  }
  for (const dim of dimensions) {
    const entry = review.scores?.[dim]
    if (entry === null) continue
    check(Number.isInteger(entry?.score) && entry.score >= 0 && entry.score <= 2 && evidence(entry.evidence), 'Invalid evidence-backed score: ' + dim)
    result.scores[dim] = { score: entry.score, evidence: entry.evidence }
  }
  const values = Object.values(result.scores)
  result.total = values.some(x => x === null) ? null : values.reduce((s,x) => s + x.score, 0)
  result.licenseEvidence = review.licenseEvidence
  if (!result.samples.length) return result
  if (result.total !== null && result.total <= 4) result.recommendation = 'skip-low-value'
  else if (['inspection','rendering'].some(op => result.rights[op] !== 'allowed')) result.recommendation = 'hold-for-rights-review'
  else if (result.total === null) result.recommendation = 'sample-and-assess'
  else if (['conversion','privateBrowserDelivery'].some(op => result.rights[op] !== 'allowed')) result.recommendation = 'hold-for-conversion-or-delivery-rights'
  else result.recommendation = result.total >= 8 ? 'prioritize-for-review' : 'cherry-pick-for-review'
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [inventory, pack, output, review] = process.argv.slice(2)
    check(process.argv.length === 5 || process.argv.length === 6, 'Usage: node tools/pack-triage.mjs inventory.json PACK new-report.json [review.json]')
    const bytes = readFileSync(inventory)
    const report = review ? assessPack(bytes, pack, JSON.parse(readFileSync(review, 'utf8'))) : samplePack(bytes, pack)
    writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
    console.log('Wrote non-executable curation report:', output)
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
