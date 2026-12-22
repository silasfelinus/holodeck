#!/usr/bin/env node
// Add the comics folder to Holodeck's libraries:
//
//   node tools/comics-setup.mjs --media D:\holodeck-media
//
// It is the `comics` folder on the same share as the other libraries (where
// Kapowarr keeps its series), open to the same people as Movies. Name another
// with  --folder "\\server\share\comics"  or take it out with  --off . Nothing
// in the folder is changed, and nothing else in the configuration is touched.
import { randomBytes } from 'node:crypto'
import { readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { checkMediaUnderPm2 } from './holodeck-up.mjs'
import { ALEXANDRIA_LIBRARIES } from './media-provision.mjs'

export function parseComics(argv) {
  const options = { media: undefined, folder: undefined, off: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--off') { options.off = true; continue }
    if (!['--media', '--folder'].includes(argv[i]) || argv[i + 1] === undefined) throw new Error('Unknown or incomplete option: ' + argv[i])
    options[argv[i].slice(2)] = argv[++i]
  }
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the absolute folder media-provision wrote (e.g. D:\\holodeck-media)')
  if (options.folder !== undefined && !/^(?:[A-Za-z]:\\|\\\\|\/)/.test(options.folder)) throw new Error('--folder must be a full path')
  return options
}

/** The comics folder beside the libraries that are already set up, from their own paths. */
export function comicsFolder(config) {
  for (const library of ALEXANDRIA_LIBRARIES) {
    const root = config.roots.find(row => row.id === library.id)?.root
    if (!root || library.id === 'comics') continue
    const slash = root.includes('\\') ? '\\' : '/', tail = slash + library.folder.join(slash), path = root.replace(/[\\/]+$/, '')
    if (path.toLowerCase().endsWith(tail.toLowerCase())) return path.slice(0, -tail.length) + slash + 'comics'
  }
  return undefined
}

/** The configuration with the comics library in it, or taken out; the rest stays exactly as it was. */
export function withComics(config, { folder, off = false } = {}) {
  if (!config || !Array.isArray(config.roots)) throw new Error('media-config.json does not list any libraries')
  const others = config.roots.filter(root => root.id !== 'comics')
  if (off) return { ...config, roots: others }
  const root = folder ?? config.roots.find(row => row.id === 'comics')?.root ?? comicsFolder(config)
  if (!root) throw new Error('Could not work out where the comics are from the other libraries; name the folder with  --folder')
  const like = ['movies', 'tv', 'pictures', 'music'].map(id => others.find(row => row.id === id)).find(row => row?.enabled)
  if (!like) throw new Error('No Movies, TV, Photos or Music library to take the list of people from; run tools/media-provision.mjs first')
  const same = path => path.replace(/[\\/]+$/, '').toLowerCase()
  const taken = others.find(row => same(row.root) === same(root))
  if (taken) throw new Error('That folder is already the library "' + taken.label + '"')
  if (others.length >= 32) throw new Error('There are already 32 libraries, which is the most there can be')
  // The same folder keeps being listed by Kapowarr (tools/kapowarr-setup.mjs).
  const held = config.roots.find(row => row.id === 'comics'), arr = held?.arr && same(held.root) === same(root) ? { arr: held.arr } : {}
  const { kinds, label } = ALEXANDRIA_LIBRARIES.find(row => row.id === 'comics')
  return { ...config, roots: [...others, { id: 'comics', label, root, enabled: true, allowedUserIds: [...like.allowedUserIds], classification: 'reviewed-general', kinds, ...arr }] }
}

async function main() {
  const options = parseComics(process.argv.slice(2)), file = join(options.media, 'media-config.json')
  const before = await readFile(file, 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media) })
  const config = JSON.parse(before), next = withComics(config, options), text = JSON.stringify(next, null, 2) + '\n'
  const root = next.roots.find(row => row.id === 'comics')?.root
  if (JSON.stringify(next) === JSON.stringify(config)) { console.log(root ? 'Comics is already a library: ' + root : 'There is no comics library to take out.'); return }
  const save = async data => { const temp = file + '.tmp-' + randomBytes(4).toString('hex'); await writeFile(temp, data, { flag: 'wx', mode: 0o600 }); await rename(temp, file) }
  const seen = !root || await stat(root).then(info => info.isDirectory(), () => false)
  await save(text)
  // Over SSH this shell sees no share at all, so the logon that serves Holodeck answers instead.
  // A folder it cannot open would keep the whole room service from starting: put things back.
  if (!seen) {
    console.log('This window cannot open ' + root + ' (normal over SSH). Checking as pm2, which serves it…')
    const checked = await checkMediaUnderPm2({ media: options.media, rooms: join(dirname(options.media), 'holodeck-rooms') }).catch(() => ({ ok: false, error: 'pm2 could not check it' }))
    if (!checked.ok) { await save(before); throw new Error('Holodeck cannot open ' + root + ' either (' + checked.error + '). Nothing was changed. Name the folder with  --folder  if it is somewhere else.') }
  }
  console.log(root ? 'Comics is a library now: ' + root : 'Comics is no longer a library. The files are where they were.')
  console.log('Restart Holodeck to use it: run tools/holodeck-up.mjs, or  pm2 restart holodeck-room')
}

if (process.argv[1]?.endsWith('comics-setup.mjs')) main().catch(error => { console.error('comics-setup: ' + (error instanceof Error ? error.message : 'failed')); process.exitCode = 1 })
