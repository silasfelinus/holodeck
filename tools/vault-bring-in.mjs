#!/usr/bin/env node
// Operator tool: bring chosen Unreal packs all the way into Holodeck's 3D
// library with one command (Conductor holodeck t-091).
//
//   node tools/vault-bring-in.mjs --media D:\holodeck-media --license personal --from-project CuteKitten "LowPoly Cats"
//
// Plain names are packs in the Fab download folder. --from-project names a
// folder of the CinemAI project's Content for a pack that was never downloaded
// on its own: its Unreal packages are copied to a separate folder and recorded
// in the licence ledger under --license, because the owner says the pack is in
// their own Fab library under that licence. Running the command is that
// statement; it covers only the folders named. The project is only ever read.
// Then the vault converter runs on just these packs, finished ones are skipped,
// and every finished model goes to the admin-only 3D library.
import { createHash, randomUUID } from 'node:crypto'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { accountVault } from './vault-accounting.mjs'
import { scanVault } from './asset-intake.mjs'
import { DEFAULT_MAX_MB, DEFAULT_MAX_TRIANGLES, LIBRARY_FOLDER, LIBRARY_ID, packName, run as addToLibrary } from './unreal-library.mjs'
import { packsNamed, resolveInventory, runVault, withVaultRunLock } from './unreal-vault.mjs'

const RECEIPT = 'project-copy.json'
const LICENSES = { personal: 'fab-standard-personal', professional: 'fab-standard-professional' }
// The same package files the converter stages; no config, plugins or scripts.
const suffixes = new Set(['.uasset', '.umap', '.ubulk', '.uexp', '.uptnl'])
// Epic releases licensed for Unreal projects only, whatever the owner's Fab licence says.
const ueOnly = /^(?:paragon|infinity_?blade)/i
const RESERVE_BYTES = 30 * 1024 ** 3
function check(ok, message) { if (!ok) throw Error(message) }
const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const key = path => process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path)
function inside(parent, child) {
  const rel = relative(parent, child)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}
function ordinaryFolder(path) {
  const stat = lstatSync(path)
  check(stat.isDirectory() && !stat.isSymbolicLink() && relative(path, realpathSync(path)) === '', 'Expected an ordinary folder: ' + path)
  return path
}
function packageFiles(root, folder = root) {
  const files = []
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
    const path = join(folder, entry.name), stat = lstatSync(path)
    check(!stat.isSymbolicLink() && relative(path, realpathSync(path)) === '', 'Link not allowed in the project folder: ' + path)
    if (stat.isDirectory()) files.push(...packageFiles(root, path))
    else if (stat.isFile() && suffixes.has(extname(entry.name).toLowerCase()))
      files.push({ path, file: relative(root, path), bytes: stat.size, mtimeMs: stat.mtimeMs })
  }
  return files
}

/**
 * Copy <project>/Content/<folder> to <copies>/<folder>/Content/<folder>, the
 * layout of a Fab download. Every file is checked by digest, and the copy only
 * takes its final name once it is whole, so an interrupted copy starts again.
 */
