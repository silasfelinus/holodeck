#!/usr/bin/env node
// Operator tool: let the room service read titles and artwork from Jellyfin
// for the video libraries it walks itself (mature shelves above all). Run it
// once on the PC that runs the room service:
//
//   node tools/jellyfin-setup.mjs --media D:\holodeck-media
//
// It finds Jellyfin beside the shares, asks for an API key without showing it,
// checks it, and writes jellyfin.json next to media-config.json. It only ever
// reads from Jellyfin. --off forgets the setting; --url names another address.
import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { jellyfinUrl, listJellyfin, validJellyfinKey } from '../packages/media-catalog/jellyfin.ts'
import { matureLibrary } from '../packages/media-catalog/maturity.ts'
import { erased, hidden } from './holodeck-up.mjs'

export function parseJellyfin(argv) {
  const options = { media: undefined, url: undefined, off: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--off') { options.off = true; continue }
    if ((argv[i] !== '--media' && argv[i] !== '--url') || !argv[i + 1]) throw new Error('Unknown or incomplete option: ' + argv[i])
    options[argv[i].slice(2)] = argv[++i]
  }
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the folder that holds media-config.json, e.g. --media D:\\holodeck-media')
  if (options.url) options.url = jellyfinUrl(options.url)
  return options
}

/** Where Jellyfin usually answers: its own port on the machine that has the shares. */
export function likelyAddresses(config) {
  const hosts = new Set()
  for (const root of config?.roots ?? []) {
    const host = /^(?:\\\\|\/\/)([^\\/]+)[\\/]/.exec(root?.root ?? '')?.[1]
    if (host && /^[A-Za-z0-9.-]+$/.test(host)) hosts.add(host)
  }
  return [...hosts].flatMap(host => ['http://' + host + ':8096', 'https://' + host + ':8920'])
}

/** Which walked video libraries Jellyfin has something for, by folder name; no titles, no paths. */
export function coverage(config, entries) {
  return (config?.roots ?? []).filter(root => root.enabled && !root.arr && root.kinds?.includes('video')).map(root => {
    const folder = root.root.replace(/[\\/]+$/, '').split(/[\\/]/).pop().normalize('NFC').toLowerCase()
    const own = entries.filter(entry => entry.path.slice(0, -1).includes(folder))
    return { label: root.label, mature: matureLibrary(root), videos: own.length, pictures: own.filter(entry => entry.picture).length }
  })
}

async function answers(url, request = fetch) {
  try {
    const res = await request(url + '/System/Info/Public', { redirect: 'error', signal: AbortSignal.timeout(8000) })
    const info = res.ok ? await res.json() : undefined
    return typeof info?.Version === 'string' && /jellyfin/i.test(info.ProductName ?? '') ? info.Version : undefined
  } catch { return undefined }
}

async function main() {
  const options = parseJellyfin(process.argv.slice(2))
  const file = join(options.media, 'jellyfin.json')
  if (options.off) { await rm(file, { force: true }); console.log('Jellyfin is switched off for Holodeck. Libraries go back to their own file names.'); return }
  const config = JSON.parse(await readFile(join(options.media, 'media-config.json'), 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media) }))
  let url, version
  for (const address of options.url ? [options.url] : likelyAddresses(config)) if ((version = await answers(address))) { url = address; break }
  if (!url) throw new Error((options.url ? options.url + ' does not answer as Jellyfin.' : 'Jellyfin did not answer on the machine that has the shares.') +
    ' Open Jellyfin in a browser on this PC and run this again with its address:  --url http://<address>:8096')
  console.log('Found Jellyfin ' + version + ' at ' + url)
  console.log('In Jellyfin: Dashboard > API Keys > + , call it Holodeck, and copy the key.')
  let key = (await hidden('Paste the key (hidden), then Enter: ')).trim()
  if (!key) key = (await erased('Nothing arrived that way. Paste it here (it shows, then is wiped from the screen on Enter): ')).trim()
  if (!validJellyfinKey(key)) throw new Error('That does not look like a Jellyfin API key (' + key.length + ' characters arrived; a key is 32 letters and digits)')
  const entries = await listJellyfin({ url, key }).catch(error => { throw new Error(/\(401\)|\(403\)/.test(error?.message) ? 'Jellyfin did not accept that key' : 'Jellyfin accepted the connection but its list could not be read (' + (error?.message ?? 'error') + ')') })
  console.log('Jellyfin lists ' + entries.length.toLocaleString('en-US') + ' videos, ' + entries.filter(entry => entry.picture).length.toLocaleString('en-US') + ' with a picture.')
  for (const row of coverage(config, entries)) console.log('  ' + row.label + ': ' + (row.videos ? row.videos.toLocaleString('en-US') + ' videos, ' + row.pictures.toLocaleString('en-US') + ' with a picture' : 'not in Jellyfin; it keeps its own file names'))
  const temp = file + '.tmp-' + randomBytes(4).toString('hex')
  await writeFile(temp, JSON.stringify({ url, key }) + '\n', { flag: 'wx', mode: 0o600 })
  await rename(temp, file)
  console.log('Saved. The key stays in ' + file + ' on this PC.')
  console.log('Restart Holodeck to use it: run your usual  node tools/holodeck-up.mjs  line again')
}

if (process.argv[1]?.endsWith('jellyfin-setup.mjs')) main().catch(error => { console.error('jellyfin-setup: ' + (error instanceof Error ? error.message : 'failed')); process.exitCode = 1 })
