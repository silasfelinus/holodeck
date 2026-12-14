import { mkdtemp, open, link, readFile, readdir, unlink, rmdir, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function storagePreflight(root) {
  const report = { root: resolve(root), compatible: false, checks: {}, cleanup: 'not-created' }
  const owned = new Set()
  let dir
  let stage = 'existingDirectory'
  try {
    if (!(await stat(report.root)).isDirectory()) throw new Error('Root is not a directory')
    report.checks[stage] = true
    stage = 'isolatedDirectory'
    dir = await mkdtemp(join(report.root, '.holodeck-preflight-'))
    report.checks[stage] = true
    const a = join(dir, '.pending-a')
    const b = join(dir, '.pending-b')
    const target = join(dir, '1.json')
    stage = 'exclusiveWriteAndSync'
    for (const [file, bytes] of [[a, 'synthetic-a'], [b, 'synthetic-b']]) {
      const handle = await open(file, 'wx', 0o600)
      owned.add(file)
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
    }
    const duplicate = await Promise.allSettled([open(a, 'wx')])
    if (duplicate[0].status === 'fulfilled') {
      await duplicate[0].value.close()
      throw new Error('Exclusive creation accepted a duplicate')
    }
    if (duplicate[0].reason?.code !== 'EEXIST') throw duplicate[0].reason
    report.checks[stage] = true
    stage = 'exclusiveLinkPublication'
    const race = await Promise.allSettled([link(a, target), link(b, target)])
    if (race.some(x => x.status === 'fulfilled')) owned.add(target)
    if (race.filter(x => x.status === 'fulfilled').length !== 1 ||
        race.filter(x => x.status === 'rejected' && x.reason?.code === 'EEXIST').length !== 1) {
      throw race.find(x => x.status === 'rejected' && x.reason?.code !== 'EEXIST')?.reason ??
        new Error('Expected one winner and one EEXIST')
    }
    report.checks[stage] = true
    stage = 'readbackAfterUnlink'
    for (const file of [a, b]) { await unlink(file); owned.delete(file) }
    if (await readFile(target, 'utf8') !== (race[0].status === 'fulfilled' ? 'synthetic-a' : 'synthetic-b')) {
      throw new Error('Published bytes mismatch')
    }
    report.checks[stage] = true
    stage = 'revisionListing'
    const names = await readdir(dir)
    if (names.length !== 1 || names[0] !== '1.json') throw new Error('Unexpected files')
    report.checks[stage] = true
    report.compatible = true
  } catch (error) {
    report.checks[stage] = false
    report.error = { stage, code: error?.code ?? 'ERROR', message: error?.message }
  } finally {
    if (dir) {
      try {
        for (const file of owned) await unlink(file)
        await rmdir(dir)
        report.cleanup = 'complete'
      } catch (error) {
        report.compatible = false
        report.cleanup = 'failed'
        report.cleanupError = error?.code ?? 'ERROR'
      }
    }
  }
  return report
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 3) {
    console.error('Usage: node tools/storage-preflight.mjs EXISTING_PRIVATE_ROOT')
    process.exitCode = 2
  } else {
    const report = await storagePreflight(process.argv[2])
    console.log(JSON.stringify(report, null, 2))
    if (!report.compatible) process.exitCode = 1
  }
}
