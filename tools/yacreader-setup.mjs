#!/usr/bin/env node
// Operator tool: keep one person's place in their comics in step with a
// YACReaderLibrary server, both ways: the page, what is being read and what
// has been read. Run it once on the PC that runs the room service, after
// tools/comics-setup.mjs:
//
//   node tools/yacreader-setup.mjs --media D:\holodeck-media
//
// It finds YACReader beside the shares and writes yacreader.json next to
// media-config.json. YACReader's server has no password or key and only one
// reader, so when several people may open the comics, --user says whose
// reading it is. --url names another address; --off forgets the setting.
import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { arrUrl } from '../packages/media-catalog/arr.ts'
import { yacLibraries } from '../packages/media-catalog/yacreader.ts'

export function parseYacreader(argv) {
  const options = { media: undefined, url: undefined, user: undefined, off: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--off') { options.off = true; continue }
    if (!['--media', '--url', '--user'].includes(argv[i]) || !argv[i + 1]) throw new Error('Unknown or incomplete option: ' + argv[i])
    options[argv[i].slice(2)] = argv[++i]
  }
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the folder that holds media-config.json, e.g. --media D:\\holodeck-media')
  if (options.url) options.url = arrUrl(options.url)
  if (options.user !== undefined) {
    options.user = Number(options.user)
    if (!Number.isSafeInteger(options.user) || options.user < 1) throw new Error('--user is a Kind Robots account number, e.g. --user 1')
  }
  return options
}

/** Ports its server is usually given on the machine that has the shares: its own, and the ones people move it to. */
const PORTS = [8080, 8081, 8082, 8083, 8088, 8089, 8090, 8888, 9999]
export function likelyAddresses(config) {
  const hosts = new Set()
  for (const root of config?.roots ?? []) {
    const host = /^(?:\\\\|\/\/)([^\\/]+)[\\/]/.exec(root?.root ?? '')?.[1]
    if (host && /^[A-Za-z0-9.-]+$/.test(host)) hosts.add(host)
  }
  return [...hosts].flatMap(host => PORTS.map(port => 'http://' + host + ':' + port))
}

/** Whose reading it is: the one person who may open the comics, or the one named. */
export function readerOf(config, user) {
  const comics = config?.roots?.find(root => root.id === 'comics')
  if (!comics) throw new Error('There is no comics library yet. Run  node tools/comics-setup.mjs --media <the same folder>  first')
  const allowed = comics.allowedUserIds ?? []
  if (user !== undefined) { if (allowed.length && !allowed.includes(user)) throw new Error('Account ' + user + ' may not open the comics. These may: ' + allowed.join(', ')); return user }
  if (allowed.length === 1) return allowed[0]
  throw new Error('YACReader keeps one reader\'s place. Say whose it is with  --user <number>' + (allowed.length ? '. These accounts may open the comics: ' + allowed.join(', ') : ''))
}

/** Its libraries, when YACReader answers here. */
export async function knock(url, request = fetch) {
  try { return await yacLibraries({ url }, (address, init) => request(address, { ...init, signal: AbortSignal.timeout(5000) })) } catch { return undefined }
}

async function main() {
  const options = parseYacreader(process.argv.slice(2)), file = join(options.media, 'yacreader.json')
  if (options.off) { await rm(file, { force: true }); console.log('YACReader is switched off for Holodeck, which keeps your place in comics itself.\nRestart Holodeck to use it: run tools/holodeck-up.mjs, or  pm2 restart holodeck-room'); return }
  const config = JSON.parse(await readFile(join(options.media, 'media-config.json'), 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media) }))
  const userId = readerOf(config, options.user)
  const found = (await Promise.all((options.url ? [options.url] : likelyAddresses(config)).map(async url => ({ url, libraries: await knock(url) })))).find(row => row.libraries)
  if (!found) throw new Error((options.url ? options.url + ' does not answer as a YACReader server.' : 'YACReader did not answer on the machine that has the shares.') +
    ' Look up the port it uses there and run this again with its address:  --url http://<address>:<port>')
  if (!found.libraries.length) throw new Error('YACReader answers at ' + found.url + ' but has no library yet. Make one of your comics folder there first.')
  console.log('Found YACReader at ' + found.url + ' with ' + found.libraries.map(row => row.name).join(', '))
  const temp = file + '.tmp-' + randomBytes(4).toString('hex')
  await writeFile(temp, JSON.stringify({ url: found.url, userId }) + '\n', { flag: 'wx', mode: 0o600 })
  await rename(temp, file)
  console.log('Saved. Account ' + userId + '\'s place in comics is kept in YACReader from now on.\nRestart Holodeck to use it: run tools/holodeck-up.mjs, or  pm2 restart holodeck-room')
}

if (process.argv[1]?.endsWith('yacreader-setup.mjs')) main().catch(error => { console.error('yacreader-setup: ' + (error instanceof Error ? error.message : 'failed')); process.exitCode = 1 })
