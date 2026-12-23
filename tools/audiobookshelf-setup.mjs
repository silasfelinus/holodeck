#!/usr/bin/env node
// Add the audiobooks folder to Holodeck's libraries and connect Audiobookshelf,
// so a book goes on where it was left on the phone and the other way round:
//
//   node tools/audiobookshelf-setup.mjs --media D:\holodeck-media
//
// The library is the `audiobooks` folder on the same share as the others, open
// to the same people as Movies (--folder names another). Audiobookshelf is
// looked for on the machine that has the shares (--url names another address).
// Its key is asked for without showing it, checked, and kept in
// audiobookshelf.json beside media-config.json. A key is one person's: run this
// again with --user <Kind Robots name> to add somebody else's. Enter without a
// key adds the folder alone, and Holodeck keeps the places itself. --off takes
// the library and the connection out. No file in the folder is changed.
import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { createInterface } from 'node:readline'
import { AudiobookshelfListing, shelfListener, shelfUrl, validShelfKey } from '../packages/media-catalog/audiobookshelf.ts'
import { checkMediaUnderPm2, erased, hidden } from './holodeck-up.mjs'
import { likelyAddresses } from './kapowarr-setup.mjs'
import { ALEXANDRIA_LIBRARIES, resolveUsers } from './media-provision.mjs'

const ID = 'audiobooks'
const trimmed = path => path.replace(/[\\/]+$/, '')
const same = (a, b) => trimmed(a).toLowerCase() === trimmed(b).toLowerCase()

export function parseAudiobooks(argv) {
  const options = { media: undefined, folder: undefined, url: undefined, user: undefined, off: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--off') { options.off = true; continue }
    if (!['--media', '--folder', '--url', '--user'].includes(argv[i]) || !argv[i + 1]) throw new Error('Unknown or incomplete option: ' + argv[i])
    options[argv[i].slice(2)] = argv[++i]
  }
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the absolute folder media-provision wrote (e.g. D:\\holodeck-media)')
  if (options.folder !== undefined && !/^(?:[A-Za-z]:\\|\\\\|\/)/.test(options.folder)) throw new Error('--folder must be a full path')
  if (options.url) options.url = shelfUrl(options.url)
  return options
}

/** The audiobooks folder beside the libraries that are already set up, from their own paths. */
export function audiobooksFolder(config) {
  for (const library of ALEXANDRIA_LIBRARIES) {
    const root = config.roots.find(row => row.id === library.id)?.root
    if (!root || library.id === ID) continue
    const slash = root.includes('\\') ? '\\' : '/', tail = slash + library.folder.join(slash), path = trimmed(root)
    if (path.toLowerCase().endsWith(tail.toLowerCase())) return path.slice(0, -tail.length) + slash + ID
  }
  return undefined
}

/** The configuration with the audiobooks library in it, or taken out; the rest stays exactly as it was. */
export function withAudiobooks(config, { folder, off = false } = {}) {
  if (!config || !Array.isArray(config.roots)) throw new Error('media-config.json does not list any libraries')
  const held = config.roots.find(root => root.id === ID), others = config.roots.filter(root => root !== held)
  if (off) return { ...config, roots: others }
  if (held && (!folder || same(held.root, folder))) return config
  const root = folder ?? audiobooksFolder(config)
  if (!root) throw new Error('Could not work out where the audiobooks are from the other libraries; name the folder with  --folder')
  const like = ['movies', 'tv', 'pictures', 'music'].map(id => others.find(row => row.id === id)).find(row => row?.enabled)
  if (!like) throw new Error('No Movies, TV, Photos or Music library to take the list of people from; run tools/media-provision.mjs first')
  const taken = others.find(row => same(row.root, root))
  if (taken) throw new Error('That folder is already the library "' + taken.label + '"')
  if (others.length >= 32) throw new Error('There are already 32 libraries, which is the most there can be')
  const { kinds, label } = ALEXANDRIA_LIBRARIES.find(row => row.id === ID)
  return { ...config, roots: [...others, { id: ID, label, root, enabled: true, allowedUserIds: [...like.allowedUserIds], classification: 'reviewed-general', kinds }] }
}

/** Whose key it is likely to be: the one person allowed, or the one the private libraries belong to. */
export function likelyListener(config) {
  const allowed = config.roots.find(root => root.id === ID)?.allowedUserIds ?? []
  if (allowed.length === 1) return allowed[0]
  const own = new Set(config.roots.filter(root => root.enabled && root.allowedUserIds?.length === 1).map(root => root.allowedUserIds[0]))
  return own.size === 1 && allowed.includes([...own][0]) ? [...own][0] : undefined
}

/** The setting with this person's key in it. Everybody else's stays. */
export function withListener(setting, url, userId, key) {
  return { url, listeners: [...(setting?.listeners ?? []).filter(row => row.userId !== userId), { userId, key }].sort((a, b) => a.userId - b.userId) }
}

/** Whether Audiobookshelf answers here. */
export async function knock(url, request = fetch) {
  try { return (await (await request(url + '/status', { redirect: 'error', signal: AbortSignal.timeout(8000) })).json())?.app === 'audiobookshelf' } catch { return false }
}

const question = text => new Promise(done => { const reader = createInterface({ input: process.stdin, output: process.stdout }); reader.question(text, answer => { reader.close(); done(answer.trim()) }) })
const count = n => n.toLocaleString('en-US')

