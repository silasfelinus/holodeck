// Read-only inventory of the existing owner-selected project and installed editor.
import { readFile, realpath, stat } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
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

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const report = await inspectWorldBuilder(process.argv[2], process.argv[3])
    console.log(JSON.stringify(report, null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
