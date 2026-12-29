#!/usr/bin/env node
// Bring Holodeck up on a private Tailscale host, and create its first room.
//
//   node tools/holodeck-up.mjs --media D:\holodeck-media
//   (optional, older setups) node tools/holodeck-up.mjs room --media D:\holodeck-media
//   (optional) add  --desktop on  to switch the virtual PC desktop on,  --desktop off  to switch it off
//   (optional) add  --steam on  to list and start your Steam games from inside Holodeck (needs --desktop on)
//   (optional) add  --vault D:\holodeck-work  to list your Unreal vault packs on the tablet (Objects > Assets > Unreal vault),  --vault off  to hide it
//   (optional) add  --import on  with --vault to run the vault converter under pm2 (holodeck-import), so Import on the tablet converts packs
//              (--unreal-editor and --vault-delivery change its UnrealEditor-Cmd.exe and private delivery folder)
//
//   (optional) add --live-depth-settings <private absolute JSON path|off> to set or disable the Live 3D pilot
//
// "up" needs no credentials. It gets this machine's own Tailscale HTTPS
// certificate, installs dependencies if missing, and runs the room service
// and the client under pm2, both on the machine's tailnet name and bound to
// its Tailscale address only (never a public or LAN-wide listener). Media is
// refused without TLS, and playback cookies are same-site, so both must share
// one trusted HTTPS host.
//
// That is the whole setup: the first admin sign-in in the
// client makes a room if there is none. "room" is the older way, kept for
// setups without that sign-in: it asks for your Kind Robots session token
// (hidden, never stored) and creates one private room for the media accounts.
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { loadLiveDepthSettings } from './holodeck-live-depth-settings.mjs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { validateRelease, waitForClientRelease } from './client-release-verification.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const KR = 'https://kindrobots.org'

export function parseUp(argv) {
  const options = { command: 'up', media: undefined, rooms: undefined, port: 8787, 'client-port': 5173, 'public-host': undefined, desktop: undefined, ffmpeg: undefined, steam: undefined, 'steam-dir': undefined, vault: undefined, import: undefined, 'unreal-editor': undefined, 'vault-delivery': undefined, 'live-depth-settings': undefined }
  const rest = [...argv]
  if (rest[0] === 'room' || rest[0] === 'up') options.command = rest.shift()
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i], value = rest[i + 1]
    if (!['--media', '--rooms', '--port', '--client-port', '--public-host', '--desktop', '--ffmpeg', '--steam', '--steam-dir', '--vault', '--import', '--unreal-editor', '--vault-delivery', '--live-depth-settings'].includes(flag) || value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
    if (flag === '--public-host') { (options['public-host'] ??= []).push(value.trim().toLowerCase()); continue }
    options[flag.slice(2)] = flag === '--port' || flag === '--client-port' ? Number(value) : value
  }
  if (options['live-depth-settings'] !== undefined && options.command !== 'up') throw new Error('--live-depth-settings is only supported by up')
  if (options['public-host']) options['public-host'] = publicHosts(options['public-host'])
  if (!options.media || !isAbsolute(options.media)) throw new Error('--media must be the absolute folder media-provision wrote (e.g. D:\\holodeck-media)')
  for (const name of ['port', 'client-port']) if (!Number.isSafeInteger(options[name]) || options[name] < 1024 || options[name] > 65535) throw new Error('--' + name + ' must be 1024-65535')
  if (options.port === options['client-port']) throw new Error('The room service and client need different ports')
  options.rooms ??= join(dirname(options.media), 'holodeck-rooms')
  if (!isAbsolute(options.rooms)) throw new Error('--rooms must be an absolute folder')
  if (options.desktop !== undefined && !['on', 'off'].includes(options.desktop)) throw new Error('--desktop must be on or off')
  if (options.steam !== undefined && !['on', 'off'].includes(options.steam)) throw new Error('--steam must be on or off')
  if (options['steam-dir'] !== undefined && !/^[A-Za-z]:\\/.test(options['steam-dir'])) throw new Error('--steam-dir must be the full path of your Steam folder (e.g. C:\\Program Files (x86)\\Steam)')
  if (options.vault !== undefined && options.vault !== 'off' && !/^([A-Za-z]:\\|\/)/.test(options.vault)) throw new Error('--vault must be the full path of the vault workspace (e.g. D:\\holodeck-work) or off')
  if (options.import !== undefined && !['on', 'off'].includes(options.import)) throw new Error('--import must be on or off')
  for (const name of ['unreal-editor', 'vault-delivery'])
    if (options[name] !== undefined && !/^([A-Za-z]:\\|\\\\|\/)/.test(options[name])) throw new Error('--' + name + ' must be a full path')
  if (options.ffmpeg !== undefined && !isAbsolute(options.ffmpeg)) throw new Error('--ffmpeg must be the full path of ffmpeg (e.g. C:\\ffmpeg\\bin\\ffmpeg.exe)')
  return options
}

