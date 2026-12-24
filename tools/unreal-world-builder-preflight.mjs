// Read-only inventory of the existing owner-selected project and installed editor.
import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve, parse } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function inspectWorldBuilder(projectArg, editorArg) {
  if (!projectArg || !editorArg) throw new Error('Existing project and editor paths required')
  const project = await realpath(resolve(projectArg))
  const editor = await realpath(resolve(editorArg))
  if (extname(project).toLowerCase() !== '.uproject' ||
      !/^UnrealEditor(?:-Cmd)?\.exe$/i.test(basename(editor))) throw new Error('Expected existing .uproject and Windows editor')
  if (!(await stat(project)).isFile() || !(await stat(editor)).isFile()) throw new Error('Expected existing files')
  const projectRoot = dirname(project)
  const engineRoot = resolve(dirname(editor), '..', '..')
  const descriptor = JSON.parse(await readFile(project, 'utf8'))
  const build = JSON.parse(await readFile(join(engineRoot, 'Build', 'Build.version'), 'utf8'))
  const roots = {}
  for (const name of ['Content', 'Source', 'Plugins', 'Config']) {
    const path = join(projectRoot, name)
    try { if ((await stat(path)).isDirectory()) roots[name] = await realpath(path) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  const plugins = (descriptor.Plugins ?? []).map(p => ({ name: p.Name, enabled: p.Enabled ?? null }))
  return {
    project, editor, roots,
    engineAssociation: descriptor.EngineAssociation ?? null,
    installedVersion: [build.MajorVersion, build.MinorVersion, build.PatchVersion].join('.'),
    declaredPlugins: plugins,
    // Descriptor declarations do not establish effective enabled plugins.
    runtimePluginVerification: 'not-run',
    contentVerification: 'not-run',
  }
}

// Bounded, opt-in discovery: report candidates, never select or open a project.
const skippedDirectories = new Set([
  '.git', 'binaries', 'content', 'deriveddatacache', 'engine', 'intermediate',
  'node_modules', 'plugins', 'saved', 'vault-inventories', 'vault-skipped',
])

export async function discoverWorldBuilder(roots, { maxDepth = 4, maxDirectories = 2000 } = {}) {
  if (!Array.isArray(roots) || !roots.length) throw new Error('Provide explicit project search directories')
  if (!Number.isSafeInteger(maxDepth) || maxDepth < 0 || maxDepth > 8 ||
      !Number.isSafeInteger(maxDirectories) || maxDirectories < 1 || maxDirectories > 10000) {
    throw new Error('Invalid discovery limits')
  }
  const pending = []
  const visited = new Set()
  const candidates = new Map()
  const unavailable = []
  let directoriesScanned = 0
  let depthLimited = false
  for (const arg of roots) {
    const root = resolve(arg)
    if (root === parse(root).root) throw new Error('Choose a project folder, not an entire drive')
    try {
      const canonical = await realpath(root)
      if (canonical === parse(canonical).root) throw new Error('Search root resolves to an entire drive')
      pending.push({ directory: canonical, depth: 0 })
    } catch (error) {
      if (!error.code) throw error
      unavailable.push({ directory: root, reason: error.code })
    }
  }

  while (pending.length && directoriesScanned < maxDirectories) {
    const { directory, depth } = pending.shift()
    if (visited.has(directory)) continue
    visited.add(directory)
    directoriesScanned += 1
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch (error) {
      unavailable.push({ directory, reason: error.code ?? 'unreadable' })
      continue
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    const projects = entries.filter(entry => entry.isFile() && extname(entry.name).toLowerCase() === '.uproject')
    for (const entry of projects) {
      const project = join(directory, entry.name)
      const name = basename(entry.name, extname(entry.name))
      candidates.set(project, {
        project, name,
        nameMatchesHolodeck: /holodeck/i.test(name) || /holodeck/i.test(basename(directory)),
      })
    }
    // A project root is sufficient: do not descend into its asset tree.
    if (projects.length) continue
    const children = entries.filter(entry => entry.isDirectory() && !entry.name.startsWith('.') &&
      !skippedDirectories.has(entry.name.toLowerCase()))
    if (depth === maxDepth) {
      depthLimited ||= children.length > 0
      continue
    }
    for (const entry of children) pending.push({ directory: join(directory, entry.name), depth: depth + 1 })
  }
  return {
    candidates: [...candidates.values()].sort((a, b) =>
      Number(b.nameMatchesHolodeck) - Number(a.nameMatchesHolodeck) || a.project.localeCompare(b.project)),
    directoriesScanned,
    limitReached: pending.length > 0 || depthLimited,
    unavailable,
    ownerProjectVerified: false,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const report = process.argv[2] === '--discover'
      ? await discoverWorldBuilder(process.argv.slice(3))
      : await inspectWorldBuilder(process.argv[2], process.argv[3])
    console.log(JSON.stringify(report, null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
