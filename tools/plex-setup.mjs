#!/usr/bin/env node
// Operator tool: link someone's own Plex to Holodeck, so films and shows keep
// one place, one watched mark and one Watchlist in both, and Plex's
// collections and genres are shelves here. Run it once on the PC that runs
// the room service:
//
//   node tools/plex-setup.mjs --media D:\holodeck-media
//
// It finds the Plex server beside the shares and shows a four-character code
// to type at plex.tv/link. Nobody copies a token. The sign-in Plex hands back
// is kept in plex.json next to media-config.json, for one Kind Robots account
// only; --user links another person, who types the code on their own Plex.
// --off forgets the setting (with --user, one person's).
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { PlexClient, plexHeaders, plexUrl, validPlexToken } from '../packages/media-catalog/plex.ts'

const PLEX = 'https://plex.tv/api/v2'

export function parsePlex(argv) {
  const options = { media: undefined, url: undefined, user: undefined, off: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--off') { options.off = true; continue }
    if (!['--media', '--url', '--user'].includes(argv[i]) || !argv[i + 1]) throw new Error('Unknown or incomplete option: ' + argv[i])
    options[argv[i].slice(2)] = argv[++i]
  }
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the folder that holds media-config.json, e.g. --media D:\\holodeck-media')
  if (options.url) options.url = plexUrl(options.url)
  if (options.user !== undefined) { if (!/^[1-9]\d{0,9}$/.test(options.user)) throw new Error('--user must be a Kind Robots account number'); options.user = Number(options.user) }
  return options
}

/** The machines the shares are on. */
export function shareHosts(config) {
  const hosts = new Set()
  for (const root of config?.roots ?? []) {
    const host = /^(?:\\\\|\/\/)([^\\/]+)[\\/]/.exec(root?.root ?? '')?.[1]
    if (host && /^[A-Za-z0-9.-]+$/.test(host)) hosts.add(host)
  }
  return [...hosts]
}

/** Whose Plex this is: the one person the personal shelves belong to, or the only person there is. */
export function plexOwner(config, user) {
  const roots = (config?.roots ?? []).filter(root => root?.enabled && Array.isArray(root.allowedUserIds))
  const videos = [...new Set(roots.filter(root => root.kinds?.includes('video')).flatMap(root => root.allowedUserIds))]
  if (user !== undefined) { if (!videos.includes(user)) throw new Error('Kind Robots account ' + user + ' has no movie or television library here'); return user }
  const personal = [...new Set(roots.filter(root => /^personal/.test(root.id)).flatMap(root => root.allowedUserIds))]
  const one = personal.length === 1 ? personal[0] : videos.length === 1 ? videos[0] : undefined
  if (one === undefined) throw new Error('Several people have libraries here (Kind Robots accounts ' + videos.join(', ') + '). Say whose Plex this is:  --user <number>')
  return one
}

/**
 * Where to look for a server, best first: beside the shares, then the same
 * machine under the name Plex's own certificate is for (a server may refuse
 * plain connections), then the addresses Plex knows it by. Never a relay.
 */
export function serverAddresses(hosts, connections = [], url) {
  if (url) return [url]
  const uris = connections.filter(row => row && !row.relay && typeof row.uri === 'string')
  const certificate = uris.map(row => /^https:\/\/[0-9a-f-]+\.([0-9a-f]{32})\.plex\.direct:(\d+)$/i.exec(row.uri)).find(Boolean)
  const named = certificate ? hosts.filter(host => /^\d+(?:\.\d+){3}$/.test(host)).map(host => 'https://' + host.replaceAll('.', '-') + '.' + certificate[1] + '.plex.direct:32400') : []
  return [...new Set([...hosts.map(host => 'http://' + host + ':32400'), ...named, ...uris.filter(row => row.local).map(row => row.uri), ...uris.filter(row => !row.local).map(row => row.uri)])]
}

/** The name a Plex server goes by with Plex itself; undefined when nothing there is one. */
export async function plexIdentity(url, request = fetch) {
  try {
    const res = await request(url + '/identity', { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(6000) })
    const id = res.ok ? (await res.json())?.MediaContainer?.machineIdentifier : undefined
    return typeof id === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(id) ? id : undefined
  } catch { return undefined }
}

/** Plex's own device link: a short code to type at plex.tv/link, then the sign-in that comes back. */
export async function linkPlex(client, show, { request = fetch, wait = ms => new Promise(resolve => { setTimeout(resolve, ms) }) } = {}) {
  const ask = async (path, init = {}) => {
    const res = await request(PLEX + path, { redirect: 'error', signal: AbortSignal.timeout(15_000), headers: plexHeaders(client), ...init })
    if (!res.ok) throw new Error('Plex did not answer (' + res.status + ')')
    return res.json()
  }
  const pin = await ask('/pins', { method: 'POST' })
  if (!Number.isSafeInteger(pin?.id) || !/^[A-Z0-9]{4}$/i.test(pin?.code ?? '')) throw new Error('Plex gave no code to link with')
  show(pin.code.toUpperCase())
  const until = Math.min(Number(pin.expiresIn) || 900, 900)
  for (let waited = 0; waited < until; waited += 2) {
    await wait(2000)
    // One poll that fails is no reason to start over.
    const token = (await ask('/pins/' + pin.id).catch(() => undefined))?.authToken
    if (validPlexToken(token)) return token
  }
  throw new Error('The code ran out before it was typed at plex.tv/link. Run this again for a new one.')
}