/**
 * Extra HTTPS names a reverse proxy (Traefik) serves this client under, e.g.
 * holodeck.kindrobots.org, so a headset needs no Tailscale. "none" clears them.
 */
export function publicHosts(values) {
  if (values.length === 1 && values[0] === 'none') return []
  const hosts = [...new Set(values)]
  for (const host of hosts) if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || host.endsWith('.ts.net') || host.length > 253)
    throw new Error('--public-host must be a plain host name like holodeck.kindrobots.org (or "none" to clear)')
  if (hosts.length > 4) throw new Error('At most four --public-host names')
  return hosts
}

/** This machine's tailnet name and address, from `tailscale status --json`. */
export function tailnetIdentity(status) {
  const self = status?.Self
  const name = typeof self?.DNSName === 'string' ? self.DNSName.replace(/\.$/, '').toLowerCase() : ''
  const ip = Array.isArray(self?.TailscaleIPs) ? self.TailscaleIPs.find(value => /^\d+\.\d+\.\d+\.\d+$/.test(value)) : undefined
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+\.ts\.net$/.test(name) || !ip) throw new Error('Tailscale is not signed in on this machine, or MagicDNS is off')
  return { name, ip }
}

// These non-secret settings are needed both at build time (browser bootstrap)
// and at serving time (the same-origin room and media proxy).
function clientEnv(name, port, hosts) {
  const room = 'https://' + name + ':' + port
  return { HOLODECK_CLIENT_HOST: name, HOLODECK_ROOM_SERVICE: room,
    HOLODECK_PUBLIC_HOSTS: hosts.join(','), HOLODECK_ROOM_PROXY: hosts.length ? room : '' }
}

// Kind Robots' own site: Serendipity's Media tab there reads this service's
// private media with the viewer's sign-in. Media routes only (service.ts).
const KR_SITE = 'https://kindrobots.org'

/** pm2 file for the room service and the client. Paths only, no secrets. */
export function ecosystem({ node, name, ip, port, clientPort, rooms, media, key, cert, publicHosts = [], desktopFfmpeg = '', steam = false, steamDir = '', vault = '', converter = undefined, liveDepth = {}, clientBuild }) {
  const text = value => JSON.stringify(value)
  const tls = { HOLODECK_TLS_KEY: key, HOLODECK_TLS_CERT: cert }
  const origins = ['https://' + name + ':' + clientPort, ...publicHosts.map(host => 'https://' + host)]
  // Virtual PC desktop: from the tailnet address and any public name (owner
  // decision 2026-12-19). Control still needs a fresh Kind Robots admin check.
  const desktopEnv = desktopFfmpeg ? { HOLODECK_DESKTOP: '1', HOLODECK_DESKTOP_FFMPEG: desktopFfmpeg, HOLODECK_DESKTOP_ORIGINS: origins.join(','),
    // Steam library (t-097): rides the desktop, so it is only ever on with it.
    ...(steam ? { HOLODECK_STEAM: '1', ...(steamDir ? { HOLODECK_STEAM_DIR: steamDir } : {}) } : {}) } : {}
  const apps = [
    { name: 'holodeck-room', script: 'main.ts', cwd: join(repo, 'apps', 'room-service'), interpreter: node, windowsHide: true,
      min_uptime: '10s', max_restarts: 5, restart_delay: 3000,
      env: { ...tls, HOLODECK_ROOT: rooms, HOLODECK_ORIGINS: origins.join(','), HOLODECK_MEDIA_ORIGINS: KR_SITE, HOLODECK_HOST: ip, HOLODECK_PORT: String(port),
        HOLODECK_MEDIA_CONFIG: join(media, 'media-config.json'), HOLODECK_MEDIA_ID_KEY_FILE: join(media, 'media-id.key'), ...desktopEnv, ...liveDepth,
        // Unreal vault list on the tablet (admin-only): the converter's workspace.
        ...(vault ? { HOLODECK_VAULT_WORKSPACE: vault } : {}) } },
    { name: 'holodeck-client', script: join('node_modules', 'vite', 'bin', 'vite.js'), args: ['preview', '--host', ip, '--port', String(clientPort), '--strictPort', '--outDir', clientBuild],
      cwd: join(repo, 'apps', 'client'), interpreter: node, windowsHide: true,
      min_uptime: '10s', max_restarts: 5, restart_delay: 3000, env: { ...tls, ...clientEnv(name, port, publicHosts), HOLODECK_GUEST_MEDIA_DIR: join(media, 'guest-media'),
        // Headset model, frame rates and version of the speed tests, for anybody to read (owner decision 2026-12-26): packages/resonance/worldSpeedPublic.ts.
        HOLODECK_SPEED_TESTS_DIR: join(rooms, '.world-speed-tests') } },
    // Vault converter: drains the tablet's Import requests. Arguments go in a list,
    // so no shell or pm2 command line ever parses them.
    ...(vault && converter ? [{ name: 'holodeck-import', script: join(repo, 'tools', 'unreal-vault.mjs'), cwd: repo, interpreter: node, windowsHide: true,
      args: ['watch', 'latest', vault, converter.editor, converter.ledger, converter.delivery] }] : []),
  ]
  return '// Written by tools/holodeck-up.mjs. Rerun that tool instead of editing.\nmodule.exports = { apps: ' + text(apps) + ' }\n'
}

