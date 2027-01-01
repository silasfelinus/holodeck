#!/usr/bin/env node
// Copies Alchemy Lab's rules from Kind Robots, where they are written, into
// packages/alchemy-lab/rules. Holodeck never edits the copy: element ids, shelf
// places, recipes and saves are the same in the browser, on the server and here.
//
//   node tools/alchemy-lab-rules.mjs ../kind_robots          copies
//   node tools/alchemy-lab-rules.mjs ../kind_robots --check  says whether the copy is behind
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'alchemy-lab', 'rules')
/** Everything but the page's own: its art list, its review tool and the one door to all of it. The music and the sounds come from its stage. */
export const RULES = ['types.ts', 'engine.ts', 'failures.ts', 'hash.ts', 'hints.ts', 'progress.ts', 'achievements.ts', 'looks.ts', 'secrets.ts', 'instruments.ts', 'score.ts', 'sound.ts']
const STAGE = ['instruments.ts', 'score.ts', 'sound.ts']

/** Node reads these files as they are, so an import names its file. */
export function named(source) {
  return source.replaceAll("'../alchemyLab/", "'./").replace(/(from\s+')(\.{1,2}\/[^']+)(')/g, (_, before, path, after) => before + (path.endsWith('.ts') ? path : path.endsWith('/catalog') ? path + '/index.ts' : path + '.ts') + after)
}
/** One number for the whole copy, whatever the line ends are. */
export async function digestOf(folder = HERE) {
  const hash = createHash('sha256')
  for (const file of [...RULES, ...(await readdir(join(folder, 'catalog'))).sort().map(name => 'catalog/' + name)]) hash.update(file + '\n' + (await readFile(join(folder, file), 'utf8')).replaceAll('\r\n', '\n'))
  return hash.digest('hex')
}

async function main([from, flag]) {
  if (!from || (flag && flag !== '--check')) throw new Error('Usage: node tools/alchemy-lab-rules.mjs <kind_robots folder> [--check]')
  const utils = join(resolve(from), 'utils'), source = join(utils, 'alchemyLab'), whereOf = file => STAGE.includes(file) ? join(utils, 'alchemyLabStage', file) : join(source, file), files = [...RULES, ...(await readdir(join(source, 'catalog'))).sort().map(name => 'catalog/' + name)]
  const fresh = new Map(await Promise.all(files.map(async file => [file, named((await readFile(whereOf(file), 'utf8')).replaceAll('\r\n', '\n'))])))
  if (flag) {
    const behind = []
    for (const [file, text] of fresh) if (await readFile(join(HERE, file), 'utf8').then(own => own.replaceAll('\r\n', '\n') !== text, () => true)) behind.push(file)
    console.log(behind.length ? 'Behind Kind Robots: ' + behind.join(', ') : 'The same as Kind Robots')
    process.exitCode = behind.length ? 1 : 0
    return
  }
  await rm(join(HERE, 'catalog'), { recursive: true, force: true })
  await mkdir(join(HERE, 'catalog'), { recursive: true })
  for (const [file, text] of fresh) await writeFile(join(HERE, file), text)
  await writeFile(join(HERE, 'digest.json'), JSON.stringify({ from: 'silasfelinus/kind_robots utils/alchemyLab', sha256: await digestOf() }, null, 2) + '\n')
  console.log(files.length + ' files copied')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2))