export function copyProjectFolder(project, folder, copies, { freeBytes } = {}) {
  check(/^[A-Za-z0-9_-]+$/.test(folder), 'Unusual project folder name: ' + folder)
  const content = ordinaryFolder(join(ordinaryFolder(resolve(project)), 'Content'))
  // The name exactly as it is on disk: Unreal paths are built from it.
  const name = readdirSync(content).find(entry => entry.toLowerCase() === folder.toLowerCase())
  check(name, 'No folder "' + folder + '" in ' + content)
  const source = ordinaryFolder(join(content, name))
  copies = resolve(copies)
  check(!inside(resolve(project), copies) && !inside(copies, resolve(project)), 'The copies must be outside the project')
  mkdirSync(copies, { recursive: true })
  ordinaryFolder(copies)
  const pack = join(copies, name), receiptPath = join(pack, RECEIPT)
  if (existsSync(pack)) {
    ordinaryFolder(pack)
    const receipt = existsSync(receiptPath) ? JSON.parse(readFileSync(receiptPath, 'utf8')) : null
    check(receipt?.kind === 'project-folder-copy' && key(receipt.projectFolder) === key(source), 'Not a copy this tool made: ' + pack)
    return { ...receipt, pack, reused: true }
  }
  const files = packageFiles(source)
  check(files.length, 'No Unreal packages in ' + source)
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
  const disk = freeBytes === undefined ? statfsSync(copies) : null
  check((disk ? disk.bavail * disk.bsize : freeBytes) > bytes + RESERVE_BYTES,
    'Not enough free space in ' + copies + ' for ' + Math.ceil(bytes / 1024 ** 2) + ' MB plus a 30 GB reserve')
  const partial = join(copies, '.' + name + '.partial')
  if (existsSync(partial)) rmSync(ordinaryFolder(partial), { recursive: true })
  for (const file of files) {
    const target = join(partial, 'Content', name, file.file)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(file.path, target, constants.COPYFILE_EXCL)
    const after = lstatSync(file.path)
    check(after.size === file.bytes && after.mtimeMs === file.mtimeMs && sha256(target) === sha256(file.path),
      'The project changed while it was being copied (is it open in Unreal?): ' + file.path)
  }
  const receipt = { schemaVersion: 1, kind: 'project-folder-copy', projectFolder: source, mount: name,
    files: files.length, bytes, copiedAt: new Date().toISOString() }
  writeFileSync(join(partial, RECEIPT), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' })
  // Windows can hold a just-written folder for a moment (virus scanner, indexer).
  for (let left = 20; ; left--) {
    try { renameSync(partial, pack); break }
    catch (error) { if (!left || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500)
  }
  return { ...receipt, pack, reused: false }
}

/** Add one licence record per copied folder; the previous ledger is kept beside the new one. */
export function recordProjectLicense(ledgerPath, copies, license, { date, attestedBy } = {}) {
  check(Object.values(LICENSES).includes(license), 'Expected --license personal or professional')
  const raw = readFileSync(ledgerPath, 'utf8'), ledger = JSON.parse(raw)
  check(ledger?.schemaVersion === 1 && Array.isArray(ledger.packs), 'Invalid licence ledger ' + ledgerPath)
  const owner = attestedBy ?? ledger.attestation?.attestedBy ?? 'the owner'
  const added = []
  for (const copy of copies) {
    check(!ueOnly.test(copy.mount), copy.mount + ' is Epic content for Unreal projects only')
    const existing = ledger.packs.find(row => key(row.sourcePath) === key(copy.pack))
    if (existing) {
      check(existing.license === license && existing.projectFolder && key(existing.projectFolder) === key(copy.projectFolder),
        copy.mount + ' already has a different licence record in ' + ledgerPath)
      continue
    }
    ledger.packs.push({ sourcePath: copy.pack, projectFolder: copy.projectFolder, mount: copy.mount, license,
      ueOnly: false, privateProjectUse: true, registryPilot: true,
      entitlement: { kind: 'owner-reviewed-record', reference: 'Owner attestation ' + date + ' by ' + owner + ': ' + copy.mount +
        ', installed in the Unreal project, is in my own Fab library under ' + license } })
    added.push(copy.mount)
  }
  if (!added.length) return { added, backup: null }
  const backup = ledgerPath.replace(/\.json$/i, '') + '.before-' + date + '-' + randomUUID().slice(0, 8) + '.json'
  writeFileSync(backup, raw, { flag: 'wx' })
  const temp = ledgerPath + '.tmp-' + process.pid
  writeFileSync(temp, JSON.stringify(ledger, null, 2) + '\n', { flag: 'wx' })
  renameSync(temp, ledgerPath)
  return { added, backup }
}

export function parseArgs(argv) {
  const options = { packs: [], projectFolders: [], hours: 8 }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) { options.packs.push(arg); continue }
    const value = argv[++i]
    check(value !== undefined && !value.startsWith('--'), 'Unknown or incomplete option: ' + arg)
    if (arg === '--from-project') options.projectFolders.push(value)
    else if (['--media', '--license', '--work', '--editor', '--private', '--copies', '--hours'].includes(arg)) options[arg.slice(2)] = value
    else throw Error('Unknown or incomplete option: ' + arg)
  }
  check(options.media, 'Give --media <the folder media-provision wrote, e.g. D:\\holodeck-media>')
  check(options.packs.length || options.projectFolders.length, 'Name at least one pack')
  check(!options.projectFolders.length || LICENSES[options.license],
    'Give --license personal or --license professional: what Fab shows for these packs in your own library')
  options.hours = Number(options.hours)
  check(Number.isFinite(options.hours) && options.hours > 0 && options.hours <= 72, '--hours must be 1-72')
  return options
}

