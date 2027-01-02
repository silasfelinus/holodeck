import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statfsSync, writeFileSync } from 'node:fs'
import { constants } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const suffixes = new Set(['.uasset', '.umap', '.ubulk', '.uexp', '.uptnl'])
const priority = ['CuteKitten', 'CuteUnicorn', 'AlchemistsHouse', 'StylizedCreaturesBundle', 'LittleDragons', 'VRS_LowPolyNature']
function contains(parent, child) {
  const rel = relative(parent, child)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}
function checkedDirectory(path) {
  if (!lstatSync(path).isDirectory() || lstatSync(path).isSymbolicLink()) throw Error('Expected ordinary directory: ' + path)
  const real = realpathSync(path)
  if (relative(path, real) !== '') throw Error('Redirected directory: ' + path)
  return real
}
function packages(root, folder = root) {
  const files = []
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink() || relative(path, realpathSync(path)) !== '') throw Error('Link/junction not allowed: ' + path)
    if (stat.isDirectory()) {
      // Never stage Python startup scripts or executable plugin code.
      if (entry.name.toLowerCase() !== 'python') files.push(...packages(root, path))
    } else if (stat.isFile() && suffixes.has(extname(entry.name).toLowerCase())) {
      if (!contains(root, realpathSync(path))) throw Error('Package escaped source')
      files.push({ path, relative: relative(root, path), bytes: stat.size })
    }
  }
  return files
}

export function scratchBudget(workspace, packageBytes, env = process.env) {
  const gib = 1024 ** 3
  function limit(key, fallback) {
    const value = env[key] === undefined ? fallback : Number(env[key])
    if (!Number.isSafeInteger(value) || value < 1 || value > 1024) throw Error('Invalid ' + key)
    return value * gib
  }
  const ceiling = limit('HOLODECK_SCRATCH_MAX_GIB', 10)
  const reserve = limit('HOLODECK_SCRATCH_RESERVE_GIB', 30)
  let existing = 0
  function count(folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      const stat = lstatSync(path)
      if (stat.isSymbolicLink() || relative(path, realpathSync(path)) !== '') throw Error('Redirected scratch entry: ' + path)
      if (stat.isDirectory()) count(path)
      else if (stat.isFile()) existing += stat.size
    }
  }
  // Count only our Unreal workspaces; other users' files affect free space.
  for (const entry of readdirSync(workspace, { withFileTypes: true })) {
    if (!entry.name.startsWith('unreal-inventory-')) continue
    count(checkedDirectory(join(workspace, entry.name)))
  }
  if (!Number.isSafeInteger(packageBytes) || packageBytes < 1) throw Error('Invalid package size')
  const gb = bytes => (bytes / gib).toFixed(1) + ' GiB'
  if (packageBytes > ceiling)
    throw Error('Pack larger than scratch limit: needs ' + gb(packageBytes) + ', limit ' + gb(ceiling) + '; raise HOLODECK_SCRATCH_MAX_GIB')
  if (existing + packageBytes > ceiling)
    throw Error('Unreal scratch budget exceeded: needs ' + gb(packageBytes) + ', earlier work still holds ' + gb(existing) + ', limit ' + gb(ceiling) +
      '; retain receipts and reclaim completed workspaces, or raise HOLODECK_SCRATCH_MAX_GIB')
  const disk = statfsSync(workspace)
  if (disk.bavail * disk.bsize < packageBytes + reserve)
    throw Error('Not enough space for packages plus configured free-space reserve')
  return { existing, ceiling, reserve }
}

export function stageProject(sourceProject, workspace, env = process.env) {
  const project = resolve(sourceProject)
  const stat = lstatSync(project)
  if (stat.isSymbolicLink()) throw Error('Source links/junctions not allowed')
  const isPack = stat.isDirectory()
  if (!isPack && (extname(project).toLowerCase() !== '.uproject' || !stat.isFile())) throw Error('Expected .uproject file or Fab pack directory containing Content')
  const source = checkedDirectory(isPack ? project : dirname(project))
  const content = checkedDirectory(join(source, 'Content'))
  const work = checkedDirectory(resolve(workspace))
  if (contains(source, work) || contains(work, source)) throw Error('Source and workspace must be disjoint')
  const original = isPack ? {} : JSON.parse(readFileSync(project, 'utf8').replace(/^\uFEFF/, ''))
  const files = packages(content)
  if (!files.length) throw Error('No Unreal packages found')
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
  scratchBudget(work, bytes, env)
  const folder = mkdtempSync(join(work, 'unreal-inventory-'))
  const target = join(folder, 'Content')
  mkdirSync(target)
  for (const file of files) {
    const destination = join(target, file.relative)
    mkdirSync(dirname(destination), { recursive: true })
    copyFileSync(file.path, destination, constants.COPYFILE_EXCL)
  }
  const staged = join(folder, 'HolodeckInventory.uproject')
  // Do not copy Config, Plugins, Source, Saved, or any project scripts.
  writeFileSync(staged, JSON.stringify({ FileVersion: 3, EngineAssociation: '5.7',
    Category: '', Description: 'Disposable Holodeck registry inspection',
    Plugins: [{ Name: 'PythonScriptPlugin', Enabled: true }] }, null, 2), { flag: 'wx' })
  return { folder, project: staged, packageFiles: files.length, bytes,
    sourceEngine: String(original.EngineAssociation ?? 'unknown') }
}

