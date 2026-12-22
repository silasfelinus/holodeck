#!/usr/bin/env node
// Operator tool: list the comics library from Kapowarr itself, the way Movies
// and Television are listed from Radarr and Sonarr. Run it once on the PC that
// runs the room service, after tools/comics-setup.mjs:
//
//   node tools/kapowarr-setup.mjs --media D:\holodeck-media
//
// It finds Kapowarr beside the shares, gets its API key (Kapowarr hands it to
// anyone when it has no password; otherwise it is asked for without showing
// it), checks it, and keeps it in kapowarr.key next to media-config.json. It
// never changes anything in Kapowarr. --off goes back to reading the folder;
// --url names another address.
import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { arrUrl } from '../packages/media-catalog/arr.ts'
import { KapowarrListing } from '../packages/media-catalog/kapowarr.ts'
import { erased, hidden } from './holodeck-up.mjs'

export function parseKapowarr(argv) {
  const options = { media: undefined, url: undefined, off: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--off') { options.off = true; continue }
    if ((argv[i] !== '--media' && argv[i] !== '--url') || !argv[i + 1]) throw new Error('Unknown or incomplete option: ' + argv[i])
    options[argv[i].slice(2)] = argv[++i]
  }
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the folder that holds media-config.json, e.g. --media D:\\holodeck-media')
  if (options.url) options.url = arrUrl(options.url)
  return options
}

/** Where Kapowarr usually answers: its own port on the machine that has the shares. */
export function likelyAddresses(config) {
  const hosts = new Set()
  for (const root of config?.roots ?? []) {
    const host = /^(?:\\\\|\/\/)([^\\/]+)[\\/]/.exec(root?.root ?? '')?.[1]
    if (host && /^[A-Za-z0-9.-]+$/.test(host)) hosts.add(host)
  }
  return [...hosts].map(host => 'http://' + host + ':5656')
}

/** The configuration with Kapowarr listing the comics library, or the folder again. */
export function withKapowarr(config, source) {
  const comics = config?.roots?.find(root => root.id === 'comics')
  if (!comics) throw new Error('There is no comics library yet. Run  node tools/comics-setup.mjs --media <the same folder>  first')
  return { ...config, roots: config.roots.map(root => {
    if (root !== comics) return root
    const { arr: _old, ...rest } = root
    return source ? { ...rest, arr: { service: 'kapowarr', url: source.url, keyFile: source.keyFile, base: root.root } } : rest
  }) }
}

export const validKey = key => /^[A-Za-z0-9]{16,64}$/.test(key)
const isKapowarr = body => !!body && typeof body === 'object' && 'result' in body && 'error' in body

/** Whether Kapowarr answers here, and its key when it has no password: the way its own page signs in. */
export async function knock(url, request = fetch) {
  const ask = async (path, init) => {
    const res = await request(url + '/api' + path, { redirect: 'error', signal: AbortSignal.timeout(8000), ...init })
    const body = await res.json()
    return isKapowarr(body) ? { ok: res.ok, result: body.result } : undefined
  }
  try {
    const open = await ask('/public')
    if (!open) return undefined
    if (open.result?.authentication_method !== 0) return {}
    const key = (await ask('/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => undefined))?.result?.api_key
    return typeof key === 'string' && validKey(key) ? { key } : {}
  } catch { return undefined }
}

async function main() {
  const options = parseKapowarr(process.argv.slice(2))
  const file = join(options.media, 'media-config.json'), keyFile = join(options.media, 'kapowarr.key')
  const config = JSON.parse(await readFile(file, 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media) }))
  const save = async (path, data) => { const temp = path + '.tmp-' + randomBytes(4).toString('hex'); await writeFile(temp, data, { flag: 'wx', mode: 0o600 }); await rename(temp, path) }
  const restart = 'Restart Holodeck to use it: run tools/holodeck-up.mjs, or  pm2 restart holodeck-room'
  if (options.off) {
    await save(file, JSON.stringify(withKapowarr(config), null, 2) + '\n')
    await rm(keyFile, { force: true })
    console.log('Comics are read from their folder again.\n' + restart)
    return
  }
  const { root } = withKapowarr(config, { url: '', keyFile }).roots.find(row => row.id === 'comics')
  let url, found
  for (const address of options.url ? [options.url] : likelyAddresses(config)) if ((found = await knock(address))) { url = address; break }
  if (!url) throw new Error((options.url ? options.url + ' does not answer as Kapowarr.' : 'Kapowarr did not answer on the machine that has the shares.') +
    ' Open Kapowarr in a browser on this PC and run this again with its address:  --url http://<address>:5656')
  console.log('Found Kapowarr at ' + url)
  let key = found.key
  if (key) console.log('It has no password, so it gave its API key by itself.')
  else {
    console.log('In Kapowarr: Settings > General, and copy the API key.')
    key = (await hidden('Paste the key (hidden), then Enter: ')).trim()
    if (!key) key = (await erased('Nothing arrived that way. Paste it here (it shows, then is wiped from the screen on Enter): ')).trim()
    if (!validKey(key)) throw new Error('That does not look like a Kapowarr API key (' + key.length + ' characters arrived; a key is 32 letters and digits)')
  }
  // Over SSH this window sees no share; Holodeck checks the files itself when it lists them.
  const seen = await stat(root).then(info => info.isDirectory(), () => false)
  const files = await new KapowarrListing().list({ service: 'kapowarr', url, key, folder: root.replace(/[\\/]+$/, '').split(/[\\/]/).pop() }, fetch,
    async segments => !seen || stat(join(root, ...segments)).then(info => info.isFile(), () => false))
    .catch(error => { throw new Error(/\(401\)/.test(error?.message) ? 'Kapowarr did not accept that key' : 'Kapowarr answered, but its list could not be used (' + (error?.message ?? 'error') + '). Nothing was changed.') })
  const readable = files.filter(row => /\.cb[zr]$/i.test(row.segments.at(-1))).length, count = n => n.toLocaleString('en-US')
  console.log('Kapowarr lists ' + count(files.length) + ' files in ' + count(new Set(files.map(row => row.coverId)).size) + ' series, ' + count(readable) + ' of them comics that open in Holodeck (CBZ or CBR).')
  await save(keyFile, key)
  await save(file, JSON.stringify(withKapowarr(config, { url, keyFile }), null, 2) + '\n')
  console.log('Saved. The key stays in ' + keyFile + ' on this PC.\n' + restart)
}

if (process.argv[1]?.endsWith('kapowarr-setup.mjs')) main().catch(error => { console.error('kapowarr-setup: ' + (error instanceof Error ? error.message : 'failed')); process.exitCode = 1 })