// The folder the converter delivers to: the one the library already uses, then
// the one Holodeck remembers, then Alexandria's Tailscale and home addresses.
export function deliveryFolder(choices) {
  const tried = [...new Set(choices.filter(path => typeof path === 'string' && path))]
  for (const path of tried) try { if (lstatSync(path).isDirectory()) return path } catch {}
  const share = tried.map(path => /^\\\\[^\\]+\\[^\\]+/.exec(path)?.[0]).find(Boolean)
  throw Error('Alexandria\'s folder for converted models does not open from this window. Tried: ' + tried.join(', ') +
    (share ? '\nSign in to it first, then run the same line again:  net use ' + share + ' /user:silasfelinus *' : ''))
}

const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many)
// Converted means the animals too: a pack can be done with its props while its animal is held.
const isConverted = record => record?.status === 'done' && !['held', 'pending', 'running', 'failed', 'gave-up'].includes(record.passes?.characters?.status)
/** One plain line per pack: what converted, what is in the library, what is not and why. */
export function packReport(pack, record, source, manifest, heavyModels) {
  const folder = packName(source), animals = record?.passes?.characters
  const entries = Object.values(manifest.entries ?? {}).filter(entry => entry.pack === folder)
  const moving = entries.filter(entry => entry.cache?.metrics?.skins > 0)
  const lines = [pack.pack + ': ' + (isConverted(record) ? 'converted' : record?.status === 'done' ? 'partly converted' : record?.status ?? 'not started') +
    ', ' + plural(record?.delivered ?? 0, 'model') + ' delivered']
  lines.push('  In the library: ' + (entries.length ? plural(entries.length, 'model') + ' in the folder "' + folder + '"' : 'nothing yet'))
  for (const entry of moving.slice(0, 40)) lines.push('    ' + entry.file.replace(/\.glb$/, '') + ': ' + plural(entry.cache.metrics.animations, 'move'))
  for (const row of heavyModels.filter(row => row.pack === folder).slice(0, 40))
    lines.push('  Too heavy for the headset, left out: ' + row.name + ' (' + Math.round(row.bytes / 1024 ** 2) + ' MB, ' + row.triangles + ' triangles)')
  if (record?.status !== 'done' && record?.reason) lines.push('  Why: ' + record.reason)
  if (animals && animals.status !== 'done' && animals.status !== 'nothing-to-convert')
    lines.push('  Animals: ' + animals.status + (animals.reason || animals.heldReasons?.[0] ? ' (' + (animals.reason || animals.heldReasons[0].reason) + ')' : ''))
  for (const row of (record?.skipped ?? []).slice(0, 10)) lines.push('  Skipped: ' + String(row.objectPath).split('.').pop() + ' (' + row.error + ')')
  return lines
}