export function inventorySummary(report) {
  if (report?.schemaVersion !== 1 || !Array.isArray(report.assets) || !report.assets.length ||
      report.assets.length > 100000) throw Error('Invalid or empty registry report')
  const seen = new Set()
  const groups = new Map()
  for (const row of report.assets) {
    if (typeof row.packageName !== 'string' || !row.packageName.startsWith('/Game/') ||
        typeof row.assetName !== 'string' || typeof row.className !== 'string' ||
        (row.dependencies !== null && (!Array.isArray(row.dependencies) ||
        row.dependencies.some(dep => typeof dep !== 'string' || !dep.startsWith('/'))))) throw Error('Invalid asset row')
    const id = row.packageName + '.' + row.assetName
    if (seen.has(id)) throw Error('Duplicate asset row')
    seen.add(id)
    const pack = row.packageName.split('/')[2]
    const group = groups.get(pack) ?? { pack, assets: 0, staticMeshes: 0, skeletalMeshes: 0, animations: 0, worlds: 0, textures: 0, materials: 0, license: 'unreviewed' }
    group.assets++
    const key = { StaticMesh: 'staticMeshes', SkeletalMesh: 'skeletalMeshes', AnimSequence: 'animations', World: 'worlds', Texture2D: 'textures', Material: 'materials', MaterialInstanceConstant: 'materials' }[row.className]
    if (key) group[key]++
    groups.set(pack, group)
  }
  return [...groups.values()].sort((a, b) => (priority.indexOf(a.pack) < 0 ? 999 : priority.indexOf(a.pack)) -
    (priority.indexOf(b.pack) < 0 ? 999 : priority.indexOf(b.pack)) || a.pack.localeCompare(b.pack))
}

export function candidateManifest(report) {
  inventorySummary(report)
  const allowed = new Set(['StaticMesh', 'SkeletalMesh', 'AnimSequence', 'World'])
  return { schemaVersion: 1, status: 'inventory-only', candidates: report.assets
    .filter(row => allowed.has(row.className))
    .map(row => ({ objectPath: row.packageName + '.' + row.assetName, className: row.className,
      pack: row.packageName.split('/')[2], dependencies: row.dependencies,
      conversion: 'unreviewed', generativeAI: 'unreviewed', distribution: 'unreviewed', executable: false })) }
}

function run(args) {
  if (args.length !== 3) throw Error('Usage: node tools/unreal-inventory.mjs <source.uproject-or-Fab-pack-folder> <existing-workspace> <UnrealEditor-Cmd.exe>')
  const editor = realpathSync(resolve(args[2]))
  if (basename(editor).toLowerCase() !== 'unrealeditor-cmd.exe' || !lstatSync(editor).isFile()) throw Error('Expected installed UnrealEditor-Cmd.exe')
  const staged = stageProject(args[0], args[1])
  console.log('Staged package-only copy:', staged.folder, 'files:', staged.packageFiles, 'bytes:', staged.bytes)
  const output = join(staged.folder, 'inventory.json')
  const script = fileURLToPath(new URL('./unreal-inventory.py', import.meta.url))
  const result = spawnSync(editor, [staged.project, '-run=pythonscript', '-script=' + script,
    '-unattended', '-nop4', '-nosplash', '-nullrhi', '-nosound'], {
    stdio: 'inherit', shell: false, cwd: staged.folder, timeout: 30 * 60 * 1000,
    env: { ...process.env, HOLODECK_UNREAL_INVENTORY_OUT: output },
  })
  if (result.error || result.status !== 0 || !existsSync(output)) throw Error('Unreal inventory failed; retained isolated workspace for diagnostics: ' + staged.folder)
  const report = JSON.parse(readFileSync(output, 'utf8'))
  const summary = inventorySummary(report)
  writeFileSync(join(staged.folder, 'candidates.json'), JSON.stringify(candidateManifest(report), null, 2), { flag: 'wx' })
  console.table(summary)
  console.log('Metadata report:', output)
  console.log('Candidate manifest:', join(staged.folder, 'candidates.json'))
  console.log('No exports or license approvals performed. Original project unchanged.')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { run(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exitCode = 1 }
}
