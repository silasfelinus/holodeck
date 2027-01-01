#!/usr/bin/env node
// Copies Rainbow Space Princess's guided flight from Kind Robots, where its rules are written,
// into packages/space-princess/rules. Holodeck never edits the copy: path, combat, boss phases
// and saves are the game's own, and what the captain's chair adds stands beside them.
//
//   node tools/space-princess-rules.mjs ../kind_robots          copies
//   node tools/space-princess-rules.mjs ../kind_robots --check  says whether the copy is behind
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'space-princess', 'rules')
/** Each file here, and where Kind Robots keeps it under utils/arcade/games. */
export const RULES = { 'types.ts': 'rainbowGuided3d/types.ts', 'path.ts': 'rainbowGuided3d/path.ts', 'sim.ts': 'rainbowGuided3d/sim.ts', 'save.ts': 'rainbowGuided3d/save.ts', 'rainbowPinkwakeBoss.ts': 'rainbowPinkwakeBoss.ts' }

/** Node reads these files as they are, so an import names its file, and they all lie side by side here. */
export const named = source => source.replace(/(from\s+')\.{1,2}\/([^']+)(')/g, (_, before, path, after) => before + './' + path.replace(/\.ts$/, '') + '.ts' + after)
/** One number for the whole copy, whatever the line ends are. */
export async function digestOf(folder = HERE) {
  const hash = createHash('sha256')
  for (const file of Object.keys(RULES)) hash.update(file + '\n' + (await readFile(join(folder, file), 'utf8')).replaceAll('\r\n', '\n'))
  return hash.digest('hex')
}

async function main([from, flag]) {
  if (!from || (flag && flag !== '--check')) throw new Error('Usage: node tools/space-princess-rules.mjs <kind_robots folder> [--check]')
  const fresh = await Promise.all(Object.entries(RULES).map(async ([file, path]) => [file, named((await readFile(join(resolve(from), 'utils', 'arcade', 'games', path), 'utf8')).replaceAll('\r\n', '\n'))]))
  if (flag) {
    const behind = []
    for (const [file, text] of fresh) if (await readFile(join(HERE, file), 'utf8').then(own => own.replaceAll('\r\n', '\n') !== text, () => true)) behind.push(file)
    console.log(behind.length ? 'Behind Kind Robots: ' + behind.join(', ') : 'The same as Kind Robots')
    process.exitCode = behind.length ? 1 : 0
    return
  }
  await mkdir(HERE, { recursive: true })
  for (const [file, text] of fresh) await writeFile(join(HERE, file), text)
  await writeFile(join(HERE, 'digest.json'), JSON.stringify({ from: 'silasfelinus/kind_robots utils/arcade/games/rainbowGuided3d', sha256: await digestOf() }, null, 2) + '\n')
  console.log(fresh.length + ' files copied')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2))