export async function run(options, { log = console.log, convert = runVault, library = addToLibrary, date, freeBytes, steps } = {}) {
  const readJson = (path, fallback) => { try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return fallback } }
  const config = readJson(join(options.media, 'media-config.json'))
  check(Array.isArray(config?.roots), 'No media-config.json in ' + options.media + '; run media-provision first')
  const remembered = readJson(join(options.media, 'holodeck-up.json'), {})
  const work = realpathSync(resolve(options.work ?? (remembered.vault || 'D:\\holodeck-work')))
  const ledgerPath = join(work, 'fab-entitlements.json')
  const editor = options.editor ?? (remembered.unrealEditor || 'E:\\Games\\UE_5.7\\Engine\\Binaries\\Win64\\UnrealEditor-Cmd.exe')
  check(existsSync(ledgerPath), 'No licence ledger at ' + ledgerPath + ' (tools/fab-ledger.mjs writes it)')
  check(existsSync(editor), 'No Unreal editor at ' + editor + '; give its UnrealEditor-Cmd.exe with --editor')
  const current = config.roots.find(root => root?.id === LIBRARY_ID)?.root
  const privateRoot = deliveryFolder(options.private ? [options.private] : [current && dirname(current), remembered.vaultDelivery,
    '\\\\100.89.251.10\\pc\\kindrobots\\unreal-private', '\\\\192.168.7.172\\pc\\kindrobots\\unreal-private'])
  date ??= new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })

  let inventory = resolveInventory('latest', work)
  let report = JSON.parse(readFileSync(inventory, 'utf8'))
  let packs = accountVault(report).packs
  const project = report.roots.find(root => root.id === 'cinemai')?.path
  const projectPack = name => packs.find(pack => pack.root === 'cinemai' && pack.pack.toLowerCase() === name.toLowerCase())
  const wanted = [], problems = []
  const locked = task => {
    try { return withVaultRunLock(work, task) }
    catch (error) {
      if (/already running/.test(error.message)) throw Error('A conversion is still running, so nothing was changed. Run the same line again when it ends.')
      throw error
    }
  }
  const chosen = locked(() => {
    if (options.projectFolders.some(name => !projectPack(name))) {
      log('A project folder is newer than the last scan. Scanning again (reads only)…')
      inventory = scanVault(report.roots.find(root => root.id === 'fab').path, project, work, { limit: 0 }).output
      report = JSON.parse(readFileSync(inventory, 'utf8'))
      packs = accountVault(report).packs
    }
    const copies = []
    for (const name of options.projectFolders) {
      try {
        const pack = projectPack(name)
        check(pack, 'No folder "' + name + '" with Unreal files in ' + join(project, 'Content'))
        check(pack.state !== 'duplicate', pack.pack + ' is the same as a Fab download you already have (' + pack.relatedTo + '); name that pack instead')
        const copy = copyProjectFolder(project, pack.pack, options.copies ?? join(dirname(work), 'holodeck-project-packs'), { freeBytes })
        log(copy.mount + (copy.reused ? ': already copied out of the project' : ': copied ' + copy.files + ' files out of the project (' +
          Math.ceil(copy.bytes / 1024 ** 2) + ' MB)') + ' to ' + copy.pack)
        copies.push(copy); wanted.push({ pack, source: copy.pack })
      } catch (error) { problems.push(name + ': ' + error.message) }
    }
    if (copies.length) {
      const { added, backup } = recordProjectLicense(ledgerPath, copies, LICENSES[options.license], { date })
      if (added.length) log('Recorded in your licence ledger as yours on Fab, ' + options.license + ' licence: ' + added.join(', ') + ' (previous ledger kept as ' + basename(backup) + ')')
    }
    const fab = report.roots.find(root => root.id === 'fab').path
    for (const name of options.packs) {
      try {
        for (const pack of packsNamed(packs.filter(pack => pack.root === 'fab'), name))
          if (!wanted.some(row => row.pack.id === pack.id)) wanted.push({ pack, source: join(fab, pack.pack) })
      } catch (error) { problems.push(error.message) }
    }
    return wanted
  })
  for (const line of problems) log('Problem: ' + line)
  check(chosen.length, 'None of these packs can be converted yet')

  // Same limits as the owner's earlier runs, which work beside ComfyUI.
  process.env.HOLODECK_GPU_BUSY_PERCENT ??= '101'
  process.env.HOLODECK_SCRATCH_MAX_GIB ??= '40'
  const result = convert(inventory, work, editor, ledgerPath, privateRoot,
    { ids: chosen.map(row => row.pack.id), maxPacks: 100, maxHours: options.hours, waitForGpu: true },
    { progress: line => log(new Date().toLocaleTimeString() + '  ' + line), ...steps })
  if (chosen.every(row => isConverted(JSON.parse(readFileSync(result.statePath, 'utf8')).packs[row.pack.id])))
    log('All the packs you named are converted.')
  log('Adding finished models to the 3D library (the first time copies everything converted so far, so it can take a while)…')
  // A library problem must not hide what the conversion did.
  let published = { folder: join(privateRoot, LIBRARY_FOLDER), heavyModels: [] }
  try {
    published = await library({ media: options.media, private: privateRoot, ledger: ledgerPath,
      'max-mb': DEFAULT_MAX_MB, 'max-triangles': DEFAULT_MAX_TRIANGLES }, { log })
  } catch (error) { problems.push('3D library: ' + error.message) }
  const state = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  const manifest = readJson(join(published.folder, '.library.json'), {})
  log('')
  log('=== What you asked for ===')
  for (const row of chosen) for (const line of packReport(row.pack, state[row.pack.id], row.source, manifest, published.heavyModels ?? [])) log(line)
  for (const line of problems) log('Not done: ' + line)
  if (result.status !== 'all-eligible-packs-visited') log('The run stopped early (' + result.status + '). Run the same line again to carry on.')
  const ok = !problems.length && chosen.every(row => isConverted(state[row.pack.id]))
  return { ok, status: result.status, problems, packs: chosen.map(row => ({ ...row, record: state[row.pack.id] })), published }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve().then(() => run(parseArgs(process.argv.slice(2)))).then(result => { if (!result.ok) process.exitCode = 1 })
    .catch(error => { console.error('vault-bring-in: ' + (error instanceof Error ? error.message : error)); process.exitCode = 1 })
}