async function main() {
  const options = parseAudiobooks(process.argv.slice(2)), file = join(options.media, 'media-config.json'), settingFile = join(options.media, 'audiobookshelf.json')
  const before = await readFile(file, 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media) })
  const config = JSON.parse(before), next = withAudiobooks(config, options)
  const save = async (path, data) => { const temp = path + '.tmp-' + randomBytes(4).toString('hex'); await writeFile(temp, data, { flag: 'wx', mode: 0o600 }); await rename(temp, path) }
  const restart = 'Restart Holodeck to use it: run tools/holodeck-up.mjs, or  pm2 restart holodeck-room'
  if (options.off) {
    await save(file, JSON.stringify(next, null, 2) + '\n')
    await rm(settingFile, { force: true })
    console.log('Audiobooks is no longer a library. The files and Audiobookshelf are as they were.\n' + restart)
    return
  }
  const { root, allowedUserIds } = next.roots.find(row => row.id === ID)
  const seen = await stat(root).then(info => info.isDirectory(), () => false)
  if (next === config) console.log('Audiobooks is already a library: ' + root)
  else {
    await save(file, JSON.stringify(next, null, 2) + '\n')
    // Over SSH this shell sees no share at all, so the logon that serves Holodeck answers instead.
    if (!seen) {
      console.log('This window cannot open ' + root + ' (normal over SSH). Checking as pm2, which serves it…')
      const checked = await checkMediaUnderPm2({ media: options.media, rooms: join(dirname(options.media), 'holodeck-rooms') }).catch(() => ({ ok: false, error: 'pm2 could not check it' }))
      if (!checked.ok) { await save(file, before); throw new Error('Holodeck cannot open ' + root + ' either (' + checked.error + '). Nothing was changed. Name the folder with  --folder  if it is somewhere else.') }
    }
    console.log('Audiobooks is a library now: ' + root)
  }

  // From here on everything is an extra: the library works without it.
  const setting = await readFile(settingFile, 'utf8').then(JSON.parse, () => undefined)
  let url
  for (const address of options.url ? [options.url] : [setting?.url, ...likelyAddresses(config).map(row => row.replace(/:5656$/, ':13378'))].filter(Boolean)) if (await knock(address)) { url = address; break }
  if (!url) {
    console.log((options.url ? options.url + ' does not answer as Audiobookshelf.' : 'Audiobookshelf did not answer on the machine that has the shares.') +
      ' Holodeck keeps your places by itself until it is connected: open Audiobookshelf in a browser on this PC and run this again with its address:  --url http://<address>:<port>\n' + restart)
    return
  }
  console.log('Found Audiobookshelf at ' + url)
  const kept = setting?.listeners?.length
  console.log('In Audiobookshelf: Settings > API Keys > Add API Key, for your own user and with no expiry, and copy the key.')
  let key = (await hidden('Paste the key (hidden), then Enter. Enter alone ' + (kept ? 'keeps the one it has: ' : 'goes on without it: '))).trim()
  if (!key && kept && setting.url !== url) await save(settingFile, JSON.stringify({ ...setting, url }, null, 2) + '\n')
  if (!key) { console.log((kept ? 'Kept.' : 'Not connected: Holodeck keeps your places by itself. Run this again when you have a key.') + '\n' + restart); return }
  if (!validShelfKey(key)) key = (await erased('That did not arrive whole (' + key.length + ' characters). Paste it here (it shows, then is wiped from the screen on Enter): ')).trim()
  if (!validShelfKey(key)) throw new Error('That does not look like an Audiobookshelf key (three long parts with dots between them). The library itself is saved.')
  const me = await shelfListener({ url, key }).catch(error => { throw new Error((/\(40[13]\)/.test(error?.message) ? 'Audiobookshelf did not accept that key' : 'Audiobookshelf answered, but not as expected (' + (error?.message ?? 'error') + ')') + '. The library itself is saved.') })
  console.log('That is the key of ' + (me.name || 'an account without a name') + ' in Audiobookshelf, with a place in ' + count(me.places.length) + (me.places.length === 1 ? ' book.' : ' books.'))

  const name = options.user ?? (likelyListener(next) === undefined ? await question('Whose Holodeck is it? Their Kind Robots username: ') : undefined)
  const userId = name === undefined ? likelyListener(next) : (await resolveUsers([name], 'https://kindrobots.org'))[0]
  if (!allowedUserIds.includes(userId)) throw new Error('Kind Robots user ' + userId + ' may not open Audiobooks, so the key was not saved. The library itself is.')
  const files = await new AudiobookshelfListing().list({ service: 'audiobookshelf', url, key, folder: trimmed(root).split(/[\\/]/).pop() }, fetch,
    async segments => !seen || stat(join(root, ...segments)).then(info => info.isFile(), () => false))
    .catch(error => { throw new Error('Audiobookshelf answered, but its list could not be used (' + (error?.message ?? 'error') + '). The library itself is saved.') })
  console.log('It lists ' + count(files.filter(row => row.book?.part === 0).length) + ' books that open in Holodeck.')
  await save(settingFile, JSON.stringify(withListener(setting, url, userId, key), null, 2) + '\n')
  console.log('Saved for Kind Robots user ' + userId + '. The key stays in ' + settingFile + ' on this PC.\n' + restart)
}

if (process.argv[1]?.endsWith('audiobookshelf-setup.mjs')) main().catch(error => { console.error('audiobookshelf-setup: ' + (error instanceof Error ? error.message : 'failed')); process.exitCode = 1 })