/** Traefik file-provider entries for the public names: HTTPS to this machine's tailnet address. */
export function traefikRoute(name, ip, clientPort) {
  return ['In Traefik\'s file config, point the Holodeck service here (verifies this machine\'s certificate by name):',
    '  http:', '    serversTransports:', '      holodeck-tls:', '        serverName: ' + name,
    '    services:', '      holodeck:', '        loadBalancer:', '          serversTransport: holodeck-tls',
    '          servers:', "            - url: 'https://" + ip + ':' + clientPort + "'"].join('\n')
}

/** First Kind Robots location a room may be anchored to. */
export function pickLocation(rows) {
  return (Array.isArray(rows) ? rows : []).find(row => row && Number.isSafeInteger(row.id) && row.id > 0 &&
    row.dreamType === 'LOCATION' && row.isActive === true && row.isMature === false)
}

/** Room draft: an empty lit room for the media screen, owned by the creator. */
export function roomDraft(roomId, locationId, ownerId, viewers) {
  return { schemaVersion: 1, roomId, locationId, name: 'Holodeck Media', access: { ownerId, editors: [], viewers: viewers.filter(id => id !== ownerId) },
    scene: { spawn: { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] }, environment: { background: '#1a1424', ambient: 0.7 },
      lights: [{ id: 'lamp', position: [0, 3, 1], color: '#ffe9c4', intensity: 1 }], objects: [] } }
}

