import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { startWindowsPm2, verifyWindowsPm2, windowsPortOwners, checkMediaUnderPm2, pm2Refusal, parseUp, tailnetIdentity, ecosystem, pickLocation, roomDraft, publicHosts, traefikRoute } from '../tools/holodeck-up.mjs'
import { parseDraft } from '../packages/scene-protocol/index.ts'

test('up arguments need an absolute media folder and distinct ports', () => {
  assert.throws(() => parseUp([]), /--media/)
  assert.throws(() => parseUp(['--media', '/m', '--port', '5173']), /different ports/)
  const options = parseUp(['room', '--media', join('/srv', 'holodeck-media')])
  assert.deepEqual([options.command, options.rooms, options.port], ['room', join('/srv', 'holodeck-rooms'), 8787])
})

test('tailnet identity comes only from a signed-in ts.net name and IPv4 address', () => {
  assert.deepEqual(tailnetIdentity({ Self: { DNSName: 'Silas-PC.tail1234.ts.net.', TailscaleIPs: ['fd7a::1', '100.70.1.2'] } }), { name: 'silas-pc.tail1234.ts.net', ip: '100.70.1.2' })
  assert.throws(() => tailnetIdentity({ Self: { DNSName: '', TailscaleIPs: [] } }), /Tailscale/)
  assert.throws(() => tailnetIdentity({ Self: { DNSName: 'evil.example.com.', TailscaleIPs: ['100.1.1.1'] } }), /Tailscale/)
})