/** The servers this Plex account may use, each with the sign-in it takes. */
export async function plexServers(client, token, request = fetch) {
  const res = await request(PLEX + '/resources?includeHttps=1&includeRelay=0', { headers: plexHeaders(client, token), redirect: 'error', signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error('Plex did not list your servers (' + res.status + ')')
  const rows = await res.json()
  return (Array.isArray(rows) ? rows : []).filter(row => String(row?.provides ?? '').split(',').includes('server') && validPlexToken(row.accessToken))
    .map(row => ({ id: row.clientIdentifier, name: String(row.name ?? 'Plex').slice(0, 80), owned: row.owned === true, token: row.accessToken, connections: Array.isArray(row.connections) ? row.connections : [] }))
}

export async function setup(options, { request = fetch, wait, say = console.log } = {}) {
  const file = join(options.media, 'plex.json')
  const held = await readFile(file, 'utf8').then(JSON.parse).catch(() => undefined)
  const save = async value => {
    const temp = file + '.tmp-' + randomBytes(4).toString('hex')
    await writeFile(temp, JSON.stringify(value) + '\n', { flag: 'wx', mode: 0o600 })
    await rename(temp, file)
  }
  const accounts = Array.isArray(held?.accounts) ? held.accounts : []
  if (options.off) {
    const left = options.user === undefined ? [] : accounts.filter(row => row.user !== options.user)
    if (left.length) await save({ ...held, accounts: left }); else await rm(file, { force: true })
    say(options.user === undefined ? 'Plex is switched off for Holodeck.' : 'Plex is unlinked for Kind Robots account ' + options.user + '.')
    say('To end its sign-in as well, remove Holodeck under Settings > Authorized Devices in Plex.')
    return
  }
  const config = JSON.parse(await readFile(join(options.media, 'media-config.json'), 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media) }))
  const user = plexOwner(config, options.user), hosts = shareHosts(config)
  const client = /^[A-Za-z0-9-]{8,64}$/.test(held?.client ?? '') ? held.client : 'holodeck-' + randomUUID()
  say('Linking Plex for Kind Robots account ' + user + '.')
  const account = await linkPlex(client, code => {
    say('')
    say('  Open  https://plex.tv/link  in any browser, signed in to your Plex, and type:  ' + code)
    say('')
    say('Waiting for you there (the code lasts 15 minutes)...')
  }, { request, wait })
  const servers = await plexServers(client, account, request)
  if (!servers.length) throw new Error('That Plex account has no server')
  // The server beside the shares; failing that, the account's own.
  let chosen
  for (const url of serverAddresses(hosts, [], options.url)) { const id = await plexIdentity(url, request); chosen = servers.find(row => row.id === id); if (chosen) break }
  chosen ??= servers.find(row => row.owned) ?? servers[0]
  let found, sections
  for (const url of serverAddresses(hosts, chosen.connections, options.url)) {
    if (await plexIdentity(url, request) !== chosen.id) continue
    const plex = new PlexClient({ url, client, accounts: [] }, { user, account, server: chosen.token }, request)
    try { sections = await plex.sections(); found = { url, plex }; break } catch { /* answers, but not to this sign-in or not this way */ }
  }
  if (!found) throw new Error('Plex is linked, but this PC could not reach the server "' + chosen.name + '". Open Plex in a browser on this PC and run this again with its address:  --url http://<address>:32400')
  say('Linked. Plex server "' + chosen.name + '" at ' + found.url + ' has: ' + (sections.map(row => row.title).join(', ') || 'no movie or television libraries'))
  const wishes = await found.plex.watchlist().catch(() => undefined)
  say(wishes ? 'Your Watchlist has ' + wishes.length + (wishes.length === 1 ? ' title.' : ' titles.') : 'Your Watchlist did not answer just now; Holodeck will ask again.')
  // One Plex server for everyone here; another person's link keeps their own sign-in.
  const others = held?.url === found.url ? accounts.filter(row => row.user !== user) : []
  await save({ url: found.url, client, accounts: [...others, { user, account, server: chosen.token }] })
  say('Saved. The sign-in stays in ' + file + ' on this PC.')
  say('Restart Holodeck to use it: run tools/holodeck-up.mjs, or  pm2 restart holodeck-room')
}

if (process.argv[1]?.endsWith('plex-setup.mjs')) {
  try { await setup(parsePlex(process.argv.slice(2))) }
  catch (error) { console.error('plex-setup: ' + (error instanceof Error ? error.message : 'failed')); process.exitCode = 1 }
}
