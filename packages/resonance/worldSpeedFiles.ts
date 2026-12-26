// Reads the music worlds' speed tests from the folder where the room service keeps them
// (gallery-core/speedStore.ts), one file for each account: for tools/speed-results.mjs and
// for the public page (apps/client/speed-page.mjs), which both run on that same PC.
import { lstat, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseWorldSpeed } from './worldSpeed.ts'
import type { WorldSpeedResult } from './worldSpeed.ts'

const MAX_FILES = 64, MAX_BYTES = 256 * 1024
/** Every test that is kept there, newest first. Accounts are not told apart, and what this version cannot read is only counted. */
export async function readSpeedFolder(folder: string): Promise<{ results: WorldSpeedResult[]; unread: number }> {
  const results: WorldSpeedResult[] = []
  let unread = 0, names: string[] = []
  try { if ((await lstat(folder)).isDirectory()) names = await readdir(folder) } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  for (const name of names.filter(n => /^\d+\.json$/.test(n)).slice(0, MAX_FILES)) {
    try {
      const path = join(folder, name), stat = await lstat(path)
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw Error('Not a speed test')
      for (const raw of JSON.parse(await readFile(path, 'utf8')).results) try { results.push(parseWorldSpeed(raw)) } catch { unread++ }
    } catch { unread++ }
  }
  return { results: results.sort((a, b) => a.at < b.at ? 1 : -1), unread }
}