function run(command, args, options = {}) {
  // Windows resolves npm, pm2 and tailscale through the shell (.cmd shims).
  // One command line, so Node does not warn about arguments passed beside shell: true.
  const windows = process.platform === 'win32'
  const result = windows
    ? spawnSync([command, ...args.map(arg => /[\s"]/.test(arg) ? '"' + arg.replace(/"/g, '\\"') + '"' : arg)].join(' '), { encoding: 'utf8', shell: true, ...options })
    : spawnSync(command, args, { encoding: 'utf8', ...options })
  return { ok: result.status === 0, out: (result.stdout ?? '') + (result.stderr ?? '') }
}

/** Full path of the FFmpeg the virtual desktop captures with: the one given, else the first on PATH. */
export function findFfmpeg(given, lookup = () => run(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'])) {
  if (given) { if (!existsSync(given)) throw new Error('No FFmpeg at ' + given); return given }
  const found = lookup()
  const first = found.ok ? found.out.split(/\r?\n/).map(line => line.trim()).find(line => isAbsolute(line)) : undefined
  if (!first) throw new Error('The virtual desktop needs FFmpeg and none is on PATH. Install it (for example  winget install Gyan.FFmpeg ) or pass  --ffmpeg C:\\path\\to\\ffmpeg.exe')
  return first
}

const HOLODECK_APPS = ['holodeck-room', 'holodeck-client']

/** netstat is built into Windows and works when Get-NetTCPConnection is denied over SSH. */
export function windowsPortOwners(out, ip, port) {
  const local = new Set([ip + ':' + port, '0.0.0.0:' + port, '[::]:' + port])
  return [...new Set(out.split(/\r?\n/).flatMap(line => {
    const [proto, endpoint, , state, pid] = line.trim().split(/\s+/)
    return proto === 'TCP' && local.has(endpoint) && state === 'LISTENING' &&
      /^\d+$/.test(pid) && Number(pid) > 0 ? [Number(pid)] : []
  }))]
}

function windowsPm2Snapshot({ pm2, netstat, ip, ports }) {
  const registry = pm2(['jlist'])
  const sockets = netstat()
  let rows
  try { rows = JSON.parse(registry.out) } catch {}
  // PM2 listings contain app environments. Never expose the raw JSON or netstat.
  if (!registry.ok || !Array.isArray(rows) || !sockets.ok)
    throw new Error('Could not verify Windows PM2 registrations and port ownership')
  return HOLODECK_APPS.map((name, index) => {
    const apps = rows.filter(row => row.name === name)
    if (apps.length > 1) throw new Error('More than one PM2 registration exists for ' + name + '; nothing was stopped')
    const app = apps[0]
    const port = ports[index]
    return { name, port, app, pids: windowsPortOwners(sockets.out, ip, port) }
  })
}

/** On Windows a late exit callback can race a restart of the same PM2 app ID. */
export async function startWindowsPm2(options) {
  const { pm2, file, prepare, converter, pause = () => new Promise(done => setTimeout(done, 400)) } = options
  const before = windowsPm2Snapshot(options)
  for (const { app, pids, port, name } of before) {
    if (pids.some(pid => app?.pid !== pid || app.pm2_env?.status !== 'online'))
      throw new Error(name + ' port ' + port + ' is held outside its online PM2 registration (PID ' +
        pids.join(', ') + '); nothing was stopped. After a pm2 restart that is usually a Holodeck copy pm2 has lost. To stop it, run  pm2 delete ' + name +
        pids.map(pid => '; taskkill /F /FI "PID eq ' + pid + '" /FI "IMAGENAME eq node.exe"').join('') + '  and then this again.')
  }
  await prepare()
  const names = before.filter(row => row.app).map(row => row.name)
  if (names.length && !pm2(['delete', ...names]).ok)
    throw new Error('PM2 could not remove the previous Holodeck registrations; no new process was started')
  for (let retry = 0; ; retry++) {
    if (windowsPm2Snapshot(options).every(row => !row.app && row.pids.length === 0)) break
    if (retry === 15) throw new Error('Holodeck registrations or ports did not clear; no new process was started')
    await pause()
  }
  if (!pm2(['start', file, '--only', HOLODECK_APPS.join(','), '--update-env']).ok)
    throw new Error('PM2 could not start the new Holodeck room and client')
  if (converter && !pm2(['startOrRestart', file, '--only', 'holodeck-import', '--update-env']).ok)
    throw new Error('Holodeck room and client were started, but PM2 could not start the converter')
}

export function verifyWindowsPm2(options) {
  for (const { app, pids, port, name } of windowsPm2Snapshot(options)) {
    if (app?.pm2_env?.status !== 'online' || pids.length !== 1 || pids[0] !== app.pid)
      throw new Error(name + ' is not managed by its online PM2 registration on port ' + port +
        '; refusing to save or report startup success')
  }
}

function tailscale(args) {
  const first = run('tailscale', args)
  const fallback = 'C:\\Program Files\\Tailscale\\tailscale.exe'
  if (first.ok || process.platform !== 'win32' || !existsSync(fallback)) return first
  const result = spawnSync(fallback, args, { encoding: 'utf8' })
  return { ok: result.status === 0, out: (result.stdout ?? '') + (result.stderr ?? '') }
}

/**
 * Why this window may not control pm2, or '' when it may. pm2 answers on one
 * Windows pipe that keeps the rights of the logon which started it: begun from
 * an administrator window or over SSH, it refuses an ordinary window (EPERM).
 */
export function pm2Refusal(out) {
  return /EPERM/.test(out) ? 'pm2 was started from an administrator window or an SSH session, so Windows does not let this window control it. ' +
    'Nothing was built or restarted, and everything pm2 runs keeps running.\n' +
    'Conductor scripts/reup.ps1 moves pm2 back to your normal login and then runs this for you. Or run this again in an administrator window.' : ''
}

const MEDIA_CHECK = 'holodeck-media-check'

/**
 * Repeat the private media check inside pm2's own logon (tools/media-check.mjs).
 * Resolves { ok, error }. Touches no Holodeck app, and leaves nothing in pm2.
 */
export async function checkMediaUnderPm2({ media, rooms, pm2 = args => run('pm2', args), node = process.execPath, timeoutMs = 120000 }) {
  const base = join(media, 'media-check-' + randomUUID())
  const file = base + '.config.cjs', result = base + '.json'
  const app = { name: MEDIA_CHECK, script: join(repo, 'tools', 'media-check.mjs'), cwd: repo, interpreter: node,
    windowsHide: true, autorestart: false, args: [media, rooms, result] }
  try {
    await writeFile(file, 'module.exports = { apps: ' + JSON.stringify([app]) + ' }\n')
    pm2(['delete', MEDIA_CHECK]) // left over from an interrupted run, if any
    if (!pm2(['start', file]).ok) return { ok: false, error: 'pm2 could not run the private media check' }
    for (const deadline = Date.now() + timeoutMs; Date.now() < deadline;) {
      const outcome = await readFile(result, 'utf8').then(JSON.parse, () => undefined)
      if (outcome) return outcome
      await new Promise(done => setTimeout(done, 500))
    }
    return { ok: false, error: 'The private media check under pm2 did not finish' }
  } finally {
    pm2(['delete', MEDIA_CHECK])
    for (const path of [file, result, result + '.tmp']) await rm(path, { force: true })
  }
}

async function up(options) {
  const previous = await readFile(join(options.media, 'holodeck-up.json'), 'utf8').then(JSON.parse, () => ({}))
  const depth = await loadLiveDepthSettings(options['live-depth-settings'] ?? previous.liveDepthSettings ?? 'off')
  for (const file of ['media-config.json', 'media-id.key']) if (!existsSync(join(options.media, file)))
    throw new Error(file + ' is not in ' + options.media + '; run tools/media-provision.mjs first')
  const status = tailscale(['status', '--json'])
  if (!status.ok) throw new Error('Could not run tailscale: ' + status.out.trim().split('\n')[0])
  const { name, ip } = tailnetIdentity(JSON.parse(status.out))
  console.log('This machine on the tailnet: ' + name + ' (' + ip + ')')

  const tls = join(options.media, 'tls')
  await mkdir(tls, { recursive: true })
  const key = join(tls, 'holodeck.key'), cert = join(tls, 'holodeck.crt')
  const issued = tailscale(['cert', '--cert-file', cert, '--key-file', key, name])
  if (!issued.ok || !existsSync(key) || !existsSync(cert)) throw new Error('Tailscale would not issue a certificate for ' + name + ':\n' + issued.out.trim() +
    '\nIf it says HTTPS is not enabled: Tailscale admin console > DNS > enable MagicDNS and HTTPS Certificates, then rerun.')
  console.log('Trusted certificate ready for ' + name)

  for (const [app, probe] of [['client', join('@babylonjs', 'loaders')], ['room-service', 'ws']]) {
    if (existsSync(join(repo, 'apps', app, 'node_modules', probe))) continue
    console.log('Installing ' + app + ' dependencies…')
    const installed = run('npm', ['--prefix', join(repo, 'apps', app), 'ci', '--no-audit', '--no-fund'])
    if (!installed.ok) throw new Error('npm ci failed for ' + app + ':\n' + installed.out.trim().split('\n').slice(-8).join('\n'))
  }

  await mkdir(options.rooms, { recursive: true })
  // Validate the exact room-service configuration before building or restarting PM2.
  // The loader emits only fixed diagnostic phases and does not warm the media index.
  const { loadMediaCatalog } = await import('../apps/room-service/media-config.ts')
  const { kindRobotsAdapter } = await import('../packages/kr-adapter/index.ts')
  await loadMediaCatalog({ configPath: join(options.media, 'media-config.json'),
    keyPath: join(options.media, 'media-id.key'), roomRoot: options.rooms,
    tlsEnabled: true, identity: kindRobotsAdapter(KR) }).catch(async error => {
    // Only a share this shell cannot open is worth a second look: over SSH that is
    // normal, and pm2's logon, which serves the media, decides.
    if (!error.message.endsWith('[root-unavailable]')) throw error
    console.log('This shell cannot open every media share (normal over SSH). Checking as pm2, which serves them…')
    const checked = await checkMediaUnderPm2(options)
    if (!checked.ok) throw new Error(checked.error + ', also when checked under pm2. Nothing was restarted.\n' +
      'If it says root-unavailable, pm2\'s own Windows logon cannot open a configured share either: the file server is off, a folder was moved, or that logon has no saved sign-in for that server address.\n' +
      'A sign-in cannot be saved over SSH, only at the PC itself; see the cmdkey notes in Conductor ops/home-server/README.md.')
  })
  console.log('Private media startup configuration validated')
  // Asked before the build, which takes minutes and would be thrown away.
  const refusal = pm2Refusal(run('pm2', ['pid', 'holodeck-room']).out)
  if (refusal) throw new Error(refusal)
  // Keep a room and public names from an earlier run: rerunning "up" after a pull must not forget them.
  const hosts = options['public-host'] ?? (Array.isArray(previous.publicHosts) ? publicHosts(previous.publicHosts) : [])
  // The virtual desktop stays as it was last set; "--desktop on" needs Windows and FFmpeg.
  const desktopOn = options.desktop ? options.desktop === 'on' : previous.desktop === true
  let desktopFfmpeg = ''
  if (desktopOn) {
    if (process.platform !== 'win32') throw new Error('The virtual desktop shows a Windows desktop; run this on the Windows PC')
    desktopFfmpeg = findFfmpeg(options.ffmpeg ?? (typeof previous.desktopFfmpeg === 'string' ? previous.desktopFfmpeg : undefined))
  }
  // Steam stays as it was last set too, and needs the desktop.
  const steamOn = options.steam ? options.steam === 'on' : previous.steam === true
  if (steamOn && !desktopOn) throw new Error('The Steam library plays through the virtual desktop; add  --desktop on  (or run with  --steam off )')
  const steamDir = options['steam-dir'] ?? (typeof previous.steamDir === 'string' ? previous.steamDir : '')
  // The vault list stays as it was last set.
  const vault = options.vault === 'off' ? '' : options.vault ?? (typeof previous.vault === 'string' ? previous.vault : '')
  if (vault && !existsSync(vault)) throw new Error('No vault workspace at ' + vault + ' (the folder tools/asset-intake.mjs scan wrote into)')
  // The vault converter stays as it was last set too, and needs the vault.
  const importOn = options.import ? options.import === 'on' : previous.import === true
  if (importOn && !vault) throw new Error('The vault converter works on the vault workspace; add  --vault D:\\holodeck-work  (or run with  --import off )')
  const editor = options['unreal-editor'] ?? (typeof previous.unrealEditor === 'string' ? previous.unrealEditor : 'E:\\Games\\UE_5.7\\Engine\\Binaries\\Win64\\UnrealEditor-Cmd.exe')
  const delivery = options['vault-delivery'] ?? (typeof previous.vaultDelivery === 'string' ? previous.vaultDelivery : '\\\\100.89.251.10\\pc\\kindrobots\\unreal-private')
  const converter = importOn ? { editor, ledger: join(vault, 'fab-entitlements.json'), delivery } : undefined
  if (converter && !existsSync(converter.editor)) throw new Error('No Unreal editor at ' + converter.editor + '; give its UnrealEditor-Cmd.exe with  --unreal-editor')
  if (converter && !existsSync(converter.ledger)) throw new Error('No licence ledger at ' + converter.ledger + ' (tools/fab-ledger.mjs writes it)')
  // Build into a fresh directory: the current process can keep serving its
  // unchanged assets if compilation fails or while this release is prepared.
  const clientBuild = join(options.media, 'client-builds', randomUUID())
  console.log('Building the Holodeck client…')
  const built = run('npm', ['--prefix', join(repo, 'apps', 'client'), 'run', 'build', '--', '--outDir', clientBuild], {
    env: { ...process.env, ...clientEnv(name, options.port, hosts) },
  })
  if (!built.ok || !existsSync(join(clientBuild, 'index.html')))
    throw new Error('Client build failed; the running client was not restarted:\n' + built.out.trim().split('\n').slice(-12).join('\n'))
  const expectedRelease = validateRelease(JSON.parse(await readFile(join(clientBuild, 'holodeck-release.json'), 'utf8')))
  const file = join(options.media, 'holodeck.config.cjs')
  const prepare = () => writeFile(file, ecosystem({ node: process.execPath, name, ip, port: options.port, clientPort: options['client-port'],
    rooms: options.rooms, media: options.media, key, cert, publicHosts: hosts, desktopFfmpeg, steam: steamOn, steamDir, vault, converter, liveDepth: depth.env, clientBuild }))
  const windowsPm2 = process.platform === 'win32' ? {
    pm2: args => run('pm2', args, { maxBuffer: 8 * 1024 * 1024 }),
    netstat: () => run('netstat', ['-ano', '-p', 'tcp'], { maxBuffer: 8 * 1024 * 1024 }),
    ip, ports: [options.port, options['client-port']], file, prepare, converter,
  } : null
  if (windowsPm2) {
    await startWindowsPm2(windowsPm2)
  } else {
    await prepare()
    const started = run('pm2', ['startOrRestart', file, '--update-env'])
    if (!started.ok) throw new Error('pm2 could not start Holodeck:\n' + started.out.trim().split('\n').slice(-8).join('\n'))
  }

  const room = 'https://' + name + ':' + options.port, client = 'https://' + name + ':' + options['client-port']
  let healthy = false
  for (let attempt = 0; attempt < 30 && !healthy; attempt++) {
    await new Promise(done => setTimeout(done, 2000))
    healthy = await fetch(room + '/health', { signal: AbortSignal.timeout(4000) }).then(res => res.ok, () => false)
  }
  await writeFile(join(options.media, 'holodeck-up.json'), JSON.stringify({ ...previous, name, room, client, publicHosts: hosts, desktop: desktopOn, desktopFfmpeg, steam: steamOn, steamDir, vault, import: importOn, unrealEditor: editor, vaultDelivery: delivery, liveDepthSettings: depth.pointer }, null, 2) + '\n')
  if (!healthy) {
    console.log('The room service did not answer at ' + room + '. Last log lines:')
    const lastLogs = run('pm2', ['logs', 'holodeck-room', '--lines', '25', '--nostream', '--no-color']).out
    const phases = [...new Set([...lastLogs.matchAll(/Invalid private media startup configuration \[([a-z-]+)\]/g)].map(match => match[1]))]
    console.log(phases.length ? 'Recent private media diagnostic phases: ' + phases.join(', ') :
      'No private media diagnostic phase found. Check PM2 locally without sharing private configuration.')
    console.log('For root-unavailable, check that the Windows account running PM2 can access every configured share.')
    process.exitCode = 1
    return
  }
  console.log('Room service: ' + room + '  (healthy; indexing media in the background)')
  const verified = await waitForClientRelease(client, expectedRelease)
  if (!verified.ok) {
    console.error('Client release verification failed at ' + client + ': ' + verified.note)
    console.error('The room service is healthy, but the new client is not verified. Check holodeck-client in PM2; if the checkout changed during startup, rerun holodeck-up.')
    process.exitCode = 1
    return
  }
  if (windowsPm2) verifyWindowsPm2(windowsPm2)
  const saved = run('pm2', ['save'])
  if (!saved.ok) { console.error('Holodeck is healthy, but PM2 save failed'); process.exitCode = 1; return }
  if (windowsPm2) verifyWindowsPm2(windowsPm2)
  console.log('Client:       ' + client + '  (verified; ' + verified.note + ')')
  for (const host of hosts) console.log('Also:         https://' + host + '  (through your reverse proxy; see traefikRoute below)')
  if (hosts.length) console.log(traefikRoute(name, ip, options['client-port']))
  console.log(desktopOn ? 'Virtual desktop: ON, at ' + [client, ...hosts.map(host => 'https://' + host)].join(' and ') + ' for Kind Robots admins. Switch it off with  --desktop off' : 'Virtual desktop: off  (switch it on with  --desktop on)')
  console.log(steamOn ? 'Steam library: ON. Your installed games are on the tablet under Desktop > Steam games. Switch it off with  --steam off' : 'Steam library: off  (switch it on with  --steam on )')
  console.log(vault ? 'Unreal vault: ON. Packs not imported yet are on the tablet under Objects > Assets > Unreal vault. Hide it with  --vault off' : 'Unreal vault: off  (show it on the tablet with  --vault D:\\holodeck-work )')
  if (vault) console.log(importOn ? 'Vault converter: ON (pm2 holodeck-import). Import on the tablet converts packs when the GPU is free. Stop it with  --import off  then  pm2 delete holodeck-import'
    : 'Vault converter: off  (run it with  --import on  so Import on the tablet converts packs)')
  console.log('Open the client, expand "Join a room" and sign in with your Kind Robots username and password.')
  console.log('The device stays signed in and rejoins your room; the first admin sign-in makes one if you have none.')
}

export function sessionToken(text) {
  return /[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/.exec(String(text))?.[0] ?? null
}

// Some SSH terminals deliver a paste only to an ordinary line prompt. The line is wiped once read.
export function erased(question) {
  return new Promise(done => {
    const reader = createInterface({ input: process.stdin, output: process.stdout })
    reader.question(question, text => {
      reader.close()
      const rows = Math.ceil((question.length + text.length + 1) / (process.stdout.columns || 80)) + 1
      process.stdout.write('\x1b[1A\x1b[2K'.repeat(rows) + '\r')
      done(text)
    })
  })
}

export function hidden(question) {
  return new Promise((done, fail) => {
    const input = process.stdin
    if (!input.isTTY) { fail(new Error('Run this in a terminal so the token can be typed or pasted unseen')); return }
    process.stdout.write(question)
    let text = ''
    input.setRawMode(true); input.resume(); input.setEncoding('utf8')
    const onData = chunk => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') { input.setRawMode(false); input.pause(); input.off('data', onData); process.stdout.write('\n'); done(text); return }
        if (char === '\u0003') { input.setRawMode(false); process.stdout.write('\n'); process.exit(130) }
        if (char === '\u007f' || char === '\b') text = text.slice(0, -1)
        else if (char >= ' ') text += char
      }
    }
    input.on('data', onData)
  })
}

async function room(options) {
  const state = JSON.parse(await readFile(join(options.media, 'holodeck-up.json'), 'utf8').catch(() => { throw new Error('Run "up" first') }))
  if (state.roomId) { console.log('Room already created. Open ' + state.client + ' and press "Sign in with Kind Robots".\n  Trusted room service: ' + state.room + '\n  Room UUID:            ' + state.roomId); return }
  console.log('Your Kind Robots session token: sign in at kindrobots.org, open the browser console and run  copy(localStorage.token)')
  let pasted = await hidden('Paste the token (hidden), then Enter: ')
  if (!pasted.trim()) pasted = await erased('Nothing arrived that way. Paste it here (it shows, then is wiped from the screen on Enter): ')
  const token = sessionToken(pasted)
  if (!token) throw new Error(pasted.trim() ? 'That does not look like a Kind Robots session token (' + pasted.trim().length + ' characters arrived; a token is a few hundred). If the browser console printed null for  localStorage.token  the page is not signed in.' : 'Nothing arrived either way.')
  const kr = async path => {
    const res = await fetch(KR + path, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000) })
    const body = res.ok ? await res.json().catch(() => null) : null
    return body?.success === true ? body.data : null
  }
  const me = await kr('/api/users/me')
  if (!Number.isSafeInteger(me?.id)) throw new Error('Kind Robots did not accept that token')
  const location = pickLocation(await kr('/api/dreams?dreamType=LOCATION&take=50'))
  if (!location) throw new Error('No active, non-mature Kind Robots location was found to anchor the room to')
  const config = JSON.parse(await readFile(join(options.media, 'media-config.json'), 'utf8'))
  const viewers = [...new Set(config.roots.flatMap(row => row.id === 'movies' || row.id === 'pictures' ? row.allowedUserIds : []))]
  const roomId = randomUUID()
  const res = await fetch(state.room + '/rooms', { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + token, Origin: state.client, 'Content-Type': 'application/json' },
    body: JSON.stringify(roomDraft(roomId, location.id, me.id, viewers)) })
  const body = await res.json().catch(() => ({}))
  if (res.status !== 201) throw new Error('The room service refused to create the room (' + res.status + ' ' + (body.error ?? '') + '). Creating a room needs a Kind Robots admin account.')
  await writeFile(join(options.media, 'holodeck-up.json'), JSON.stringify({ ...state, roomId }, null, 2) + '\n')
  console.log('Room created at "' + (location.title ?? location.name ?? 'location ' + location.id) + '".')
  console.log('Open ' + state.client + ' on a device on your tailnet, expand "Join a room" and press')
  console.log('"Sign in with Kind Robots" (admins). The room service and this room fill themselves in.')
  console.log('Then press the Holodeck Media button.')
}

async function main() {
  const options = parseUp(process.argv.slice(2))
  await (options.command === 'room' ? room(options) : up(options))
}

if (process.argv[1]?.endsWith('holodeck-up.mjs')) main().catch(error => { console.error('holodeck-up: ' + (error instanceof Error ? error.message : error)); process.exitCode = 1 })
