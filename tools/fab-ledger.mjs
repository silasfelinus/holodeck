// Pack-level entitlement ledger from one owner attestation (Conductor holodeck t-088).
// Ferngrotto holds no machine-readable Fab purchase records (no launcher
// manifests, no license sidecars), so automatic discovery has nothing to read.
// Instead the owner states once, for the whole vault, the Fab license their
// downloads were acquired under; this writes one fab-pack-policy ledger entry
// per Fab pack. Known Unreal-Engine-only families are blocked and packs with
// their own licence terms are held; the owner can add more of either. Running
// the command is the attestation; nothing is inferred in the permissive direction.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { accountVault } from './vault-accounting.mjs'

const LICENSES = new Set(['fab-standard-personal', 'fab-standard-professional'])
const mountName = /^[A-Za-z0-9_-]+$/
function check(ok, message) { if (!ok) throw Error(message) }

// Epic-released content licensed for use in Unreal Engine projects only.
export const DEFAULT_UE_ONLY = ['Paragon_ *', 'Infinity Blade_ *', 'Automotive Beach Scene-*', 'Automotive Materials-*']
// Packs shipped with their own licence file: held until the owner reviews those terms.
export const DEFAULT_OWN_TERMS = ['POLYGON - *']

function matcher(patterns) {
  const res = patterns.map(p => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'))
  return name => res.some(re => re.test(name))
}

export function buildLedger(report, { license, attestedBy, date, ueOnly = [], ownTerms = [] }) {
  check(LICENSES.has(license), 'License must be fab-standard-personal or fab-standard-professional')
  check(typeof attestedBy === 'string' && attestedBy.trim().length >= 2 && attestedBy.length <= 100, 'Attesting owner name required')
  check(/^\d{4}-\d{2}-\d{2}$/.test(date), 'Date must be YYYY-MM-DD')
  const fab = report.roots?.find(r => r.id === 'fab')?.path
  check(typeof fab === 'string', 'Inventory has no Fab root')
  const isUeOnly = matcher([...DEFAULT_UE_ONLY, ...ueOnly])
  const isOwnTerms = matcher([...DEFAULT_OWN_TERMS, ...ownTerms])
  const packs = [], skipped = []
  for (const pack of accountVault(report).packs) {
    if (pack.root !== 'fab') continue
    if (pack.mounts.length !== 1 || !mountName.test(pack.mounts[0])) {
      skipped.push({ pack: pack.pack, reason: pack.mounts.length ? 'mixed or unusual mount names' : 'no Content/<mount> folder' })
      continue
    }
    const suffix = /-([0-9a-f]{8})$/i.exec(pack.pack)?.[1] ?? null
    const blocked = isUeOnly(pack.pack), own = !blocked && isOwnTerms(pack.pack)
    packs.push({
      sourcePath: join(fab, pack.pack), mount: pack.mounts[0],
      license: own ? 'pack-own-licence-unreviewed' : license,
      ueOnly: blocked, privateProjectUse: true, registryPilot: true,
      entitlement: { kind: 'owner-reviewed-record',
        reference: 'Owner attestation ' + date + ' by ' + attestedBy.trim() + ': Fab library download ' +
          pack.pack + (suffix ? ' (download id ' + suffix + ')' : '') + ' acquired under ' + license },
      note: blocked ? 'Unreal-Engine-only content: not for use outside Unreal' : own ? 'Ships its own licence file; review before conversion' : undefined,
    })
  }
  return { schemaVersion: 1, kind: 'fab-entitlement-ledger', attestation: { license, attestedBy: attestedBy.trim(), date,
    statement: 'Every pack under the Fab root was downloaded from my own Fab library under the stated license, for private household use.' },
    generativeAI: 'not-authorized', packs, skipped }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [inventory, out, license, attestedBy, ...rest] = process.argv.slice(2)
    check(inventory && out && license && attestedBy,
      'Usage: node tools/fab-ledger.mjs VAULT_INVENTORY OUT_LEDGER fab-standard-personal|fab-standard-professional "Your name" [--ue-only "Pattern*;..."] [--own-terms "Pattern*;..."]')
    const opts = { ueOnly: [], ownTerms: [] }
    for (let i = 0; i < rest.length; i += 2) {
      check(['--ue-only', '--own-terms'].includes(rest[i]) && rest[i + 1], 'Unknown or incomplete option: ' + rest[i])
      opts[rest[i] === '--ue-only' ? 'ueOnly' : 'ownTerms'].push(...rest[i + 1].split(';').map(s => s.trim()).filter(Boolean))
    }
    const date = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
    const ledger = buildLedger(JSON.parse(readFileSync(inventory, 'utf8')), { license, attestedBy, date, ...opts })
    writeFileSync(out, JSON.stringify(ledger, null, 2) + '\n', { flag: 'wx' })
    const count = test => ledger.packs.filter(test).length
    console.log(JSON.stringify({ ledger: out, packs: ledger.packs.length,
      eligible: count(p => !p.ueOnly && p.license === license), ueOnlyBlocked: count(p => p.ueOnly),
      ownTermsHeld: count(p => p.license === 'pack-own-licence-unreviewed'), skipped: ledger.skipped.length }, null, 2))
  } catch (error) { console.error('Ledger rejected:', error.message); process.exitCode = 1 }
}