test('pm2 file binds both apps to the tailnet address on one HTTPS host', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-'))
  try {
    const file = join(scratch, 'holodeck.config.cjs')
    await writeFile(file, ecosystem({ node: 'C:\\node\\node.exe', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173, clientBuild: 'built-client',
      rooms: 'D:\\holodeck-rooms', media: 'D:\\holodeck-media', key: 'D:\\k', cert: 'D:\\c' }))
    const { apps } = createRequire(import.meta.url)(file)
    const [room, client] = apps
    assert.deepEqual([room.name, room.env.HOLODECK_HOST, room.env.HOLODECK_ORIGINS, room.env.HOLODECK_ROOT, room.interpreter],
      ['holodeck-room', '100.70.1.2', 'https://pc.tail1.ts.net:5173', 'D:\\holodeck-rooms', 'C:\\node\\node.exe'])
    assert.deepEqual(client.args, ['preview', '--host', '100.70.1.2', '--port', '5173', '--strictPort', '--outDir', 'built-client'])
    assert.equal(client.env.HOLODECK_CLIENT_HOST, 'pc.tail1.ts.net')
    assert.match(client.env.HOLODECK_ROOM_SERVICE, /^https:\/\/pc\.tail1\.ts\.net:\d+$/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('a public name reaches rooms through the page, with its origin trusted', async () => {
  assert.deepEqual(parseUp(['--media', '/m', '--public-host', 'Holodeck.KindRobots.org'])['public-host'], ['holodeck.kindrobots.org'])
  assert.equal(parseUp(['--media', '/m'])['public-host'], undefined, 'unset keeps the saved names')
  assert.deepEqual(publicHosts(['none']), [])
  for (const bad of ['https://x.org', 'x.tail1.ts.net', 'localhost', 'a b.org']) assert.throws(() => publicHosts([bad]), /--public-host/)
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-'))
  try {
    const file = join(scratch, 'holodeck.config.cjs')
    await writeFile(file, ecosystem({ node: 'node', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173, clientBuild: 'built-client',
      rooms: 'D:\\r', media: 'D:\\m', key: 'k', cert: 'c', publicHosts: ['holodeck.kindrobots.org'] }))
    const [room, client] = createRequire(import.meta.url)(file).apps
    assert.equal(room.env.HOLODECK_ORIGINS, 'https://pc.tail1.ts.net:5173,https://holodeck.kindrobots.org')
    assert.equal(room.env.HOLODECK_MEDIA_ORIGINS, 'https://kindrobots.org', 'Serendipity\'s Media tab may read media')
    assert.equal(room.env.HOLODECK_HOST, '100.70.1.2', 'the room service stays on the tailnet address')
    assert.deepEqual(client.args, ['preview', '--host', '100.70.1.2', '--port', '5173', '--strictPort', '--outDir', 'built-client'])
    assert.equal(client.env.HOLODECK_PUBLIC_HOSTS, 'holodeck.kindrobots.org')
    assert.equal(client.env.HOLODECK_ROOM_PROXY, 'https://pc.tail1.ts.net:8787')
  } finally { await rm(scratch, { recursive: true, force: true }) }
  const route = traefikRoute('pc.tail1.ts.net', '100.70.1.2', 5173)
  assert.match(route, /serverName: pc\.tail1\.ts\.net/)
  assert.match(route, /url: 'https:\/\/100\.70\.1\.2:5173'/)
})

test('room draft is accepted by the scene protocol and anchors to a usable location', () => {
  const rows = [{ id: 3, dreamType: 'LOCATION', isActive: true, isMature: true }, { id: 4, dreamType: 'STORY', isActive: true, isMature: false },
    { id: 9, dreamType: 'LOCATION', isActive: true, isMature: false }]
  assert.equal(pickLocation(rows).id, 9)
  assert.equal(pickLocation([]), undefined)
  const draft = roomDraft('0b7a6c1e-1111-4222-8333-444455556666', 9, 1, [1, 1279])
  assert.deepEqual(draft.access, { ownerId: 1, editors: [], viewers: [1279] })
  assert.equal(parseDraft(draft).locationId, 9)
})

test('a pasted session token is found inside quotes and paste markers', async () => {
  const { sessionToken } = await import('../tools/holodeck-up.mjs')
  const jwt = 'eyJhbGciOiJI.eyJpZCI6MTIzfQ.c2lnbmF0dXJl_-9'
  assert.equal(sessionToken('[200~"' + jwt + '"[201~'), jwt)
  assert.equal(sessionToken('undefined'), null)
  assert.equal(sessionToken(''), null)
})

test('--desktop switches the virtual PC desktop on for the tailnet address and public names', async () => {
  const { findFfmpeg } = await import('../tools/holodeck-up.mjs')
  assert.equal(parseUp(['--media', join('/srv', 'm')]).desktop, undefined)
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--desktop', 'on']).desktop, 'on')
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--desktop', 'public']), /on or off/)
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--ffmpeg', 'ffmpeg']), /full path/)
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-desktop-'))
  try {
    const settings = { node: 'C:\\node\\node.exe', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173, clientBuild: 'built-client',
      rooms: 'D:\\holodeck-rooms', media: 'D:\\holodeck-media', key: 'D:\\k', cert: 'D:\\c', publicHosts: ['holodeck.example.org'] }
    const load = async (name, extra) => { const file = join(scratch, name); await writeFile(file, ecosystem({ ...settings, ...extra })); return createRequire(import.meta.url)(file).apps[0].env }
    const off = await load('off.cjs', {})
    assert.deepEqual(Object.keys(off).filter(key => key.startsWith('HOLODECK_DESKTOP')), [])
    const on = await load('on.cjs', { desktopFfmpeg: 'C:\\ffmpeg\\bin\\ffmpeg.exe' })
    assert.deepEqual([on.HOLODECK_DESKTOP, on.HOLODECK_DESKTOP_FFMPEG, on.HOLODECK_DESKTOP_ORIGINS], ['1', 'C:\\ffmpeg\\bin\\ffmpeg.exe', 'https://pc.tail1.ts.net:5173,https://holodeck.example.org'])
    assert.equal(on.HOLODECK_ORIGINS, 'https://pc.tail1.ts.net:5173,https://holodeck.example.org')
    const present = join(scratch, 'ffmpeg.exe')
    await writeFile(present, '')
    assert.equal(findFfmpeg(present), present)
    assert.throws(() => findFfmpeg(join(scratch, 'missing.exe')), /No FFmpeg/)
    assert.equal(findFfmpeg(undefined, () => ({ ok: true, out: 'INFO: skipped\r\n' + present + '\r\n' + join(scratch, 'other.exe') + '\r\n' })), present)
    assert.throws(() => findFfmpeg(undefined, () => ({ ok: false, out: 'INFO: Could not find files' })), /needs FFmpeg/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('--steam turns the Steam library on beside the desktop and only with it', async () => {
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--steam', 'on']).steam, 'on')
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--steam', 'yes']), /on or off/)
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--steam-dir', 'Steam']), /full path/)
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--steam-dir', 'D:\\Steam'])['steam-dir'], 'D:\\Steam')
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-steam-'))
  try {
    const settings = { node: 'C:\\node\\node.exe', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173, clientBuild: 'built-client',
      rooms: 'D:\\holodeck-rooms', media: 'D:\\holodeck-media', key: 'D:\\k', cert: 'D:\\c' }
    const load = async (name, extra) => { const file = join(scratch, name); await writeFile(file, ecosystem({ ...settings, ...extra })); return createRequire(import.meta.url)(file).apps[0].env }
    const without = await load('no-desktop.cjs', { steam: true })
    assert.equal(without.HOLODECK_STEAM, undefined, 'no Steam without the desktop')
    const plain = await load('plain.cjs', { desktopFfmpeg: 'C:\\ffmpeg.exe' })
    assert.equal(plain.HOLODECK_STEAM, undefined)
    const on = await load('steam.cjs', { desktopFfmpeg: 'C:\\ffmpeg.exe', steam: true, steamDir: 'D:\\Steam' })
    assert.deepEqual([on.HOLODECK_STEAM, on.HOLODECK_STEAM_DIR, on.HOLODECK_DESKTOP], ['1', 'D:\\Steam', '1'])
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('--vault names the vault workspace for the tablet list, and off hides it', async () => {
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--vault', 'D:\\holodeck-work']).vault, 'D:\\holodeck-work')
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--vault', 'off']).vault, 'off')
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--vault', 'holodeck-work']), /full path/)
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-vault-'))
  try {
    const settings = { node: 'C:\\node\\node.exe', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173, clientBuild: 'built-client',
      rooms: 'D:\\holodeck-rooms', media: 'D:\\holodeck-media', key: 'D:\\k', cert: 'D:\\c' }
    const load = async (name, extra) => { const file = join(scratch, name); await writeFile(file, ecosystem({ ...settings, ...extra })); return createRequire(import.meta.url)(file).apps[0].env }
    assert.equal((await load('plain.cjs', {})).HOLODECK_VAULT_WORKSPACE, undefined)
    assert.equal((await load('vault.cjs', { vault: 'D:\\holodeck-work' })).HOLODECK_VAULT_WORKSPACE, 'D:\\holodeck-work')
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('--import on puts the vault converter in the pm2 file with its arguments as a list', async () => {
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--import', 'on']).import, 'on')
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--import', 'yes']), /on or off/)
  assert.throws(() => parseUp(['--media', join('/srv', 'm'), '--unreal-editor', 'UnrealEditor-Cmd.exe']), /full path/)
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--vault-delivery', 'Z:\\kindrobots\\unreal-private'])['vault-delivery'], 'Z:\\kindrobots\\unreal-private')
  assert.equal(parseUp(['--media', join('/srv', 'm'), '--vault-delivery', '\\\\100.89.251.10\\pc\\kindrobots\\unreal-private'])['vault-delivery'], '\\\\100.89.251.10\\pc\\kindrobots\\unreal-private')
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-import-'))
  try {
    const settings = { node: 'C:\\node\\node.exe', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173, clientBuild: 'built-client',
      rooms: 'D:\\holodeck-rooms', media: 'D:\\holodeck-media', key: 'D:\\k', cert: 'D:\\c' }
    const load = async (name, extra) => { const file = join(scratch, name); await writeFile(file, ecosystem({ ...settings, ...extra })); return createRequire(import.meta.url)(file).apps }
    const converter = { editor: 'E:\\UE\\UnrealEditor-Cmd.exe', ledger: 'D:\\holodeck-work\\fab-entitlements.json', delivery: 'Z:\\kindrobots\\unreal-private' }
    assert.equal((await load('vault-only.cjs', { vault: 'D:\\holodeck-work' })).length, 2)
    assert.equal((await load('no-vault.cjs', { converter })).length, 2, 'no converter without the vault')
    const apps = await load('import.cjs', { vault: 'D:\\holodeck-work', converter })
    const worker = apps.find(app => app.name === 'holodeck-import')
    assert.ok(worker.script.endsWith(join('tools', 'unreal-vault.mjs')))
    assert.deepEqual(worker.args, ['watch', 'latest', 'D:\\holodeck-work', converter.editor, converter.ledger, converter.delivery])
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('a share check repeated under pm2 reports that session and leaves nothing behind', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-check-'))
  try {
    const media = join(scratch, 'media'), rooms = join(scratch, 'rooms'), share = join(scratch, 'share')
    await mkdir(media); await mkdir(rooms)
    await writeFile(join(media, 'media-id.key'), Buffer.alloc(32, 1))
    await writeFile(join(media, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots: [{ id: 'media', label: 'Media', root: share,
      enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['image'] }] }))
    const before = (await readdir(media)).sort()
    const calls = []
    // Stands in for pm2: runs the one app in the file it is given.
    const pm2 = args => {
      calls.push(args[0] === 'delete' ? args.join(' ') : args[0])
      if (args[0] !== 'start') return { ok: true, out: '' }
      const [app] = createRequire(import.meta.url)(args[1]).apps
      assert.equal(app.autorestart, false)
      return { ok: spawnSync(app.interpreter, [app.script, ...app.args]).status === 0, out: '' }
    }
    assert.deepEqual(await checkMediaUnderPm2({ media, rooms, pm2 }), { ok: false, error: 'Invalid private media startup configuration [root-unavailable]' })
    await mkdir(share)
    assert.deepEqual(await checkMediaUnderPm2({ media, rooms, pm2 }), { ok: true })
    assert.deepEqual([...new Set(calls)], ['delete holodeck-media-check', 'start'], 'no other pm2 app is touched')
    assert.equal(calls.at(-1), 'delete holodeck-media-check')
    assert.equal((await checkMediaUnderPm2({ media, rooms, pm2: () => ({ ok: false, out: '' }) })).ok, false)
    assert.deepEqual((await readdir(media)).sort(), before)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('a pm2 pipe this window may not open is explained, and an ordinary answer is not', () => {
  assert.match(pm2Refusal('Error: connect EPERM \\\\.\\pipe\\rpc.sock\n  errno: -4048'), /scripts\/reup\.ps1/)
  for (const answer of ['12345\n', '0\n', '', "'pm2' is not recognized"]) assert.equal(pm2Refusal(answer), '')
})


function windowsHandoffFixture({ stray = false, linger = false, empty = false } = {}) {
  const ip = '100.88.222.169'
  const names = ['holodeck-room', 'holodeck-client']
  const app = (name, pid) => ({ name, pid, pm2_env: {status: 'online'} })
  let rows = empty ? [] : names.map((name, i) => app(name, 21 + i))
  let pids = empty ? [] : [21, stray ? 99 : 22]
  let draining = false
  const operations = []
  const options = {
    ip, ports: [8787, 5173], file: 'only-holodeck.config.cjs',
    prepare: async () => { operations.push(['prepare']) },
    netstat: () => ({ok: true, out: pids.map((pid, i) =>
      ' TCP   ' + ip + ':' + (i === 0 ? '8787' : '5173') + '   0.0.0.0:0  LISTENING  ' + pid).join('\r\n')}),
    pm2: args => {
      if (args[0] === 'jlist') return { ok: true, out: JSON.stringify(rows) }
      operations.push(args)
      if (args[0] === 'delete') { rows = []; draining = true }
      if (args[0] === 'start') { rows = names.map((name, i) => app(name, 31 + i)); pids = [31, 32] }
      return { ok: true }
    },
    pause: async () => { if (draining && !linger) pids = [] },
  }
  return { options, operations, makeStray: () => { pids = [31, 99] } }
}

test('Windows PM2 handoff starts only fresh Holodeck registrations after both ports clear', async () => {
  const { options, operations } = windowsHandoffFixture()
  await startWindowsPm2(options)
  verifyWindowsPm2(options)
  assert.deepEqual(operations, [
    ['prepare'], ['delete', 'holodeck-room', 'holodeck-client'],
    ['start', options.file, '--only', 'holodeck-room,holodeck-client', '--update-env'],
  ])
})

test('Windows new install does not stop unrelated PM2 apps', async () => {
  const { options, operations } = windowsHandoffFixture({ empty: true })
  await startWindowsPm2(options)
  verifyWindowsPm2(options)
  assert.deepEqual(operations.map(command => command[0]), ['prepare', 'start'])
})

test('Windows fails safely before stopping anything if a port is owned by a stray process', async () => {
  const { options, operations } = windowsHandoffFixture({ stray: true })
  await assert.rejects(startWindowsPm2(options), /port 5173.*PID 99.*nothing was stopped/)
  assert.deepEqual(operations, [])
})

test('Windows does not start more children when previously tracked listeners fail to drain', async () => {
  const { options, operations } = windowsHandoffFixture({ linger: true })
  await assert.rejects(startWindowsPm2(options), /did not clear; no new process/)
  assert.deepEqual(operations.map(command => command[0]), ['prepare', 'delete'])
})

test('Windows refuses to report success when a stray listener serves the verified client', async () => {
  const { options, makeStray } = windowsHandoffFixture()
  await startWindowsPm2(options)
  makeStray()
  assert.throws(() => verifyWindowsPm2(options), /holodeck-client.*refusing to save or report/)
})

test('Windows socket parser includes wildcard owners and ignores unrelated connections', () => {
  const rows = [
    ' TCP   127.0.0.1:5173   0.0.0.0:0    LISTENING       19',
    ' TCP   100.88.222.169:5173   1.2.3.4:50015    ESTABLISHED    20',
    ' TCP   0.0.0.0:5173   0.0.0.0:0    LISTENING        21',
    ' TCP   [::]:5173   [::]:0    LISTENING        21',
    ' TCP   100.88.222.169:5173   0.0.0.0:0    LISTENING        22',
  ].join('\r\n')
  assert.deepEqual(windowsPortOwners(rows, '100.88.222.169', 5173), [21, 22])
})

import { loadLiveDepthSettings } from '../tools/holodeck-live-depth-settings.mjs'

test('Live 3D settings are explicit, remembered by pointer and disable both lanes', async t => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-depth-settings-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pointer = join(root, 'settings.json')
  const settings = {
    photos: true, movies: false, python: join(root, 'python'), ffmpeg: join(root, 'ffmpeg'),
    leaseModule: join(root, 'gpu_lease.py'), leaseFile: join(root, 'gpu.lease'), quarantineFile: join(root, 'gpu.quarantine'),
  }
  await Promise.all([settings.python, settings.ffmpeg, settings.leaseModule, settings.leaseFile].map(path => writeFile(path, 'fixture')))
  const options = parseUp(['--media', root, '--live-depth-settings', pointer])
  const save = value => writeFile(pointer, JSON.stringify(value))
  await save(settings)
  const enabled = await loadLiveDepthSettings(options['live-depth-settings'])
  assert.equal(enabled.pointer, pointer)
  assert.deepEqual(await loadLiveDepthSettings(JSON.parse(JSON.stringify({ liveDepthSettings: enabled.pointer })).liveDepthSettings), enabled)
  assert.equal(enabled.env.HOLODECK_LIVE_DEPTH_PHOTO, '1')
  assert.equal(enabled.env.HOLODECK_LIVE_DEPTH_MOVIE, '0')
  assert.equal(enabled.env.HOLODECK_VIDEO_FFMPEG, undefined)
  await save({ ...settings, photos: false, movies: true })
  const movies = (await loadLiveDepthSettings(pointer)).env
  assert.equal(movies.HOLODECK_LIVE_DEPTH_PHOTO, '0')
  assert.equal(movies.HOLODECK_LIVE_DEPTH_MOVIE, '1')
  assert.equal(movies.HOLODECK_VIDEO_FFMPEG, settings.ffmpeg)
  const rendered = ecosystem({ node: 'node', name: 'demo.example.ts.net', ip: '100.0.0.1', port: 8787, clientPort: 5173, rooms: root, media: root, key: 'key', cert: 'cert', liveDepth: movies, clientBuild: 'dist' })
  const apps = JSON.parse(rendered.slice(rendered.indexOf('['), rendered.lastIndexOf(']') + 1))
  assert.equal(apps[0].env.HOLODECK_LIVE_DEPTH_MOVIE, '1')
  assert.equal(apps[1].env.HOLODECK_LIVE_DEPTH_MOVIE, undefined)
  assert.equal(apps[1].env.KR_GPU_LEASE_FILE, undefined)
  const off = { pointer: 'off', env: { HOLODECK_LIVE_DEPTH_PHOTO: '0', HOLODECK_LIVE_DEPTH_MOVIE: '0' } }
  assert.deepEqual(await loadLiveDepthSettings(), off)
  assert.deepEqual(await loadLiveDepthSettings('off'), off)
  for (const invalid of [{ ...settings, extra: root }, { ...settings, python: 'relative' }, { ...settings, movies: true, ffmpeg: undefined }, { ...settings, leaseFile: join(root, 'missing') }]) {
    await save(invalid)
    await assert.rejects(loadLiveDepthSettings(pointer), error => /Invalid Live 3D settings/.test(error.message) && !error.message.includes(root))
  }
  await writeFile(pointer, ' '.repeat(8193))
  await assert.rejects(loadLiveDepthSettings(pointer), /Invalid Live 3D settings/)
  await assert.rejects(loadLiveDepthSettings('relative.json'), /Invalid Live 3D settings/)
})
